import { z } from "zod";
import type { SessionTab } from "@/config/config-resolver";
import type { SportSession } from "@/lib/supabase/types";
import { formatDate, formatTime } from "./format";
import { sessionPillClassFromColor } from "./session-type-pill";

export const sessionSummarySchema = z.object({
  id: z.string(),
  sport: z.string(),
  sportLabel: z.string(),
  title: z.string(),
  tabLabel: z.string(),
  tabClass: z.string(),
  cancelled: z.boolean(),
  date: z.string(),
  time: z.string(),
  location: z.string(),
  location_address: z.string().optional(),
  location_maps_link: z.string().nullish(),
  signup_open: z.string().optional(),
  signup_close: z.string().optional(),
  organizers: z.string().optional(),
});
export type SessionSummary = z.infer<typeof sessionSummarySchema>;

export function sessionSummary(
  session: Pick<
    SportSession,
    | "id"
    | "sport"
    | "date"
    | "title"
    | "status"
    | "time_start"
    | "time_end"
    | "location_name"
    | "signup_open"
    | "signup_close"
  > &
    Partial<Pick<SportSession, "location_address" | "location_maps_link">>,
  tab: SessionTab,
  sportLabel: string,
  organizers?: string,
) {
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
    location_address: session.location_address,
    location_maps_link: session.location_maps_link,
    signup_open: session.signup_open,
    signup_close: session.signup_close,
    organizers,
  } satisfies SessionSummary;
}
