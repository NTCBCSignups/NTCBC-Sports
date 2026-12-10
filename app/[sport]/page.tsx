import { Suspense } from "react";
import { SaveSchedule, StoredSchedule } from "@/components/sports/session/stored-schedule";
import {
  nextSignupOpening,
  scheduleFilters,
  scheduleMetadata,
  scheduleKey,
  scheduleSnapshot,
} from "@/lib/schedule-snapshot";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getUser, getCachedUserSportRole } from "@/lib/supabase/user";
import { SessionCardGrid } from "@/components/sports/session/session-card";
import { ReconcileSessionAccess } from "@/components/sports/session/session-preview";
import SessionFilter from "@/components/sports/session/session-filter";
import { headers } from "next/headers";
import TeamAccessBanner from "@/components/sports/signup/team-access-banner";
import SignInToSignupBanner from "@/components/sports/signup/sign-in-to-signup-banner";
import SportPageShell from "@/components/sports/sport-page-shell";
import ParticipantFreshness from "@/components/sports/participant-freshness";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import AdminButton from "@/components/sports/admin/admin-button";
import CalendarExportButton from "@/components/sports/session/calendar-export-button";
import MyStatsButton from "@/components/sports/session/my-stats-button";
import { Role, AccessLevel, getResolvedTab } from "@/config/config-resolver";
import type { SessionTab, ResolvedSportConfig } from "@/config/config-resolver";
import { getFirstUnmetLevel, ACCESS_LEVELS } from "@/lib/tab-access";
import { getResolvedSportConfig } from "@/lib/get-sport-config";
import {
  getUpcomingSessions,
  getUserAccessRequestStatus,
  getUserSignupStatuses,
} from "@/lib/get-data";
import type { SignupStatus } from "@/lib/supabase/types";

export const unstable_dynamicStaleTime = 30;

const accessCopy = {
  overview: { teamTitle: "Team members only", action: "view and sign up for" },
  view: { teamTitle: "Team access required", action: "view details and sign up for" },
  signup: { teamTitle: "Team access required to sign up", action: "sign up for" },
};

