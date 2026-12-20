import { notFound, redirect } from "next/navigation";
import { CalendarDays, Clock, History, MapPin } from "lucide-react";
import { getResolvedTab } from "@/config/config-resolver";
import BreadcrumbNav from "@/components/sports/breadcrumb-nav";
import { StatusBadge } from "@/components/sports/badges";
import { RouteLink as Link } from "@/components/sports/route-navigation";
import { ListPagination } from "@/components/shared/list-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { formatDate, formatTime } from "@/lib/format";
import { getUserPastSessions } from "@/lib/get-data";
import { getResolvedSportConfig } from "@/lib/get-sport-config";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { getSessionPath } from "@/lib/session-route";
import { sessionPillClassFromColor } from "@/lib/session-type-pill";
import { getCachedUserSportRole, getUser } from "@/lib/supabase/user";
import { cn } from "@/lib/utils";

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
        <ul className="space-y-3">
          {entries.map(({ session, signupStatus }) => {
            const tab = getResolvedTab(config, session.session_type);
            const title =
              session.title ||
              `${tab.defaultTitlePrefix ?? tab.label}: ${formatDate(session.date, "short", true)}`;
            const canView = role >= tab.permissions.view;
            return (
              <li key={session.id}>
                <Card
                  className={cn(
                    "relative gap-0 py-4",
                    canView && "transition-shadow hover:shadow-md",
                  )}
                >
                  {canView && (
                    <Link
                      href={getSessionPath(sport, session.id)}
                      className="absolute inset-0 z-10 rounded-xl"
                      aria-label={`View ${title}`}
                    />
                  )}
                  <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <p className="truncate font-semibold text-foreground">{title}</p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <CalendarDays className="h-4 w-4 shrink-0" />
                          {formatDate(session.date, "short", true)}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Clock className="h-4 w-4 shrink-0" />
                          {formatTime(session.time_start)} – {formatTime(session.time_end)}
                        </span>
                        <span className="flex min-w-0 items-center gap-1.5">
                          <MapPin className="h-4 w-4 shrink-0" />
                          <span className="truncate">{session.location_name}</span>
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className={cn(
                          "rounded-full border font-normal shadow-none",
                          sessionPillClassFromColor(tab.sessionPillColor),
                        )}
                      >
                        {tab.label}
                      </Badge>
                      {session.status === "cancelled" ? (
                        <Badge variant="destructive">Cancelled</Badge>
                      ) : (
                        <StatusBadge
                          status={signupStatus}
                          label={signupStatus === "confirmed" ? "Signed up" : undefined}
                        />
                      )}
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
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
