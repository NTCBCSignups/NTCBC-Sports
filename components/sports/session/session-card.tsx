"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
  sport,
  focus,
  requestedPage,
  syncUrl = true,
  ...props
}: Pick<SessionCardProps, "returnTab" | "sportLabel" | "organizers" | "userRole"> & {
  cards: { session: ScheduleCard; tab: SessionTab }[];
  highlight?: string | null;
  preload?: boolean;
  sport: string;
  /** Session the page should open on (a deep link or a just-created session). */
  focus?: string | null;
  /** `?page=` from the URL. Ignored when `focus` names a session in this list. */
  requestedPage?: string;
  /** False while this schedule is only a preview of a pending navigation. */
  syncUrl?: boolean;
}) {
  const pageOf = (id: string | null | undefined) => {
    const index = id ? allCards.findIndex(({ session }) => session.id === id) : -1;
    return index < 0 ? null : pageContaining(index, PAGE_SIZE.schedule);
  };
  const [page, setPage] = useState(() => pageOf(focus) ?? parsePage(requestedPage));
  const top = useRef<HTMLDivElement>(null);
  // A page chosen here that the URL does not say yet: one restored from the
  // last opened session, or one picked while the schedule was only a preview.
  const unwrittenPage = useRef<number | null>(null);
  const current = clampPage(page, allCards.length, PAGE_SIZE.schedule);
  const cards = pageSlice(allCards, current, PAGE_SIZE.schedule);

  // Coming back from a session scrolls to its card (see SessionFilter), so the
  // card's page has to be showing before that scroll looks for it. Child layout
  // effects run before the parent's effect, and the storage entry is still there.
  useLayoutEffect(() => {
    if (focus) return;
    try {
      const stored = sessionStorage.getItem(`last-session:${sport}`);
      const last = stored ? (JSON.parse(stored) as { sessionId?: string; tab?: string }) : null;
      const index =
        last?.tab === props.returnTab
          ? allCards.findIndex(({ session }) => session.id === last?.sessionId)
          : -1;
      if (index >= 0) {
        const restored = pageContaining(index, PAGE_SIZE.schedule);
        setPage(restored);
        unwrittenPage.current = restored;
      }
    } catch {
      // Unreadable storage only means the list opens on its first page.
    }
    // Runs once per mount: the tab's grid remounts whenever the tab changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally mount-only, see above
  }, []);

  // Without this the restored page lives only in component state, so a reload
  // or the browser's Back button would open page one. It runs after the layout
  // effect above, and again when a preview becomes the real page.
  useEffect(() => {
    const unwritten = unwrittenPage.current;
    if (!syncUrl || unwritten === null) return;
    unwrittenPage.current = null;
    writePageToUrl(unwritten);
  }, [syncUrl]);

  function showPage(next: number) {
    setPage(next);
    if (syncUrl) writePageToUrl(next);
    else unwrittenPage.current = next;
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
 * Puts the schedule page in `?page=` without a navigation, so a reload and the
 * Back button return to it. Does nothing unless the address bar is on a
 * schedule (a one-segment URL): the grid can outlive the page it belongs to
 * for a moment while another page loads.
 */
function writePageToUrl(page: number) {
  if (!/^\/[^/]+\/?$/.test(window.location.pathname)) return;
  const params = new URLSearchParams(window.location.search);
  if (page > 1) params.set("page", String(page));
  else params.delete("page");
  // A session named in the URL decides the page on load, so it would win.
  params.delete("highlight");
  params.delete("session");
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
            sessionStorage.setItem(
              `last-session:${session.sport}`,
              JSON.stringify({ sessionId: session.id, tab: returnTab }),
            );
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
