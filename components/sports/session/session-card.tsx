"use client";

import { useEffect, useRef, useState } from "react";
import ParticipantLink from "@/components/sports/participant-link";
import { useSelectSessionPreview, useWarmSessionDetails } from "./session-preview";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/sports/badges";
import { emptySignupPreview } from "../signup/signup-summary-header";
import { CalendarDays, Clock, MapPin, Users } from "lucide-react";
import CountdownTimer from "@/components/sports/session/countdown-timer";
import { formatDate, formatTime } from "@/lib/format";
import { isSignupOpen } from "@/lib/signup-capacity";
import { cn } from "@/lib/utils";
import { sessionPillClassFromColor } from "@/lib/session-type-pill";
import { getSessionPath } from "@/lib/session-route";
import { sessionSummary } from "@/lib/session-summary";
import { Role, type SessionTab } from "@/config/config-resolver";
import { canView as checkCanView, canSignup as checkCanSignup } from "@/lib/tab-access";
import { ListPagination } from "@/components/shared/list-pagination";
import { PAGE_SIZE, clampPage, pageContaining, pageSlice, parsePage } from "@/lib/pagination";
import { rememberOpenedSession } from "@/lib/sport-storage";
import { SESSION_STATUS } from "@/lib/supabase/types";
import type { SignupStatus, SportSession } from "@/lib/supabase/types";
import type { ScheduleCard } from "@/lib/schedule-snapshot";

interface SessionCardProps {
  session: Omit<ScheduleCard, "signupStatus">;
  tab: SessionTab;
  highlighted?: boolean;
  userSignupStatus?: SignupStatus | null;
  returnTab?: string;
  userRole?: Role;
  sportLabel?: string;
  organizers?: string;
}

export function SessionCardGrid({
  cards: allCards,
  highlight,
  preload = false,
  focus,
  requestedPage,
  settled = true,
  ...props
}: Pick<SessionCardProps, "returnTab" | "sportLabel" | "organizers" | "userRole"> & {
  cards: { session: ScheduleCard; tab: SessionTab }[];
  highlight?: string | null;
  preload?: boolean;
  /**
   * Session whose page the list should show: a deep link, a just-created
   * session, or the one the user is coming back from. The schedule decides
   * which; the list only follows it.
   */
  focus?: string | null;
  /** `?page=` from the URL. Ignored when `focus` names a session in this list. */
  requestedPage?: string;
  /**
   * False while this schedule stands in for the settled one: a preview of a
   * pending navigation, or the server's inline render. Those never touch the URL.
   */
  settled?: boolean;
}) {
  const index = focus ? allCards.findIndex(({ session }) => session.id === focus) : -1;
  const focusPage = index < 0 ? null : pageContaining(index, PAGE_SIZE.schedule);
  const [page, setPage] = useState(() => focusPage ?? parsePage(requestedPage));

  // The session to show can arrive after the first render (the one the user is
  // coming back from is unknown while the server's HTML hydrates), so follow
  // it whenever it changes. Losing it leaves the page where it is.
  const [followed, setFollowed] = useState(focus);
  if (focus !== followed) {
    setFollowed(focus);
    if (focusPage !== null) setPage(focusPage);
  }

  const top = useRef<HTMLDivElement>(null);
  const current = clampPage(page, allCards.length, PAGE_SIZE.schedule);
  const cards = pageSlice(allCards, current, PAGE_SIZE.schedule);

  // The URL says which page is on screen, so a reload and the Back button
  // return to it. This also covers a page reached without the pagination
  // control: one followed from `focus`, or picked during a preview.
  useEffect(() => {
    if (settled) writePageToUrl(current);
  }, [settled, current]);

  function showPage(next: number) {
    setPage(next);
    // A session named in the URL decides the page on load, so it would win
    // over the page just chosen.
    if (settled) writePageToUrl(next, ["highlight", "session"]);
    top.current?.scrollIntoView({ block: "start" });
  }

  useWarmSessionDetails(cards, preload ? props.userRole : undefined);
  return (
    <div ref={top} className="scroll-mt-4 space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        {cards.map(({ session, tab }) => (
          <SessionCard
            key={session.id}
            {...props}
            session={session}
            tab={tab}
            highlighted={session.id === highlight}
            userSignupStatus={session.signupStatus}
          />
        ))}
      </div>
      {allCards.length > PAGE_SIZE.schedule && (
        <ListPagination
          page={current}
          total={allCards.length}
          pageSize={PAGE_SIZE.schedule}
          itemLabel="sessions"
          label="Upcoming sessions pages"
          onPageChange={showPage}
        />
      )}
    </div>
  );
}

/**
 * Puts the schedule page in `?page=` without a navigation. Does nothing unless
 * the address bar is on a schedule (a one-segment URL): the list can outlive
 * the page it belongs to for a moment while another page loads.
 *
 * @param drop - Other parameters to remove in the same write.
 */
