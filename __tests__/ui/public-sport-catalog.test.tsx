// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import SportCatalog from "@/components/sports/public-sport-catalog";
import { publicSportSummary } from "@/lib/public-sport-catalog";
import { resolveSportConfig } from "@/config/config-resolver";
import { BASE_CONFIG } from "../fixtures/config";

afterEach(() => {
  cleanup();
  localStorage.clear();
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
  render(<SportCatalog />);
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.queryByRole("status")).toBeNull();
});
