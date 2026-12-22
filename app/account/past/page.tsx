import { redirect } from "next/navigation";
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
import { getUserPastSessionCounts, getUserPastSessions } from "@/lib/get-data";
import { getAllSportSummaries, getResolvedSportConfig } from "@/lib/get-sport-config";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { getCachedUserSportRole, getUser } from "@/lib/supabase/user";

/**
 * A signed-in user's past sessions across every sport and ministry, reached
 * from the account menu, with a filter for one sport. Read-only, like the
 * per-sport list.
 */
export default async function AccountPastSessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; sport?: string }>;
}) {
  const user = await getUser();
  if (!user) redirect("/");

  // Not the homepage catalog: a sport hidden from the homepage still belongs in
  // the history of someone who signed up for it.
  const [query, catalog, counts] = await Promise.all([
    searchParams,
    getAllSportSummaries(),
    getUserPastSessionCounts(user.id),
  ]);
  // Only sports the user has history in can be chosen; anything else means "all".
  const filters = catalog.filter((sport) => counts.has(sport.id));
  const selected = filters.find((sport) => sport.id === query.sport)?.id ?? null;
  const allCount = [...counts.values()].reduce((sum, count) => sum + count, 0);

  // The filter badges and the page count come from the same numbers.
  const { entries, total, page } = await getUserPastSessions(
    selected,
    user.id,
    parsePage(query.page),
    PAGE_SIZE.pastSessions,
    selected ? counts.get(selected) : allCount,
  );
  const hrefFor = (sport: string | null, target = 1) => {
    const params = new URLSearchParams();
    if (sport) params.set("sport", sport);
    if (target > 1) params.set("page", String(target));
    const search = params.toString();
    return search ? `/account/past?${search}` : "/account/past";
  };

  // Each row is labelled and linked according to its own sport's settings and
  // the user's role there, so look both up once per sport on this page.
  const sports = [...new Set(entries.map((entry) => entry.session.sport))];
  const bySport = new Map(
    await Promise.all(
      sports.map(async (sport) => {
        const [config, { role }] = await Promise.all([
          getResolvedSportConfig(sport),
          getCachedUserSportRole(user.id, sport),
        ]);
        return [sport, { config, role }] as const;
      }),
    ),
  );
  const items = entries.map((entry) => {
    const { config, role } = bySport.get(entry.session.sport)!;
    return toPastSessionItem(entry, config, role);
  });

  return (
    <div className="max-w-4xl mx-auto mb-12 space-y-6">
      <BreadcrumbNav items={[{ label: "NTCBC", href: "/" }]} current="Past sessions" />

      <div className="space-y-2">
        <h1 className="text-4xl font-bold text-foreground">Your past sessions</h1>
        <p className="text-sm text-muted-foreground">
          Everything you signed up for that has already taken place, across all sports and
          ministries. Past sessions are read-only.
        </p>
      </div>

      {filters.length > 1 && (
        <nav aria-label="Filter by sport or ministry" className="flex flex-wrap gap-2">
          {[
            { id: null, label: "All" },
            ...filters.map((f) => ({ id: f.id, label: `${f.emoji} ${f.name}` })),
          ].map((filter) => (
            <Button
              key={filter.id ?? "all"}
              asChild
              size="sm"
              variant={filter.id === selected ? "default" : "outline"}
              className="rounded-full"
            >
              <Link
                href={hrefFor(filter.id)}
                aria-current={filter.id === selected ? "page" : undefined}
              >
                {filter.label}
                <span className="tabular-nums opacity-70">
                  {filter.id ? counts.get(filter.id) : allCount}
                </span>
              </Link>
            </Button>
          ))}
        </nav>
      )}

      {items.length === 0 ? (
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
              <Link href="/">Browse sports and ministries</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <PastSessionList items={items} showSport />
      )}

      <ListPagination
        page={page}
        total={total}
        pageSize={PAGE_SIZE.pastSessions}
        itemLabel="sessions"
        label="Past sessions pages"
        hrefForPage={(target) => hrefFor(selected, target)}
      />
    </div>
  );
}
