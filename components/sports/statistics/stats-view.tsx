"use client";

import { useCallback, useMemo, useState } from "react";
import { CalendarX } from "lucide-react";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CollapsibleSection } from "@/components/shared/collapsible-section";
import type { StatsData } from "@/lib/get-statistics";
import {
  TIME_RANGES,
  type ParticipationState,
  type TimeRangeWeeks,
  classificationWindows,
  classifyPlayers,
  computeCalendarCorrelation,
  computeCalendarStats,
  computePlayers,
  computeSessionTotals,
  countByCategory,
  emptyPlayerSummary,
  firstActiveDates,
  formatSessionSpan,
  sessionsInRange,
} from "./compute";
import CalendarUsageSection from "./components/calendar-usage-section";
import MetricTile from "./components/metric-tile";
import PersonalSummary from "./components/personal-summary";
import PlayerDirectory from "./components/player-directory";
import SessionsChart from "./components/sessions-chart";
import TypeFilter from "./components/type-filter";

// ── Types ────────────────────────────────────────────────────────

export type StatsMode = "all" | "personal";

interface StatsViewProps {
  sport: string;
  data: StatsData;
  /** Initial mode: "all" = every player (admins), "personal" = just this user. */
  defaultMode?: StatsMode;
  /** The signed-in user, whose numbers the personal view shows. */
  userId: string;
  /** Title override (defaults to "Statistics" for all, "My Stats" for personal) */
  title?: string;
  /** When true, shows a toggle to switch between the personal and all-players views. */
  canToggleMode?: boolean;
}

// ── Component ────────────────────────────────────────────────────

