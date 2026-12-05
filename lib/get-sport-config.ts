import "server-only";
import { cache } from "react";
import { resolveSportConfigRow, type ResolvedSportConfig } from "@/config/config-resolver";
import { getSportConfigRow, getSportConfigRows } from "@/lib/get-data";

/**
 * Returns resolved config from the database.
 */
export const getResolvedSportConfig = cache(
  async (sport: string): Promise<ResolvedSportConfig | null> => {
    const row = await getSportConfigRow(sport);
    return row ? resolveSportConfigRow(row) : null;
  },
);

/**
 * Returns all resolved sport configs from DB rows.
 */
export async function getResolvedSportsConfigBySport(): Promise<
  Record<string, ResolvedSportConfig>
> {
  const merged: Record<string, ResolvedSportConfig> = {};
  const dbRows = await getSportConfigRows();

  for (const row of dbRows) {
    const resolved = resolveSportConfigRow(row);
    if (resolved) {
      merged[row.id] = resolved;
    }
  }

  return merged;
}
