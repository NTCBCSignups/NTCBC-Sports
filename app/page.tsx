import HomeFrame from "@/components/sports/home-frame";
import { getPublicCatalog } from "@/lib/get-sport-config";
import SportCatalog from "@/components/sports/public-sport-catalog";
import ParticipantFreshness from "@/components/sports/participant-freshness";
import { getUser } from "@/lib/supabase/user";

export const unstable_dynamicStaleTime = 300;

async function loadCatalog() {
  try {
    return await getPublicCatalog();
  } catch (error) {
    console.error("Unable to refresh public sport catalog", error);
    return undefined;
  }
}

export default async function Home() {
  const [user, catalog] = await Promise.all([getUser(), loadCatalog()]);
  return (
    <HomeFrame>
      <ParticipantFreshness
        fetchedAt={Date.now()}
        staleTimeMs={catalog ? unstable_dynamicStaleTime * 1000 : 30_000}
      />
      <SportCatalog signedIn={!!user} current={catalog} refreshFailed={!catalog} />
    </HomeFrame>
  );
}
