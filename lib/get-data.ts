import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createClient as createPublicClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase/env";
import { getTodayInSportTimezone } from "@/lib/timezone";
import { clampPage, pageRange } from "@/lib/pagination";
import { showsAttendance } from "./schedule-snapshot";
import { asProfile, asMinimalProfile } from "@/lib/supabase/join-guards";
import { fetchAllRows } from "@/lib/supabase/fetch-all-rows";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AccessRequestStatus,
  Profile,
  SignupStatus,
  SportMember,
  SportRoleType,
  SportSession,
} from "@/lib/supabase/types";
import type { SportConfigDbRow, SportConfigPayload } from "@/config/config-resolver";

// ── Data functions ──────────────────────────────────────────────
// Centralized queries using the user's Supabase client (respects RLS).

/** Upcoming sessions with signup counts for a sport page. */
export async function getUpcomingSessions(sport: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select("*, signups(count)")
    .eq("sport", sport)
    .neq("signups.status", "cancelled")
    .neq("signups.status", "declined")
    .gte("date", getTodayInSportTimezone())
    .order("date", { ascending: true })
    .order("time_start", { ascending: true })
    .returns<(SportSession & { signups: [{ count: number }] })[]>();

  if (error) throw new Error("Could not load upcoming sessions", { cause: error });
  return data.map((s) => ({
    ...s,
    signup_count: s.signups[0]?.count ?? 0,
    showsAttendance: s.signups[0]?.count != null && showsAttendance(s.alt_session_views),
  }));
}

export type SessionScope = "upcoming" | "past";

/**
 * One page of a sport's sessions for the admin Upcoming / Past tabs, with the
 * total so the caller can render page links. Upcoming is soonest first; past
 * is most recent first. A page past the end is clamped to the last page.
 */
export async function getAdminSessionsPage(
  sport: string,
  scope: SessionScope,
  requestedPage: number,
  pageSize: number,
): Promise<{ sessions: SportSession[]; total: number; page: number }> {
  const supabase = await createClient();
  const today = getTodayInSportTimezone();
  const scoped = <T extends { lt: (c: string, v: string) => T; gte: (c: string, v: string) => T }>(
    query: T,
  ) => (scope === "past" ? query.lt("date", today) : query.gte("date", today));

  // Count first: asking PostgREST for a range past the end is an error, not an empty page.
  const { count, error: countError } = await scoped(
    supabase.from("sessions").select("id", { count: "exact", head: true }).eq("sport", sport),
  );
  if (countError) throw new Error("Could not count sessions", { cause: countError });
  const total = count ?? 0;
  const page = clampPage(requestedPage, total, pageSize);
  if (total === 0) return { sessions: [], total, page };

  const { from, to } = pageRange(page, pageSize);
  const { data, error } = await scoped(supabase.from("sessions").select("*").eq("sport", sport))
    .order("date", { ascending: scope === "upcoming" })
    .order("time_start", { ascending: true })
    .order("id", { ascending: true })
    .range(from, to)
    .returns<SportSession[]>();
  if (error) throw new Error("Could not load sessions", { cause: error });
  return { sessions: data, total, page };
}

export interface PastSessionEntry {
  session: Pick<
    SportSession,
    | "id"
    | "sport"
    | "session_type"
    | "title"
    | "date"
    | "time_start"
    | "time_end"
    | "location_name"
    | "status"
  >;
  /** How the user's signup stood when the session took place. */
  signupStatus: "confirmed" | "waitlisted";
}

/**
 * The one definition of "a past session this user signed up for": the session
 * has taken place and the user's signup was confirmed or waitlisted (not
 * cancelled or declined). The counts and the rows all start from this query,
 * so they agree.
 *
 * @param columns - Columns to select. Must inner-join `signups`.
 * @param sport - Limit to one sport, or `null` for every sport.
 * @param count - `"only"` asks for the number of matches instead of the rows,
 *   `"with-rows"` for both.
 */
function userPastSessions(
  supabase: SupabaseClient,
  columns: string,
  userId: string,
  sport: string | null,
  count?: "only" | "with-rows",
) {
  const query = supabase
    .from("sessions")
    .select(columns, count && { count: "exact", head: count === "only" })
    .lt("date", getTodayInSportTimezone())
    .eq("signups.user_id", userId)
    .in("signups.status", ["confirmed", "waitlisted"]);
  return sport ? query.eq("sport", sport) : query;
}

