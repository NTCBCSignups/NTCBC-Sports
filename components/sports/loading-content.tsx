import type { ReactNode } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Placeholders for the admin tabs. Each one copies the outer layout of the tab
 * it stands in for (same wrappers, spacing and row heights), so the page does
 * not jump when the real content arrives. When a tab's layout changes, change
 * its placeholder here too.
 */

/** A bar centred in a box as tall as the text line it stands in for. */
function Line({ box, className }: { box: string; className: string }) {
  return (
    <div className={cn("flex items-center", box)}>
      <Skeleton className={className} />
    </div>
  );
}

/** Stands in for a tab's `text-lg` section heading. */
function Heading({ className = "w-44" }: { className?: string }) {
  return <Line box="h-7" className={cn("h-5", className)} />;
}

/** Stands in for a label above a form control. */
function Field({ label = "w-20", control = "h-9" }: { label?: string; control?: string }) {
  return (
    <div className="space-y-2">
      <Skeleton className={cn("h-3.5", label)} />
      <Skeleton className={cn("w-full", control)} />
    </div>
  );
}

function rows(count: number) {
  return Array.from({ length: count }, (_, index) => index);
}

/** Upcoming and Past: a heading and collapsed session rows. */
function SessionsSkeleton() {
  return (
    <section className="space-y-3">
      <Heading className="w-52" />
      <div className="space-y-2">
        {rows(5).map((row) => (
          <Card key={row} className="flex-row items-center gap-4 rounded-lg p-4 shadow-none">
            <div className="min-w-0 flex-1">
              <Line box="h-5 sm:h-6" className="h-4 w-40 sm:w-56" />
              <div className="mt-1 flex items-center gap-4 sm:gap-6">
                <Line box="h-4 sm:h-5" className="h-3 w-24 sm:w-32" />
                <Line box="h-4 sm:h-5" className="h-3 w-20 sm:w-40" />
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5 sm:gap-2">
              <Skeleton className="h-[22px] w-16 rounded-full" />
              <Skeleton className="h-[22px] w-12 rounded-full" />
            </div>
            <Skeleton className="size-4 shrink-0" />
          </Card>
        ))}
      </div>
    </section>
  );
}

/** People: header, search and role filter, then cards on phones and a table on desktop. */
function PeopleSkeleton() {
  const columns = "grid grid-cols-[1rem_1.4fr_1.6fr_0.9fr_0.8fr_0.8fr_3rem_2.5rem] gap-4 px-3";

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Heading className="w-16" />
          <Skeleton className="h-[22px] w-8 rounded-full" />
        </div>
        <Skeleton className="h-8 w-32" />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Skeleton className="h-9 flex-1" />
        <Skeleton className="h-9 w-full sm:w-[140px]" />
      </div>

      <div className="space-y-2 md:hidden">
        {rows(6).map((row) => (
          <Card key={row} className="flex-row items-center gap-3 rounded-lg p-3 shadow-none">
            <Skeleton className="size-4 shrink-0" />
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1">
              <Line box="h-5" className="h-3.5 w-32" />
              <Line box="h-4" className="h-3 w-44" />
            </div>
            <Skeleton className="h-3 w-4" />
            <div className="flex size-10 items-center justify-center">
              <Skeleton className="size-4" />
            </div>
          </Card>
        ))}
      </div>

      <Card className="hidden gap-0 overflow-hidden rounded-lg py-0 shadow-none md:flex">
        <div className={cn(columns, "h-10 items-center border-b bg-muted/50")}>
          <Skeleton className="size-4" />
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-3 w-10" />
          <Skeleton className="h-3 w-10" />
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-3 w-12 justify-self-end" />
          <span />
        </div>
        {rows(8).map((row) => (
          <div key={row} className={cn(columns, "h-14 items-center border-b last:border-b-0")}>
            <Skeleton className="size-4" />
            <div className="flex items-center gap-2">
              <Skeleton className="size-7 shrink-0 rounded-full" />
              <Skeleton className="h-3.5 w-28" />
            </div>
            <Skeleton className="h-3.5 w-40 max-w-full" />
            <Skeleton className="h-[22px] w-14 rounded-full" />
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3.5 w-6 justify-self-end" />
            <Skeleton className="size-4 justify-self-center" />
          </div>
        ))}
      </Card>
    </section>
  );
}

/** One collapsed settings card: title, description and a chevron. */
function SettingsCardSkeleton({ description }: { description: string }) {
  return (
    <Card>
      <div className="flex items-center gap-3">
        <CardHeader className="flex-1">
          <Skeleton className="h-4 w-36" />
          <Line box="h-5" className={cn("h-3.5 max-w-full", description)} />
        </CardHeader>
        <div className="shrink-0 pr-6">
          <Skeleton className="size-4" />
        </div>
      </div>
    </Card>
  );
}

