// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import StatsView from "@/components/sports/statistics/stats-view";
import type { SessionRow, SignupRow, SignupRowStatus, StatsData } from "@/lib/get-statistics";

afterEach(cleanup);

const TODAY = "2026-06-29";

/** Eight weekly sessions ending today: recent = last 2, regular = 3+ signups. */
const sessions: SessionRow[] = Array.from({ length: 8 }, (_, i) => ({
  id: `s${i + 1}`,
  date: new Date(Date.UTC(2026, 5, 29 - (7 - i) * 7)).toISOString().slice(0, 10),
  timeStart: "19:00:00",
  sessionType: "open",
  playerCap: 20,
}));

function rows(userId: string, name: string, pattern: Record<number, SignupRowStatus>): SignupRow[] {
  return Object.entries(pattern).map(([index, status]) => ({
    sessionId: sessions[Number(index)]!.id,
    sessionDate: sessions[Number(index)]!.date,
    sessionType: "open",
    userId,
    userName: name,
    status,
  }));
}

const signupRows: SignupRow[] = [
  ...rows("regular", "Riley Regular", {
    0: "confirmed",
    2: "confirmed",
    4: "confirmed",
    7: "confirmed",
  }),
  ...rows("new", "Nico Newcomer", { 7: "confirmed" }),
  ...rows("gone", "Gabe Gone", { 0: "confirmed", 1: "confirmed", 6: "cancelled" }),
  ...rows("me", "Morgan Me", { 3: "confirmed", 7: "waitlisted" }),
];

function makeData(overrides: Partial<StatsData> = {}): StatsData {
  return {
    today: TODAY,
    sessions,
    signupRows,
    users: [],
    typeLabels: { open: "Open gym" },
    calendarUsage: [],
    ...overrides,
  };
}

/** The value shown in the metric tile with this label. */
function tile(label: string): string | null | undefined {
  return screen.getByText(label, { selector: "p" }).nextElementSibling?.textContent;
}

