import { describe, it, expect } from "vitest";
import {
  classificationWindows,
  classifyPlayers,
  computePlayers,
  computeSessionAverages,
  computeSessionTotals,
  countByCategory,
  emptyPlayerSummary,
  filterAndSortPlayers,
  firstActiveDates,
  formatSessionSpan,
  formatShortDate,
  isActiveState,
  participationState,
  sessionsInRange,
  type PlayerSummary,
} from "@/components/sports/statistics/compute";
import type { SignupRow, SessionRow, SignupRowStatus } from "@/lib/get-statistics";

// ── Fixtures ─────────────────────────────────────────────────────

function makeSession(overrides: Partial<SessionRow> = {}): SessionRow {
  return {
    id: "s1",
    date: "2026-06-01",
    timeStart: "19:00:00",
    sessionType: "open",
    playerCap: 20,
    ...overrides,
  };
}

/** `count` weekly sessions ending on 2026-06-29, ids s1..sN oldest first. */
function weeklySessions(count: number, type = "open"): SessionRow[] {
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(Date.UTC(2026, 5, 29 - (count - 1 - i) * 7)).toISOString().slice(0, 10);
    return makeSession({ id: `s${i + 1}`, date, sessionType: type });
  });
}

/** One signup row per entry in `pattern`: index → status, missing = no response. */
function rowsFor(
  userId: string,
  sessions: SessionRow[],
  pattern: Record<number, SignupRowStatus>,
): SignupRow[] {
  return Object.entries(pattern).map(([index, status]) => {
    const session = sessions[Number(index)]!;
    return {
      sessionId: session.id,
      sessionDate: session.date,
      sessionType: session.sessionType,
      userId,
      userName: userId,
      status,
    };
  });
}

function confirmedAt(indexes: number[]): Record<number, SignupRowStatus> {
  return Object.fromEntries(indexes.map((i) => [i, "confirmed" as const]));
}

/**
 * Players for the sessions in view. Their groups are decided from `reference`
 * (every session, by default the same list as the view).
 */
function playersFor(sessions: SessionRow[], rows: SignupRow[], reference: SessionRow[] = sessions) {
  const categories = classifyPlayers(reference, rows, firstActiveDates(rows));
  return new Map(computePlayers(sessions, rows, categories).map((p) => [p.userId, p]));
}

// ── participationState ───────────────────────────────────────────

describe("participationState", () => {
  it("maps each stored status to a state", () => {
    expect(participationState("confirmed")).toBe("signedUp");
    expect(participationState("waitlisted")).toBe("waitlisted");
    expect(participationState("cancelled")).toBe("droppedOut");
    expect(participationState("declined")).toBe("droppedOut");
    expect(participationState(undefined)).toBe("none");
  });

  it("treats signed up and waitlisted as still coming", () => {
    expect(isActiveState("signedUp")).toBe(true);
    expect(isActiveState("waitlisted")).toBe(true);
    expect(isActiveState("droppedOut")).toBe(false);
    expect(isActiveState("none")).toBe(false);
  });
});

// ── sessionsInRange ──────────────────────────────────────────────

describe("sessionsInRange", () => {
  const sessions = [
    makeSession({ id: "old", date: "2026-01-05" }),
    makeSession({ id: "edge", date: "2026-06-01" }),
    makeSession({ id: "late", date: "2026-06-22", timeStart: "20:00:00" }),
    makeSession({ id: "early", date: "2026-06-22", timeStart: "09:00:00", sessionType: "game" }),
    makeSession({ id: "future", date: "2026-07-06" }),
  ];
  const today = "2026-06-29";

  it("returns everything up to today, oldest first, for all time", () => {
    const result = sessionsInRange(sessions, { weeks: 0, types: [], today });
    expect(result.map((s) => s.id)).toEqual(["old", "edge", "early", "late"]);
  });

  it("keeps only sessions inside the window", () => {
    // 4 weeks back from Jun 29 is Jun 1, which is just outside the window.
    const result = sessionsInRange(sessions, { weeks: 4, types: [], today });
    expect(result.map((s) => s.id)).toEqual(["early", "late"]);
  });

  it("filters by session type", () => {
    const result = sessionsInRange(sessions, { weeks: 0, types: ["game"], today });
    expect(result.map((s) => s.id)).toEqual(["early"]);
  });

  it("combines several session types", () => {
    const mixed = [
      makeSession({ id: "p", date: "2026-06-01", sessionType: "practice" }),
      makeSession({ id: "g", date: "2026-06-08", sessionType: "game" }),
      makeSession({ id: "s", date: "2026-06-15", sessionType: "social" }),
    ];
    const result = sessionsInRange(mixed, { weeks: 0, types: ["practice", "game"], today });
    expect(result.map((s) => s.id)).toEqual(["p", "g"]);
  });

  it("includes a session held today", () => {
    const result = sessionsInRange(sessions, { weeks: 4, types: [], today: "2026-06-22" });
    expect(result.map((s) => s.id)).toEqual(["edge", "early", "late"]);
  });
});

