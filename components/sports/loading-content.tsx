import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Placeholders for the settings tabs while their data loads. There are three
 * shapes (a list, a form and a dashboard). Each tab picks the closest one and
 * gives it roughly its own row count and row height, so the page keeps about
 * the same size when the real content arrives. They approximate the tabs; they
 * are not copies of them, so a change inside a tab rarely needs a change here.
 */

const times = (count: number) => Array.from({ length: count }, (_, index) => index);

/** Stands in for a tab's `text-lg` section heading. */
function Heading() {
  return <Skeleton className="my-1 h-5 w-44" />;
}

/** A search box and a filter above a list. */
function Toolbar() {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Skeleton className="h-9 flex-1" />
      <Skeleton className="h-9 w-full sm:w-36" />
    </div>
  );
}

/** A heading over a stack of rows, each with two lines of text. */
function ListSkeleton({
  rows,
  row,
  gap = "space-y-2",
  toolbar = false,
}: {
  rows: number;
  /** Height of one row, matched to the tab's real rows. */
  row: string;
  gap?: string;
  toolbar?: boolean;
}) {
  return (
    <section className="space-y-3">
      <Heading />
      {toolbar && <Toolbar />}
      <div className={gap}>
        {times(rows).map((index) => (
          <Card
            key={index}
            className={cn("flex-row items-center gap-4 rounded-lg px-4 py-0 shadow-none", row)}
          >
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-40 sm:w-56" />
              <Skeleton className="h-3 w-28 max-w-full sm:w-72" />
            </div>
            <Skeleton className="size-4 shrink-0" />
          </Card>
        ))}
      </div>
    </section>
  );
}

/** A heading over one card of labelled fields in two columns. */
function FormSkeleton({ fields }: { fields: number }) {
  return (
    <section className="space-y-3">
      <Heading />
      <Card className="grid gap-4 rounded-lg p-4 shadow-none sm:grid-cols-2 sm:p-6">
        {times(fields).map((index) => (
          <div key={index} className="space-y-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </Card>
    </section>
  );
}

/** Filters, a row of tiles, a chart and a grid of cards. */
function DashboardSkeleton({ tiles, cards }: { tiles: number; cards: number }) {
  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <Heading />
        <Skeleton className="h-8 w-56" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {times(tiles).map((index) => (
          <Card key={index} className="h-[104px] rounded-lg shadow-none" />
        ))}
      </div>
      <Card className="gap-4 rounded-lg p-4 shadow-none">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-60 w-full" />
      </Card>
      <div className="space-y-3">
        <Toolbar />
        <div className="grid gap-2 md:grid-cols-2">
          {times(cards).map((index) => (
            <Card key={index} className="h-[98px] rounded-lg shadow-none" />
          ))}
        </div>
      </div>
    </section>
  );
}

const sessions = <ListSkeleton rows={5} row="h-[72px] sm:h-20" />;

const TAB_SKELETONS: Record<string, ReactNode> = {
  upcoming: sessions,
  past: sessions,
  people: <ListSkeleton rows={8} row="h-14" toolbar />,
  // The six collapsed setting groups.
  settings: <ListSkeleton rows={6} row="h-[90px]" gap="space-y-4" />,
  // The session form: twelve fields and the notes box.
  create: <FormSkeleton fields={13} />,
  // Four metric tiles, the chart and a first page of player cards.
  statistics: <DashboardSkeleton tiles={4} cards={6} />,
};

/** Any other tab (CCSA Sync, or one added later): a heading and one card. */
const fallback = <ListSkeleton rows={1} row="h-40" />;

/** The placeholder for one settings tab while its data loads. */
export function LoadingAdminContent({ tab }: { tab: string }) {
  return (
    <div role="status" aria-busy="true" className="animate-in fade-in duration-300">
      <span className="sr-only">Loading…</span>
      {TAB_SKELETONS[tab] ?? fallback}
    </div>
  );
}
