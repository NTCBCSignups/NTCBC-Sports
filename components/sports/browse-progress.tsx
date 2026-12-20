import { Spinner } from "@/components/ui/spinner";

export function BlankNavigation() {
  return <span role="status" aria-label="Loading" className="sr-only" data-blank-navigation />;
}

export function BrowsePending() {
  return <span data-browse-pending role="status" aria-label="Loading" className="sr-only" />;
}

export function BrowseBrand() {
  return (
    <span className="inline-flex items-center gap-3 whitespace-nowrap">
      NTCBC Signups
      {/* Decorative: BrowsePending carries the announced status. */}
      <Spinner
        aria-hidden="true"
        className="browse-spinner size-3.5 shrink-0 text-muted-foreground"
      />
    </span>
  );
}