// ── Date labels ──────────────────────────────────────────────────

describe("date labels", () => {
  it("formats a short date without shifting the day", () => {
    expect(formatShortDate("2026-03-01")).toBe("Mar 1");
    expect(formatShortDate("2026-12-31", true)).toBe("Dec 31, 2026");
  });

  it("describes the span of the sessions in view", () => {
    expect(formatSessionSpan([])).toBeNull();
    expect(formatSessionSpan([makeSession({ date: "2026-06-01" })])).toBe("Jun 1, 2026");
    expect(
      formatSessionSpan([makeSession({ date: "2026-03-03" }), makeSession({ date: "2026-06-09" })]),
    ).toBe("Mar 3 – Jun 9, 2026");
    expect(
      formatSessionSpan([makeSession({ date: "2025-11-03" }), makeSession({ date: "2026-02-09" })]),
    ).toBe("Nov 3, 2025 – Feb 9, 2026");
  });
});

// ── computeSessionTotals ─────────────────────────────────────────

describe("computeSessionTotals", () => {
  const sessions = weeklySessions(2);

  it("counts each kind of response per session", () => {
    const rows = [
      ...rowsFor("a", sessions, { 0: "confirmed", 1: "cancelled" }),
      ...rowsFor("b", sessions, { 0: "confirmed", 1: "declined" }),
      ...rowsFor("c", sessions, { 0: "waitlisted" }),
    ];
    const totals = computeSessionTotals(sessions, rows);
    expect(totals[0]).toMatchObject({ id: "s1", signedUp: 2, waitlisted: 1, droppedOut: 0 });
    expect(totals[1]).toMatchObject({ id: "s2", signedUp: 0, waitlisted: 0, droppedOut: 2 });
  });

  it("keeps sessions nobody responded to, and ignores rows for other sessions", () => {
    const outside = rowsFor("a", [makeSession({ id: "elsewhere" })], { 0: "confirmed" });
    const totals = computeSessionTotals(sessions, outside);
    expect(totals).toHaveLength(2);
    expect(totals.every((t) => t.signedUp === 0)).toBe(true);
  });

  it("averages signups and fill rate over capped sessions only", () => {
    const mixed = [
      makeSession({ id: "s1", playerCap: 10 }),
      makeSession({ id: "s2", playerCap: null }),
    ];
    const rows = [
      ...rowsFor("a", mixed, { 0: "confirmed", 1: "confirmed" }),
      ...rowsFor("b", mixed, { 0: "confirmed" }),
      ...rowsFor("c", mixed, { 0: "confirmed" }),
      ...rowsFor("d", mixed, { 0: "confirmed" }),
      ...rowsFor("e", mixed, { 0: "confirmed" }),
    ];
    const averages = computeSessionAverages(computeSessionTotals(mixed, rows));
    expect(averages.avgSignedUp).toBe(3);
    expect(averages.avgFillRate).toBe(0.5);
  });

  it("has no averages without sessions, and no fill rate without caps", () => {
    expect(computeSessionAverages([])).toEqual({ avgSignedUp: null, avgFillRate: null });
    const uncapped = [makeSession({ playerCap: null })];
    expect(computeSessionAverages(computeSessionTotals(uncapped, [])).avgFillRate).toBeNull();
  });
});

// ── classificationWindows ────────────────────────────────────────

describe("classificationWindows", () => {
  it("matches the original 14-session design", () => {
    expect(classificationWindows(14)).toEqual({ recent: 3, regularMin: 5 });
  });

  it("scales down to short ranges without going below two sessions", () => {
    expect(classificationWindows(4)).toEqual({ recent: 2, regularMin: 2 });
    expect(classificationWindows(8)).toEqual({ recent: 2, regularMin: 3 });
  });

  it("never looks at more sessions than exist", () => {
    expect(classificationWindows(1).recent).toBe(1);
    expect(classificationWindows(0).recent).toBe(0);
  });

  it("caps the recent window for long ranges", () => {
    expect(classificationWindows(100)).toEqual({ recent: 6, regularMin: 35 });
  });
});

