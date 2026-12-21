"use client";

import { useMemo, useState } from "react";
import { BarChart3, TableIcon } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ListPagination } from "@/components/shared/list-pagination";
import { PAGE_SIZE, clampPage, pageSlice } from "@/lib/pagination";
import {
  RESPONSE_STATES,
  STATE_LABELS,
  computeSessionAverages,
  formatShortDate,
  type ResponseState,
  type SessionTotals,
} from "../compute";

const SERIES_COLOR: Record<ResponseState, string> = {
  signedUp: "var(--viz-signed-up)",
  waitlisted: "var(--viz-waitlisted)",
  droppedOut: "var(--viz-dropped-out)",
};

/** Surface-coloured gap between stacked segments, in px. */
const SEGMENT_GAP = 2;
const BAR_RADIUS = 4;

interface SessionsChartProps {
  totals: SessionTotals[];
  typeLabel: (type: string) => string;
  /** Show the session type (sports with more than one type in view). */
  showType: boolean;
}

/**
 * Responses per session as stacked bars: who is signed up, who is on the
 * waitlist and who dropped out. The table view holds the same numbers.
 */
export default function SessionsChart({ totals, typeLabel, showType }: SessionsChartProps) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const [requestedPage, setRequestedPage] = useState(1);

  // The dashboard's time range and type filters replace `totals`, so the table
  // goes back to its first page (the newest sessions).
  const [listedTotals, setListedTotals] = useState(totals);
  if (listedTotals !== totals) {
    setListedTotals(totals);
    setRequestedPage(1);
  }

  // A series is drawn (and listed in the legend) only if it has any data, but
  // each keeps its own colour regardless of which others are present.
  const series = useMemo(
    () =>
      RESPONSE_STATES.filter((state) => state === "signedUp" || totals.some((t) => t[state] > 0)),
    [totals],
  );
  const byId = useMemo(() => new Map(totals.map((t) => [t.id, t])), [totals]);
  const newestFirst = useMemo(() => [...totals].reverse(), [totals]);
  const page = clampPage(requestedPage, totals.length, PAGE_SIZE.statsSessions);
  const { avgSignedUp, avgFillRate } = computeSessionAverages(totals);

  const summary = [
    avgSignedUp != null ? `Average ${formatAverage(avgSignedUp)} signed up per session` : null,
    avgFillRate != null ? `${Math.round(avgFillRate * 100)}% of spots filled` : null,
  ].filter(Boolean);

  return (
    <Card className="gap-4 rounded-lg py-4 shadow-none">
      <CardHeader className="px-4">
        <CardTitle className="text-base">Signups per session</CardTitle>
        {summary.length > 0 && <CardDescription>{summary.join(" · ")}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-3 px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {series.map((state) => (
              <li key={state} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="size-2.5 rounded-[3px]"
                  style={{ backgroundColor: SERIES_COLOR[state] }}
                />
                {STATE_LABELS[state]}
              </li>
            ))}
          </ul>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={view}
            onValueChange={(next) => {
              if (next === "chart" || next === "table") setView(next);
            }}
            aria-label="Show sessions as"
          >
            <ToggleGroupItem value="chart" aria-label="Chart">
              <BarChart3 />
            </ToggleGroupItem>
            <ToggleGroupItem value="table" aria-label="Table">
              <TableIcon />
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        {view === "chart" ? (
          <div className="h-60 w-full">
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 640, height: 240 }}
            >
              <BarChart data={totals} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="id"
                  tickFormatter={(id: string) => formatShortDate(byId.get(id)?.date ?? "")}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--border)" }}
                  interval="preserveStartEnd"
                  minTickGap={12}
                />
                <YAxis
                  allowDecimals={false}
                  width={32}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <ChartTooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                  content={({ active, payload }) => (
                    <SessionTooltip
                      totals={
                        active ? (payload?.[0]?.payload as SessionTotals | undefined) : undefined
                      }
                      series={series}
                      typeLabel={typeLabel}
                      showType={showType}
                    />
                  )}
                />
                {series.map((state) => (
                  <Bar
                    key={state}
                    dataKey={state}
                    name={STATE_LABELS[state]}
                    stackId="responses"
                    fill={SERIES_COLOR[state]}
                    maxBarSize={24}
                    isAnimationActive={false}
                    shape={(props: BarShapeProps) => (
                      <Segment {...props} state={state} series={series} />
                    )}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Session</TableHead>
                    {showType && <TableHead>Type</TableHead>}
                    {series.map((state) => (
                      <TableHead key={state} className="text-right">
                        {STATE_LABELS[state]}
                      </TableHead>
                    ))}
                    <TableHead className="text-right">Spots</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageSlice(newestFirst, page, PAGE_SIZE.statsSessions).map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium">{formatShortDate(t.date, true)}</TableCell>
                      {showType && <TableCell>{typeLabel(t.sessionType)}</TableCell>}
                      {series.map((state) => (
                        <TableCell key={state} className="text-right tabular-nums">
                          {t[state]}
                        </TableCell>
                      ))}
                      <TableCell className="text-right text-muted-foreground tabular-nums">
                        {t.playerCap ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ListPagination
              page={page}
              total={totals.length}
              pageSize={PAGE_SIZE.statsSessions}
              itemLabel="sessions"
              label="Sessions table pages"
              onPageChange={setRequestedPage}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function formatAverage(value: number): string {
  return value >= 10 ? String(Math.round(value)) : String(Math.round(value * 10) / 10);
}

/**
 * One stacked segment. The topmost segment of each bar gets the rounded end;
 * the ones below it leave a small gap so segments read as separate without an
 * outline.
 */
function Segment({
  x,
  y,
  width,
  height,
  payload,
  fill,
  state,
  series,
}: BarShapeProps & { state: ResponseState; series: readonly ResponseState[] }) {
  if (!(height > 0) || !(width > 0)) return null;
  const totals = payload as SessionTotals;
  const above = series.slice(series.indexOf(state) + 1);
  const isTop = above.every((other) => totals[other] === 0);
  const gap = isTop ? 0 : Math.min(SEGMENT_GAP, height - 1);
  const top = y + gap;
  const h = height - gap;
  const r = isTop ? Math.min(BAR_RADIUS, width / 2, h) : 0;
  const d = [
    `M${x},${top + h}`,
    `V${top + r}`,
    `Q${x},${top} ${x + r},${top}`,
    `H${x + width - r}`,
    `Q${x + width},${top} ${x + width},${top + r}`,
    `V${top + h}`,
    "Z",
  ].join(" ");
  return <path d={d} fill={fill} />;
}

function SessionTooltip({
  totals,
  series,
  typeLabel,
  showType,
}: {
  /** The hovered session, or undefined when nothing is hovered. */
  totals: SessionTotals | undefined;
  series: readonly ResponseState[];
  typeLabel: (type: string) => string;
  showType: boolean;
}) {
  if (!totals) return null;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="font-medium">
        {formatShortDate(totals.date, true)}
        {showType && (
          <span className="font-normal text-muted-foreground">
            {" · "}
            {typeLabel(totals.sessionType)}
          </span>
        )}
      </p>
      <ul className="mt-1.5 space-y-1">
        {series.map((state) => (
          <li key={state} className="flex items-center gap-2">
            <span
              aria-hidden
              className="h-0.5 w-3 rounded-full"
              style={{ backgroundColor: SERIES_COLOR[state] }}
            />
            <span className="font-semibold tabular-nums">{totals[state]}</span>
            <span className="text-muted-foreground">{STATE_LABELS[state]}</span>
          </li>
        ))}
        {totals.playerCap != null && (
          <li className="flex items-center gap-2 text-muted-foreground">
            <span aria-hidden className="w-3" />
            {totals.playerCap} spots
          </li>
        )}
      </ul>
    </div>
  );
}