/**
 * One page of the sessions a user signed up for that have already taken place,
 * most recent first. Sessions they cancelled or declined are not included.
 *
 * @param sport - Limit to one sport, or `null` for every sport the user took part in.
 * @param knownTotal - The number of matching sessions, when the caller already
 *   has it from `getUserPastSessionCounts`. Saves the count query.
 */
export async function getUserPastSessions(
  sport: string | null,
  userId: string,
  requestedPage: number,
  pageSize: number,
  knownTotal?: number,
): Promise<{ entries: PastSessionEntry[]; total: number; page: number }> {
  const supabase = await createClient();

  // Count first: asking PostgREST for a range past the end is an error, not an empty page.
  let total = knownTotal;
  if (total === undefined) {
    const { count, error } = await userPastSessions(
      supabase,
      "id, signups!inner(user_id)",
      userId,
      sport,
      "only",
    );
    if (error) throw new Error("Could not count past sessions", { cause: error });
    total = count ?? 0;
  }
  const page = clampPage(requestedPage, total, pageSize);
  if (total === 0) return { entries: [], total, page };

  const { from, to } = pageRange(page, pageSize);
  const { data, error } = await userPastSessions(
    supabase,
    "id, sport, session_type, title, date, time_start, time_end, location_name, status, signups!inner(status)",
    userId,
    sport,
  )
    .order("date", { ascending: false })
    .order("time_start", { ascending: false })
    .order("id", { ascending: true })
    .range(from, to)
    .returns<(PastSessionEntry["session"] & { signups: { status: string }[] })[]>();
  if (error) throw new Error("Could not load past sessions", { cause: error });

  return {
    entries: data.map(({ signups, ...session }) => ({
      session,
      signupStatus: signups[0]?.status === "waitlisted" ? "waitlisted" : "confirmed",
    })),
    total,
    page,
  };
}

/**
 * How many past sessions a user signed up for, per sport. Sports with none are
 * absent. The values add up to the user's total across every sport.
 *
 * One query, whatever the number of sports: it reads the sport of each of the
 * user's past sessions and counts them here. (Grouped counts in the database
 * would need PostgREST aggregates, which are switched off by default.)
 */
export async function getUserPastSessionCounts(userId: string): Promise<Map<string, number>> {
  const supabase = await createClient();
  const sessions = await fetchAllRows("Could not count past sessions", (from, to) =>
    userPastSessions(supabase, "sport, signups!inner(user_id)", userId, null, "with-rows")
      .order("id", { ascending: true })
      .range(from, to)
      .returns<{ sport: string }[]>(),
  );
  const counts = new Map<string, number>();
  for (const { sport } of sessions) counts.set(sport, (counts.get(sport) ?? 0) + 1);
  return counts;
}

/** Signups (with profile info) for several sessions, grouped by session. */
export async function getSignupsForSessions(sessionIds: string[]) {
  const grouped = new Map<string, Awaited<ReturnType<typeof getSessionSignups>>>();
  if (sessionIds.length === 0) return grouped;
  const supabase = await createClient();
  // Read in batches: a page of busy sessions can hold more signups than one
  // request returns, and would otherwise lose its newest ones.
  const signups = await fetchAllRows("Could not load session signups", (from, to) =>
    supabase
      .from("signups")
      .select("*, profiles(id, email, full_name, avatar_url, role, created_at, updated_at)", {
        count: "exact",
      })
      .in("session_id", sessionIds)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to),
  );
  for (const signup of signups) {
    const rows = grouped.get(signup.session_id) ?? [];
    rows.push({ ...signup, profiles: asProfile(signup.profiles) });
    grouped.set(signup.session_id, rows);
  }
  return grouped;
}

/** Sessions for a sport using a provided client (e.g., admin client for API routes). */
export async function getSessionsWithClient(
  supabase: SupabaseClient,
  sport: string,
  options?: { includeHistory?: boolean; fromDate?: string },
): Promise<SportSession[]> {
  let query = supabase.from("sessions").select("*").eq("sport", sport);

  if (!options?.includeHistory) {
    query = query.gte("date", options?.fromDate ?? getTodayInSportTimezone());
  }

  const { data } = await query
    .order("date", { ascending: true })
    .order("time_start", { ascending: true })
    .returns<SportSession[]>();

  return data ?? [];
}

