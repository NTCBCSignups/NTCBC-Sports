import { z } from "zod";
import {
  AccessLevel,
  PillColor,
  Role,
  type ResolvedSportConfig,
  type SessionTab,
} from "@/config/config-interfaces";
import { readSchedule, scheduleScopePrefix, writeSchedule } from "./sport-storage";
import type { StoredViewInstance } from "./supabase/types";

export function showsAttendance(views: StoredViewInstance[]) {
  if (!Array.isArray(views) || !views.length) return true;
  const enabled = views.filter((view) => view.enabled !== false);
  return enabled.length > 0 && enabled.every((view) => view.type === "attendanceView");
}

// Store only the fields used by schedule cards and their session previews.
const scheduleCard = z.object({
  id: z.string(),
  sport: z.string(),
  session_type: z.string(),
  title: z.string().nullable(),
  date: z.iso.date(),
  time_start: z.string(),
  time_end: z.string(),
  location_name: z.string(),
  location_address: z.string().optional(),
  location_maps_link: z.string().nullish(),
  status: z.enum(["active", "cancelled"]),
  player_cap: z.number().nullable(),
  signup_open: z.string(),
  signup_close: z.string(),
  signup_count: z.number(),
  countStale: z.boolean().optional(),
  showsAttendance: z.boolean().optional(),
  signupStatus: z.enum(["confirmed", "waitlisted", "declined", "cancelled"]).nullable(),
});
export const scheduleSnapshot = z.array(scheduleCard);
export type ScheduleCard = z.infer<typeof scheduleCard>;

const tab = z.object({
  value: z.string(),
  label: z.string(),
  defaultTitlePrefix: z.string().optional(),
  permissions: z.record(z.enum(AccessLevel), z.enum(Role)),
  sessionPillColor: z.enum(PillColor),
});
const metadata = z.object({
  sportLabel: z.string(),
  description: z.string().optional(),
  organizers: z.string().optional(),
  notes: z.array(z.string()).optional(),
  waiverLink: z.string().optional(),
  tabs: z.array(tab),
  defaultTab: z.string().optional(),
  role: z.enum(Role),
});
export const savedSchedule = metadata.extend({
  userId: z.string().nullable(),
  requestStatus: z.enum(["approved", "pending", "rejected"]).nullable(),
  cards: scheduleSnapshot,
  expiresAt: z.number().nullable(),
});
export type SavedSchedule = z.infer<typeof savedSchedule>;

export function scheduleFilters(
  { tabs, defaultTab }: Pick<SavedSchedule, "tabs" | "defaultTab">,
  cards: { session: ScheduleCard; tab: SessionTab }[],
  requested: string | null | undefined,
) {
  const options = tabs.map((tab) => ({
    value: tab.value,
    label: tab.label,
    tab,
    rows: cards.filter((card) => card.tab.value === tab.value),
  }));
  const filters =
    tabs.length > 1
      ? [{ value: "all", label: "All", tab: null, rows: cards }, ...options]
      : options;
  const active =
    filters.find(({ value }) => value === requested)?.value ??
    filters.find(({ value }) => value === defaultTab)?.value ??
    filters[0]?.value;
  return { filters, active };
}

export function scheduleMetadata(config: ResolvedSportConfig, role: Role, organizers?: string) {
  return metadata.parse({
    sportLabel: `${config.emoji} ${config.name}`,
    description: config.description,
    organizers,
    notes: config.notes,
    waiverLink: config.waiverLink,
    tabs: config.tabs,
    defaultTab: config.defaultTab,
    role,
  });
}

export function nextSignupOpening(cards: ScheduleCard[], fetchedAt: number) {
  let next: number | null = null;
  for (const card of cards) {
    const time = Date.parse(card.signup_open);
    if (card.status === "active" && time > fetchedAt && (next === null || time < next)) next = time;
  }
  return next;
}

export function scheduleKey(sport: string, userId: string | null) {
  return scheduleScopePrefix(sport, userId) + "page:v2";
}

export function updateScheduleSignup(
  sport: string,
  userId: string | null,
  id: string,
  status: ScheduleCard["signupStatus"],
) {
  patchSchedule(sport, userId, (snapshot) => {
    const card = snapshot.cards.find((card) => card.id === id);
    if (card && card.signupStatus !== status) {
      card.signupStatus = status;
      card.countStale = true;
    }
  });
}

export function patchSchedule(
  sport: string,
  userId: string | null,
  patch: (snapshot: SavedSchedule) => void,
) {
  const key = scheduleKey(sport, userId);
  try {
    const raw = readSchedule(key);
    if (!raw) return;
    const snapshot = savedSchedule.parse(JSON.parse(raw));
    if (snapshot.userId !== userId) return;
    patch(snapshot);
    writeSchedule(key, JSON.stringify(snapshot));
  } catch (error) {
    console.warn("Could not update saved schedule", error);
  }
}
