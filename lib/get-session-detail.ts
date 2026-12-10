import "server-only";
import type { Role, SessionTab } from "@/config/config-resolver";
import {
  getSessionSignups,
  getTeamMembers,
  getUserSignupStatus,
  getUserAccessRequestStatus,
} from "./get-data";
import { publicSessionDetail, sessionPageState, type SessionDetail } from "./session-detail-cache";
import type { SessionSummary } from "./session-summary";
import type { SportSession } from "./supabase/types";
import { displayName } from "./format";
import { isSessionDayAfterStart } from "./timezone";

export async function getSessionDetail(
  session: SportSession & {
    facilitator?: { full_name: string | null; email: string | null } | null;
  },
  summary: SessionSummary,
  currentUserId: string | null,
  userRole: Role,
  tab: SessionTab,
  tabs: SessionTab[],
): Promise<SessionDetail> {
  const viewData = Array.isArray(session.alt_session_views) ? session.alt_session_views : [];
  const needsViews = !!currentUserId;
  const [signups, teamMemberIds, signupStatus, requestStatus] = await Promise.all([
    needsViews ? getSessionSignups(session.id) : [],
    needsViews ? getTeamMembers(session.sport) : new Set<string>(),
    currentUserId ? getUserSignupStatus(currentUserId, session.id) : null,
    currentUserId && userRole < tab.permissions.signup
      ? getUserAccessRequestStatus(currentUserId, session.sport)
      : null,
  ]);
  const admin = !!currentUserId && userRole >= tab.permissions.admin;
  const facilitator = !!currentUserId && currentUserId === session.facilitator_id;
  const detail = {
    sessionId: session.id,
    sport: session.sport,
    sessionDate: session.date,
    playerCap: session.player_cap,
    preferDevotional: isSessionDayAfterStart(session.date, session.time_start),
    summary,
    currentUserId,
    userRole,
    isSessionAdmin: admin || facilitator,
    page: sessionPageState.parse({
      admin,
      facilitator,
      facilitatorId: admin ? session.facilitator_id : undefined,
      facilitatorName: admin && session.facilitator ? displayName(session.facilitator) : undefined,
      notes: session.notes,
      cancellationReason: session.status_notes,
      signupRole: tab.permissions.signup,
      confirmation:
        currentUserId &&
        tab.signupConfirmationDialog &&
        userRole <= tab.signupConfirmationDialog.maxRole
          ? tab.signupConfirmationDialog
          : undefined,
      editor:
        admin || facilitator
          ? { session, tabs: tabs.map(({ value, label }) => ({ value, label })) }
          : undefined,
      requestStatus,
    }),
    viewData,
    signups,
    teamMemberIds,
    signupStatus,
  };
  return currentUserId ? detail : publicSessionDetail(detail);
}
