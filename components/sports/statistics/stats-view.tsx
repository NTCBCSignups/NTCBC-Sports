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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [timeRange, setTimeRange] = useState<TimeRangeWeeks>(12);

  const typeLabel = useCallback((type: string) => data.typeLabels[type] ?? type, [data.typeLabels]);

  const sessionTypes = useMemo(
    () => [...new Set(data.sessions.map((s) => s.sessionType))].sort(),
    [data.sessions],
  );

  // ── Derived data: one list of sessions scopes everything below ──

  const view = useMemo(() => {
    const sessions = sessionsInRange(data.sessions, {
      weeks: timeRange,
      type: typeFilter,
      today: data.today,
    });
    const players = computePlayers(sessions, data.signupRows, firstActiveDates(data.signupRows));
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
      windows: classificationWindows(sessions.length),
      // More than one session type in view: name the type wherever a session is shown.
      showType: new Set(sessions.map((s) => s.sessionType)).size > 1,
    };
  }, [data.sessions, data.signupRows, data.today, timeRange, typeFilter]);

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

  const { sessions, players, windows, counts } = view;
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
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger size="sm" aria-label="Session type" className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {sessionTypes.map((t) => (
                    <SelectItem key={t} value={t}>
                      {typeLabel(t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        {isPersonal ? (
          <PersonalSummary
            sport={sport}
            player={
              players.find((p) => p.userId === userId) ??
              emptyPlayerSummary(userId, sessions.length)
            }
            sessions={sessions}
            typeLabel={typeLabel}
            showType={view.showType}
            legendStates={view.legendStates}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <MetricTile
                label="Total players"
                value={players.length}
                detail="Responded to a session"
              />
              <MetricTile
                label="Active regulars"
                value={counts.regular}
                detail={`${windows.regularMin}+ signups`}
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
            </div>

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
                  totals={view.totals}
                  typeLabel={typeLabel}
                  showType={view.showType}
                />
                <PlayerDirectory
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
