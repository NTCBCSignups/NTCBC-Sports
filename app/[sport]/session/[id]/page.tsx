import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  getResolvedTab,
  Role,
  type ResolvedSportConfig,
  type SessionTab,
} from "@/config/config-resolver";
import { getSession } from "@/lib/get-data";
import { getSessionDetail } from "@/lib/get-session-detail";
import { getSportOrganizers } from "@/lib/get-organizers";
import { getResolvedSportConfig } from "@/lib/get-sport-config";
import { scheduleKey, showsAttendance } from "@/lib/schedule-snapshot";
import { sessionSummary, type SessionSummary } from "@/lib/session-summary";
import type { SportSession } from "@/lib/supabase/types";
import { getCachedUserSportRole, getUser } from "@/lib/supabase/user";
import { BrowsePending } from "@/components/sports/browse-progress";
import SessionScreen from "@/components/sports/session/session-screen";
import {
  ReloadSessionSummary,
  LiveSessionDetail,
} from "@/components/sports/session/session-preview";
import { StoredSessionCard, StoredSignupCounts } from "@/components/sports/session/stored-schedule";

export const unstable_dynamicStaleTime = 0;

export default async function SessionDetailPage({
  params,
}: {
  params: Promise<{ sport: string; id: string }>;
}) {
  const [{ sport, id }, user, requestHeaders] = await Promise.all([params, getUser(), headers()]);
  const userId = user?.id ?? null;
  const live = <LiveSession sport={sport} id={id} userId={userId} />;
  if (requestHeaders.get("sec-fetch-dest") === "empty") return live;
  const shell = (
    <StoredSessionCard
      key={`${sport}:${id}:${userId ?? ""}`}
      sport={sport}
      id={id}
      userId={userId}
    />
  );
  return <Suspense fallback={<ReloadSessionSummary id={id} fallback={shell} />}>{live}</Suspense>;
}

async function LiveSession({
  sport,
  id,
  userId,
}: {
  sport: string;
  id: string;
  userId: string | null;
}) {
  const [config, session, role, organizers] = await Promise.all([
    getResolvedSportConfig(sport),
    getSession(id),
    userId ? getCachedUserSportRole(userId, sport).then((result) => result.role) : Role.anon,
    getSportOrganizers(sport),
  ]);
  if (!config) notFound();
  const tab = getResolvedTab(config, session?.session_type ?? "");
  if (!session || session.sport !== sport || role < tab.permissions.view) redirect(`/${sport}`);
  const summary = sessionSummary(session, tab, `${config.emoji} ${config.name}`, organizers);
  const shell = (
    <SessionScreen summary={summary}>
      {userId && role >= tab.permissions.signup && showsAttendance(session.alt_session_views) && (
        <StoredSignupCounts id={id} storageKey={scheduleKey(sport, userId)} role={role} />
      )}
      <BrowsePending />
    </SessionScreen>
  );
  return (
    <Suspense fallback={<ReloadSessionSummary id={id} role={role} fallback={shell} />}>
      <CurrentSession {...{ config, session, tab, summary, userId, role }} />
    </Suspense>
  );
}

async function CurrentSession({
  config,
  session,
  tab,
  summary,
  userId,
  role,
}: {
  config: ResolvedSportConfig;
  session: SportSession;
  tab: SessionTab;
  summary: SessionSummary;
  userId: string | null;
  role: Role;
}) {
  const detail = await getSessionDetail(session, summary, userId, role, tab, config.tabs);
  return <LiveSessionDetail detail={detail} summary={summary} fetchedAt={Date.now()} />;
}
