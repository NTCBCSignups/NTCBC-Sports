import { Suspense } from "react";
import NavigationBoundary from "@/components/sports/navigation-boundary";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUser, getUserSportRole } from "@/lib/supabase/user";
import { Ban, Clock, ShieldCheck, UserStar } from "lucide-react";
import SessionScreen from "@/components/sports/session/session-screen";
import ParticipantFreshness from "@/components/sports/participant-freshness";
import SignupButton from "@/components/sports/signup/signup-button";
import TeamAccessBanner from "@/components/sports/signup/team-access-banner";
import SignInToSignupBanner from "@/components/sports/signup/sign-in-to-signup-banner";
import CancelSessionButton from "@/components/sports/session/cancel-session-button";
import RestoreSessionButton from "@/components/sports/session/restore-session-button";
import FacilitatorPicker from "@/components/sports/session/facilitator-picker";
import { SessionFormDialog as SessionDialog } from "@/components/sports/session/session-form";
import StatusBanner from "@/components/sports/status-banner";
import { LinkifyText } from "@/components/ui/linkify-text";
import AdminButton from "@/components/sports/admin/admin-button";
import { isSignupOpen } from "@/lib/signup-capacity";
import {
  ResolvedSessionViews,
  SessionViewsLoading,
} from "@/components/sports/session/session-preview";
import CountdownTimer from "@/components/sports/session/countdown-timer";
import LocalTimestamp from "@/components/sports/local-timestamp";

import {
  getResolvedTab,
  Role,
  AccessLevel,
  type SignupConfirmationDialog,
} from "@/config/config-resolver";
import { getResolvedSportConfig } from "@/lib/get-sport-config";
import { isSessionDayAfterStart } from "@/lib/timezone";
import { sessionSummary } from "@/lib/session-summary";
import {
  getSession,
  getSessionSignups,
  getSportUsers,
  getTeamMembers,
  getUserSignupStatus,
  getUserAccessRequestStatus,
} from "@/lib/get-data";
import type { User } from "@supabase/supabase-js";
import { SESSION_STATUS, type SportSession, type StoredViewInstance } from "@/lib/supabase/types";

export const unstable_dynamicStaleTime = 300;

async function SessionManagement({
  sport,
  session,
  tabs,
  defaultTab,
  isAdmin,
}: {
  sport: string;
  session: SportSession;
  tabs: { value: string; label: string }[];
  defaultTab?: string;
  isAdmin: boolean;
}) {
  const sportUsers = isAdmin ? await getSportUsers(sport) : undefined;
  return (
    <div className="flex items-center gap-2">
      <SessionDialog
        sport={sport}
        sessionTabs={tabs}
        defaultTab={defaultTab}
        session={session}
        sportUsers={sportUsers}
      />
      <CancelSessionButton sport={sport} sessionId={session.id} variant="full" />
      {sportUsers && (
        <FacilitatorPicker
          sport={sport}
          sessionId={session.id}
          currentFacilitatorId={session.facilitator_id}
          sportUsers={sportUsers}
        />
      )}
    </div>
  );
}

async function SessionSignupsContent({
  sessionId,
  sport,
  user,
  isOpen,
  userRole,
  signupRole,
  playerCap,
  viewData,
  preferDevotional,
  isSessionAdmin,
  tabLabel,
  signupConfirmationDialog,
}: {
  sessionId: string;
  sport: string;
  user: User | null;
  isOpen: boolean;
  userRole: Role;
  signupRole: Role;
  playerCap: number | null;
  viewData: StoredViewInstance[];
  preferDevotional: boolean;
  isSessionAdmin: boolean;
  tabLabel: string;
  signupConfirmationDialog?: SignupConfirmationDialog;
}) {
  const userId = user?.id ?? null;
  const canSignup = userRole >= signupRole;
  const needsTeamAccess = !!user && userRole < signupRole;

  // Without configured views the only possible view is signed-in attendance.
  const needsViews = !!user || viewData.length > 0;
  const [views, userSignupStatus, accessRequestStatus] = await Promise.all([
    needsViews ? Promise.all([getSessionSignups(sessionId), getTeamMembers(sport)]) : null,
    userId ? getUserSignupStatus(userId, sessionId) : Promise.resolve(null),
    needsTeamAccess ? getUserAccessRequestStatus(userId!, sport) : Promise.resolve(null),
  ]);

  const requestApproved = accessRequestStatus === "approved";
  const showTeamGate = needsTeamAccess && !requestApproved;
  const showSignupButton = canSignup || requestApproved;

  // Only pass the dialog config if the user's role is at or below the configured maxRole
  const activeDialog =
    signupConfirmationDialog && !!user && userRole <= signupConfirmationDialog.maxRole
      ? signupConfirmationDialog
      : undefined;

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        {!user && signupRole > userRole && <SignInToSignupBanner />}
        {showTeamGate && (
          <TeamAccessBanner
            requestStatus={accessRequestStatus}
            sport={sport}
            label={tabLabel.toLowerCase()}
          />
        )}

        {showSignupButton && (
          <SignupButton
            key={`${sessionId}:${userSignupStatus}`}
            sessionId={sessionId}
            isOpen={isOpen}
            userSignupStatus={userSignupStatus}
            isEligible
            showStatusText={false}
            signupConfirmationDialog={activeDialog}
          />
        )}
      </div>

      {views && (
        <ResolvedSessionViews
          detail={{
            sport,
            sessionId,
            signups: views[0],
            teamMemberIds: views[1],
            playerCap,
            currentUserId: userId,
            viewData,
            preferDevotional,
            isSessionAdmin,
            userRole,
            signupStatus: userSignupStatus,
          }}
        />
      )}
    </div>
  );
}

