import Image from "next/image";
import { RouteLink as Link, ScheduleViewer } from "@/components/sports/route-navigation";
import AuthButton from "@/components/sports/auth-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { ChangelogWidget } from "@/components/sports/changelog-widget";
import LayoutHeader from "@/components/sports/layout-header";
import { BrowseBrand } from "@/components/sports/browse-progress";
import { SessionPreviewProvider } from "@/components/sports/session/session-preview";
import { getUser } from "@/lib/supabase/user";
import { CHANGELOG } from "@/config/changelog";

export default async function SportLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ sport: string }>;
}) {
  const { sport } = await params;
  const user = await getUser();

  return (
    <ScheduleViewer userId={user?.id ?? null}>
      <LayoutHeader>
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <Image src="/favicon.ico" alt="NTCBC" width={18} height={18} className="rounded-sm" />
          <BrowseBrand />
        </Link>
        <div className="flex items-center gap-2">
          {user && (
            <ChangelogWidget key={user.id} userId={user.id} entries={CHANGELOG.slice(0, 10)} />
          )}
          <ThemeToggle />
          <AuthButton user={user} sport={sport} />
        </div>
      </LayoutHeader>
      <SessionPreviewProvider
        key={JSON.stringify([sport, user?.id])}
        sport={sport}
        userId={user?.id ?? null}
      >
        {children}
      </SessionPreviewProvider>
    </ScheduleViewer>
  );
}
