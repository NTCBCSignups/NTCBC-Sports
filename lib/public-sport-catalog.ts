import { z } from "zod";
import {
  Role,
  resolveSportConfigRow,
  type ResolvedSportConfig,
  type SportConfigDbRow,
} from "@/config/config-resolver";

export const publicCatalogSchema = z.array(
  z.object({
    id: z.string(),
    emoji: z.string(),
    name: z.string(),
    type: z.string(),
    day: z.string(),
    description: z.string().optional(),
    sessions: z.array(z.object({ time: z.string(), playerCap: z.number() })).optional(),
  }),
);

export type PublicCatalog = z.infer<typeof publicCatalogSchema>;

export function buildCatalogEntries(rows: SportConfigDbRow[]) {
  return rows.flatMap((row) => {
    const config = resolveSportConfigRow(row);
    if (!config) return [];
    return [{ card: publicSportSummary(config), minimum: config.homepageVisibility ?? Role.anon }];
  });
}

export function visibleCatalog(
  entries: ReturnType<typeof buildCatalogEntries>,
  roleFor: "globalAdmin" | ((sport: string) => Role),
): PublicCatalog {
  if (roleFor === "globalAdmin") return entries.map(({ card }) => card);
  return entries
    .filter(({ card, minimum }) => minimum !== "hidden" && roleFor(card.id) >= minimum)
    .map(({ card }) => card);
}

export function publicSportSummary(sport: ResolvedSportConfig): PublicCatalog[number] {
  const { id, emoji, name, type, day, description } = sport;
  return {
    id,
    emoji,
    name,
    type,
    day,
    description,
    sessions: sport.responseTable?.sessions.map(({ time, playerCap }) => ({ time, playerCap })),
  };
}
