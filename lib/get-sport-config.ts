import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { publicSportSummary } from "./public-sport-catalog";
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

export const getPublicCatalog = unstable_cache(
  async () =>
    (await getSportConfigRows()).flatMap((row) => {
      const config = resolveSportConfigRow(row);
      return config ? [publicSportSummary(config)] : [];
    }),
  ["public-sport-cards-v1"],
  { revalidate: 300 },
);
