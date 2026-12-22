import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { buildCatalogEntries, visibleCatalog } from "./public-sport-catalog";
import { Role, resolveSportConfigRow, type ResolvedSportConfig } from "@/config/config-resolver";
import { getSportConfigRow, getSportConfigRows } from "@/lib/get-data";
import { createClient } from "@/lib/supabase/server";

/**
 * Returns resolved config from the database.
 */
export const getResolvedSportConfig = cache(
  async (sport: string): Promise<ResolvedSportConfig | null> => {
    const row = await getSportConfigRow(sport);
    return row ? resolveSportConfigRow(row) : null;
  },
);

const getCatalogEntries = unstable_cache(
  async () => buildCatalogEntries(await getSportConfigRows()),
  ["public-sport-cards-v3"],
  { revalidate: 300 },
);

/**
 * Every sport's card, whatever its homepage visibility. For pages about a
 * user's own records (their past sessions), which must still name a sport
 * whose card is hidden from the homepage.
 */
export async function getAllSportSummaries() {
  return (await getCatalogEntries()).map(({ card }) => card);
}

export async function getPublicCatalog(userId: string | null) {
  const entries = await getCatalogEntries();
  if (!userId) return visibleCatalog(entries, () => Role.anon);
  if (!entries.some(({ minimum }) => minimum === "hidden" || minimum > Role.user)) {
    return visibleCatalog(entries, () => Role.user);
  }

  const supabase = await createClient();
  const [profile, memberships] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", userId).maybeSingle(),
    supabase.from("sport_roles").select("sport, role, is_team_member").eq("user_id", userId),
  ]);
  if (profile.error) throw profile.error;
  if (profile.data?.role === "admin") return visibleCatalog(entries, "globalAdmin");
  if (memberships.error) throw memberships.error;

  // Unlike open signup, team-only homepage visibility always requires roster membership.
  return visibleCatalog(entries, (sport) => {
    const membership = memberships.data.find((row) => row.sport === sport);
    if (membership?.role === "admin") return Role.admin;
    return membership?.is_team_member ? Role.teamUser : Role.user;
  });
}
