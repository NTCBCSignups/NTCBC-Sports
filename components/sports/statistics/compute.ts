import type {
  SignupRow,
  SessionRow,
  CalendarUsageRow,
  SignupRowStatus,
} from "@/lib/get-statistics";

// ── Participation states ─────────────────────────────────────────

/**
 * What a player did for one session, as far as the app knows.
 *
 * Today this comes from the signup status alone, so the positive state is
 * "signed up", not "attended". When check-in exists, add its states here
 * (for example "attended" and "noShow"), map them in `participationState`,
 * give each a colour token in globals.css and a row in `STATE_META`
 * (components/session-dots.tsx). Everything else reads from this type.
 */
export type ParticipationState = "signedUp" | "waitlisted" | "droppedOut" | "none";

/** Display order, also the stacking order of the per-session chart. */
export const RESPONSE_STATES = ["signedUp", "waitlisted", "droppedOut"] as const;
export type ResponseState = (typeof RESPONSE_STATES)[number];

export const STATE_LABELS: Record<ParticipationState, string> = {
  signedUp: "Signed up",
  waitlisted: "Waitlisted",
  droppedOut: "Dropped out",
  none: "No response",
};

/** The single place a stored signup status becomes a participation state. */
export function participationState(status: SignupRowStatus | undefined): ParticipationState {
  switch (status) {
    case "confirmed":
      return "signedUp";
    case "waitlisted":
      return "waitlisted";
    case "cancelled":
    case "declined":
      return "droppedOut";
    default:
      return "none";
  }
}

/** Still intending to take part: what "coming" means until check-in exists. */
export function isActiveState(state: ParticipationState): boolean {
  return state === "signedUp" || state === "waitlisted";
}

// ── Time range ───────────────────────────────────────────────────

export const TIME_RANGES = [
  { label: "4W", weeks: 4 },
  { label: "8W", weeks: 8 },
  { label: "12W", weeks: 12 },
  { label: "6M", weeks: 26 },
  { label: "All", weeks: 0 },
] as const;

export type TimeRangeWeeks = (typeof TIME_RANGES)[number]["weeks"];

/** YYYY-MM-DD shifted by whole days, in plain calendar arithmetic. */
function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const shifted = new Date(Date.UTC(year!, month! - 1, day! + days));
  return shifted.toISOString().slice(0, 10);
}

export interface SessionFilter {
  /** 0 means all time. */
  weeks: TimeRangeWeeks;
  /** Session type values to include. Empty means every type. */
  types: readonly string[];
  /** Today in the sport timezone (YYYY-MM-DD). */
  today: string;
}

/**
 * The sessions a dashboard view covers, oldest first. Every number on the page
 * is computed from this one list so the tiles, chart and directory agree.
 */
export function sessionsInRange(sessions: SessionRow[], filter: SessionFilter): SessionRow[] {
  const cutoff = filter.weeks > 0 ? shiftDate(filter.today, -filter.weeks * 7) : null;
  return sessions
    .filter(
      (s) =>
        s.date <= filter.today &&
        (cutoff === null || s.date > cutoff) &&
        (filter.types.length === 0 || filter.types.includes(s.sessionType)),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.timeStart ?? "").localeCompare(b.timeStart ?? "") ||
        a.id.localeCompare(b.id),
    );
}

/** "Mar 3" style label for a YYYY-MM-DD date. */
export function formatShortDate(date: string, includeYear = false): string {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return date;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
    ...(includeYear ? { year: "numeric" as const } : {}),
  });
}

/** "Mar 3 – Jun 9, 2026" for the sessions in view, or null when there are none. */
export function formatSessionSpan(sessions: SessionRow[]): string | null {
  const first = sessions[0];
  const last = sessions[sessions.length - 1];
  if (!first || !last) return null;
  if (first.date === last.date) return formatShortDate(first.date, true);
  const sameYear = first.date.slice(0, 4) === last.date.slice(0, 4);
  return `${formatShortDate(first.date, !sameYear)} – ${formatShortDate(last.date, true)}`;
}

// ── Per-session totals (the chart) ───────────────────────────────

export interface SessionTotals extends Record<ResponseState, number> {
  id: string;
  date: string;
  sessionType: string;
  playerCap: number | null;
}

