"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import AttendanceView from "@/components/sports/session/session-views/attendance-view";
import ViewToggle from "@/components/sports/session/view-toggle";
import EditViewsDialog, {
  type EditViewsDialogHandle,
} from "@/components/sports/session/edit-views-dialog";
import { Button } from "@/components/ui/button";
import { BookOpen, Link as LinkIcon, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { participantScrollY, replaceParticipantUrl } from "../participant-scroll";
import {
  getSessionView,
  DEFAULT_VIEW_TYPE,
} from "@/components/sports/session/session-views/registry";
import { Role } from "@/config/config-resolver";
import { displayName } from "@/lib/format";
import type { SignupRow } from "@/components/sports/session/session-signups-table";
import type { StoredViewInstance } from "@/lib/supabase/types";

const SECTION_ANCHOR = "session-views";

function viewUrl(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("view", id);
  else url.searchParams.delete("view");
  url.hash = id ? SECTION_ANCHOR : "";
  return url;
}

interface SessionViewSectionProps {
  sport: string;
  sessionId: string;
  signups: SignupRow[];
  teamMemberIds: Set<string>;
  playerCap: number | null;
  currentUserId: string | null;
  viewData: StoredViewInstance[];
  preferDevotional: boolean;
  isSessionAdmin: boolean;
  userRole: Role;
}

/**
 * Client wrapper for the session views section on the session detail page.
 * The URL selects the active view. Without a `view` parameter, an enabled
 * devotional takes priority from session start until the end of the session day.
 *
 * - Empty viewData: shows full attendance table (no views configured yet).
 * - Non-empty, all disabled: shows collapsed hint (count + user's row).
 * - Non-empty, has enabled: shows view toggle + active view component.
 */
export default function SessionViewSection({
  sport,
  sessionId,
  signups,
  teamMemberIds,
  playerCap,
  currentUserId,
  viewData,
  preferDevotional,
  isSessionAdmin,
  userRole,
}: SessionViewSectionProps) {
  const requestedView = useSearchParams().get("view");
  const sectionRef = useRef<HTMLDivElement>(null);
  const editViewsRef = useRef<EditViewsDialogHandle>(null);

  // Scroll to section on mount if hash matches anchor
  useEffect(() => {
    if (
      window.location.hash === `#${SECTION_ANCHOR}` &&
      participantScrollY(window.history.state) === undefined
    ) {
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const copyViewLink = (instance: StoredViewInstance) => {
    navigator.clipboard.writeText(viewUrl(String(instance.id)).href).then(
      () => toast.success("Link copied to clipboard"),
      () => toast.error("Failed to copy link"),
    );
  };

  const DevoIcon = viewData.some((v) => v.type === "devotionalView") ? Pencil : Plus;
  const defaultViewAccess = getSessionView(DEFAULT_VIEW_TYPE)?.requiredAccess ?? Role.user;
  const adminButtons = isSessionAdmin ? (
    <div className="flex items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        className="text-xs h-7"
        onClick={() => editViewsRef.current?.openToType("devotionalView")}
      >
        <BookOpen className="h-3 w-3 sm:hidden" />
        <DevoIcon className="hidden sm:block h-3 w-3 sm:mr-1" />
        <span className="hidden sm:inline">Devo</span>
      </Button>
      <EditViewsDialog
        ref={editViewsRef}
        sport={sport}
        sessionId={sessionId}
        signups={signups}
        teamMemberIds={teamMemberIds}
        viewData={viewData}
      />
    </div>
  ) : null;

  const useDefaultView = viewData.length === 0;
  const accessibleViews = viewData.filter((v) => {
    const entry = getSessionView(v.type);
    return entry ? userRole >= entry.requiredAccess : false;
  });

  if (useDefaultView ? userRole < defaultViewAccess : accessibleViews.length === 0) return null;

  // From accessible views, filter to enabled ones for the toggle
  const enabledViews = accessibleViews.filter((v) => v.enabled !== false);
  const configuredViews = enabledViews.map((v) => ({ id: String(v.id), label: v.label }));
  const preferredInstance =
    requestedView !== null
      ? enabledViews.find((v) => String(v.id) === requestedView)
      : preferDevotional
        ? enabledViews.find((v) => v.type === "devotionalView")
        : undefined;
  const activeInstance = preferredInstance ?? enabledViews[0];
  const resolvedView = activeInstance ? String(activeInstance.id) : null;
  const View = activeInstance
    ? getSessionView(activeInstance.type)?.ViewComponent
    : useDefaultView
      ? AttendanceView
      : null;

  return (
    <div
      ref={sectionRef}
      id={SECTION_ANCHOR}
      className={useDefaultView ? "space-y-2 scroll-mt-4" : "space-y-4 scroll-mt-4"}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {configuredViews.length > 1 ? (
            <ViewToggle
              views={configuredViews}
              activeView={resolvedView}
              onViewChange={(id) => replaceParticipantUrl(viewUrl(id))}
            />
          ) : (
            <h2 className="font-semibold text-foreground">
              {configuredViews[0]?.label ?? "Attendance"}
            </h2>
          )}
          {activeInstance && isSessionAdmin && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-muted-foreground hover:text-foreground"
              onClick={() => copyViewLink(activeInstance)}
              title="Copy link to this view"
            >
              <LinkIcon className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
        {adminButtons}
      </div>

      {View ? (
        <View
          signups={signups}
          teamMemberIds={teamMemberIds}
          playerCap={playerCap}
          currentUserId={currentUserId}
          viewData={activeInstance ? activeInstance.data : null}
          isSessionAdmin={isSessionAdmin}
          sport={sport}
          sessionId={sessionId}
        />
      ) : configuredViews.length === 0 && userRole >= defaultViewAccess ? (
        <CollapsedAttendanceHint
          signups={signups}
          playerCap={playerCap}
          currentUserId={currentUserId}
        />
      ) : null}
    </div>
  );
}

function CollapsedAttendanceHint({
  signups,
  playerCap,
  currentUserId,
}: {
  signups: SignupRow[];
  playerCap: number | null;
  currentUserId: string | null;
}) {
  const confirmedCount = signups.filter((s) => s.status === "confirmed").length;
  const userSignup = currentUserId
    ? signups.find(
        (s) =>
          s.user_id === currentUserId && (s.status === "confirmed" || s.status === "waitlisted"),
      )
    : null;

  return (
    <div className="rounded-md border border-dashed border-muted px-3 py-2 space-y-1">
      <span className="text-xs text-muted-foreground">
        {confirmedCount} signed up{playerCap ? ` / ${playerCap}` : ""}
      </span>
      {userSignup && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{displayName(userSignup.profiles)}</span>
          <span className="text-xs">
            {userSignup.status === "confirmed" ? "✓ Signed up" : "⏳ Waitlisted"}
          </span>
        </div>
      )}
    </div>
  );
}
