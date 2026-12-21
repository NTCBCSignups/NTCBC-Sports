import Link from "next/link";
import { History } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { SessionRow } from "@/lib/get-statistics";
import type { ParticipationState, PlayerSummary } from "../compute";
import CategoryBadge from "./category-badge";
import MetricTile from "./metric-tile";
import { SessionDots, StateLegend, playerMeta } from "./session-dots";

interface PersonalSummaryProps {
  sport: string;
  player: PlayerSummary;
  /** Sessions in view, oldest first. */
  sessions: SessionRow[];
  typeLabel: (type: string) => string;
  showType: boolean;
  legendStates: readonly ParticipationState[];
}

/** One player's own numbers, in the same visual language as the admin dashboard. */
export default function PersonalSummary({
  sport,
  player,
  sessions,
  typeLabel,
  showType,
  legendStates,
}: PersonalSummaryProps) {
  const held = sessions.length;
  const rate = held > 0 ? `${Math.round((player.signedUp / held) * 100)}%` : "—";

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <MetricTile label="Signed up" value={player.signedUp} />
        <MetricTile label="Sessions held" value={held} />
        <MetricTile label="Sign-up rate" value={rate} />
        <MetricTile label="Dropped out" value={player.droppedOut} />
      </div>

      <Card className="gap-4 rounded-lg py-4 shadow-none">
        <CardHeader className="px-4">
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            Your sessions
            {held > 0 && <CategoryBadge category={player.category} />}
          </CardTitle>
          <CardDescription>
            {held > 0 ? playerMeta(player, held) : "No sessions were held in this period."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 px-4">
          {held > 0 && (
            <>
              <SessionDots
                sessions={sessions}
                states={player.states}
                typeLabel={typeLabel}
                showType={showType}
                size="lg"
              />
              <StateLegend states={legendStates} />
            </>
          )}
          <Link
            href={`/${sport}/past`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <History />
            View your past sessions
          </Link>
        </CardContent>
      </Card>
    </>
  );
}
