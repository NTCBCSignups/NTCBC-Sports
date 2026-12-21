import { getResolvedSportConfig } from "@/lib/get-sport-config";
import SessionAccordion, {
  type SessionSignupEntry,
} from "@/components/sports/admin/admin-session-accordion";
import { ListPagination } from "@/components/shared/list-pagination";
import {
  getAdminSessionsPage,
  getSignupsForSessions,
  getSportUsers,
  getTeamMembers,
  type SessionScope,
} from "@/lib/get-data";
import { PAGE_SIZE } from "@/lib/pagination";
import type { SignupStatus } from "@/lib/supabase/types";

const copy: Record<SessionScope, { title: string; label: string }> = {
  upcoming: { title: "Upcoming Sessions", label: "Upcoming sessions pages" },
  past: { title: "Past Sessions", label: "Past sessions pages" },
};

/**
 * Shared body of the admin Upcoming and Past tabs: one server-fetched page of
 * sessions, with only that page's signups loaded.
 */
export default async function AdminSessionsList({
  sport,
  scope,
  page: requestedPage,
}: {
  sport: string;
  scope: SessionScope;
  page: number;
}) {
  const config = await getResolvedSportConfig(sport);
  if (!config) {
    return <p className="text-sm text-muted-foreground py-4">Sport config not found.</p>;
  }

  const [{ sessions, total, page }, teamMemberIds, sportUsers] = await Promise.all([
    getAdminSessionsPage(sport, scope, requestedPage, PAGE_SIZE.adminSessions),
    getTeamMembers(sport),
    getSportUsers(sport),
  ]);
  const signups = await getSignupsForSessions(sessions.map((session) => session.id));

  const signupsBySession = new Map<string, SessionSignupEntry[]>(
    sessions.map((session) => [
      session.id,
      (signups.get(session.id) ?? []).map((signup) => ({
        id: signup.id,
        user_id: signup.user_id,
        status: signup.status as SignupStatus,
        created_at: signup.created_at,
        profiles: signup.profiles,
      })),
    ]),
  );

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-foreground">
        {copy[scope].title} ({total})
      </h2>
      <SessionAccordion
        config={config}
        sport={sport}
        sessions={sessions}
        signupsBySession={signupsBySession}
        teamMemberIds={teamMemberIds}
        sportUsers={sportUsers}
        muted={scope === "past"}
      />
      <ListPagination
        page={page}
        total={total}
        pageSize={PAGE_SIZE.adminSessions}
        itemLabel="sessions"
        label={copy[scope].label}
        hrefForPage={(target) =>
          `/${sport}/settings?tab=${scope}${target > 1 ? `&page=${target}` : ""}`
        }
        className="pt-2"
      />
    </section>
  );
}