async function SportSessionsContent({
  config,
  sport,
  tab,
  highlight,
  scrollTo,
  userId,
}: {
  config: ResolvedSportConfig;
  sport: string;
  tab?: string;
  highlight?: string;
  scrollTo?: string;
  userId: string | null;
}) {
  const fetchedAt = Date.now();
  const [roleResult, sessionsWithCounts] = await Promise.all([
    userId
      ? getCachedUserSportRole(userId, sport)
      : Promise.resolve({ role: Role.anon, isAdmin: false, isTeamMember: false }),
    getUpcomingSessions(sport),
  ]);

  const userRole = roleResult.role;

  const needsAccessRequest =
    !!userId && config.tabs.some((t) => getFirstUnmetLevel(t, userRole) !== null);

  const sessionIds = sessionsWithCounts.map((session) => session.id);

  const [accessRequestStatus, userSignupStatusBySession] = await Promise.all([
    needsAccessRequest ? getUserAccessRequestStatus(userId!, sport) : Promise.resolve(null),
    userId
      ? getUserSignupStatuses(userId, sessionIds)
      : Promise.resolve(new Map<string, SignupStatus>()),
  ]);

  const visible = scheduleSnapshot.parse(
    sessionsWithCounts.flatMap((s) => {
      const { permissions } = getResolvedTab(config, s.session_type);
      if (userRole < permissions.overview) return [];
      const canView = userRole >= permissions.view;
      return [
        {
          ...s,
          location_address: canView ? s.location_address : undefined,
          location_maps_link: canView ? s.location_maps_link : undefined,
          signupStatus: userSignupStatusBySession.get(s.id) ?? null,
        },
      ];
    }),
  );
  const cards = visible.map((session) => ({
    session,
    tab: getResolvedTab(config, session.session_type),
  }));
  const expiresAt = nextSignupOpening(visible, fetchedAt);
  const requested = tab ?? sessionsWithCounts.find((s) => s.id === scrollTo)?.session_type;
  const { filters, active } = scheduleFilters(config, cards, requested);

  function option(
    value: string,
    label: string,
    rows: typeof cards,
    banner: React.ReactNode,
    emptyLabel: string,
  ) {
    return {
      value,
      label,
      content: (
        <div className="space-y-4">
          {banner}
          {rows.length ? (
            <SessionCardGrid
              preload
              cards={rows}
              returnTab={value}
              sportLabel={`${config.emoji} ${config.name}`}
              organizers={config.organizers}
              highlight={highlight}
              userRole={userRole}
            />
          ) : (
            !banner && (
              <p className="text-sm text-muted-foreground py-8 text-center">
                No upcoming {emptyLabel}.
              </p>
            )
          )}
        </div>
      ),
    };
  }

  function accessBanner(
    tab: SessionTab,
    level: keyof typeof accessCopy,
    label: string,
    memberMessage?: string,
  ) {
    const { teamTitle, action } = accessCopy[level];
    const teamOnly = tab.permissions[level] >= Role.teamUser;
    const prompt = !teamOnly
      ? "Sign in with your Google account"
      : userId
        ? "Request team access"
        : "Sign in and request team access";
    const message = `${prompt} to ${action} ${label}.`;
    if (userId)
      return (
        <TeamAccessBanner
          requestStatus={accessRequestStatus}
          sport={sport}
          label={label}
          bannerMessage={memberMessage ?? message}
        />
      );
    const title = teamOnly
      ? teamTitle
      : `Sign in to ${level === AccessLevel.signup ? "sign up for" : "view"} ${label}`;
    return <SignInToSignupBanner title={title} message={message} />;
  }

  function allBanner() {
    const tabAccess = config.tabs.map((tab) => ({
      tab,
      unmetLevel: getFirstUnmetLevel(tab, userRole),
    }));
    const restricted = tabAccess.flatMap(({ tab, unmetLevel }) =>
      unmetLevel ? [{ tab, unmetLevel }] : [],
    );
    const [strictest] = restricted.sort(
      (a, b) => ACCESS_LEVELS.indexOf(a.unmetLevel) - ACCESS_LEVELS.indexOf(b.unmetLevel),
    );
    const open = tabAccess.filter((a) => !a.unmetLevel).map((a) => a.tab.label.toLowerCase());
    return (
      strictest &&
      accessBanner(
        strictest.tab,
        strictest.unmetLevel,
        restricted.length === 1 ? strictest.tab.label.toLowerCase() : "some sessions",
        `You can still sign up for ${open.length > 2 ? "other sessions" : open.join(" and ")} without membership.`,
      )
    );
  }
  const filterOptions = filters.map(({ value, label, rows, tab }) => {
    if (!tab) return option(value, label, rows, allBanner(), "sessions");
    const unmet = getFirstUnmetLevel(tab, userRole);
    const name = label.toLowerCase();
    const banner =
      unmet && (rows.length || unmet === AccessLevel.overview)
        ? accessBanner(tab, unmet, name)
        : null;
    return option(value, label, rows, banner, name);
  });

  return (
    <div className="space-y-4">
      <SaveSchedule
        storageKey={scheduleKey(sport, userId)}
        snapshot={{ ...scheduleMetadata(config, userRole), cards: visible, expiresAt }}
      />
      <ReconcileSessionAccess
        role={userRole}
        ids={cards
          .filter(({ tab }) => userRole >= tab.permissions.view)
          .map(({ session }) => session.id)}
      />
      <SessionFilter
        defaultValue={active ?? "all"}
        options={filterOptions}
        scrollTo={scrollTo}
        sport={sport}
      />
    </div>
  );
}

async function SchedulePreview({
  sport,
  userId,
  config,
}: {
  sport: string;
  userId: string | null;
  config: ResolvedSportConfig;
}) {
  const role = userId ? (await getCachedUserSportRole(userId, sport)).role : Role.anon;
  const storageKey = scheduleKey(sport, userId);
  return (
    <StoredSchedule
      key={storageKey}
      storageKey={storageKey}
      sport={sport}
      current={scheduleMetadata(config, role)}
    />
  );
}