/** Single session by ID. */
export async function getSession(sessionId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select("*, facilitator:profiles!sessions_facilitator_id_fkey(full_name,email)")
    .eq("id", sessionId)
    .maybeSingle<SportSession & { facilitator: Pick<Profile, "full_name" | "email"> | null }>();
  if (error) throw new Error("Could not load session", { cause: error });

  return data;
}

/** All signups for a session (with profile info). */
export async function getSessionSignups(sessionId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("signups")
    .select("*, profiles(id, email, full_name, avatar_url, role, created_at, updated_at)")
    .eq("session_id", sessionId)
    .order("created_at", { ascending: true });

  if (error) throw new Error("Could not load session signups", { cause: error });
  return data.map((s) => ({
    ...s,
    profiles: asProfile(s.profiles),
  }));
}

/** Access requests for a sport (admin view). */
export async function getAccessRequests(sport: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("team_access_requests")
    .select(
      "*, profiles!team_access_requests_user_id_fkey(id, email, full_name, avatar_url, role, created_at, updated_at)",
    )
    .eq("sport", sport)
    .order("created_at", { ascending: false });

  return (data ?? []).map((r) => ({
    ...r,
    profiles: asProfile(r.profiles),
  }));
}

/** Team member user IDs for a sport. */
export async function getTeamMembers(sport: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sport_roles")
    .select("user_id")
    .eq("sport", sport)
    .eq("is_team_member", true);

  if (error) throw new Error("Could not load team membership", { cause: error });
  return new Set(data.map((m) => m.user_id));
}

