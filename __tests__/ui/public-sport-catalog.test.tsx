// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import SportCatalog from "@/components/sports/public-sport-catalog";
import {
  buildCatalogEntries,
  publicSportSummary,
  visibleCatalog,
} from "@/lib/public-sport-catalog";
import { Role, resolveSportConfig, resolveSportConfigRow } from "@/config/config-resolver";
import { BASE_CONFIG, VALID_DB_ROW } from "../fixtures/config";
import {
  LOGOUT_EPOCH_KEY,
  PUBLIC_CATALOG_KEY,
  purgeSportStorage,
  syncTabLogout,
} from "@/lib/sport-storage";

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

it("applies minimum roles per sport without restricting direct links", () => {
  const row = (id: string, homepageVisibility: Role | "hidden") => ({
    ...VALID_DB_ROW,
    id,
    config: { ...VALID_DB_ROW.config, homepageVisibility },
  });
  const hidden = row("hidden", "hidden");
  expect(resolveSportConfigRow(hidden)?.id).toBe("hidden");
  const entries = buildCatalogEntries([
    VALID_DB_ROW,
    row("signed-in", Role.user),
    row("badminton", Role.teamUser),
    row("admins", Role.admin),
    hidden,
  ]);
  const ids = (role: Role) => visibleCatalog(entries, () => role).map((card) => card.id);
  expect(ids(Role.anon)).toEqual(["volleyball"]);
  expect(ids(Role.user)).toEqual(["volleyball", "signed-in"]);
  expect(ids(Role.teamUser)).toEqual(["volleyball", "signed-in", "badminton"]);
  expect(ids(Role.admin)).toEqual(["volleyball", "signed-in", "badminton", "admins"]);
  expect(visibleCatalog(entries, "globalAdmin").map((card) => card.id)).toEqual([
    "volleyball",
    "signed-in",
    "badminton",
    "admins",
    "hidden",
  ]);
  const mixed = visibleCatalog(entries, (id) => (id === "admins" ? Role.admin : Role.user));
  expect(mixed.map((card) => card.id)).toEqual(["volleyball", "signed-in", "admins"]);
});

it("keeps a viewer's saved cards out of other accounts and anonymous previews", () => {
  const catalog = [publicSportSummary(resolveSportConfig(BASE_CONFIG))];
  render(<SportCatalog userId="first" current={catalog} />).unmount();
  render(<SportCatalog userId="second" />);
  render(<SportCatalog />);
  expect(screen.queryByRole("link")).toBeNull();
  render(<SportCatalog userId="first" />);
  expect(screen.getByRole("link", { name: /Volleyball/ })).toBeTruthy();
});

it("purges sport metadata and drafts while keeping site preferences, and does not restore the catalog after logout", () => {
  const catalog = [publicSportSummary(resolveSportConfig(BASE_CONFIG))];
  localStorage.setItem(PUBLIC_CATALOG_KEY, JSON.stringify(catalog));
  localStorage.setItem("configurator:session-7", "draft");
  localStorage.setItem("theme", "dark");
  sessionStorage.setItem("last-session:volleyball", "7");
  sessionStorage.setItem("last-session:basketball", "9");
  purgeSportStorage();
  expect(localStorage.getItem("theme")).toBe("dark");
  expect(localStorage.getItem("configurator:session-7")).toBeNull();
  expect(sessionStorage.length).toBe(0);
  localStorage.setItem(LOGOUT_EPOCH_KEY, "signed-out");
  render(<SportCatalog current={catalog} />);
  expect(screen.getByRole("link", { name: /Volleyball/ })).toBeTruthy();
  expect(localStorage.getItem(PUBLIC_CATALOG_KEY)).toBeNull();
});

it("cleans up a tab that missed logout without repeatedly wiping its new history", () => {
  const key = "last-session:volleyball";
  sessionStorage.setItem(key, "previous account");
  syncTabLogout("new epoch");
  expect(sessionStorage.getItem(key)).toBeNull();
  sessionStorage.setItem(key, "new visit");
  syncTabLogout("new epoch");
  expect(sessionStorage.getItem(key)).toBe("new visit");
});

it("restores even unvisited sports without retaining internal config or response columns", () => {
  const sport = publicSportSummary(
    resolveSportConfig({
      ...BASE_CONFIG,
      responseTable: {
        sheetTab: "internal",
        columns: [],
        sessions: [{ time: "10 AM", playerCap: 12, hiddenColumns: ["email"] }],
      },
    }),
  );
  expect(sport).not.toHaveProperty("organizers");
  expect(sport.sessions).toEqual([{ time: "10 AM", playerCap: 12 }]);
  const { unmount } = render(
    <SportCatalog current={[sport, { ...sport, id: "softball", name: "Softball" }]} />,
  );
  unmount();
  render(<SportCatalog refreshFailed />);
  expect(screen.getByRole("link", { name: /Softball/ }).getAttribute("href")).toBe("/softball");
  expect(screen.getByRole("alert")).toBeTruthy();
});

it("replaces removed sports even when the current catalog is empty", () => {
  const { rerender, unmount } = render(
    <SportCatalog current={[publicSportSummary(resolveSportConfig(BASE_CONFIG))]} />,
  );
  rerender(<SportCatalog current={[]} />);
  unmount();
  const refreshing = render(<SportCatalog />);
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.getByRole("status", { name: "Loading" }).textContent).toBe("");
  refreshing.rerender(<SportCatalog current={[]} />);
  expect(screen.queryByRole("status")).toBeNull();
});
