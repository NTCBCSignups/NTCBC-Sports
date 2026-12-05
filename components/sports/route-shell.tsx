import { Skeleton } from "@/components/ui/skeleton";

export function RouteShell({ pathname, title }: { pathname: string; title?: string }) {
  const [sport, section] = pathname.split("/").filter(Boolean);
  const grid = !sport || (!section && sport !== "changelog") || section === "stats";
  const heading =
    title ??
    (!sport
      ? "NTCBC Signups"
      : sport === "changelog"
        ? "What's New"
        : section === "stats"
          ? "Statistics"
          : section === "session"
            ? "Session details"
            : section === "admin"
              ? "Admin"
              : `${sport.charAt(0).toUpperCase()}${sport.slice(1).replaceAll("-", " ")} schedule`);
  return (
    <section aria-busy="true" aria-label={heading} className="max-w-4xl mx-auto mb-12 space-y-6">
      <h1 className="text-4xl font-bold">{heading}</h1>
      <div aria-hidden="true" className="space-y-6">
        <Skeleton className="h-4 w-48 max-w-full" />
        <div className={grid ? "grid gap-6 md:grid-cols-2" : "space-y-4"}>
          {Array.from({ length: grid ? 4 : 3 }, (_, index) => (
            <div key={index} className="rounded-xl border bg-card p-6 space-y-4">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className={grid ? "h-9 w-full rounded-full" : "h-4 w-2/3"} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
