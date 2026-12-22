import { useMemo, useState } from "react";
import { clampPage, pageSlice } from "@/lib/pagination";

/**
 * Page state for a list that is already in memory. Pair it with
 * `ListPagination`:
 *
 * ```tsx
 * const paging = usePagination(matches, PAGE_SIZE.people);
 * paging.rows.map(...)
 * <ListPagination {...paging.control} itemLabel="people" label="People pages" />
 * ```
 *
 * The page is clamped when it is read, so a list that shrinks can never strand
 * the view on a page that no longer exists. Going back to page one when a
 * search, filter or sort changes is left to the caller: call `setPage(1)`
 * where that change is made.
 *
 * Lists paged in the database or kept in the URL do not use this; see
 * `lib/pagination.ts`.
 */
export function usePagination<T>(items: readonly T[], pageSize: number) {
  const [requestedPage, setPage] = useState(1);
  const page = clampPage(requestedPage, items.length, pageSize);
  const rows = useMemo(() => pageSlice(items, page, pageSize), [items, page, pageSize]);
  return {
    /** The items on the current page. */
    rows,
    page,
    setPage,
    /** The paging props of `ListPagination`. */
    control: { page, total: items.length, pageSize, onPageChange: setPage },
  };
}