/** Response counts for each session, in the order given. */
export function computeSessionTotals(sessions: SessionRow[], rows: SignupRow[]): SessionTotals[] {
  const totals = new Map<string, SessionTotals>(
    sessions.map((s) => [
      s.id,
      {
        id: s.id,
        date: s.date,
        sessionType: s.sessionType,
        playerCap: s.playerCap,
        signedUp: 0,
        waitlisted: 0,
        droppedOut: 0,
      },
    ]),
  );
  for (const row of rows) {
    const entry = totals.get(row.sessionId);
    const state = participationState(row.status);
    if (entry && state !== "none") entry[state]++;
  }
  return sessions.map((s) => totals.get(s.id)!);
}

export interface SessionAverages {
  /** Mean confirmed signups per session, or null with no sessions. */
  avgSignedUp: number | null;
  /** Mean share of the cap filled, over capped sessions only. */
  avgFillRate: number | null;
}

export function computeSessionAverages(totals: SessionTotals[]): SessionAverages {
  if (totals.length === 0) return { avgSignedUp: null, avgFillRate: null };
  const avgSignedUp = totals.reduce((sum, t) => sum + t.signedUp, 0) / totals.length;
  const capped = totals.filter((t) => t.playerCap != null && t.playerCap > 0);
  const avgFillRate =
    capped.length > 0
      ? capped.reduce((sum, t) => sum + t.signedUp / t.playerCap!, 0) / capped.length
      : null;
  return { avgSignedUp, avgFillRate };
}

// ── Player classification (tiles + directory) ────────────────────

