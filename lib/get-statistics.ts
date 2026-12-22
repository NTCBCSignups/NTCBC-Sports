import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all-rows";
import { getTodayInSportTimezone } from "@/lib/timezone";
import { getResolvedSportConfig } from "@/lib/get-sport-config";
import { asNameProfile, asMinimalProfile } from "@/lib/supabase/join-guards";

// ── Types ────────────────────────────────────────────────────────

export type SignupRowStatus = "confirmed" | "waitlisted" | "cancelled" | "declined";

/** Minimal row shape returned to the client for all stats computation. */
export interface SignupRow {
  sessionId: string;
  sessionDate: string;
  sessionType: string;
  userId: string;
  userName: string;
  /** Every response is returned, including people who dropped out. */
  status: SignupRowStatus;
}

export interface SessionRow {
  id: string;
  date: string;
  /** "HH:MM:SS", used only to order sessions that share a date. */
  timeStart: string | null;
  sessionType: string;
  playerCap: number | null;
}

export interface CalendarUsageRow {
  userId: string;
  userName: string;
  mode: "subscribe" | "download";
  createdAt: string;
  lastUsedAt: string;
}

export interface StatsData {
  /** Today in the sport timezone (YYYY-MM-DD); anchors the time-range filter. */
  today: string;
  sessions: SessionRow[];
  signupRows: SignupRow[];
  /** Only populated in trend mode (no userId filter). Empty in personal mode. */
  users: Array<{ id: string; name: string }>;
  /** Maps session_type value → display label (from sport config tabs) */
  typeLabels: Record<string, string>;
  /** Calendar usage rows — only populated in admin/trend mode. */
  calendarUsage: CalendarUsageRow[];
}

// ── Query ────────────────────────────────────────────────────────

/**
 * Fetches data for statistics. All computation happens client-side.
 * @param sport - Sport identifier
 * @param userId - When provided, only fetches that user's signups (personal mode).
 *                 When omitted, fetches all signups + user list (trend/admin mode).
 */
export async function getStatsData(sport: string, userId?: string): Promise<StatsData> {
  const supabase = await createClient();
  const today = getTodayInSportTimezone();

  // Every query below is read in batches and fails loudly: a truncated or
  // failed read would otherwise show up as smaller numbers, or as no activity.

  // Every response is fetched (not just confirmed/waitlisted) so the dashboard
  // can show who dropped out. Optionally scoped to one user.
  const signupsPage = (from: number, to: number) => {
    let query = supabase
      .from("signups")
      .select(
        "id, user_id, session_id, status, sessions!inner(sport, date, session_type, status), profiles(full_name, email)",
        { count: "exact" },
      )
      .eq("sessions.sport", sport)
      .eq("sessions.status", "active")
      .lte("sessions.date", today)
      .in("status", ["confirmed", "waitlisted", "cancelled", "declined"]);
    if (userId) query = query.eq("user_id", userId);
    return query.order("id", { ascending: true }).range(from, to);
  };

  const sessionsPage = (from: number, to: number) =>
    supabase
      .from("sessions")
      .select("id, date, time_start, session_type, player_cap", { count: "exact" })
      .eq("sport", sport)
      .eq("status", "active")
      .lte("date", today)
      .order("date", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);

  const rolesPage = (from: number, to: number) =>
    supabase
      .from("sport_roles")
      .select("user_id, profiles!sport_roles_user_id_fkey(id, full_name, email)", {
        count: "exact",
      })
      .eq("sport", sport)
      .order("user_id", { ascending: true })
      .range(from, to);

  const calendarPage = (from: number, to: number) => {
    let query = supabase
      .from("calendar_tracking")
      .select("user_id, mode, created_at, last_used_at, profiles!inner(full_name, email)", {
        count: "exact",
      })
      .eq("sport", sport);
    if (userId) query = query.eq("user_id", userId);
    return query
      .order("user_id", { ascending: true })
      .order("mode", { ascending: true })
      .range(from, to);
  };

  // Parallelize: sessions + signups + config always; user list only in trend mode; calendar always
  const [sessions, signups, roleUsers, config, calendarRows] = await Promise.all([
    fetchAllRows("Could not load sessions for statistics", sessionsPage),
    fetchAllRows("Could not load signups for statistics", signupsPage),
    userId ? null : fetchAllRows("Could not load members for statistics", rolesPage),
    getResolvedSportConfig(sport),
    fetchAllRows("Could not load calendar usage for statistics", calendarPage),
  ]);

  const sessionRows: SessionRow[] = sessions.map((s) => ({
    id: s.id,
    date: s.date,
    timeStart: s.time_start,
    sessionType: s.session_type,
    playerCap: s.player_cap,
  }));

  const signupRows: SignupRow[] = signups.map((s) => {
    const sess = s.sessions as unknown as { date: string; session_type: string };
    const profile = asNameProfile(s.profiles);
    return {
      sessionId: s.session_id,
      sessionDate: sess.date,
      sessionType: sess.session_type,
      userId: s.user_id,
      userName: profile?.full_name ?? profile?.email ?? "Unknown",
      status: s.status as SignupRowStatus,
    };
  });

  // Build deduplicated user list (only in trend mode)
  const userMap = new Map<string, string>();
  if (roleUsers) {
    for (const r of roleUsers) {
      const p = asMinimalProfile(r.profiles);
      if (p) userMap.set(p.id, p.full_name ?? p.email ?? "Unknown");
    }
    for (const s of signupRows) {
      if (!userMap.has(s.userId)) userMap.set(s.userId, s.userName);
    }
  }

  const users = [...userMap.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Map session_type values to display labels from sport config
  const typeLabels: Record<string, string> = {};
  if (config) {
    for (const tab of config.tabs) {
      typeLabels[tab.value] = tab.label;
    }
  }

  // Transform calendar tracking rows
  const calendarUsage: CalendarUsageRow[] = calendarRows.map((row) => {
    const profile = asNameProfile(row.profiles);
    return {
      userId: row.user_id,
      userName: profile?.full_name ?? profile?.email ?? "Unknown",
      mode: row.mode as "subscribe" | "download",
      createdAt: row.created_at,
      lastUsedAt: row.last_used_at,
    };
  });

  return { today, sessions: sessionRows, signupRows, users, typeLabels, calendarUsage };
}
