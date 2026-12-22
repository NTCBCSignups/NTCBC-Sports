import { CalendarDays, Clock, MapPin } from "lucide-react";
import { getResolvedTab, type Role } from "@/config/config-resolver";
import type { ResolvedSportConfig } from "@/config/config-interfaces";
import { StatusBadge } from "@/components/sports/badges";
import { RouteLink as Link } from "@/components/sports/route-navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate, formatTime } from "@/lib/format";
import type { PastSessionEntry } from "@/lib/get-data";
import { getSessionPath } from "@/lib/session-route";
import { sessionPillClassFromColor } from "@/lib/session-type-pill";
import { cn } from "@/lib/utils";

export interface PastSessionItem extends PastSessionEntry {
  title: string;
  typeLabel: string;
  /** Classes for the session type pill; undefined falls back to a plain outline. */
  pillClass?: string;
  /** Link to the session, or null when the user may not open it. */
  href: string | null;
  /** "🥎 Softball". Shown when the list mixes several sports. */
  sportLabel: string;
}

/**
 * Resolves what a past session row shows from its sport's settings and the
 * user's role there. A sport whose settings can no longer be read still lists
 * the session, without a link.
 */
export function toPastSessionItem(
  entry: PastSessionEntry,
  config: ResolvedSportConfig | null,
  role: Role,
): PastSessionItem {
  const { session } = entry;
  const date = formatDate(session.date, "short", true);
  if (!config) {
    return {
      ...entry,
      title: session.title || date,
      typeLabel: session.session_type,
      href: null,
      sportLabel: session.sport,
    };
  }
  const tab = getResolvedTab(config, session.session_type);
  return {
    ...entry,
    title: session.title || `${tab.defaultTitlePrefix ?? tab.label}: ${date}`,
    typeLabel: tab.label,
    pillClass: sessionPillClassFromColor(tab.sessionPillColor),
    href: role >= tab.permissions.view ? getSessionPath(session.sport, session.id) : null,
    sportLabel: `${config.emoji} ${config.name}`,
  };
}

/** Read-only list of sessions a user took part in. */
export default function PastSessionList({
  items,
  showSport = false,
}: {
  items: PastSessionItem[];
  /** Name each session's sport (lists that span several sports). */
  showSport?: boolean;
}) {
  return (
    <ul className="space-y-3">
      {items.map(({ session, signupStatus, title, typeLabel, pillClass, href, sportLabel }) => (
        <li key={session.id}>
          <Card className={cn("relative gap-0 py-4", href && "transition-shadow hover:shadow-md")}>
            {href && (
              <Link
                href={href}
                className="absolute inset-0 z-10 rounded-xl"
                aria-label={`View ${title}`}
              />
            )}
            <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1.5">
                {showSport && <p className="text-xs text-muted-foreground">{sportLabel}</p>}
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
                  className={cn("rounded-full border font-normal shadow-none", pillClass)}
                >
                  {typeLabel}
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
      ))}
    </ul>
  );
}
