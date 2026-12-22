"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { AccessLevel, Role, getResolvedTab, type SessionTab } from "@/config/config-resolver";
import { scheduleFilters, type SavedSchedule } from "@/lib/schedule-snapshot";
import { forgetOpenedSession } from "@/lib/sport-storage";
import { ACCESS_LEVELS, getFirstUnmetLevel } from "@/lib/tab-access";
import { getTodayInSportTimezone } from "@/lib/timezone";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { useOpenedSession } from "@/hooks/use-opened-session";
import AdminButton from "../admin/admin-button";
import SportPageShell from "../sport-page-shell";
import TeamAccessBanner from "../signup/team-access-banner";
import SignInToSignupBanner from "../signup/sign-in-to-signup-banner";
import CalendarExportButton from "./calendar-export-button";
import MyStatsButton from "./my-stats-button";
import PastSessionsButton from "./past-sessions-button";
import { SessionCardGrid } from "./session-card";
import SessionFilter from "./session-filter";

const accessCopy = {
  overview: { teamTitle: "Team members only", action: "view and sign up for" },
  view: { teamTitle: "Team access required", action: "view details and sign up for" },
  signup: { teamTitle: "Team access required to sign up", action: "sign up for" },
};

export type ScheduleQuery = {
  tab?: string;
  highlight?: string;
  session?: string;
  /** `?page=` as the address has it now. */
  page?: string;
  /**
   * `?tab=` as the address has it now, when that can differ from `tab`: a tab
   * switch rewrites the address before the server's query catches up.
   */
  addressTab?: string;
};

