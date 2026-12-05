import { z } from "zod";
import type { ResolvedSportConfig } from "@/config/config-resolver";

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