/** Users with a sport_role OR signup for a sport (for facilitator dropdown). */
export async function getSportUsers(sport: string) {
  const supabase = await createClient();

  const [roles, signups] = await Promise.all([
    supabase
      .from("sport_roles")
      .select("user_id, is_team_member, profiles!sport_roles_user_id_fkey(id, full_name, email)")
      .eq("sport", sport),

    // Users who signed up for any session in this sport (may not have a sport_role)
    supabase
      .from("signups")
      .select("user_id, profiles(id, full_name, email), sessions!inner(sport)")
      .eq("sessions.sport", sport),
  ]);
  if (roles.error || signups.error)
    throw new Error("Could not load facilitators", { cause: roles.error ?? signups.error });

  const userMap = new Map<string, { id: string; name: string; isTeamMember: boolean }>();

  for (const r of roles.data) {
    const p = asMinimalProfile(r.profiles);
    if (p) {
      userMap.set(p.id, {
        id: p.id,
        name: p.full_name ?? p.email ?? "Unknown",
        isTeamMember: r.is_team_member,
      });
    }
  }

  for (const s of signups.data) {
    const p = asMinimalProfile(s.profiles);
    if (p && !userMap.has(p.id)) {
      userMap.set(p.id, {
        id: p.id,
        name: p.full_name ?? p.email ?? "Unknown",
        isTeamMember: false,
      });
    }
  }

  return [...userMap.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** All members for a sport with activity stats (for Members admin tab). */
export async function getSportMembers(sport: string): Promise<SportMember[]> {
  const supabase = await createClient();

  // 1 & 2: Fetch sport_roles and signup stats in parallel (independent queries)
  const [{ data: roleData }, { data: signupStats }] = await Promise.all([
    supabase
      .from("sport_roles")
      .select(
        "user_id, role, is_team_member, created_at, profiles!sport_roles_user_id_fkey(id, full_name, email, avatar_url, role)",
      )
      .eq("sport", sport),
    supabase
      .from("signups")
      .select("user_id, created_at, sessions!inner(sport, date)")
      .eq("sessions.sport", sport)
      .lte("sessions.date", getTodayInSportTimezone())
      .neq("status", "cancelled")
      .neq("status", "declined"),
  ]);

  // 3. Users who only have signups (no sport_role) — get their profiles
  const signupUserIds = new Set((signupStats ?? []).map((s) => s.user_id));
  const roleUserIds = new Set((roleData ?? []).map((r) => r.user_id));
  const signupOnlyIds = [...signupUserIds].filter((id) => !roleUserIds.has(id));

  let signupOnlyProfiles: Profile[] = [];
  if (signupOnlyIds.length > 0) {
    const { data } = await supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url, role, created_at, updated_at")
      .in("id", signupOnlyIds);
    signupOnlyProfiles = (data ?? []) as Profile[];
  }

  // Aggregate signup stats per user
  const statsMap = new Map<string, { count: number; lastDate: string }>();
  for (const s of signupStats ?? []) {
    const existing = statsMap.get(s.user_id);
    if (existing) {
      existing.count++;
      if (s.created_at > existing.lastDate) existing.lastDate = s.created_at;
    } else {
      statsMap.set(s.user_id, { count: 1, lastDate: s.created_at });
    }
  }

  const members: SportMember[] = [];

  // From sport_roles
  for (const r of roleData ?? []) {
    const p = asProfile(r.profiles);
    if (!p) continue;
    const stats = statsMap.get(r.user_id);
    members.push({
      id: p.id,
      email: p.email,
      fullName: p.full_name,
      avatarUrl: p.avatar_url,
      sportRole: r.role as SportRoleType,
      isSportAdmin: r.role === "admin",
      isGlobalAdmin: p.role === "admin",
      isTeamMember: r.is_team_member,
      joinedAt: r.created_at,
      totalSignups: stats?.count ?? 0,
      lastActiveDate: stats?.lastDate ?? null,
    });
  }

  // From signups only (no sport_role)
  for (const p of signupOnlyProfiles) {
    const stats = statsMap.get(p.id);
    members.push({
      id: p.id,
      email: p.email,
      fullName: p.full_name,
      avatarUrl: p.avatar_url,
      sportRole: null,
      isSportAdmin: false,
      isGlobalAdmin: p.role === "admin",
      isTeamMember: false,
      joinedAt: null,
      totalSignups: stats?.count ?? 0,
      lastActiveDate: stats?.lastDate ?? null,
    });
  }

  return members.sort((a, b) => {
    const nameA = a.fullName ?? a.email ?? "";
    const nameB = b.fullName ?? b.email ?? "";
    return nameA.localeCompare(nameB);
  });
}

/** Current user's access request status for a sport. */
export async function getUserAccessRequestStatus(
  userId: string,
  sport: string,
): Promise<AccessRequestStatus | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("team_access_requests")
    .select("status")
    .eq("user_id", userId)
    .eq("sport", sport)
    .single();

  return (data?.status as AccessRequestStatus) ?? null;
}

/** Current user's signup statuses for a list of sessions. */
export async function getUserSignupStatuses(
  userId: string,
  sessionIds: string[],
): Promise<Map<string, SignupStatus>> {
  if (sessionIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("signups")
    .select("session_id, status")
    .eq("user_id", userId)
    .in("session_id", sessionIds)
    .neq("status", "cancelled");

  if (error) throw new Error("Could not load schedule signup statuses", { cause: error });
  return new Map(data.map((s) => [s.session_id, s.status as SignupStatus]));
}

/** Current user's signup status for a single session. */
export async function getUserSignupStatus(
  userId: string,
  sessionId: string,
): Promise<SignupStatus | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("signups")
    .select("status")
    .eq("session_id", sessionId)
    .eq("user_id", userId)
    .neq("status", "cancelled")
    .maybeSingle();

  if (error) throw new Error("Could not load your signup status", { cause: error });
  return (data?.status as SignupStatus) ?? null;
}

function normalizeSportConfigPayload(payload: unknown): SportConfigPayload {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {};
  }
  return payload as SportConfigPayload;
}

function mapSportConfigRow(row: {
  id: string;
  emoji: string;
  name: string;
  type: string;
  description: string | null;
  config: unknown;
  updated_by: string | null;
  updated_at: string;
  created_at: string;
}): SportConfigDbRow {
  return {
    id: row.id,
    emoji: row.emoji,
    name: row.name,
    type: row.type,
    description: row.description,
    config: normalizeSportConfigPayload(row.config),
    updated_by: row.updated_by,
    updated_at: row.updated_at,
    created_at: row.created_at,
  };
}

/** Single sport config row by sport id. */
export async function getSportConfigRow(sport: string): Promise<SportConfigDbRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sport_configs")
    .select("id, emoji, name, type, description, config, updated_by, updated_at, created_at")
    .eq("id", sport)
    .maybeSingle();

  if (error || !data) return null;
  return mapSportConfigRow(data);
}

/** Public catalog reads must never inherit the requesting viewer's credentials. */
export async function getSportConfigRows(): Promise<SportConfigDbRow[]> {
  const supabase = createPublicClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase
    .from("sport_configs")
    .select("id, emoji, name, type, description, config, updated_by, updated_at, created_at")
    .order("created_at", { ascending: true });

  if (error) throw new Error("Could not load sport configurations", { cause: error });
  return data.map((row) => mapSportConfigRow(row));
}
