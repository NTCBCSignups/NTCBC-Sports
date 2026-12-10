import HomeFrame from "@/components/sports/home-frame";
import { getPublicCatalog } from "@/lib/get-sport-config";
import SportCatalog from "@/components/sports/public-sport-catalog";
import { ScheduleViewer } from "@/components/sports/route-navigation";
import ParticipantFreshness from "@/components/sports/participant-freshness";
import { ThemeToggle } from "@/components/theme-toggle";
import { ChangelogWidget } from "@/components/sports/changelog-widget";
import AuthButton from "@/components/sports/auth-button";
import { getUser } from "@/lib/supabase/user";
import { CHANGELOG } from "@/config/changelog";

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
    <HomeFrame
      actions={
        <>
          {user && (
            <ChangelogWidget key={user.id} userId={user.id} entries={CHANGELOG.slice(0, 10)} />
          )}
          <ThemeToggle />
          <AuthButton user={user} />
        </>
      }
    >
      <ParticipantFreshness
        fetchedAt={Date.now()}
        staleTimeMs={catalog ? unstable_dynamicStaleTime * 1000 : 30_000}
      />
      <ScheduleViewer userId={user?.id ?? null}>
        <SportCatalog signedIn={!!user} current={catalog} refreshFailed={!catalog} />
      </ScheduleViewer>
    </HomeFrame>
  );
}
