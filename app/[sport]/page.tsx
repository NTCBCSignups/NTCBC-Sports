import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { getUser, getUserSportRole, getCachedUserSportRole } from "@/lib/supabase/user";
import SessionCard from "@/components/sports/session/session-card";
import { ReconcileSessionAccess } from "@/components/sports/session/session-preview";
import {
  ResolvedSchedule,
  ScheduleWhileLoading,
} from "@/components/sports/session/visited-schedule";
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
import type { SessionTab, AccessBannerText, ResolvedSportConfig } from "@/config/config-resolver";
import { getFirstUnmetLevel, ACCESS_LEVELS } from "@/lib/tab-access";
import { getResolvedSportConfig } from "@/lib/get-sport-config";
import { LoadingContent } from "@/components/sports/loading-content";
import {
  getUpcomingSessions,
  getUserAccessRequestStatus,
  getUserSignupStatuses,
} from "@/lib/get-data";
import type { SignupStatus, AccessRequestStatus } from "@/lib/supabase/types";

export const unstable_dynamicStaleTime = 300;

// ── Access banner text (data-driven) ─────────────────────────────
function buildAccessLevelText(
  openTitle: (l: string) => string,
  teamTitle: string,
  description: (l: string) => string,
) {
  return {
    open: {
      title: openTitle,
      message: (l: string) => `Sign in with your Google account to ${description(l)}.`,
    },
    teamSignedOut: {
      title: () => teamTitle,
      message: (l: string) => `Sign in and request team access to ${description(l)}.`,
    },
    teamSignedIn: {
      title: () => teamTitle,
      message: (l: string) => `Request team access to ${description(l)}.`,
    },
  };
}

const ACCESS_LEVEL_TEXT: Record<
  Exclude<AccessLevel, "admin">,
  { open: AccessBannerText; teamSignedOut: AccessBannerText; teamSignedIn: AccessBannerText }
> = {
  [AccessLevel.overview]: buildAccessLevelText(
    (l) => `Sign in to view ${l}`,
    "Team members only",
    (l) => `view and sign up for ${l}`,
  ),
  [AccessLevel.view]: buildAccessLevelText(
    (l) => `Sign in to view ${l}`,
    "Team access required",
    (l) => `view details and sign up for ${l}`,
  ),
  [AccessLevel.signup]: buildAccessLevelText(
    (l) => `Sign in to sign up for ${l}`,
    "Team access required to sign up",
    (l) => `sign up for ${l}`,
  ),
};

/**
 * Pure lookup — resolves the pre-composed banner text for a given scenario.
 */
function getBannerText(
  level: Exclude<AccessLevel, "admin">,
  requiredRole: Role,
  isSignedIn: boolean,
): AccessBannerText {
  const entry = ACCESS_LEVEL_TEXT[level];
  if (requiredRole >= Role.teamUser) return isSignedIn ? entry.teamSignedIn : entry.teamSignedOut;
  return entry.open;
}

/**
 * Returns the appropriate banner JSX for a tab, or null if no banner needed.
 * Purely data-driven: looks up text by the first unmet AccessLevel.
 */