// ── computePlayers ───────────────────────────────────────────────

describe("computePlayers", () => {
  const sessions = weeklySessions(14); // recent = last 3 (indexes 11-13), regular = 5+

  it("builds one state per session in order", () => {
    const rows = rowsFor("a", sessions, { 0: "confirmed", 1: "cancelled", 13: "waitlisted" });
    const player = playersFor(sessions, rows).get("a")!;
    expect(player.states).toHaveLength(14);
    expect(player.states[0]).toBe("signedUp");
    expect(player.states[1]).toBe("droppedOut");
    expect(player.states[2]).toBe("none");
    expect(player.states[13]).toBe("waitlisted");
    expect(player).toMatchObject({ signedUp: 1, droppedOut: 1, waitlisted: 1 });
  });

  it("classifies a regular: enough signups and still coming", () => {
    const rows = rowsFor("a", sessions, confirmedAt([0, 2, 4, 6, 12]));
    expect(playersFor(sessions, rows).get("a")!.category).toBe("regular");
  });

  it("classifies a newcomer: first ever signup is in the recent sessions", () => {
    const rows = rowsFor("a", sessions, confirmedAt([12, 13]));
    expect(playersFor(sessions, rows).get("a")!.category).toBe("newcomer");
  });

  it("classifies someone who stopped: active earlier, nothing recently", () => {
    const rows = rowsFor("a", sessions, confirmedAt([0, 1, 2, 3, 4, 5, 6]));
    expect(playersFor(sessions, rows).get("a")!.category).toBe("stopped");
  });

  it("counts dropping out of every recent session as having stopped", () => {
    const rows = rowsFor("a", sessions, {
      ...confirmedAt([0, 1, 2, 3, 4]),
      11: "cancelled",
      12: "declined",
      13: "cancelled",
    });
    expect(playersFor(sessions, rows).get("a")!.category).toBe("stopped");
  });

  it("classifies everyone else as occasional", () => {
    const rows = rowsFor("a", sessions, confirmedAt([3, 12]));
    expect(playersFor(sessions, rows).get("a")!.category).toBe("occasional");
  });

  it("lists someone who only ever declined as occasional with no signups", () => {
    const rows = rowsFor("a", sessions, { 5: "declined", 13: "declined" });
    const player = playersFor(sessions, rows).get("a")!;
    expect(player.category).toBe("occasional");
    expect(player.signedUp).toBe(0);
  });

  it("keeps each player's group the same in every time range", () => {
    const rows = [
      ...rowsFor("regular", sessions, confirmedAt([0, 2, 4, 6, 12])),
      ...rowsFor("new", sessions, confirmedAt([12, 13])),
      // Stopped: signed up early, then dropped out of a recent session.
      ...rowsFor("gone", sessions, { ...confirmedAt([0, 1, 2]), 12: "cancelled" }),
      ...rowsFor("sometimes", sessions, confirmedAt([3, 13])),
    ];
    const groups = (view: SessionRow[]) =>
      Object.fromEntries(
        [...playersFor(view, rows, sessions)].map(([id, player]) => [id, player.category]),
      );
    const everything = groups(sessions);
    expect(everything).toEqual({
      regular: "regular",
      new: "newcomer",
      gone: "stopped",
      sometimes: "occasional",
    });
    // Everyone responded in the last four sessions, so all four are still listed.
    expect(groups(sessions.slice(-4))).toEqual(everything);
    expect(groups(sessions.slice(-8))).toEqual(everything);
  });

  it("counts signups and states for the sessions in view only", () => {
    const rows = rowsFor("a", sessions, confirmedAt([0, 2, 4, 6, 12]));
    const player = playersFor(sessions.slice(-4), rows, sessions).get("a")!;
    expect(player.states).toEqual(["none", "none", "signedUp", "none"]);
    expect(player.signedUp).toBe(1);
    // One signup in view, but a regular over every session.
    expect(player.category).toBe("regular");
  });

  it("does not call a long-time player a newcomer when one session type is in view", () => {
    const mixed = sessions.map((s, i) => ({ ...s, sessionType: i < 12 ? "practice" : "game" }));
    const rows = rowsFor("a", mixed, confirmedAt([0, 1, 12, 13]));
    const games = mixed.slice(12);
    // Their first signup for the sport was a practice, long before these games.
    expect(playersFor(games, rows).get("a")!.category).toBe("regular");
  });

  it("leaves out players with no response in view", () => {
    const rows = rowsFor("a", sessions, confirmedAt([0]));
    expect(playersFor(sessions.slice(-4), rows).has("a")).toBe(false);
  });

  it("applies the same rules to a sport with several session types", () => {
    // Games and practices alternate; filtering to games halves the sessions in
    // view, and the thresholds follow.
    const mixed = weeklySessions(14).map((s, i) => ({
      ...s,
      sessionType: i % 2 === 0 ? "practice" : "game",
    }));
    const rows = [
      ...rowsFor("gamer", mixed, confirmedAt([1, 3, 5, 7, 9, 11, 13])),
      ...rowsFor("lapsed", mixed, confirmedAt([1, 3])),
    ];
    const games = sessionsInRange(mixed, { weeks: 0, types: ["game"], today: "2026-06-29" });
    expect(games).toHaveLength(7);
    const players = playersFor(games, rows);
    expect(players.get("gamer")!.category).toBe("regular");
    expect(players.get("gamer")!.states.every((s) => s === "signedUp")).toBe(true);
    expect(players.get("lapsed")!.category).toBe("stopped");
  });

  it("counts players per group", () => {
    const rows = [
      ...rowsFor("regular", sessions, confirmedAt([0, 2, 4, 6, 12])),
      ...rowsFor("new", sessions, confirmedAt([13])),
      ...rowsFor("gone", sessions, confirmedAt([0, 1])),
      ...rowsFor("sometimes", sessions, confirmedAt([5, 13])),
    ];
    const players = [...playersFor(sessions, rows).values()];
    expect(countByCategory(players)).toEqual({
      regular: 1,
      newcomer: 1,
      stopped: 1,
      occasional: 1,
    });
  });

  it("builds an empty summary for a player with no responses", () => {
    const empty = emptyPlayerSummary("me", 3);
    expect(empty.states).toEqual(["none", "none", "none"]);
    expect(empty).toMatchObject({ signedUp: 0, waitlisted: 0, droppedOut: 0 });
    expect(empty.category).toBe("occasional");
    expect(emptyPlayerSummary("me", 3, "stopped").category).toBe("stopped");
  });
});

