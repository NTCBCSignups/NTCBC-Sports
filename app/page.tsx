import Image from "next/image";
import NavigationBoundary from "@/components/sports/navigation-boundary";
import { getResolvedSportsConfigBySport } from "@/lib/get-sport-config";
import { publicSportSummary } from "@/lib/public-sport-catalog";
import SportCatalog from "@/components/sports/public-sport-catalog";
import { ThemeToggle } from "@/components/theme-toggle";
import { ChangelogWidget } from "@/components/sports/changelog-widget";
import AuthButton from "@/components/sports/auth-button";
import { getUser } from "@/lib/supabase/user";
import { CHANGELOG } from "@/config/changelog";

export const unstable_dynamicStaleTime = 30;

async function CurrentCatalog({ signedIn }: { signedIn: boolean }) {
  let sports: Awaited<ReturnType<typeof getResolvedSportsConfigBySport>>;
  try {
    sports = await getResolvedSportsConfigBySport();
  } catch (error) {
    console.error("Unable to refresh public sport catalog", error);
    return <SportCatalog refreshFailed signedIn={signedIn} />;
  }
  return (
    <SportCatalog signedIn={signedIn} current={Object.values(sports).map(publicSportSummary)} />
  );
}

export default async function Home() {
  const user = await getUser();
  return (
    <div className="max-w-4xl mx-auto mb-12 space-y-8 pt-4">
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-4xl font-bold text-foreground flex items-center gap-3">
          <Image src="/favicon.ico" alt="NTCBC" width={36} height={36} className="rounded-sm" />
          NTCBC Signups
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
      <NavigationBoundary fallback={<SportCatalog signedIn={!!user} />}>
        <CurrentCatalog signedIn={!!user} />
      </NavigationBoundary>
    </div>
  );
}