export default function SchedulePageView({
  snapshot,
  sport,
  query,
  live = false,
  settled = true,
  onSelectTab,
}: {
  snapshot: SavedSchedule;
  sport: string;
  query: ScheduleQuery;
  live?: boolean;
  /**
   * False while this view stands in for the settled schedule: a preview of a
   * pending navigation, or the server's inline render that the navigation
   * surface replaces. A stand-in shows the same page but never scrolls, writes
   * the URL or forgets the opened session; the settled view does that once.
   */
  settled?: boolean;
  onSelectTab?: (value: string) => void;
}) {
  const { sportLabel, description, organizers, userId, role, tabs, notes, waiverLink } = snapshot;
  const today = getTodayInSportTimezone();
  const cards = snapshot.cards.flatMap((session) => {
    if (session.sport !== sport || session.date < today) return [];
    const tab = getResolvedTab({ id: sport, tabs }, session.session_type);
    return role >= tab.permissions.overview ? [{ session, tab }] : [];
  });
  const requested =
    query.tab ?? cards.find(({ session }) => session.id === query.session)?.tab.value;
  const { filters, active } = scheduleFilters(snapshot, cards, requested);
  // `?page=` belongs to the tab the address is on. Any other tab starts on its
  // first page when it is opened, including the tab the server rendered.
  const pagedTab = filters.some(({ value }) => value === query.addressTab)
    ? query.addressTab
    : active;

  // Coming back to a session: one named in the URL, or the one last opened
  // from the tab on screen. This view is the only place that decides it. Each
  // list is told which session to show (`focus` below) and renders that page;
  // once that has happened, the effect scrolls to the card and forgets the
  // opened session, so it is used for one return only.
  const opened = useOpenedSession(sport);
  const openedFrom = (tab: string) => (opened?.tab === tab ? opened.sessionId : undefined);
  const returnTo = query.session ?? openedFrom(active ?? "all");
  const [returned, setReturned] = useState(false);
  useEffect(() => {
    if (!settled || returned) return;
    // A frame later: when a navigation lands, the settled schedule can still
    // be hidden while this effect runs.
    const frame = requestAnimationFrame(() => {
      if (returnTo) {
        document.getElementById(`session-${returnTo}`)?.scrollIntoView({ block: "center" });
      }
      setReturned(true);
      forgetOpenedSession(sport);
    });
    return () => cancelAnimationFrame(frame);
  }, [settled, returned, returnTo, sport]);
  const access = tabs.map((tab) => ({ tab, unmet: getFirstUnmetLevel(tab, role) }));

  function banner(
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
    return userId ? (
      <TeamAccessBanner
        key={snapshot.requestStatus ?? "unrequested"}
        requestStatus={snapshot.requestStatus}
        sport={sport}
        label={label}
        bannerMessage={memberMessage ?? message}
      />
    ) : (
      <SignInToSignupBanner
        title={
          teamOnly
            ? teamTitle
            : `Sign in to ${level === AccessLevel.signup ? "sign up for" : "view"} ${label}`
        }
        message={message}
      />
    );
  }
  function allBanner() {
    const restricted = access.flatMap(({ tab, unmet }) => (unmet ? [{ tab, unmet }] : []));
    const [first] = restricted.sort(
      (a, b) => ACCESS_LEVELS.indexOf(a.unmet) - ACCESS_LEVELS.indexOf(b.unmet),
    );
    const open = access.filter((a) => !a.unmet).map((a) => a.tab.label.toLowerCase());
    return (
      first &&
      banner(
        first.tab,
        first.unmet,
        restricted.length === 1 ? first.tab.label.toLowerCase() : "some sessions",
        `You can still sign up for ${open.length > 2 ? "other sessions" : open.join(" and ")} without membership.`,
      )
    );
  }
  const options = filters.map(({ value, label, rows, tab }) => {
    const name = tab ? label.toLowerCase() : "sessions";
    const unmet = tab && getFirstUnmetLevel(tab, role);
    const notice = !tab
      ? allBanner()
      : unmet && (rows.length || unmet === AccessLevel.overview)
        ? banner(tab, unmet, name)
        : null;
    return {
      value,
      label,
      content: (
        <div className="space-y-4">
          {notice}
          {rows.length ? (
            <SessionCardGrid
              preload={live}
              cards={rows}
              focus={query.session ?? query.highlight ?? openedFrom(value)}
              requestedPage={value === pagedTab ? query.page : undefined}
              settled={settled}
              returnTab={value}
              sportLabel={sportLabel}
              organizers={organizers}
              highlight={query.highlight}
              userRole={role}
            />
          ) : (
            !notice && (
              <p className="text-sm text-muted-foreground py-8 text-center">No upcoming {name}.</p>
            )
          )}
        </div>
      ),
    };
  });
  return (
    <SportPageShell
      title={sportLabel}
      description={description}
      actions={
        userId && (
          <>
            {role >= Role.user && <PastSessionsButton sport={sport} />}
            {role >= Role.user && <MyStatsButton sport={sport} />}
            <CalendarExportButton
              sport={sport}
              userId={userId}
              tabs={access.filter((a) => a.unmet !== AccessLevel.overview).map((a) => a.tab)}
            />
            {role >= Role.admin && <AdminButton sport={sport} />}
          </>
        )
      }
    >
      {notes && notes.length > 0 && (
        <Accordion type="single" collapsible>
          <AccordionItem
            value="important-notes"
            className="border-b! rounded-lg border bg-card px-4 overflow-hidden"
          >
            <AccordionTrigger className="font-semibold text-foreground hover:no-underline">
              <span className="flex items-center gap-2">
                <span>📌</span>Important Notes
              </span>
            </AccordionTrigger>
            <AccordionContent>
              <ul className="space-y-2.5 text-muted-foreground">
                {notes.map((note) => (
                  <li key={note} className="flex items-start text-sm">
                    <div className="w-1.5 h-1.5 bg-muted-foreground/40 rounded-full mr-3 mt-1.5 shrink-0" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
              {waiverLink && (
                <Button asChild variant="outline" size="sm" className="mt-4">
                  <a href={waiverLink} target="_blank" rel="noopener noreferrer">
                    <ArrowUpRight className="h-4 w-4" />
                    View the waiver
                  </a>
                </Button>
              )}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}
      <SessionFilter defaultValue={active ?? "all"} options={options} onSelectTab={onSelectTab} />
    </SportPageShell>
  );
}
