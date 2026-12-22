import { getResolvedTab, Role } from "@/config/config-resolver";
import { getSession } from "@/lib/get-data";
import { getSessionDetail } from "@/lib/get-session-detail";
import { getSportOrganizers } from "@/lib/get-organizers";
import { getResolvedSportConfig } from "@/lib/get-sport-config";
import { sessionSummary } from "@/lib/session-summary";
import { isSignupOpen } from "@/lib/signup-capacity";
import { getCachedUserSportRole, getUser } from "@/lib/supabase/user";
import { canSignup } from "@/lib/tab-access";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ sport: string; id: string }> },
) {
  const { sport, id } = await params;
  const user = await getUser();
  const [config, session, role, organizers] = await Promise.all([
    getResolvedSportConfig(sport),
    getSession(id),
    user ? getCachedUserSportRole(user.id, sport).then((r) => r.role) : Role.anon,
    getSportOrganizers(sport),
  ]);
  const headers = { "Cache-Control": "private, no-store" };
  if (
    !config ||
    !session ||
    session.sport !== sport ||
    session.status !== "active" ||
    !isSignupOpen(session)
  )
    return new Response(null, { status: 204, headers });
  const tab = getResolvedTab(config, session.session_type);
  if (!canSignup(tab, role)) return new Response(null, { status: 204, headers });
  const detail = await getSessionDetail(
    session,
    sessionSummary(session, tab, `${config.emoji} ${config.name}`, organizers),
    user?.id ?? null,
    role,
    tab,
    config.tabs,
  );
  return Response.json({ ...detail, teamMemberIds: [...detail.teamMemberIds] }, { headers });
}
