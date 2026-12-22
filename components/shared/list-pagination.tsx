import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
} from "@/components/ui/pagination";
import { pageCount as countPages, pageRange, pageWindow } from "@/lib/pagination";
import { cn } from "@/lib/utils";

interface ListPaginationProps {
  /** Current page, starting at 1. */
  page: number;
  /** Total rows across all pages. */
  total: number;
  pageSize: number;
  /** Plural noun for the summary line, e.g. "sessions". */
  itemLabel: string;
  /** Accessible name for the navigation landmark, e.g. "Past sessions pages". */
  label: string;
  /**
   * Server-paged lists: builds the URL for a page. Renders links, so paging
   * works without JavaScript and survives a reload.
   */
  hrefForPage?: (page: number) => string;
  /** Client-paged lists: called with the page to show. Renders buttons. */
  onPageChange?: (page: number) => void;
  className?: string;
}

/**
 * The one pagination control for every list in the app. Built from the shadcn
 * `Pagination` parts; pass `hrefForPage` for server-paged lists or
 * `onPageChange` for client-paged ones.
 *
 * Renders only the summary line when everything fits on one page, and nothing
 * at all when the list is empty.
 */
export function ListPagination({
  page,
  total,
  pageSize,
  itemLabel,
  label,
  hrefForPage,
  onPageChange,
  className,
}: ListPaginationProps) {
  if (total <= 0) return null;
  const count = countPages(total, pageSize);
  const { from, to } = pageRange(page, pageSize);
  const summary = (
    <p className="text-sm text-muted-foreground" aria-live="polite">
      Showing {from + 1}–{Math.min(to + 1, total)} of {total} {itemLabel}
    </p>
  );
  if (count <= 1) return <div className={className}>{summary}</div>;

  function control(target: number, children: React.ReactNode, options: ControlOptions) {
    const { ariaLabel, current = false, disabled = false, size = "icon" } = options;
    const classes = cn(
      buttonVariants({ variant: current ? "outline" : "ghost", size }),
      options.className,
    );
    if (disabled) {
      return (
        <span aria-disabled="true" aria-label={ariaLabel} className={cn(classes, "opacity-50")}>
          {children}
        </span>
      );
    }
    if (hrefForPage) {
      return (
        <Link
          href={hrefForPage(target)}
          aria-label={ariaLabel}
          aria-current={current ? "page" : undefined}
          className={classes}
        >
          {children}
        </Link>
      );
    }
    return (
      <Button
        type="button"
        variant={current ? "outline" : "ghost"}
        size={size}
        aria-label={ariaLabel}
        aria-current={current ? "page" : undefined}
        className={options.className}
        onClick={() => onPageChange?.(target)}
      >
        {children}
      </Button>
    );
  }

  return (
    <div
      className={cn("flex flex-col items-center gap-3 sm:flex-row sm:justify-between", className)}
    >
      {summary}
      <Pagination aria-label={label} className="mx-0 w-auto">
        <PaginationContent>
          <PaginationItem>
            {control(
              page - 1,
              <>
                <ChevronLeftIcon />
                <span className="hidden sm:block">Previous</span>
              </>,
              {
                ariaLabel: "Go to previous page",
                disabled: page <= 1,
                size: "default",
                className: "gap-1 px-2.5",
              },
            )}
          </PaginationItem>
          {pageWindow(page, count).map((item) => (
            <PaginationItem key={item}>
              {typeof item === "number" ? (
                control(item, item, { ariaLabel: `Go to page ${item}`, current: item === page })
              ) : (
                <PaginationEllipsis />
              )}
            </PaginationItem>
          ))}
          <PaginationItem>
            {control(
              page + 1,
              <>
                <span className="hidden sm:block">Next</span>
                <ChevronRightIcon />
              </>,
              {
                ariaLabel: "Go to next page",
                disabled: page >= count,
                size: "default",
                className: "gap-1 px-2.5",
              },
            )}
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}

interface ControlOptions {
  ariaLabel: string;
  current?: boolean;
  disabled?: boolean;
  size?: "icon" | "default";
  className?: string;
}