export const PLAYER_CATEGORIES = ["regular", "newcomer", "stopped", "occasional"] as const;
export type PlayerCategory = (typeof PLAYER_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<PlayerCategory, { badge: string; group: string }> = {
  regular: { badge: "Regular", group: "Active regulars" },
  newcomer: { badge: "Newcomer", group: "Newcomers" },
  stopped: { badge: "Stopped coming", group: "Stopped coming" },
  occasional: { badge: "Occasional", group: "Occasional" },
};

export interface ClassificationWindows {
  /** How many of the latest sessions count as "recent". */
  recent: number;
  /** Confirmed signups needed to be a regular. */
  regularMin: number;
}

/**
 * Scales the thresholds to however many sessions the groups are decided from,
 * so the same rules work for a weekly sport and one with several sessions a
 * week. At 14 sessions this gives the original design's numbers: the last 3
 * sessions are "recent" and 5 signups make a regular.
 */
export function classificationWindows(sessionCount: number): ClassificationWindows {
  const recent = Math.min(sessionCount, Math.max(2, Math.min(6, Math.round(sessionCount * 0.2))));
  const regularMin = Math.max(2, Math.ceil(sessionCount * 0.35));
  return { recent, regularMin };
}

export interface PlayerSummary {
  userId: string;
  name: string;
  category: PlayerCategory;
  signedUp: number;
  waitlisted: number;
  droppedOut: number;
  /** One state per session in view, oldest first. */
  states: ParticipationState[];
}

/** Each player's first session (by date) with an active signup, across all rows given. */
export function firstActiveDates(rows: SignupRow[]): Map<string, string> {
  const first = new Map<string, string>();
  for (const row of rows) {
    if (!isActiveState(participationState(row.status))) continue;
    const existing = first.get(row.userId);
    if (!existing || row.sessionDate < existing) first.set(row.userId, row.sessionDate);
  }
  return first;
}

function classify(
  states: ParticipationState[],
  signedUp: number,
  firstEverActive: string | undefined,
  recentStartDate: string | undefined,
  windows: ClassificationWindows,
): PlayerCategory {
  const split = states.length - windows.recent;
  const recentActive = states.slice(split).some(isActiveState);
  const olderActive = states.slice(0, split).some(isActiveState);

  // Newcomer: their first ever signup for the sport falls in the recent sessions.
  if (recentActive && firstEverActive && recentStartDate && firstEverActive >= recentStartDate) {
    return "newcomer";
  }
  // Stopped coming: was signing up earlier in the range, nothing recently.
  if (!recentActive && olderActive) return "stopped";
  if (signedUp >= windows.regularMin) return "regular";
  return "occasional";
}

/** What each player did at each of `sessions` (oldest first), for players with any response there. */
function statesByPlayer(sessions: SessionRow[], rows: SignupRow[]) {
  const sessionIndex = new Map(sessions.map((s, i) => [s.id, i]));
  const byUser = new Map<string, { name: string; states: ParticipationState[] }>();
  for (const row of rows) {
    const index = sessionIndex.get(row.sessionId);
    if (index === undefined) continue;
    let player = byUser.get(row.userId);
    if (!player) {
      player = { name: row.userName, states: sessions.map(() => "none") };
      byUser.set(row.userId, player);
    }
    player.states[index] = participationState(row.status);
  }
  return byUser;
}

const countState = (states: ParticipationState[], state: ParticipationState) =>
  states.filter((s) => s === state).length;

/**
 * Each player's group. Decided once, from `reference`, and not from the time
 * range on screen: a regular is a regular whether the dashboard shows four
 * weeks or everything.
 *
 * @param reference - Every session the groups are decided from, oldest first:
 *   all sessions of the types in view, whatever the time range.
 * @param rows - Signup rows; rows for other sessions are ignored.
 * @param firstActive - From `firstActiveDates` over the sport's whole history,
 *   so filtering by type does not turn a long-time player into a newcomer.
 */
export function classifyPlayers(
  reference: SessionRow[],
  rows: SignupRow[],
  firstActive: Map<string, string>,
): Map<string, PlayerCategory> {
  const windows = classificationWindows(reference.length);
  const recentStartDate = reference[reference.length - windows.recent]?.date;
  const categories = new Map<string, PlayerCategory>();
  for (const [userId, { states }] of statesByPlayer(reference, rows)) {
    categories.set(
      userId,
      classify(
        states,
        countState(states, "signedUp"),
        firstActive.get(userId),
        recentStartDate,
        windows,
      ),
    );
  }
  return categories;
}

/**
 * One summary per player who responded to any session in view. The counts and
 * states cover the sessions in view; the group comes from `categories`.
 *
 * @param sessions - Sessions in view, oldest first (from `sessionsInRange`).
 * @param rows - Signup rows; rows for sessions outside the view are ignored.
 * @param categories - From `classifyPlayers`.
 */
export function computePlayers(
  sessions: SessionRow[],
  rows: SignupRow[],
  categories: Map<string, PlayerCategory>,
): PlayerSummary[] {
  return [...statesByPlayer(sessions, rows)].map(([userId, { name, states }]) => ({
    userId,
    name,
    category: categories.get(userId) ?? "occasional",
    signedUp: countState(states, "signedUp"),
    waitlisted: countState(states, "waitlisted"),
    droppedOut: countState(states, "droppedOut"),
    states,
  }));
}

/** A player with no responses in view, for the personal dashboard. */
export function emptyPlayerSummary(
  userId: string,
  sessionCount: number,
  category: PlayerCategory = "occasional",
): PlayerSummary {
  return {
    userId,
    name: "",
    category,
    signedUp: 0,
    waitlisted: 0,
    droppedOut: 0,
    states: Array.from({ length: sessionCount }, () => "none" as const),
  };
}

export function countByCategory(players: PlayerSummary[]): Record<PlayerCategory, number> {
  const counts: Record<PlayerCategory, number> = {
    regular: 0,
    newcomer: 0,
    stopped: 0,
    occasional: 0,
  };
  for (const p of players) counts[p.category]++;
  return counts;
}

// ── Directory filtering & sorting ────────────────────────────────

export const PLAYER_SORTS = [
  { value: "signups-desc", label: "Signups (high → low)" },
  { value: "signups-asc", label: "Signups (low → high)" },
  { value: "name-asc", label: "Name (A–Z)" },
  { value: "name-desc", label: "Name (Z–A)" },
] as const;
export type PlayerSort = (typeof PLAYER_SORTS)[number]["value"];

export function filterAndSortPlayers(
  players: PlayerSummary[],
  options: { category: PlayerCategory | "all"; query: string; sort: PlayerSort },
): PlayerSummary[] {
  const query = options.query.trim().toLowerCase();
  return players
    .filter(
      (p) =>
        (options.category === "all" || p.category === options.category) &&
        (query === "" || p.name.toLowerCase().includes(query)),
    )
    .sort((a, b) => {
      const byName = a.name.localeCompare(b.name) || a.userId.localeCompare(b.userId);
      switch (options.sort) {
        case "signups-desc":
          return b.signedUp - a.signedUp || byName;
        case "signups-asc":
          return a.signedUp - b.signedUp || byName;
        case "name-desc":
          return -byName;
        default:
          return byName;
      }
    });
}

// ── Calendar usage stats ─────────────────────────────────────────

export interface CalendarUserEntry {
  mode: "subscribe" | "download";
  createdAt: string;
  lastUsedAt: string;
}

interface CalendarUserRow {
  /** Identifies the row: two people can share a display name. */
  userId: string;
  userName: string;
  /** All modes this user has used (1 or 2 entries). Sorted subscribe-first. */
  entries: CalendarUserEntry[];
  /** Most recent activity across all modes — used for sorting. */
  latestActivity: string;
}

export interface CalendarStats {
  totalSubscribers: number;
  activeSubscribers: number;
  totalDownloaders: number;
  /** Count of unique users who have used either subscribe or download. */
  uniqueUsers: number;
  /** Grouped by user — each user appears once with all their mode entries. */
  users: CalendarUserRow[];
}

/**
 * Computes calendar usage statistics from raw tracking rows.
 * A user may have both a subscribe and download row (independent entries).
 * "Active" subscribers are those whose subscription was polled in the last 7 days.
 */
export function computeCalendarStats(rows: CalendarUsageRow[]): CalendarStats {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const cutoff = sevenDaysAgo.toISOString();

  let totalSubscribers = 0;
  let activeSubscribers = 0;
  let totalDownloaders = 0;

  // Group by userId
  const userMap = new Map<string, CalendarUserRow>();

  for (const row of rows) {
    if (row.mode === "subscribe") {
      totalSubscribers++;
      if (row.lastUsedAt >= cutoff) activeSubscribers++;
    } else {
      totalDownloaders++;
    }

    const existing = userMap.get(row.userId);
    const entry: CalendarUserEntry = {
      mode: row.mode,
      createdAt: row.createdAt,
      lastUsedAt: row.lastUsedAt,
    };

    if (existing) {
      existing.entries.push(entry);
      if (row.lastUsedAt > existing.latestActivity) {
        existing.latestActivity = row.lastUsedAt;
      }
    } else {
      userMap.set(row.userId, {
        userId: row.userId,
        userName: row.userName,
        entries: [entry],
        latestActivity: row.lastUsedAt,
      });
    }
  }

  // Sort users by most recent activity first; within each user sort entries subscribe-first
  const modeOrder = { subscribe: 0, download: 1 } as const;
  const users = [...userMap.values()]
    .sort((a, b) => b.latestActivity.localeCompare(a.latestActivity))
    .map((u) => ({
      ...u,
      entries: u.entries.sort((a, b) => modeOrder[a.mode] - modeOrder[b.mode]),
    }));

  return {
    totalSubscribers,
    activeSubscribers,
    totalDownloaders,
    uniqueUsers: userMap.size,
    users,
  };
}

// ── Calendar attendance correlation (admin) ──────────────────────

export interface CalendarCorrelation {
  /** Average signups per calendar user */
  calendarUsersAvg: number;
  /** Average signups per non-calendar user */
  nonCalendarUsersAvg: number;
  /** Percentage difference (positive = calendar users attend more) */
  percentDiff: number | null;
  calendarUserCount: number;
  nonCalendarUserCount: number;
}

/**
 * Compares average attendance of users who use the calendar feature
 * vs those who don't. Helps admins assess whether the calendar drives engagement.
 */
export function computeCalendarCorrelation(
  signupRows: SignupRow[],
  calendarUsage: CalendarUsageRow[],
  allUsers: Array<{ id: string }>,
): CalendarCorrelation | null {
  if (allUsers.length === 0 || calendarUsage.length === 0) return null;

  const calendarUserIds = new Set(calendarUsage.map((r) => r.userId));

  // Count signups per user (responses that dropped out are not signups)
  const signupsByUser = new Map<string, number>();
  for (const r of signupRows) {
    if (!isActiveState(participationState(r.status))) continue;
    signupsByUser.set(r.userId, (signupsByUser.get(r.userId) ?? 0) + 1);
  }

  let calTotal = 0;
  let calCount = 0;
  let nonCalTotal = 0;
  let nonCalCount = 0;

  for (const user of allUsers) {
    const count = signupsByUser.get(user.id) ?? 0;
    if (calendarUserIds.has(user.id)) {
      calTotal += count;
      calCount++;
    } else {
      nonCalTotal += count;
      nonCalCount++;
    }
  }

  const calendarUsersAvg = calCount > 0 ? calTotal / calCount : 0;
  const nonCalendarUsersAvg = nonCalCount > 0 ? nonCalTotal / nonCalCount : 0;
  const percentDiff =
    nonCalendarUsersAvg > 0
      ? Math.round(((calendarUsersAvg - nonCalendarUsersAvg) / nonCalendarUsersAvg) * 100)
      : null;

  return {
    calendarUsersAvg: Math.round(calendarUsersAvg * 10) / 10,
    nonCalendarUsersAvg: Math.round(nonCalendarUsersAvg * 10) / 10,
    percentDiff,
    calendarUserCount: calCount,
    nonCalendarUserCount: nonCalCount,
  };
}
