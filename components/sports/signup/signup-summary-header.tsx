import { colors } from "@/lib/styles";
import type { ScheduleCard } from "@/lib/schedule-snapshot";

export function emptySignupPreview(
  card: Pick<ScheduleCard, "signup_count" | "showsAttendance" | "player_cap" | "countStale">,
) {
  return !card.countStale && card.signup_count === 0 && card.showsAttendance ? (
    <div aria-busy="true" className="overflow-hidden rounded-lg border bg-card">
      <SignupSummaryHeader confirmedCount={0} waitlistedCount={0} playerCap={card.player_cap} />
    </div>
  ) : null;
}

interface SignupSummaryHeaderProps {
  confirmedCount: number;
  waitlistedCount: number;
  playerCap: number | null;
}

export default function SignupSummaryHeader({
  confirmedCount,
  waitlistedCount,
  playerCap,
}: SignupSummaryHeaderProps) {
  return (
    <div className="flex border-b">
      <div className="flex-1 px-4 py-3 border-r">
        <p className="text-xs text-muted-foreground mb-0.5">Confirmed</p>
        <p
          className={`text-sm font-semibold ${playerCap && confirmedCount > playerCap ? colors.warning : "text-foreground"}`}
        >
          {confirmedCount}
          {playerCap ? ` / ${playerCap}` : ""}
        </p>
      </div>
      <div className="flex-1 px-4 py-3">
        <p className="text-xs text-muted-foreground mb-0.5">Waitlist</p>
        <p className="text-sm font-semibold text-foreground">{waitlistedCount}</p>
      </div>
    </div>
  );
}
