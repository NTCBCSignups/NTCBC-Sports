import { Suspense } from "react";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { Role, getResolvedTab } from "@/config/config-resolver";
import ParticipantFreshness from "@/components/sports/participant-freshness";
import type { ScheduleQuery } from "@/components/sports/session/schedule-page-view";
import { SaveSchedule, ScheduleRoute } from "@/components/sports/session/stored-schedule";
import { ReconcileSessionAccess } from "@/components/sports/session/session-preview";
import {
  getUpcomingSessions,
  getUserAccessRequestStatus,
  getUserSignupStatuses,
} from "@/lib/get-data";
import { getSportOrganizers } from "@/lib/get-organizers";
import { getResolvedSportConfig } from "@/lib/get-sport-config";
import {
  nextSignupOpening,
  scheduleKey,
  scheduleMetadata,
  scheduleSnapshot,
} from "@/lib/schedule-snapshot";
import { getUser, getCachedUserSportRole } from "@/lib/supabase/user";
import { getFirstUnmetLevel } from "@/lib/tab-access";

export const unstable_dynamicStaleTime = 30;

async function LiveSchedule({
  sport,
  userId,
  query,
}: {
  sport: string;
  userId: string | null;
  query: ScheduleQuery;
}) {
  const fetchedAt = Date.now();
  const config = await getResolvedSportConfig(sport);
  if (!config) notFound();
  const [role, sessions, organizers] = await Promise.all([
    userId ? getCachedUserSportRole(userId, sport).then((r) => r.role) : Role.anon,
    getUpcomingSessions(sport),
    getSportOrganizers(sport),
  ]);
  const [requestStatus, statuses] = await Promise.all([
    userId && config.tabs.some((tab) => getFirstUnmetLevel(tab, role))
      ? getUserAccessRequestStatus(userId, sport)
      : null,
    userId
      ? getUserSignupStatuses(
          userId,
          sessions.map((s) => s.id),
        )
      : null,
  ]);
  const allowed: string[] = [];
  const cards = scheduleSnapshot.parse(
    sessions.flatMap((session) => {
      const { permissions } = getResolvedTab(config, session.session_type);
      if (role < permissions.overview) return [];
      const canView = role >= permissions.view;
      if (canView) allowed.push(session.id);
      return [
        {
          ...session,
          location_address: canView ? session.location_address : undefined,
          location_maps_link: canView ? session.location_maps_link : undefined,
          signupStatus: statuses?.get(session.id) ?? null,
        },
      ];
    }),
  );
  const snapshot = {
    ...scheduleMetadata(config, role, organizers),
    userId,
    requestStatus,
    cards,
    expiresAt: nextSignupOpening(cards, fetchedAt),
  };
  return (
    <>
      <ParticipantFreshness fetchedAt={fetchedAt} />
      <SaveSchedule storageKey={scheduleKey(sport, userId)} snapshot={snapshot} />
      <ReconcileSessionAccess role={role} ids={allowed} />
      <ScheduleRoute sport={sport} userId={userId} live={{ snapshot, query }} />
    </>
  );
}

export default async function SportAuthPage({
  params,
  searchParams,
}: {
  params: Promise<{ sport: string }>;
  searchParams: Promise<ScheduleQuery>;
}) {
  const [{ sport }, user, query, requestHeaders] = await Promise.all([
    params,
    getUser(),
    searchParams,
    headers(),
  ]);
  const userId = user?.id ?? null;
  const live = <LiveSchedule sport={sport} userId={userId} query={query} />;
  if (requestHeaders.get("sec-fetch-dest") === "empty") return live;
  return <Suspense fallback={<ScheduleRoute sport={sport} userId={userId} />}>{live}</Suspense>;
}
