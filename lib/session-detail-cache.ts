import { z } from "zod";
import { Role } from "@/config/config-interfaces";
import type SessionViewSection from "@/components/sports/session/session-view-section";
import type { ComponentProps } from "react";
import type { SignupStatus } from "./supabase/types";
import { SESSION_DETAIL_PREFIX } from "./sport-storage";
import { updateScheduleSignup } from "./schedule-snapshot";
import { getTodayInSportTimezone } from "./timezone";
import { sessionSummarySchema, type SessionSummary } from "./session-summary";

export type SessionDetail = ComponentProps<typeof SessionViewSection> & {
  sessionDate: string;
  summary?: SessionSummary;
  signupStatus: SignupStatus | null;
  page?: z.infer<typeof sessionPageState>;
};

export const sessionPageState = z.object({
  admin: z.boolean(),
  facilitator: z.boolean(),
  facilitatorId: z.string().nullable().optional(),
  facilitatorName: z.string().optional(),
  notes: z.string().nullable(),
  cancellationReason: z.string().nullable(),
  signupRole: z.enum(Role),
  confirmation: z
    .object({ maxRole: z.enum(Role), message: z.string(), rejectedMessage: z.string() })
    .optional(),
  editor: z
    .object({
      session: z.object({
        id: z.string(),
        revision: z.int().positive().optional(),
        title: z.string().nullable(),
        session_type: z.string(),
        date: z.string(),
        time_start: z.string(),
        time_end: z.string(),
        location_name: z.string(),
        location_address: z.string(),
        location_maps_link: z.string().nullable(),
        signup_open: z.string(),
        signup_close: z.string(),
        player_cap: z.number().nullable(),
        notes: z.string().nullable(),
        facilitator_id: z.string().nullable(),
      }),
      tabs: z.array(z.object({ value: z.string(), label: z.string() })),
    })
    .optional(),
  requestStatus: z.enum(["approved", "pending", "rejected"]).nullable(),
});
const status = z.enum(["confirmed", "waitlisted", "cancelled", "declined"]);
export const sessionDetailSnapshot = z.object({
  sessionId: z.string(),
  sessionDate: z.iso.date(),
  summary: sessionSummarySchema.optional(),
  sport: z.string(),
  currentUserId: z.string().nullable(),
  userRole: z.enum(Role),
  signupStatus: status.nullable(),
  playerCap: z.number().nullable(),
  preferDevotional: z.boolean(),
  isSessionAdmin: z.boolean(),
  page: sessionPageState.optional(),
  teamMemberIds: z.array(z.string()),
  viewData: z.array(
    z.object({
      id: z.number(),
      type: z.string(),
      label: z.string(),
      data: z.unknown(),
      enabled: z.boolean().optional(),
    }),
  ),
  signups: z.array(
    z.object({
      id: z.string(),
      user_id: z.string(),
      status,
      created_at: z.string(),
      profiles: z
        .object({
          id: z.string(),
          email: z.string().nullable(),
          full_name: z.string().nullable(),
          avatar_url: z.string().nullable(),
          role: z.enum(["user", "admin"]),
          created_at: z.string(),
          updated_at: z.string(),
        })
        .nullable(),
    }),
  ),
});

export function createSessionDetailCache(sport: string, userId: string | null) {
  const prefix = `${SESSION_DETAIL_PREFIX}v1:${encodeURIComponent(sport)}:${encodeURIComponent(userId ?? "")}:`;
  const memory = new Map<string, SessionDetail>();

  function prune(remove: (key: string) => boolean) {
    for (const key of memory.keys()) if (remove(key)) memory.delete(key);
    if (!userId) return;
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key?.startsWith(prefix) && remove(key.slice(prefix.length)))
          localStorage.removeItem(key);
      }
    } catch (error) {
      console.warn("Could not invalidate stored session details", error);
    }
  }

  const cache = {
    save(detail: SessionDetail) {
      if (sport !== detail.sport || userId !== detail.currentUserId) return;
      const key = `${detail.userRole}:${detail.sessionId}`;
      prune((entry) => entry.endsWith(`:${detail.sessionId}`) && entry !== key);
      if (detail.sessionDate < getTodayInSportTimezone()) {
        prune((entry) => entry === key);
        return;
      }
      if (userId) {
        try {
          const value = sessionDetailSnapshot.parse({
            ...detail,
            teamMemberIds: [...detail.teamMemberIds],
          });
          localStorage.setItem(prefix + key, JSON.stringify(value));
          memory.delete(key);
          return;
        } catch (error) {
          console.warn("Could not persist session details", error);
        }
      }
      memory.delete(key);
      memory.set(key, detail);
      const oldest = memory.keys().next();
      if (memory.size > 20 && !oldest.done) memory.delete(oldest.value);
    },
    get(id: string, role: Role | undefined): SessionDetail | undefined {
      const key = `${role}:${id}`;
      const recent = memory.get(key);
      if (recent && recent.sessionDate < getTodayInSportTimezone()) {
        prune((entry) => entry === key);
        return;
      }
      if (recent || !userId || role === undefined) return recent;
      try {
        const raw = localStorage.getItem(prefix + key);
        if (!raw) return;
        const parsed = sessionDetailSnapshot.safeParse(JSON.parse(raw));
        if (!parsed.success) {
          localStorage.removeItem(prefix + key);
          throw parsed.error;
        }
        const value = parsed.data;
        if (value.sessionDate < getTodayInSportTimezone()) {
          localStorage.removeItem(prefix + key);
          return;
        }
        if (
          value.currentUserId !== userId ||
          value.sport !== sport ||
          value.sessionId !== id ||
          value.userRole !== role
        ) {
          throw new Error("Session detail scope mismatch");
        }
        return { ...value, teamMemberIds: new Set(value.teamMemberIds) };
      } catch (error) {
        console.warn("Could not restore session details", error);
      }
    },
    lastSeen(id: string): SessionDetail | undefined {
      for (const role of [Role.user, Role.teamUser, Role.admin, Role.anon]) {
        const detail = cache.get(id, role);
        if (detail) return detail;
      }
    },
    reconcile(ids: string[], role: Role) {
      const allowed = new Set(ids.map((id) => `${role}:${id}`));
      prune((key) => !allowed.has(key));
    },
    recordSignup(id: string, status: SignupStatus) {
      // The action's refreshed roster may already have arrived before its result.
      if (cache.lastSeen(id)?.signupStatus !== status) {
        prune((key) => key.slice(key.indexOf(":") + 1) === id);
      }
      updateScheduleSignup(sport, userId, id, status);
    },
  };
  return cache;
}
