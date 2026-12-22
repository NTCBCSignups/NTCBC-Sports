"use client";

import { useState, type ReactNode } from "react";
import { Ban, History, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { getFacilitatorOptions } from "@/lib/actions/sessions";
import type { SessionDetail } from "@/lib/session-detail-cache";
import type { SessionSummary } from "@/lib/session-summary";
import { isSignupOpen } from "@/lib/signup-capacity";
import { isPastSessionDate } from "@/lib/timezone";
import { LinkifyText } from "@/components/shared/linkify-text";
import AdminButton from "../admin/admin-button";
import SignupButton from "../signup/signup-button";
import TeamAccessBanner from "../signup/team-access-banner";
import SignInToSignupBanner from "../signup/sign-in-to-signup-banner";
import StatusBanner from "../status-banner";
import CancelSessionButton from "./cancel-session-button";
import RestoreSessionButton from "./restore-session-button";
import FacilitatorPicker from "./facilitator-picker";
import { SessionFormDialog } from "./session-form";
import SessionScreen from "./session-screen";

function pastResponse(status: SessionDetail["signupStatus"], signedIn: boolean) {
  if (!signedIn) return "Sign-ups are closed.";
  const closed = " Responses can no longer be changed.";
  if (status === "confirmed") return `You were signed up for this session.${closed}`;
  if (status === "waitlisted") return `You were on the waitlist for this session.${closed}`;
  if (status === "declined") return `You marked yourself as unable to join.${closed}`;
  return "You did not sign up for this session.";
}

export default function SessionPageView({
  detail,
  summary,
  children,
}: {
  detail: SessionDetail;
  summary: SessionSummary;
  children: ReactNode;
}) {
  const { page, sport, sessionId, signupStatus } = detail;
  const [users, setOptions] = useState<{ id: string; name: string; isTeamMember: boolean }[]>();
  const [loading, setLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState<string>();
  async function loadOptions() {
    if (!page?.admin || users || loading) return;
    setLoading(true);
    setDirectoryError(undefined);
    try {
      const result = await getFacilitatorOptions(sport);
      if (result.users) setOptions(result.users);
      else throw new Error(result.error);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not load facilitators";
      setDirectoryError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }
  const canSignup =
    page && (detail.userRole >= page.signupRole || page.requestStatus === "approved");
  // Once the session's day has ended it is a record, not something to respond to.
  const past = isPastSessionDate(detail.sessionDate);
  return (
    <SessionScreen
      summary={summary}
      navActions={page?.admin && <AdminButton sport={sport} />}
      management={
        page &&
        detail.isSessionAdmin &&
        !summary.cancelled && (
          <div className="flex items-center gap-2">
            {page.editor && (
              <SessionFormDialog
                session={page.editor.session}
                sport={sport}
                sessionTabs={page.editor.tabs}
                sportUsers={page.admin ? users : undefined}
                onOpen={loadOptions}
              />
            )}
            <CancelSessionButton sport={sport} sessionId={sessionId} variant="full" />
            {page.admin && (
              <FacilitatorPicker
                sport={sport}
                sessionId={sessionId}
                currentFacilitatorId={page.facilitatorId ?? null}
                displayName={page.facilitatorName}
                sportUsers={users ?? []}
                emptyMessage={directoryError ?? (loading ? "Loading facilitators…" : undefined)}
                onOpen={loadOptions}
              />
            )}
          </div>
        )
      }
      facilitator={
        page?.facilitator &&
        !page.admin && (
          <StatusBanner
            variant="info"
            icon={<ShieldCheck className="h-5 w-5 shrink-0 mt-0.5" />}
            title="You are a facilitator for this session"
            message="You can edit session details, cancel, and manage views."
          />
        )
      }
    >
      {page?.notes && (
        <div className="text-sm text-muted-foreground whitespace-pre-line break-words overflow-hidden">
          <p>
            <LinkifyText>{page.notes}</LinkifyText>
          </p>
        </div>
      )}
      {summary.cancelled && (
        <StatusBanner
          variant="destructive"
          icon={<Ban className="h-5 w-5 shrink-0 mt-0.5" />}
          title="Session cancelled"
          message={`${page?.cancellationReason ? page.cancellationReason.replace(/\.?$/, ". ") : ""}You can no longer sign up for this session.`}
        >
          {page?.admin && (
            <RestoreSessionButton sport={sport} sessionId={sessionId} variant="full" />
          )}
        </StatusBanner>
      )}
      <div className="space-y-6">
        {page && past && !summary.cancelled && (
          <StatusBanner
            variant="info"
            icon={<History className="h-5 w-5 shrink-0 mt-0.5" />}
            title="This session has ended"
            message={pastResponse(signupStatus, !!detail.currentUserId)}
          />
        )}
        {page &&
          !past &&
          (canSignup ? (
            <SignupButton
              key={`${sessionId}:${signupStatus}`}
              sessionId={sessionId}
              isEligible
              showStatusText={false}
              userSignupStatus={signupStatus}
              signupConfirmationDialog={page.confirmation}
              isOpen={
                !summary.cancelled &&
                !!summary.signup_open &&
                !!summary.signup_close &&
                isSignupOpen({
                  signup_open: summary.signup_open,
                  signup_close: summary.signup_close,
                })
              }
            />
          ) : detail.currentUserId ? (
            <TeamAccessBanner
              key={page.requestStatus ?? "unrequested"}
              sport={sport}
              label={summary.tabLabel.toLowerCase()}
              requestStatus={page.requestStatus}
            />
          ) : (
            <SignInToSignupBanner />
          ))}
        {children}
      </div>
    </SessionScreen>
  );
}