describe("StatsView, all players", () => {
  it("shows the four headline tiles and their rules", () => {
    render(<StatsView sport="basketball" data={makeData()} userId="me" />);
    expect(tile("Total players")).toBe("4");
    expect(tile("Active regulars")).toBe("1");
    expect(tile("Newcomers")).toBe("1");
    expect(tile("Stopped coming")).toBe("1");
    expect(screen.getByText("3+ signups overall")).toBeTruthy();
    expect(screen.getByText("None in the last 2 sessions")).toBeTruthy();
    expect(screen.getByText("May 11 – Jun 29, 2026 · 8 sessions")).toBeTruthy();
  });

  it("keeps the group rules and each player's group when the time range changes", () => {
    render(<StatsView sport="basketball" data={makeData()} userId="me" />);
    const rules = () =>
      ["Active regulars", "Newcomers", "Stopped coming"].map(
        (label) => screen.getByText(label, { selector: "p" }).parentElement?.textContent,
      );
    const before = rules();
    expect(screen.getByRole("button", { name: /^Gabe Gone: Stopped coming/ })).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: "4W" }));
    expect(screen.getByText("Jun 8 – Jun 29, 2026 · 4 sessions")).toBeTruthy();
    // Same rules, same counts for the players still in view, same badges.
    expect(rules()).toEqual(before);
    expect(screen.getByRole("button", { name: /^Riley Regular: Regular/ })).toBeTruthy();
    // Gabe's only response in these four weeks was dropping out. Judged on the
    // four weeks alone he would be "occasional"; he is still "stopped coming".
    expect(screen.getByRole("button", { name: /^Gabe Gone: Stopped coming/ })).toBeTruthy();
    expect(tile("Total players")).toBe("4");
  });

  it("lists players with a badge and narrows by group and search", () => {
    render(<StatsView sport="basketball" data={makeData()} userId="me" />);
    const directory = screen.getByRole("region", { name: "Player directory" });
    expect(within(directory).getAllByRole("listitem").length).toBeGreaterThanOrEqual(4);
    expect(within(directory).getByRole("button", { name: /^Riley Regular: Regular/ })).toBeTruthy();

    fireEvent.click(within(directory).getByRole("radio", { name: /Stopped coming/ }));
    expect(within(directory).queryByRole("button", { name: /^Riley Regular/ })).toBeNull();
    expect(
      within(directory).getByRole("button", { name: /^Gabe Gone: Stopped coming/ }),
    ).toBeTruthy();

    fireEvent.click(within(directory).getByRole("radio", { name: /All players/ }));
    fireEvent.change(within(directory).getByRole("searchbox", { name: "Search players" }), {
      target: { value: "nico" },
    });
    expect(
      within(directory).getByRole("button", { name: /^Nico Newcomer: Newcomer/ }),
    ).toBeTruthy();
    expect(within(directory).queryByRole("button", { name: /^Gabe Gone/ })).toBeNull();

    fireEvent.change(within(directory).getByRole("searchbox", { name: "Search players" }), {
      target: { value: "zzz" },
    });
    expect(within(directory).getByText("No players found")).toBeTruthy();
  });

  it("opens a player's session list, newest first", () => {
    render(<StatsView sport="basketball" data={makeData()} userId="me" />);
    fireEvent.click(screen.getByRole("button", { name: /^Gabe Gone/ }));
    const dialog = screen.getByRole("dialog");
    const items = within(dialog).getAllByRole("listitem");
    expect(items).toHaveLength(8);
    expect(items[0]!.textContent).toContain("Jun 29, 2026");
    expect(items[0]!.textContent).toContain("No response");
    expect(items[1]!.textContent).toContain("Dropped out");
    expect(items[7]!.textContent).toContain("Signed up");
  });

  it("pages the directory and returns to page one when the filter changes", () => {
    const many: SignupRow[] = Array.from({ length: 45 }, (_, i) =>
      rows(`p${i}`, `Player ${String(i).padStart(2, "0")}`, { 3: "confirmed" }),
    ).flat();
    render(<StatsView sport="basketball" data={makeData({ signupRows: many })} userId="me" />);
    const directory = screen.getByRole("region", { name: "Player directory" });
    expect(within(directory).getByText(/Showing 1–20 of 45 players/)).toBeTruthy();

    fireEvent.click(within(directory).getByRole("button", { name: /next/i }));
    expect(within(directory).getByText(/Showing 21–40 of 45 players/)).toBeTruthy();

    fireEvent.change(within(directory).getByRole("searchbox", { name: "Search players" }), {
      target: { value: "Player 0" },
    });
    expect(within(directory).getByText(/Showing 1–10 of 10 players/)).toBeTruthy();
  });

  /** 25 daily sessions ending today, so both session lists need three pages. */
  const daily: SessionRow[] = Array.from({ length: 25 }, (_, i) => ({
    id: `d${String(i).padStart(2, "0")}`,
    date: new Date(Date.UTC(2026, 5, 29 - (24 - i))).toISOString().slice(0, 10),
    timeStart: "19:00:00",
    sessionType: "open",
    playerCap: 20,
  }));
  const dailyRow = (userId: string, userName: string, index: number): SignupRow => ({
    sessionId: daily[index]!.id,
    sessionDate: daily[index]!.date,
    sessionType: "open",
    userId,
    userName,
    status: "confirmed",
  });
  /** Pat signed up for the oldest and the newest session, Quinn for the oldest. */
  const dailyRows: SignupRow[] = [
    dailyRow("p", "Pat Player", 0),
    dailyRow("p", "Pat Player", 24),
    dailyRow("q", "Quinn Player", 0),
  ];

  it("pages the sessions table and returns to page one when the range changes", () => {
    render(
      <StatsView
        sport="basketball"
        data={makeData({ sessions: daily, signupRows: dailyRows })}
        userId="me"
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Table" }));
    const table = screen.getByRole("table");
    const dates = () =>
      within(table)
        .getAllByRole("row")
        .slice(1)
        .map((row) => row.firstElementChild?.textContent);

    expect(dates()).toHaveLength(10);
    expect(dates()[0]).toBe("Jun 29, 2026");
    expect(screen.getByText(/Showing 1–10 of 25 sessions/)).toBeTruthy();

    const pages = screen.getByRole("navigation", { name: "Sessions table pages" });
    fireEvent.click(within(pages).getByRole("button", { name: "Go to page 3" }));
    expect(dates()).toHaveLength(5);
    expect(dates()[4]).toBe("Jun 5, 2026");
    expect(screen.getByText(/Showing 21–25 of 25 sessions/)).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: "8W" }));
    expect(screen.getByText(/Showing 1–10 of 25 sessions/)).toBeTruthy();
    expect(dates()[0]).toBe("Jun 29, 2026");
  });

  it("keeps both lists on their page when the same view is refreshed", () => {
    const crowd = Array.from({ length: 45 }, (_, i) =>
      dailyRow(`c${i}`, `Crowd ${String(i).padStart(2, "0")}`, 24),
    );
    // New arrays each time, as a refetch of the page's data returns them.
    const refreshed = () => (
      <StatsView
        sport="basketball"
        data={makeData({ sessions: [...daily], signupRows: [...crowd] })}
        userId="me"
      />
    );
    const mounted = render(refreshed());
    fireEvent.click(screen.getByRole("radio", { name: "Table" }));
    const pages = screen.getByRole("navigation", { name: "Sessions table pages" });
    fireEvent.click(within(pages).getByRole("button", { name: "Go to page 3" }));
    const directory = screen.getByRole("region", { name: "Player directory" });
    fireEvent.click(within(directory).getByRole("button", { name: /next/i }));

    mounted.rerender(refreshed());
    expect(screen.getByText(/Showing 21–25 of 25 sessions/)).toBeTruthy();
    expect(within(directory).getByText(/Showing 21–40 of 45 players/)).toBeTruthy();
  });

  it("pages a player's session list and starts each player on the newest", () => {
    render(
      <StatsView
        sport="basketball"
        data={makeData({ sessions: daily, signupRows: dailyRows })}
        userId="me"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Pat Player/ }));
    let dialog = screen.getByRole("dialog");
    const items = () => within(dialog).getAllByRole("listitem");
    const sessionRows = () => items().filter((item) => /\d{4}/.test(item.textContent ?? ""));

    expect(sessionRows()).toHaveLength(10);
    expect(sessionRows()[0]!.textContent).toContain("Jun 29, 2026");
    expect(sessionRows()[0]!.textContent).toContain("Signed up");
    expect(sessionRows()[1]!.textContent).toContain("No response");
    expect(within(dialog).getByText(/Showing 1–10 of 25 sessions/)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole("button", { name: "Go to page 3" }));
    expect(sessionRows()).toHaveLength(5);
    expect(sessionRows()[4]!.textContent).toContain("Jun 5, 2026");
    expect(sessionRows()[4]!.textContent).toContain("Signed up");

    fireEvent.keyDown(dialog, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: /^Quinn Player/ }));
    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/Showing 1–10 of 25 sessions/)).toBeTruthy();
  });

  it("explains an empty period instead of drawing an empty chart", () => {
    render(<StatsView sport="basketball" data={makeData({ sessions: [] })} userId="me" />);
    expect(screen.getByText("No sessions in this period", { selector: "p" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Player directory" })).toBeNull();
  });
});

describe("StatsView, session type filter", () => {
  const typed = sessions.map((s, i) => ({
    ...s,
    sessionType: ["practice", "game", "social", "practice"][i % 4]!,
  }));
  const data = makeData({
    sessions: typed,
    signupRows: [],
    typeLabels: { practice: "Practices", game: "Games", social: "Socials" },
  });
  const openMenu = () => {
    const trigger = screen.getByRole("button", { name: /^Session types:/ });
    fireEvent.keyDown(trigger, { key: "Enter" });
    return trigger;
  };
  const option = (name: string) => screen.getByRole("menuitemcheckbox", { name });

  it("starts on all types and combines the types that are ticked", () => {
    render(<StatsView sport="softball" data={data} userId="me" />);
    expect(screen.getByText(/· 8 sessions$/)).toBeTruthy();

    const trigger = openMenu();
    expect(option("All types").getAttribute("aria-checked")).toBe("true");

    fireEvent.click(option("Games"));
    expect(trigger.textContent).toBe("Games");
    expect(option("All types").getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText(/· 2 sessions$/)).toBeTruthy();

    // The menu stays open, so a second type can be added straight away.
    fireEvent.click(option("Practices"));
    expect(trigger.textContent).toBe("Games, Practices");
    expect(option("Games").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText(/· 6 sessions$/)).toBeTruthy();

    fireEvent.click(option("Socials"));
    expect(trigger.textContent).toBe("3 types");
    expect(screen.getByText(/· 8 sessions$/)).toBeTruthy();
  });

  it("returns to all types from the menu or by clearing the last type", () => {
    render(<StatsView sport="softball" data={data} userId="me" />);
    const trigger = openMenu();
    fireEvent.click(option("Games"));
    fireEvent.click(option("Games"));
    expect(trigger.textContent).toBe("All types");
    expect(option("All types").getAttribute("aria-checked")).toBe("true");

    fireEvent.click(option("Socials"));
    fireEvent.click(option("All types"));
    expect(trigger.textContent).toBe("All types");
    expect(screen.getByText(/· 8 sessions$/)).toBeTruthy();
  });

  it("is hidden for a sport with a single session type", () => {
    render(<StatsView sport="basketball" data={makeData()} userId="me" />);
    expect(screen.queryByRole("button", { name: /^Session types:/ })).toBeNull();
  });
});

describe("StatsView, personal", () => {
  it("shows only the signed-in player's numbers", () => {
    render(<StatsView sport="basketball" data={makeData()} defaultMode="personal" userId="me" />);
    expect(screen.getByRole("heading", { name: "My Stats" })).toBeTruthy();
    expect(tile("Signed up")).toBe("1");
    expect(tile("Sessions held")).toBe("8");
    expect(tile("Sign-up rate")).toBe("13%");
    expect(screen.queryByRole("region", { name: "Player directory" })).toBeNull();
    expect(screen.queryByText("Riley Regular")).toBeNull();
    expect(screen.getByRole("link", { name: "View your past sessions" }).getAttribute("href")).toBe(
      "/basketball/past",
    );
  });

  it("handles a player with no responses", () => {
    render(
      <StatsView sport="basketball" data={makeData()} defaultMode="personal" userId="nobody" />,
    );
    expect(tile("Signed up")).toBe("0");
    expect(screen.getByText("0 signed up · 8 sessions")).toBeTruthy();
  });

  it("lets an admin switch to all players", () => {
    render(
      <StatsView
        sport="basketball"
        data={makeData()}
        defaultMode="personal"
        userId="me"
        canToggleMode
      />,
    );
    fireEvent.click(screen.getByRole("switch", { name: "All players" }));
    expect(screen.getByRole("heading", { name: "Statistics" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Player directory" })).toBeTruthy();
  });
});