async function ScheduleActions({
  sport,
  userId,
  config,
}: {
  sport: string;
  userId: string;
  config: ResolvedSportConfig;
}) {
  const { role } = await getCachedUserSportRole(userId, sport);
  const visibleTabs = config.tabs
    .filter((t) => getFirstUnmetLevel(t, role) !== AccessLevel.overview)
    .map((t) => ({ value: t.value, label: t.label }));
  return (
    <>
      {role >= Role.user && <MyStatsButton sport={sport} />}
      <CalendarExportButton sport={sport} userId={userId} tabs={visibleTabs} />
      {role >= Role.admin && <AdminButton sport={sport} />}
    </>
  );
}

export default async function SportAuthPage({
  params,
  searchParams,
}: {
  params: Promise<{ sport: string }>;
  searchParams: Promise<{ tab?: string; highlight?: string; session?: string }>;
}) {
  const [{ sport }, user, requestHeaders] = await Promise.all([params, getUser(), headers()]);
  const storageKey = scheduleKey(sport, user?.id ?? null);
  const preview = <StoredSchedule key={storageKey} sport={sport} storageKey={storageKey} />;
  const isNavigation = requestHeaders.get("sec-fetch-dest") === "empty";
  const live = (
    <LiveSchedulePage
      sport={sport}
      searchParams={searchParams}
      user={user}
      preview={isNavigation ? null : preview}
    />
  );
  return isNavigation ? live : <Suspense fallback={preview}>{live}</Suspense>;
}

async function LiveSchedulePage({
  sport,
  searchParams,
  user,
  preview,
}: {
  sport: string;
  searchParams: Promise<{ tab?: string; highlight?: string; session?: string }>;
  user: Awaited<ReturnType<typeof getUser>>;
  preview: React.ReactNode;
}) {
  const [config, { tab, highlight, session }] = await Promise.all([
    getResolvedSportConfig(sport),
    searchParams,
  ]);
  if (!config) notFound();

  const sessions = (
    <SportSessionsContent
      config={config}
      sport={sport}
      tab={tab}
      highlight={highlight}
      scrollTo={session}
      userId={user?.id ?? null}
    />
  );

  return (
    <SportPageShell
      title={`${config.emoji} ${config.name}`}
      description={config.description}
      actions={
        user ? (
          <Suspense>
            <ScheduleActions sport={sport} userId={user.id} config={config} />
          </Suspense>
        ) : null
      }
    >
      <ParticipantFreshness fetchedAt={Date.now()} />
      {config.notes && config.notes.length > 0 && (
        <Accordion type="single" collapsible>
          <AccordionItem
            value="important-notes"
            className="border-b! rounded-lg border bg-card px-4 overflow-hidden"
          >
            <AccordionTrigger className="font-semibold text-foreground hover:no-underline">
              <span className="flex items-center gap-2">
                <span>📌</span>
                Important Notes
              </span>
            </AccordionTrigger>
            <AccordionContent>
              <ul className="space-y-2.5 text-muted-foreground">
                {config.notes.map((note) => (
                  <li key={note} className="flex items-start text-sm">
                    <div className="w-1.5 h-1.5 bg-muted-foreground/40 rounded-full mr-3 mt-1.5 shrink-0"></div>
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
              {config.waiverLink && (
                <Button asChild variant="outline" size="sm" className="mt-4">
                  <a href={config.waiverLink} target="_blank" rel="noopener noreferrer">
                    <ArrowUpRight className="h-4 w-4 shrink-0" />
                    View the waiver
                  </a>
                </Button>
              )}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}

      {preview ? (
        <Suspense
          fallback={
            <Suspense fallback={preview}>
              <SchedulePreview sport={sport} userId={user?.id ?? null} config={config} />
            </Suspense>
          }
        >
          {sessions}
        </Suspense>
      ) : (
        sessions
      )}
    </SportPageShell>
  );
}