// ── filterAndSortPlayers ─────────────────────────────────────────

describe("filterAndSortPlayers", () => {
  const player = (name: string, signedUp: number, category: PlayerSummary["category"]) => ({
    ...emptyPlayerSummary(name.toLowerCase(), 0),
    name,
    signedUp,
    category,
  });
  const players = [
    player("Cara", 2, "occasional"),
    player("Abe", 9, "regular"),
    player("Bea", 9, "regular"),
    player("Dan", 0, "stopped"),
  ];
  const names = (list: PlayerSummary[]) => list.map((p) => p.name);

  it("sorts by signups with names breaking ties", () => {
    expect(
      names(filterAndSortPlayers(players, { category: "all", query: "", sort: "signups-desc" })),
    ).toEqual(["Abe", "Bea", "Cara", "Dan"]);
    expect(
      names(filterAndSortPlayers(players, { category: "all", query: "", sort: "signups-asc" })),
    ).toEqual(["Dan", "Cara", "Abe", "Bea"]);
  });

  it("sorts by name in both directions", () => {
    expect(
      names(filterAndSortPlayers(players, { category: "all", query: "", sort: "name-asc" })),
    ).toEqual(["Abe", "Bea", "Cara", "Dan"]);
    expect(
      names(filterAndSortPlayers(players, { category: "all", query: "", sort: "name-desc" })),
    ).toEqual(["Dan", "Cara", "Bea", "Abe"]);
  });

  it("filters by group and by a case-insensitive search", () => {
    expect(
      names(filterAndSortPlayers(players, { category: "regular", query: "", sort: "name-asc" })),
    ).toEqual(["Abe", "Bea"]);
    expect(
      names(filterAndSortPlayers(players, { category: "all", query: " bE ", sort: "name-asc" })),
    ).toEqual(["Abe", "Bea"]);
  });

  it("does not reorder the list it was given", () => {
    filterAndSortPlayers(players, { category: "all", query: "", sort: "name-asc" });
    expect(names(players)).toEqual(["Cara", "Abe", "Bea", "Dan"]);
  });
});