/** Settings: a heading and the six collapsed setting groups. */
function SettingsSkeleton() {
  return (
    <section className="space-y-3">
      <Heading className="w-24" />
      <div className="space-y-6">
        <div className="space-y-4">
          <SettingsCardSkeleton description="w-72" />
          <SettingsCardSkeleton description="w-48" />
          <SettingsCardSkeleton description="w-60" />
          <SettingsCardSkeleton description="w-80" />
        </div>
        <SettingsCardSkeleton description="w-96" />
        <SettingsCardSkeleton description="w-96" />
      </div>
    </section>
  );
}

/** Create Session: a heading and the session form inside its card. */
function CreateSkeleton() {
  return (
    <section className="space-y-3">
      <Heading className="w-36" />
      <Card className="gap-0 rounded-lg p-4 shadow-none sm:p-6">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="w-12" />
            <Field label="w-32" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {rows(10).map((row) => (
              <Field key={row} label={row % 2 === 0 ? "w-24" : "w-16"} />
            ))}
          </div>
          <Field label="w-28" control="h-16" />
        </div>
      </Card>
    </section>
  );
}

/** Bar heights for the chart placeholder, as a share of the plot height. */
const CHART_BARS = ["45%", "70%", "55%", "85%", "60%", "75%", "40%", "90%", "65%", "50%"];

/** Statistics: header and filters, four tiles, the chart card and the player directory. */
function StatisticsSkeleton() {
  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <Heading className="w-24" />
            <Skeleton className="h-5 w-8 rounded-full" />
            <Skeleton className="h-3 w-16" />
          </div>
          <Line box="h-5" className="h-3.5 w-64 max-w-full" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-8 w-28" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {rows(4).map((tile) => (
          <Card key={tile} className="gap-1 rounded-lg p-4 shadow-none">
            <Line box="h-4" className="h-2.5 w-20" />
            <Line box="h-8" className="h-6 w-14" />
            <Line box="h-4" className="h-3 w-24" />
          </Card>
        ))}
      </div>

      <Card className="gap-4 rounded-lg py-4 shadow-none">
        <CardHeader className="px-4">
          <Skeleton className="h-4 w-40" />
          <Line box="h-5" className="h-3.5 w-72 max-w-full" />
        </CardHeader>
        <CardContent className="space-y-3 px-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-8 w-32" />
          </div>
          <div className="flex h-60 w-full items-end gap-2 sm:gap-3">
            {CHART_BARS.map((height, bar) => (
              <Skeleton key={bar} className="flex-1 rounded-b-none" style={{ height }} />
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <Line box="h-6" className="h-4 w-36" />
        <div className="flex flex-wrap gap-1">
          {rows(5).map((pill) => (
            <Skeleton key={pill} className="h-9 w-24 rounded-full" />
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Skeleton className="h-9 flex-1" />
          <Skeleton className="h-9 w-full sm:w-52" />
        </div>
        <div className="grid gap-2 md:grid-cols-2">
          {rows(6).map((player) => (
            <Card key={player} className="gap-2 rounded-lg p-3 shadow-none">
              <div className="flex items-center justify-between gap-2">
                <Line box="h-5" className="h-3.5 w-32" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
              <Line box="h-4" className="h-3 w-40" />
              <Skeleton className="h-2.5 w-48 max-w-full" />
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Any other tab (CCSA Sync, or one added later): a heading and one card. */
function GenericSkeleton() {
  return (
    <section className="space-y-3">
      <Heading />
      <Card className="gap-3 rounded-lg p-6 shadow-none">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-3.5 w-full max-w-md" />
        <Skeleton className="h-3.5 w-full max-w-sm" />
        <Skeleton className="mt-2 h-9 w-32" />
      </Card>
    </section>
  );
}

const TAB_SKELETONS: Record<string, () => ReactNode> = {
  upcoming: SessionsSkeleton,
  past: SessionsSkeleton,
  people: PeopleSkeleton,
  settings: SettingsSkeleton,
  create: CreateSkeleton,
  statistics: StatisticsSkeleton,
};

/** The placeholder for one admin tab while its data loads. */
export function LoadingAdminContent({ tab }: { tab: string }) {
  const TabSkeleton = TAB_SKELETONS[tab] ?? GenericSkeleton;

  return (
    <div role="status" aria-busy="true" className="animate-in fade-in duration-300">
      <span className="sr-only">Loading…</span>
      <TabSkeleton />
    </div>
  );
}
