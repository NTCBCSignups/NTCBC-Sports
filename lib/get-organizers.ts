import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { asNameProfile } from "@/lib/supabase/join-guards";

/**
 * Joins organizer display names for the session and schedule screens.
 * People without a name are skipped: this text is shown to signed-out
 * visitors, so it must never fall back to an email address.
 */
export function formatOrganizers(names: Array<string | null | undefined>): string | undefined {
  const seen = new Set<string>();
  for (const name of names) {
    const trimmed = name?.trim();
    if (trimmed) seen.add(trimmed);
  }
  return seen.size > 0 ? [...seen].join(", ") : undefined;
}

/**
 * The organizers of a sport are the people who hold the admin role for that
 * sport in `sport_roles`. Platform-wide admins (`profiles.role = 'admin'`) are
 * deliberately not included unless they also hold the sport's own admin role.
 *
 * Signed-out visitors cannot read `sport_roles` or `profiles`, so this reads
 * the names with the service-role client and returns nothing else.
 */
export const getSportOrganizers = cache(async (sport: string): Promise<string | undefined> => {
  try {
    const { data, error } = await createAdminClient()
      .from("sport_roles")
      .select("created_at, profiles!sport_roles_user_id_fkey(full_name)")
      .eq("sport", sport)
      .eq("role", "admin")
      .order("created_at", { ascending: true });
    if (error) throw error;
    return formatOrganizers(data.map((row) => asNameProfile(row.profiles)?.full_name));
  } catch (error) {
    // Organizers are supplementary. A failed lookup must not take the page down.
    console.error("Could not load sport organizers", error);
    return undefined;
  }
});
