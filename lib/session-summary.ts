import type { SessionTab } from "@/config/config-resolver";
import type { SportSession } from "@/lib/supabase/types";
import { formatDate, formatTime } from "./format";
import { sessionPillClassFromColor } from "./session-type-pill";

export function sessionSummary(session: SportSession, tab: SessionTab, sportLabel: string) {
  const date = formatDate(session.date, "long", true);
  return {
    id: session.id,
    sport: session.sport,
    sportLabel,
    title: session.title || date,
    tabLabel: tab.label,
    tabClass: sessionPillClassFromColor(tab.sessionPillColor),
    cancelled: session.status === "cancelled",
    date,
    time: `${formatTime(session.time_start)} – ${formatTime(session.time_end)}`,
    location: session.location_name,
  };
}
export type SessionSummary = ReturnType<typeof sessionSummary>;
