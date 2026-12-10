import { Loader2 } from "lucide-react";

export function BrowsePending({ delayed = false }: { delayed?: boolean }) {
  return (
    <span
      data-browse-pending={delayed ? "delayed" : "immediate"}
      role="status"
      aria-label="Loading"
      className="sr-only"
    />
  );
}

export function BrowseBrand() {
  return (
    <span className="inline-flex items-center gap-3 whitespace-nowrap">
      NTCBC Signups
      <Loader2
        aria-hidden="true"
        className="browse-spinner size-3.5 shrink-0 animate-spin text-muted-foreground"
      />
    </span>
  );
}
