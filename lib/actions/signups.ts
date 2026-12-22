"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  promoteOneFromWaitlist,
  atomicSignup,
  isSignupOpen,
  PAST_SESSION_LOCKED,
} from "@/lib/signup-capacity";
import { isPastSessionDate } from "@/lib/timezone";
import { getResolvedTab } from "@/config/config-resolver";
import { canSignup } from "@/lib/tab-access";
import { getResolvedSportConfig } from "@/lib/get-sport-config";
import { getSessionPath } from "@/lib/session-route";
import { getUserSportRole, getUser, requireSessionAdminOrFacilitator } from "@/lib/supabase/user";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface SignupPlacement {
  status: "confirmed" | "waitlisted";
  position: number | null;
  playerCap: number | null;
}

export type SignupActionResult = { error: string } | ({ success: true } & SignupPlacement);

export type CancelSignupResult = { error: string } | { success: true };

export type AdminSignupActionResult = { error: string } | { success: true };

async function getSessionSportAndDate(
  supabase: Awaited<ReturnType<typeof createClient>>,
  sessionId: string,
): Promise<{ sport: string; date: string } | null> {
  const { data } = await supabase
    .from("sessions")
    .select("sport, date")
    .eq("id", sessionId)
    .single();
  return data ?? null;
}

async function getSignupPlacement(
  supabase: Awaited<ReturnType<typeof createClient>>,
  sessionId: string,
  userId: string,
  status: "confirmed" | "waitlisted",
): Promise<SignupPlacement> {
  const [{ data: session }, { data: signups }] = await Promise.all([
    supabase.from("sessions").select("player_cap").eq("id", sessionId).single(),
    supabase
      .from("signups")
      .select("user_id")
      .eq("session_id", sessionId)
      .eq("status", status)
      .order("created_at", { ascending: true }),
  ]);

  const position = signups?.findIndex((signup) => signup.user_id === userId) ?? -1;

  return {
    status,
    position: position >= 0 ? position + 1 : null,
    playerCap: status === "confirmed" ? (session?.player_cap ?? null) : null,
  };
}

export async function signUpForSession(
  sessionId: string,
  confirmedPrompt?: string,
): Promise<SignupActionResult> {
  const supabase = await createClient();
  const user = await getUser();

  if (!user) return { error: "Not authenticated" };

  const { data: session } = await supabase
    .from("sessions")
    .select("session_type, sport, date, status, signup_open, signup_close")
    .eq("id", sessionId)
    .single();

  if (!session) return { error: "Session not found" };
  if (isPastSessionDate(session.date)) return { error: PAST_SESSION_LOCKED };
  if (session.status === "cancelled") return { error: "Session is cancelled" };
  if (!isSignupOpen(session)) return { error: "Sign-ups closed" };

  const sport = session.sport;
  const sportConfig = await getResolvedSportConfig(sport);
  if (!sportConfig) return { error: "Sport config not found" };
  const tab = getResolvedTab(sportConfig, session.session_type);

  const { role } = await getUserSportRole(supabase, user.id, sport);
  if (!canSignup(tab, role)) {
    return { error: "You don't have permission to sign up for this session" };
  }
  const prompt = tab.signupConfirmationDialog;
  if (prompt && role <= prompt.maxRole && confirmedPrompt !== prompt.message) {
    return { error: "Signup requirements changed. Refresh and confirm before signing up." };
  }

  const { data: existingSignup } = await supabase
    .from("signups")
    .select("id, status")
    .eq("session_id", sessionId)
    .eq("user_id", user.id)
    .maybeSingle();

  let status: "confirmed" | "waitlisted";
  if (existingSignup?.status === "confirmed" || existingSignup?.status === "waitlisted") {
    status = existingSignup.status;
  } else {
    try {
      status = await atomicSignup(supabase, sessionId, user.id, existingSignup?.id);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not complete signup";
      if (msg.includes("duplicate") || msg.includes("23505")) return { error: "Already signed up" };
      return { error: msg };
    }
  }

  revalidatePath(getSessionPath(sport, sessionId));
  revalidatePath(`/${sport}`);
  return {
    success: true,
    ...(await getSignupPlacement(supabase, sessionId, user.id, status)),
  };
}

