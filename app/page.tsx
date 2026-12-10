import Image from "next/image";
import { getPublicCatalog } from "@/lib/get-sport-config";
import SportCatalog from "@/components/sports/public-sport-catalog";
import { ScheduleViewer } from "@/components/sports/route-navigation";
import { BrowseBrand } from "@/components/sports/browse-progress";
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
    <div className="max-w-4xl mx-auto mb-12 space-y-8 pt-4">
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-4xl font-bold text-foreground flex items-center gap-3">
          <Image src="/favicon.ico" alt="NTCBC" width={36} height={36} className="rounded-sm" />
          <BrowseBrand />
        </h1>
        <div className="flex items-center gap-2 self-end sm:self-auto">
          {user && (
            <ChangelogWidget key={user.id} userId={user.id} entries={CHANGELOG.slice(0, 10)} />
          )}
          <ThemeToggle />
          <AuthButton user={user} />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Sign up for North Toronto Chinese Baptist Church&apos;s (NTCBC) events! Our ministries and
        activities build community and share the gospel. Everyone is welcome regardless of faith
        background or for sports - skill level. Come join us for great vibes and fellowship!
      </p>
      <ParticipantFreshness
        fetchedAt={Date.now()}
        staleTimeMs={catalog ? unstable_dynamicStaleTime * 1000 : 30_000}
      />
      <ScheduleViewer userId={user?.id ?? null}>
        <SportCatalog signedIn={!!user} current={catalog} refreshFailed={!catalog} />
      </ScheduleViewer>
    </div>
  );
}
