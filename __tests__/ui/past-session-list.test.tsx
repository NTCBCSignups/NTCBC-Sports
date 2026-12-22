// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import PastSessionList, { toPastSessionItem } from "@/components/sports/session/past-session-list";
import { AccessLevel, Role, resolveSportConfig } from "@/config/config-resolver";
import type { PastSessionEntry } from "@/lib/get-data";
import { BASE_CONFIG, TAB_A, TAB_B } from "../fixtures/config";

afterEach(cleanup);

const TEAM_ONLY = {
  ...TAB_B,
  defaultTitlePrefix: "League night",
  permissions: { ...TAB_B.permissions, [AccessLevel.view]: Role.teamUser },
};
const config = resolveSportConfig({ ...BASE_CONFIG, tabs: [TAB_A, TEAM_ONLY] });

function entry(overrides: Partial<PastSessionEntry["session"]> = {}): PastSessionEntry {
  return {
    session: {
      id: "s1",
      sport: "volleyball",
      session_type: "regular",
      title: null,
      date: "2026-06-01",
      time_start: "19:00:00",
      time_end: "21:00:00",
      location_name: "Main gym",
      status: "active",
      ...overrides,
    },
    signupStatus: "confirmed",
  };
}

describe("toPastSessionItem", () => {
  it("labels the session from its sport's settings and links it", () => {
    const item = toPastSessionItem(entry(), config, Role.user);
    expect(item.title).toBe("Regular: Mon, Jun 1, 2026");
    expect(item.typeLabel).toBe("Regular");
    expect(item.sportLabel).toBe("🏐 Volleyball");
    expect(item.href).toContain("s1");
  });

  it("prefers the session's own title and the tab's title prefix", () => {
    expect(toPastSessionItem(entry({ title: "Finals" }), config, Role.user).title).toBe("Finals");
    expect(
      toPastSessionItem(entry({ session_type: "competitive" }), config, Role.teamUser).title,
    ).toBe("League night: Mon, Jun 1, 2026");
  });

  it("does not link a session the user may no longer open", () => {
    const restricted = entry({ session_type: "competitive" });
    expect(toPastSessionItem(restricted, config, Role.user).href).toBeNull();
    expect(toPastSessionItem(restricted, config, Role.teamUser).href).not.toBeNull();
  });

  it("still lists a session whose sport settings cannot be read", () => {
    const item = toPastSessionItem(entry(), null, Role.user);
    expect(item).toMatchObject({
      title: "Mon, Jun 1, 2026",
      typeLabel: "regular",
      sportLabel: "volleyball",
      href: null,
    });
  });
});

describe("PastSessionList", () => {
  const items = [
    toPastSessionItem(entry(), config, Role.user),
    toPastSessionItem(
      { ...entry({ id: "s2", session_type: "competitive" }), signupStatus: "waitlisted" },
      config,
      Role.user,
    ),
  ];

  it("names the sport only when asked to", () => {
    const { rerender } = render(<PastSessionList items={items} />);
    expect(screen.queryByText("🏐 Volleyball")).toBeNull();
    rerender(<PastSessionList items={items} showSport />);
    expect(screen.getAllByText("🏐 Volleyball")).toHaveLength(2);
  });

  it("links only the sessions the user can open and shows how each signup stood", () => {
    render(<PastSessionList items={items} showSport />);
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "View Regular: Mon, Jun 1, 2026" })).toBeTruthy();
    expect(screen.getByText("Signed up")).toBeTruthy();
    expect(screen.getByText(/waitlist/i)).toBeTruthy();
  });
});