export default async function SessionDetailPage({
  params,
}: {
  params: Promise<{ sport: string; id: string }>;
}) {
  const { sport, id } = await params;
  const [supabase, user] = await Promise.all([createClient(), getUser()]);
  const [config, session, roleResult] = await Promise.all([
    getResolvedSportConfig(sport),
    getSession(id),
    user
      ? getUserSportRole(supabase, user.id, sport)
      : Promise.resolve({ role: Role.anon, isAdmin: false, isTeamMember: false }),
  ]);
  if (!config) notFound();
  const sessionTabs = config.tabs.map((tab) => ({ value: tab.value, label: tab.label }));

  // Redirect to sport page if session doesn't exist or user lacks view access
  const tab = getResolvedTab(config, session?.session_type ?? "");
  const userRole = user ? roleResult.role : Role.anon;

  if (!session || session.sport !== sport || userRole < tab.permissions[AccessLevel.view]) {
    redirect(`/${sport}`);
  }

  const isAdmin = userRole >= tab.permissions[AccessLevel.admin];
  const isFacilitator = !!user && session.facilitator_id === user.id;
  const isSessionAdmin = isAdmin || isFacilitator;

  const isOpen = session.status !== SESSION_STATUS.cancelled && isSignupOpen(session);

  return (
    <SessionScreen
      summary={sessionSummary(session, tab, `${config.emoji} ${config.name}`)}
      navActions={isAdmin ? <AdminButton sport={sport} /> : null}
      management={
        isSessionAdmin &&
        session.status !== SESSION_STATUS.cancelled && (
          <Suspense fallback={null}>
            <SessionManagement
              sport={sport}
              session={session}
              tabs={sessionTabs}
              defaultTab={config.defaultTab}
              isAdmin={isAdmin}
            />
          </Suspense>
        )
      }
      facilitator={
        isFacilitator &&
        !isAdmin && (
          <StatusBanner
            variant="info"
            icon={<ShieldCheck className="h-5 w-5 shrink-0 mt-0.5" />}
            title="You are a facilitator for this session"
            message="You can edit session details, cancel, and manage views."
          />
        )
      }
      locationDetails={
        session.location_maps_link ? (
          <a
            href={session.location_maps_link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            {session.location_name}
            <br />
            {session.location_address}
          </a>
        ) : (
          <>
            {session.location_name}
            <br />
            {session.location_address}
          </>
        )
      }
      extraFields={
        <div className="space-y-2 mt-2 sm:mt-0">
          <div className="flex items-start gap-2">
            <UserStar className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
            <div className="flex flex-col">
              <span className="font-medium text-foreground">Leaders</span>
              <span className="text-muted-foreground">{config.organizers}</span>
            </div>
          </div>
          {session.signup_open && session.signup_close && (
            <div className="flex items-start gap-2">
              <Clock className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
              <div className="flex flex-col">
                <span className="font-medium text-foreground">Sign-ups open from</span>
                <span className="text-muted-foreground">
                  <LocalTimestamp date={session.signup_open} weekday="long" />
                </span>
                <span className="text-muted-foreground">
                  <LocalTimestamp date={session.signup_close} weekday="long" />
                </span>
              </div>
            </div>
          )}
          {session.signup_open && session.signup_close && (
            <CountdownTimer
              openTime={session.signup_open}
              closeTime={session.signup_close}
              isFormOpen={isOpen}
            />
          )}
        </div>
      }
    >
      <ParticipantFreshness fetchedAt={Date.now()} />

      {session.notes && (
        <div className="text-sm text-muted-foreground whitespace-pre-line break-words overflow-hidden">
          <p>
            <LinkifyText>{session.notes}</LinkifyText>
          </p>
        </div>
      )}

      {session.status === SESSION_STATUS.cancelled && (
        <StatusBanner
          variant="destructive"
          icon={<Ban className="h-5 w-5 text-destructive shrink-0 mt-0.5" />}
          title="Session cancelled"
          message={
            <>
              {session.status_notes && (
                <>
                  {session.status_notes}
                  {session.status_notes.endsWith(".") ? " " : ". "}
                </>
              )}
              You can no longer sign up for this session.
            </>
          }
        >
          {isAdmin && <RestoreSessionButton sport={sport} sessionId={session.id} variant="full" />}
        </StatusBanner>
      )}

      <NavigationBoundary fallback={<SessionViewsLoading id={id} role={userRole} />}>
        <SessionSignupsContent
          sessionId={session.id}
          sport={sport}
          user={user}
          isOpen={isOpen}
          userRole={userRole}
          signupRole={tab.permissions[AccessLevel.signup]}
          playerCap={session.player_cap}
          viewData={Array.isArray(session.alt_session_views) ? session.alt_session_views : []}
          preferDevotional={isSessionDayAfterStart(session.date, session.time_start)}
          isSessionAdmin={isSessionAdmin}
          tabLabel={tab.label}
          signupConfirmationDialog={tab.signupConfirmationDialog}
        />
      </NavigationBoundary>
    </SessionScreen>
  );
}