function renderAccessBanner({
  userId,
  tab,
  userRole,
  accessRequestStatus,
  sport,
}: {
  userId: string | null;
  tab: SessionTab;
  userRole: Role;
  accessRequestStatus: AccessRequestStatus | null;
  sport: string;
}) {
  const unmetLevel = getFirstUnmetLevel(tab, userRole);
  if (!unmetLevel) return null;

  const requiredRole = tab.permissions[unmetLevel];
  const text = getBannerText(unmetLevel, requiredRole, !!userId);
  const label = tab.label.toLowerCase();

  if (!userId) {
    return <SignInToSignupBanner title={text.title(label)} message={text.message(label)} />;
  }

  return (
    <TeamAccessBanner
      requestStatus={accessRequestStatus}
      sport={sport}
      label={label}
      bannerMessage={text.message(label)}
    />
  );
}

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
  const supabase = await createClient();

  // ── Roles & sessions (parallel) ────────────────────────────────
  const [roleResult, sessionsWithCounts] = await Promise.all([
    userId
      ? getUserSportRole(supabase, userId, sport)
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

  const sessionsByType = Object.groupBy(sessionsWithCounts, (s) => s.session_type);

  const configTabs = config.tabs ?? [];
  const tabByType = new Map(configTabs.map((tabItem) => [tabItem.value, tabItem]));
  const showAll = configTabs.length > 1;
  const ALL_VALUE = "all";

  // Per-tab: resolve banner + sessions using the data-driven access level lookup
  const tabAccess = configTabs.map((t) => {
    const unmetLevel = getFirstUnmetLevel(t, userRole);
    const isGated = unmetLevel === AccessLevel.overview;
    const banner = renderAccessBanner({ userId, tab: t, userRole, accessRequestStatus, sport });
    return { tab: t, unmetLevel, isGated, banner };
  });

  const typeOptions = tabAccess.map(({ tab: t, isGated, banner }) => {
    const sessions = sessionsByType[t.value] ?? [];

    return {
      value: t.value,
      label: t.label,
      content: (
        <div className="space-y-4">
          {isGated ? (
            banner
          ) : sessions.length > 0 ? (
            <>
              {banner}
              <div className="grid gap-6 md:grid-cols-2">
                {sessions.map((session) => (
                  <SessionCard
                    key={session.id}
                    session={session}
                    tab={t}
                    highlighted={session.id === highlight}
                    returnTab={t.value}
                    sportLabel={`${config.emoji} ${config.name}`}
                    userRole={userRole}
                    userSignupStatus={userSignupStatusBySession.get(session.id) ?? null}
                  />
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground py-8 text-center">
              No upcoming {t.label.toLowerCase()}.
            </p>
          )}
        </div>
      ),
    };
  });

  // "All" tab: show sessions from non-gated tabs, plus a banner if any tabs are restricted
  const viewableSessions = sessionsWithCounts.filter((s) => {
    const access = tabAccess.find((a) => a.tab.value === s.session_type);
    return !access || !access.isGated;
  });

  // "All" tab banner: derived from restricted tabs' labels and highest unmet level
  const restrictedTabs = tabAccess.filter((a) => a.unmetLevel !== null);
  const allBanner = (() => {
    if (restrictedTabs.length === 0) return null;

    // Use the most restrictive (earliest in access level order) unmet level
    const highestRestriction = restrictedTabs.reduce((worst, a) => {
      const wIdx = ACCESS_LEVELS.indexOf(worst.unmetLevel!);
      const aIdx = ACCESS_LEVELS.indexOf(a.unmetLevel!);
      return aIdx < wIdx ? a : worst;
    });

    const unmetLevel = highestRestriction.unmetLevel!;
    const requiredRole = highestRestriction.tab.permissions[unmetLevel];
    const text = getBannerText(unmetLevel, requiredRole, !!userId);

    // Compose label: use tab name if only one, otherwise "some sessions"
    const label =
      restrictedTabs.length === 1 ? restrictedTabs[0]!.tab.label.toLowerCase() : "some sessions";

    const unrestrictedTabs = tabAccess.filter((a) => a.unmetLevel === null);
    const unrestrictedLabel =
      unrestrictedTabs.length > 2
        ? "other sessions"
        : unrestrictedTabs.map((a) => a.tab.label.toLowerCase()).join(" and ");

    if (!userId) {
      return <SignInToSignupBanner title={text.title(label)} message={text.message(label)} />;
    }

    return (
      <TeamAccessBanner
        requestStatus={accessRequestStatus}
        sport={sport}
        label={label}
        bannerMessage={`You can still sign up for ${unrestrictedLabel} without membership.`}
      />
    );
  })();

  const allOption = showAll
    ? {
        value: ALL_VALUE,
        label: "All",
        content: (
          <div className="space-y-4">
            {allBanner}
            {viewableSessions.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-2">
                {viewableSessions.map((session) => (
                  <SessionCard
                    key={session.id}
                    session={session}
                    tab={
                      tabByType.get(session.session_type) ??
                      getResolvedTab(config, session.session_type)
                    }
                    highlighted={session.id === highlight}
                    returnTab={ALL_VALUE}
                    sportLabel={`${config.emoji} ${config.name}`}
                    userRole={userRole}
                    userSignupStatus={userSignupStatusBySession.get(session.id) ?? null}
                  />
                ))}
              </div>
            ) : restrictedTabs.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                No upcoming sessions.
              </p>
            ) : null}
          </div>
        ),
      }
    : null;

  const filterOptions = allOption ? [allOption, ...typeOptions] : typeOptions;

  // Derive the active filter: from explicit ?tab=, from the session's type via ?session=, or fall back to "All" (or configured default)
  const scrollSession = scrollTo ? sessionsWithCounts.find((s) => s.id === scrollTo) : null;
  const resolvedValue = tab ?? scrollSession?.session_type;
  const validValues = filterOptions.map((o) => o.value);
  const fallback = config.defaultTab || (showAll ? ALL_VALUE : configTabs[0]?.value) || ALL_VALUE;
  const defaultValue = validValues.find((v) => v === resolvedValue) ?? fallback;

  return (
    <div className="space-y-4">
      <ReconcileSessionAccess
        role={userRole}
        ids={viewableSessions
          .filter((s) => userRole >= getResolvedTab(config, s.session_type).permissions.view)
          .map((s) => s.id)}
      />
      <ResolvedSchedule
        defaultValue={defaultValue}
        options={filterOptions}
        scrollTo={scrollTo}
        sport={sport}
      />
    </div>
  );
}

async function MyStatsGate({ sport, userId }: { sport: string; userId: string }) {
  const supabase = await createClient();
  const { role } = await getCachedUserSportRole(supabase, userId, sport);
  if (role < Role.user) return null;
  return <MyStatsButton sport={sport} />;
}

async function AdminButtonGate({ sport, userId }: { sport: string; userId: string }) {
  const supabase = await createClient();
  const { role } = await getCachedUserSportRole(supabase, userId, sport);
  if (role < Role.admin) return null;
  return <AdminButton sport={sport} />;
}

async function CalendarExportGate({
  sport,
  userId,
  config,
}: {
  sport: string;
  userId: string;
  config: ResolvedSportConfig;
}) {
  const supabase = await createClient();
  const { role } = await getCachedUserSportRole(supabase, userId, sport);
  const visibleTabs = config.tabs
    .filter((t) => getFirstUnmetLevel(t, role) !== AccessLevel.overview)
    .map((t) => ({ value: t.value, label: t.label }));
  return <CalendarExportButton sport={sport} userId={userId} tabs={visibleTabs} />;
}

export default async function SportAuthPage({
  params,
  searchParams,
}: {
  params: Promise<{ sport: string }>;
  searchParams: Promise<{ tab?: string; highlight?: string; session?: string }>;
}) {
  const { sport } = await params;
  const config = await getResolvedSportConfig(sport);
  if (!config) notFound();

  const { tab, highlight, session } = await searchParams;

  // ── Auth ───────────────────────────────────────────────────────
  // Middleware validates the JWT and forwards the user via request header.
  const user = await getUser();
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
  const isClientFetch = (await headers()).get("sec-fetch-dest") === "empty";

  return (
    <SportPageShell
      user={user}
      sport={sport}
      config={config}
      actions={
        user ? (
          <>
            <Suspense>
              <MyStatsGate sport={sport} userId={user.id} />
            </Suspense>
            <Suspense>
              <CalendarExportGate sport={sport} userId={user.id} config={config} />
            </Suspense>
            <Suspense>
              <AdminButtonGate sport={sport} userId={user.id} />
            </Suspense>
          </>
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

      {isClientFetch ? (
        <Suspense fallback={<ScheduleWhileLoading fallback={<LoadingContent />} />}>
          {sessions}
        </Suspense>
      ) : (
        sessions
      )}
    </SportPageShell>
  );
}
