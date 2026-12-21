import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { SessionRow } from "@/lib/get-statistics";
import {
  STATE_LABELS,
  formatShortDate,
  type ParticipationState,
  type PlayerSummary,
} from "../compute";

/**
 * How each participation state is drawn, everywhere it appears. Colours come
 * from the `--viz-*` tokens in globals.css; "no response" is a hollow ring so
 * it is told apart by shape as well as colour.
 */
const STATE_DOT: Record<ParticipationState, string> = {
  signedUp: "bg-viz-signed-up",
  waitlisted: "bg-viz-waitlisted",
  droppedOut: "bg-viz-dropped-out",
  none: "border border-muted-foreground/40",
};

export function StateDot({ state, className }: { state: ParticipationState; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2.5 shrink-0 rounded-full", STATE_DOT[state], className)}
    />
  );
}

/** Colour key for the dots. Only lists the states that can appear. */
export function StateLegend({
  states,
  className,
}: {
  states: readonly ParticipationState[];
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      {states.map((state) => (
        <li key={state} className="flex items-center gap-1.5">
          <StateDot state={state} />
          {STATE_LABELS[state]}
        </li>
      ))}
    </ul>
  );
}

interface SessionDotsProps {
  /** Sessions in view, oldest first; `states` lines up with it. */
  sessions: SessionRow[];
  states: ParticipationState[];
  /** Show only the latest N sessions (the directory cards). */
  limit?: number;
  typeLabel: (type: string) => string;
  /** Add the session type to each tooltip (sports with more than one type). */
  showType: boolean;
  size?: "sm" | "lg";
  className?: string;
}

/**
 * One dot per session, oldest on the left. Hovering a dot names the session
 * and what the player did. The same facts are always available without
 * hovering: in the card's summary line and in the player's session list.
 */
export function SessionDots({
  sessions,
  states,
  limit,
  typeLabel,
  showType,
  size = "sm",
  className,
}: SessionDotsProps) {
  const start = limit ? Math.max(0, sessions.length - limit) : 0;
  const visible = sessions.slice(start);

  return (
    <span
      role="img"
      aria-label={dotsSummary(states.slice(start))}
      className={cn("flex flex-wrap", size === "lg" ? "gap-1.5" : "gap-[3px]", className)}
    >
      {visible.map((session, i) => {
        const state = states[start + i] ?? "none";
        return (
          <Tooltip key={session.id}>
            {/* A span, not a button: the dots sit inside the card's own button. */}
            <TooltipTrigger asChild>
              <span className={cn("flex", size === "lg" ? "p-0.5" : "py-1")}>
                <StateDot state={state} className={size === "lg" ? "size-3.5" : undefined} />
              </span>
            </TooltipTrigger>
            <TooltipContent>
              <span className="font-medium">{STATE_LABELS[state]}</span>
              <span className="opacity-80">
                {" · "}
                {formatShortDate(session.date)}
                {showType ? ` · ${typeLabel(session.sessionType)}` : ""}
              </span>
            </TooltipContent>
          </Tooltip>
        );
      })}
    </span>
  );
}

function dotsSummary(states: ParticipationState[]): string {
  const count = (state: ParticipationState) => states.filter((s) => s === state).length;
  const parts = [`${count("signedUp")} signed up`];
  if (count("waitlisted") > 0) parts.push(`${count("waitlisted")} waitlisted`);
  parts.push(`${count("droppedOut")} dropped out`, `${count("none")} no response`);
  return `Last ${states.length} sessions: ${parts.join(", ")}`;
}

/** "9 signed up · 2 dropped out · 14 sessions" */
export function playerMeta(player: PlayerSummary, sessionCount: number): string {
  const parts = [`${player.signedUp} signed up`];
  if (player.waitlisted > 0) parts.push(`${player.waitlisted} waitlisted`);
  if (player.droppedOut > 0) parts.push(`${player.droppedOut} dropped out`);
  parts.push(`${sessionCount} ${sessionCount === 1 ? "session" : "sessions"}`);
  return parts.join(" · ");
}