export default function StatsView({
  sport,
  data,
  defaultMode = "all",
  userId,
  title,
  canToggleMode,
}: StatsViewProps) {
  const [activeMode, setActiveMode] = useState<StatsMode>(defaultMode);
  const isPersonal = activeMode === "personal";
  // Empty = all types; otherwise any number of types can be combined.
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [timeRange, setTimeRange] = useState<TimeRangeWeeks>(12);

  const typeLabel = useCallback((type: string) => data.typeLabels[type] ?? type, [data.typeLabels]);

  const sessionTypes = useMemo(
    () => [...new Set(data.sessions.map((s) => s.sessionType))].sort(),
    [data.sessions],
  );

  // ── Derived data ───────────────────────────────────────────────

  // Who is a regular, a newcomer and so on is decided from every session of
  // the types in view, never from the time range. Switching 4W / 12W / All
  // changes which sessions and players are shown, not what the groups mean.
  const groups = useMemo(() => {
    const reference = sessionsInRange(data.sessions, {
      weeks: 0,
      types: typeFilter,
      today: data.today,
    });
    return {
      categories: classifyPlayers(reference, data.signupRows, firstActiveDates(data.signupRows)),
      windows: classificationWindows(reference.length),
    };
  }, [data.sessions, data.signupRows, data.today, typeFilter]);

  // One list of sessions scopes everything below.
  const view = useMemo(() => {
    const sessions = sessionsInRange(data.sessions, {
      weeks: timeRange,
      types: typeFilter,
      today: data.today,
    });
    const players = computePlayers(sessions, data.signupRows, groups.categories);
    const legendStates: ParticipationState[] = [
      "signedUp",
      ...(players.some((p) => p.waitlisted > 0) ? (["waitlisted"] as const) : []),
      "droppedOut",
      "none",
    ];
    return {
      sessions,
      players,
      legendStates,
      totals: computeSessionTotals(sessions, data.signupRows),
      counts: countByCategory(players),
      // More than one session type in view: name the type wherever a session is shown.
      showType: new Set(sessions.map((s) => s.sessionType)).size > 1,
    };
  }, [data.sessions, data.signupRows, data.today, timeRange, typeFilter, groups]);

  const calendar = useMemo(() => {
    const rows = isPersonal
      ? data.calendarUsage.filter((r) => r.userId === userId)
      : data.calendarUsage;
    return {
      stats: computeCalendarStats(rows),
      correlation: isPersonal
        ? null
        : computeCalendarCorrelation(data.signupRows, data.calendarUsage, data.users),
    };
  }, [data.calendarUsage, data.signupRows, data.users, isPersonal, userId]);

  // Names the time range and types in view. The lists go back to their first
  // page when it changes, and stay put when the same view is only refreshed.
  const scope = `${timeRange}:${typeFilter.join(",")}`;

  const { sessions, players, counts } = view;
  const { windows } = groups;
  const span = formatSessionSpan(sessions);
  const subtitle = span
    ? `${span} · ${sessions.length} ${sessions.length === 1 ? "session" : "sessions"}`
    : "No sessions in this period";

  // ── Render ─────────────────────────────────────────────────────

  return (
    <TooltipProvider delayDuration={100}>
      <section className="space-y-6">
        {/* Header: title, then one row of filters that scopes everything below */}
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold text-foreground">
                {title ?? (isPersonal ? "My Stats" : "Statistics")}
              </h2>
              {canToggleMode && (
                <div className="flex items-center gap-2">
                  <Switch
                    id="stats-mode-toggle"
                    checked={activeMode === "all"}
                    onCheckedChange={(checked) => setActiveMode(checked ? "all" : "personal")}
                  />
                  <Label htmlFor="stats-mode-toggle" className="text-xs text-muted-foreground">
                    All players
                  </Label>
                </div>
              )}
            </div>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={String(timeRange)}
              onValueChange={(next) => {
                const range = TIME_RANGES.find((r) => String(r.weeks) === next);
                if (range) setTimeRange(range.weeks);
              }}
              aria-label="Time range"
            >
              {TIME_RANGES.map((r) => (
                <ToggleGroupItem
                  key={r.weeks}
                  value={String(r.weeks)}
                  className="text-xs data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                >
                  {r.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {sessionTypes.length > 1 && (
              <TypeFilter
                types={sessionTypes}
                selected={typeFilter}
                onChange={setTypeFilter}
                typeLabel={typeLabel}
              />
            )}
          </div>
        </div>

        {isPersonal ? (
          <PersonalSummary
            sport={sport}
            player={
              players.find((p) => p.userId === userId) ??
              emptyPlayerSummary(userId, sessions.length, groups.categories.get(userId))
            }
            sessions={sessions}
            typeLabel={typeLabel}
            showType={view.showType}
            legendStates={view.legendStates}
          />
        ) : (
          <>
            {/* The tiles count the players in view, so they go when there are no sessions. */}
            {sessions.length > 0 && (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <MetricTile
                  label="Total players"
                  value={players.length}
                  detail="Responded in this period"
                />
                <MetricTile
                  label="Active regulars"
                  value={counts.regular}
                  detail={`${windows.regularMin}+ signups overall`}
                />
                <MetricTile
                  label="Newcomers"
                  value={counts.newcomer}
                  detail={`First signup in the last ${sessionCountLabel(windows.recent)}`}
                />
                <MetricTile
                  label="Stopped coming"
                  value={counts.stopped}
                  detail={`None in the last ${sessionCountLabel(windows.recent)}`}
                />
                <p className="col-span-full text-xs text-muted-foreground">
                  Groups are decided from every session
                  {typeFilter.length > 0 ? " of the selected types" : ""}, so they mean the same in
                  any time range. The numbers count players who responded in this period.
                </p>
              </div>
            )}

            {sessions.length === 0 ? (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <CalendarX />
                  </EmptyMedia>
                  <EmptyTitle>No sessions in this period</EmptyTitle>
                  <EmptyDescription>
                    Choose a longer time range to see signups and players.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <>
                <SessionsChart
                  scope={scope}
                  totals={view.totals}
                  typeLabel={typeLabel}
                  showType={view.showType}
                />
                <PlayerDirectory
                  scope={scope}
                  players={players}
                  sessions={sessions}
                  typeLabel={typeLabel}
                  showType={view.showType}
                  legendStates={view.legendStates}
                />
              </>
            )}
          </>
        )}

        {/* Calendar Usage — personal shows own status, all-players shows stats + correlation */}
        <CollapsibleSection
          title="Calendar Usage"
          description={
            isPersonal ? "Your calendar sync status" : "Subscription and download activity"
          }
          defaultOpen
        >
          <CalendarUsageSection
            stats={calendar.stats}
            isPersonal={isPersonal}
            correlation={calendar.correlation}
          />
        </CollapsibleSection>
      </section>
    </TooltipProvider>
  );
}

function sessionCountLabel(count: number): string {
  return count === 1 ? "session" : `${count} sessions`;
}