function writePageToUrl(page: number, drop: string[] = []) {
  if (!/^\/[^/]+\/?$/.test(window.location.pathname)) return;
  const params = new URLSearchParams(window.location.search);
  if (page > 1) params.set("page", String(page));
  else params.delete("page");
  for (const name of drop) params.delete(name);
  const search = params.toString();
  const next = search ? `?${search}` : window.location.pathname;
  if (next === (window.location.search || window.location.pathname)) return;
  window.history.replaceState(null, "", next);
}

function getSignupStatus(session: Pick<SportSession, "status" | "signup_open" | "signup_close">): {
  label: string;
  variant: "default" | "secondary" | "outline" | "destructive";
} {
  if (session.status === SESSION_STATUS.cancelled)
    return { label: "Cancelled", variant: "destructive" };

  const now = new Date();
  const open = session.signup_open ? new Date(session.signup_open) : null;
  const close = session.signup_close ? new Date(session.signup_close) : null;

  if (open && now < open) return { label: "Opens soon", variant: "secondary" };
  if (close && now > close) return { label: "Closed", variant: "outline" };
  return { label: "Open", variant: "default" };
}

export default function SessionCard({
  session,
  tab,
  highlighted,
  userSignupStatus,
  returnTab,
  userRole,
  sportLabel,
  organizers,
}: SessionCardProps) {
  const isOpen = isSignupOpen(session);
  const selectPreview = useSelectSessionPreview();
  const status = getSignupStatus(session);
  const canView = userRole === undefined || checkCanView(tab, userRole);
  const canSignup = userRole === undefined || checkCanSignup(tab, userRole);
  const href = getSessionPath(session.sport, session.id, { fromTab: returnTab });
  const sessionTypeLabel = tab.label;
  const prefix = tab.defaultTitlePrefix ?? sessionTypeLabel;
  const fallbackTitle = `${prefix}: ${formatDate(session.date, "short", true)}`;
  const displayTitle = session.title || fallbackTitle;

  const isCancelled = session.status === SESSION_STATUS.cancelled;

  const card = (
    <Card
      className={cn(
        "relative flex h-full flex-col gap-2 overflow-hidden transition-shadow",
        canView && "hover:shadow-lg",
        !canView && "cursor-default",
        isCancelled && "opacity-60",
        highlighted && "ring-2 ring-info bg-status-info/50",
      )}
    >
      {canView && (
        <ParticipantLink
          href={href}
          onIntent={() => {
            void import("./session-view-section").catch((error) =>
              console.warn("Could not warm session views", error),
            );
          }}
          onNavigate={(event) => {
            selectPreview?.(sessionSummary(session, tab, sportLabel ?? session.sport, organizers), {
              href,
              role: userRole,
              counts:
                canSignup &&
                userRole !== undefined &&
                userRole >= Role.user &&
                emptySignupPreview(session),
              preventDefault: () => event.preventDefault(),
            });
            if (!returnTab) return;
            rememberOpenedSession(session.sport, { sessionId: session.id, tab: returnTab });
          }}
          className="absolute inset-0 z-10"
          aria-label={`View ${displayTitle} details`}
        />
      )}
      <CardHeader className="relative z-20 pb-0 pointer-events-none">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-2">
            <CardTitle className="text-xl leading-tight">{displayTitle}</CardTitle>
            <Badge
              variant="outline"
              className={cn(
                "rounded-full border font-normal shadow-none",
                sessionPillClassFromColor(tab.sessionPillColor),
              )}
            >
              {sessionTypeLabel}
            </Badge>
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-2">
            {(userSignupStatus === "confirmed" ||
              userSignupStatus === "waitlisted" ||
              userSignupStatus === "declined") && <StatusBadge status={userSignupStatus} />}
            {canSignup && (
              <Badge variant={status.variant} className="shrink-0">
                {status.label}
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="relative z-20 flex flex-1 flex-col space-y-1.5 text-sm text-muted-foreground pointer-events-none">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 shrink-0" />
          <span className="font-semibold">{formatDate(session.date, "short", true)}</span>
        </div>
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 shrink-0" />
          <span className="font-semibold">
            {formatTime(session.time_start)} – {formatTime(session.time_end)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 shrink-0" />
          <span>{session.location_name}</span>
        </div>
        {canSignup && !session.countStale && (
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 shrink-0" />
            <span>
              {session.signup_count}
              {session.player_cap ? ` / ${session.player_cap}` : " signed up"}
            </span>
          </div>
        )}
        {canSignup && !isCancelled && session.signup_open && session.signup_close && (
          <CountdownTimer
            openTime={session.signup_open}
            closeTime={session.signup_close}
            isFormOpen={isOpen}
          />
        )}
      </CardContent>
    </Card>
  );

  return (
    <div id={`session-${session.id}`} className="block h-full">
      {card}
    </div>
  );
}