export async function cancelSignup(sessionId: string): Promise<CancelSignupResult> {
  const supabase = await createClient();
  const user = await getUser();

  if (!user) return { error: "Not authenticated" };

  const session = await getSessionSportAndDate(supabase, sessionId);
  if (!session) return { error: "Session not found" };
  // Participants cannot rewrite history: once the day has ended, who signed up is fixed.
  if (isPastSessionDate(session.date)) return { error: PAST_SESSION_LOCKED };
  const sport = session.sport;

  const { data: row, error: fetchError } = await supabase
    .from("signups")
    .select("id, status")
    .eq("session_id", sessionId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError) return { error: fetchError.message };
  if (!row || row.status === "cancelled") {
    revalidatePath(getSessionPath(sport, sessionId));
    revalidatePath(`/${sport}`);
    return { success: true };
  }

  const wasConfirmed = row.status === "confirmed";

  const { error } = await supabase.from("signups").update({ status: "cancelled" }).eq("id", row.id);

  if (error) return { error: error.message };

  if (wasConfirmed) {
    try {
      const admin = createAdminClient();
      const { error: promoError } = await promoteOneFromWaitlist(admin, sessionId);
      if (promoError) return { error: promoError };
    } catch (e) {
      return {
        error:
          e instanceof Error
            ? e.message
            : "Could not promote waitlist (check server configuration)",
      };
    }
  }

  revalidatePath(getSessionPath(sport, sessionId));
  revalidatePath(`/${sport}`);
  return { success: true };
}

export async function declineSession(sessionId: string): Promise<CancelSignupResult> {
  const supabase = await createClient();
  const user = await getUser();

  if (!user) return { error: "Not authenticated" };

  const { data: session } = await supabase
    .from("sessions")
    .select("session_type, sport, date, status, signup_open, signup_close")
    .eq("id", sessionId)
    .single();

  if (!session) return { error: "Session not found" };
  if (isPastSessionDate(session.date)) return { error: PAST_SESSION_LOCKED };

  if (session.status === "cancelled" || !isSignupOpen(session)) return { error: "Sign-ups closed" };
  const sport = session.sport;
  const sportConfig = await getResolvedSportConfig(sport);
  if (!sportConfig) return { error: "Sport config not found" };
  const tab = getResolvedTab(sportConfig, session.session_type);

  const { role } = await getUserSportRole(supabase, user.id, sport);
  if (!canSignup(tab, role)) {
    return { error: "You don't have permission to respond to this session" };
  }

  const { data: existingSignup } = await supabase
    .from("signups")
    .select("id, status")
    .eq("session_id", sessionId)
    .eq("user_id", user.id)
    .maybeSingle();

  // Already declined — no-op
  if (existingSignup?.status === "declined") {
    return { success: true };
  }

  if (existingSignup) {
    const wasConfirmed = existingSignup.status === "confirmed";

    const { error } = await supabase
      .from("signups")
      .update({ status: "declined" })
      .eq("id", existingSignup.id);

    if (error) return { error: error.message };

    if (wasConfirmed) {
      try {
        const admin = createAdminClient();
        const { error: promoError } = await promoteOneFromWaitlist(admin, sessionId);
        if (promoError) return { error: promoError };
      } catch (e) {
        return {
          error: e instanceof Error ? e.message : "Could not promote waitlist",
        };
      }
    }
  } else {
    const { error } = await supabase.from("signups").insert({
      session_id: sessionId,
      user_id: user.id,
      status: "declined",
    });

    if (error) return { error: error.message };
  }

  revalidatePath(getSessionPath(sport, sessionId));
  revalidatePath(`/${sport}`);
  return { success: true };
}

/**
 * Moves someone else's signup between confirmed, waitlisted and cancelled. For
 * the people who run the session: a sport admin, or the session's facilitator.
 * Unlike a participant's own changes, this still works after the session date.
 */
export async function adminUpdateSignupStatus(
  sport: string,
  signupId: string,
  status: "confirmed" | "waitlisted" | "cancelled",
  sessionId: string,
): Promise<AdminSignupActionResult> {
  const supabase = await createClient();
  const result = await requireSessionAdminOrFacilitator(supabase, sport, sessionId);
  if (!result.success) return { error: result.error };

  const { data: before, error: beforeError } = await supabase
    .from("signups")
    .select("session_id, status")
    .eq("id", signupId)
    .single();

  if (beforeError || !before) {
    return { error: beforeError?.message ?? "Signup not found" };
  }

  // The row policies let a sport admin change any signup in the sport, so an
  // admin writes as themselves. They do not cover a facilitator, whose right
  // is to their own session only: check the signup belongs to it, then write
  // with the service role.
  let writer: SupabaseClient = supabase;
  if (!result.isAdmin) {
    if (before.session_id !== sessionId) return { error: "Not authorized" };
    try {
      writer = createAdminClient();
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Could not update the signup" };
    }
  }

  const { error } = await writer.from("signups").update({ status }).eq("id", signupId);

  if (error) return { error: error.message };

  if (before.status === "confirmed" && status === "cancelled") {
    const { error: promoError } = await promoteOneFromWaitlist(writer, before.session_id);
    if (promoError) return { error: promoError };
  }

  revalidatePath(getSessionPath(sport, sessionId));
  revalidatePath(`/${sport}/settings`);
  return { success: true };
}
