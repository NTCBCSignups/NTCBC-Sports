import { notFound, redirect } from "next/navigation";
import { History } from "lucide-react";
import BreadcrumbNav from "@/components/sports/breadcrumb-nav";
import { RouteLink as Link } from "@/components/sports/route-navigation";
import PastSessionList, { toPastSessionItem } from "@/components/sports/session/past-session-list";
import { ListPagination } from "@/components/shared/list-pagination";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { getUserPastSessions } from "@/lib/get-data";
import { getResolvedSportConfig } from "@/lib/get-sport-config";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { getCachedUserSportRole, getUser } from "@/lib/supabase/user";

/** A signed-in user's own past sessions. Read-only: past sessions cannot be changed by participants. */
export default async function PastSessionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ sport: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const [{ sport }, query] = await Promise.all([params, searchParams]);
  const config = await getResolvedSportConfig(sport);
  if (!config) notFound();

  const user = await getUser();
  if (!user) redirect(`/${sport}`);

  const [{ role }, { entries, total, page }] = await Promise.all([
    getCachedUserSportRole(user.id, sport),
    getUserPastSessions(sport, user.id, parsePage(query.page), PAGE_SIZE.pastSessions),
  ]);

  return (
    <div className="max-w-4xl mx-auto mb-12 space-y-6">
      <BreadcrumbNav
        items={[
          { label: "NTCBC", href: "/" },
          { label: `${config.emoji} ${config.name}`, href: `/${sport}`, schedule: true },
        ]}
        current="Past sessions"
      />

      <div className="space-y-2">
        <h1 className="text-4xl font-bold text-foreground">Your past sessions</h1>
        <p className="text-sm text-muted-foreground">
          Sessions you signed up for that have already taken place. Past sessions are read-only.
        </p>
      </div>

      {entries.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <History />
            </EmptyMedia>
            <EmptyTitle>No past sessions yet</EmptyTitle>
            <EmptyDescription>
              Sessions you sign up for will appear here once they have taken place.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild variant="outline" size="sm">
              <Link href={`/${sport}`}>View upcoming sessions</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <PastSessionList items={entries.map((entry) => toPastSessionItem(entry, config, role))} />
      )}

      <ListPagination
        page={page}
        total={total}
        pageSize={PAGE_SIZE.pastSessions}
        itemLabel="sessions"
        label="Past sessions pages"
        hrefForPage={(target) => `/${sport}/past${target > 1 ? `?page=${target}` : ""}`}
      />
    </div>
  );
}
