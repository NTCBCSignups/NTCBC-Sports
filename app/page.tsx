import HomeFrame from "@/components/sports/home-frame";
import { getPublicCatalog } from "@/lib/get-sport-config";
import SportCatalog from "@/components/sports/public-sport-catalog";
import ParticipantFreshness from "@/components/sports/participant-freshness";
import { getUser } from "@/lib/supabase/user";

export const unstable_dynamicStaleTime = 300;

async function loadCatalog(userId: string | null) {
  try {
    return await getPublicCatalog(userId);
  } catch (error) {
    console.error("Unable to refresh public sport catalog", error);
    return undefined;
  }
}

export default async function Home() {
  const userId = (await getUser())?.id ?? null;
  const catalog = await loadCatalog(userId);
  return (
    <HomeFrame>
      <ParticipantFreshness
        fetchedAt={Date.now()}
        staleTimeMs={catalog ? unstable_dynamicStaleTime * 1000 : 30_000}
      />
      <SportCatalog key={userId} userId={userId} current={catalog} refreshFailed={!catalog} />
    </HomeFrame>
  );
}
