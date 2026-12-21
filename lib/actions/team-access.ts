"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUser, requireSportAdmin } from "@/lib/supabase/user";

export async function requestTeamAccess(sport: string) {
  const supabase = await createClient();
  const user = await getUser();

  if (!user) return { error: "Not authenticated" };

  const { error } = await supabase.from("team_access_requests").insert({
    user_id: user.id,
    sport,
  });

  if (error) {
    if (error.code === "23505") return { error: "Request already submitted" };
    return { error: error.message };
  }

  revalidatePath(`/${sport}`);
  return { success: true };
}

export async function reviewTeamAccessRequest(
  sport: string,
  requestId: string,
  status: "approved" | "rejected",
) {
  const supabase = await createClient();
  const result = await requireSportAdmin(supabase, sport);
  if (!result.success) return { error: result.error };

  const { data: request, error: fetchError } = await supabase
    .from("team_access_requests")
    .select("id, user_id, sport, status")
    .eq("id", requestId)
    .single();

  if (fetchError || !request) {
    return { error: fetchError?.message ?? "Request not found" };
  }

  if (status === "approved") {
    // Create/update sport_role with team membership
    const { data: existingRole } = await supabase
      .from("sport_roles")
      .select("id")
      .eq("user_id", request.user_id)
      .eq("sport", request.sport)
      .maybeSingle();

    if (existingRole) {
      const { error: roleError } = await supabase
        .from("sport_roles")
        .update({ is_team_member: true })
        .eq("id", existingRole.id);
      if (roleError) return { error: roleError.message };
    } else {
      const { error: insError } = await supabase.from("sport_roles").insert({
        user_id: request.user_id,
        sport: request.sport,
        is_team_member: true,
      });
      if (insError) return { error: insError.message };
    }

    // Delete the request row — sport_role is now the source of truth
    await supabase.from("team_access_requests").delete().eq("id", requestId);
  } else {
    // Rejected: update status (stays in table for user to see)
    const { error } = await supabase
      .from("team_access_requests")
      .update({
        status: "rejected",
        reviewed_by: result.user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", requestId);

    if (error) return { error: error.message };
  }

  revalidatePath(`/${sport}/settings`);
  revalidatePath(`/${sport}`);
  return { success: true };
}

/** User acknowledges their rejected request (deletes it, allowing re-request). */
export async function acknowledgeRejection(sport: string) {
  const supabase = await createClient();
  const user = await getUser();

  if (!user) return { error: "Not authenticated" };

  const { error } = await supabase
    .from("team_access_requests")
    .delete()
    .eq("user_id", user.id)
    .eq("sport", sport)
    .eq("status", "rejected");

  if (error) return { error: error.message };

  revalidatePath(`/${sport}`);
  return { success: true };
}

/** User re-requests access after a rejection (deletes rejected row and inserts fresh). */
export async function reRequestAccess(sport: string) {
  const supabase = await createClient();
  const user = await getUser();

  if (!user) return { error: "Not authenticated" };

  // Delete the rejected request (RLS allows users to delete own rejected)
  await supabase
    .from("team_access_requests")
    .delete()
    .eq("user_id", user.id)
    .eq("sport", sport)
    .eq("status", "rejected");

  // Insert a fresh pending request
  const { error } = await supabase.from("team_access_requests").insert({
    user_id: user.id,
    sport,
  });

  if (error) return { error: error.message };

  revalidatePath(`/${sport}`);
  return { success: true };
}
