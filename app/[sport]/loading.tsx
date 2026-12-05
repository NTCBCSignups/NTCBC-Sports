import { LoadingSportPage } from "@/components/sports/loading-content";
import { ScheduleWhileLoading } from "@/components/sports/session/visited-schedule";

export default function Loading() {
  return (
    <div className="max-w-4xl mx-auto mb-12 space-y-6">
      <ScheduleWhileLoading fallback={<LoadingSportPage />} />
    </div>
  );
}
