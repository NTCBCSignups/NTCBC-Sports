/** Rows per page for each paginated list. One place, so lists stay consistent. */
export const PAGE_SIZE = {
  /** Session cards on a sport's schedule (two-column grid → five rows). */
  schedule: 10,
  /** A signed-in user's past sessions. */
  pastSessions: 10,
  /** Admin upcoming / past session accordions. */
  adminSessions: 10,
  /** Admin people table. */
  people: 25,
  /** Analytics player directory. */
  playerDirectory: 20,
  /** Analytics session rows: the chart's table view and one player's sessions. */
  statsSessions: 10,
  /** Analytics calendar usage: people who subscribed to or downloaded the calendar. */
  calendarUsers: 20,
  /** Admin team access requests. */
  accessRequests: 20,
} as const;

/** Number of pages needed for `total` rows. Always at least 1, so "page 1 of 1" is valid. */
export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(Math.max(0, total) / pageSize));
}

/** Parses a `?page=` value. Anything that is not a positive integer means page 1. */
export function parsePage(value: string | string[] | null | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^\d+$/.test(raw)) return 1;
  const page = Number(raw);
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

/** Keeps a requested page inside the pages that exist for `total` rows. */
export function clampPage(page: number, total: number, pageSize: number): number {
  return Math.min(Math.max(1, Math.trunc(page) || 1), pageCount(total, pageSize));
}

/** Zero-based inclusive row range for a page, in the shape Supabase's `.range()` takes. */
export function pageRange(page: number, pageSize: number): { from: number; to: number } {
  const from = (Math.max(1, page) - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

/** The rows of `items` that belong on `page`. An out-of-range page is clamped. */
export function pageSlice<T>(items: readonly T[], page: number, pageSize: number): T[] {
  const { from, to } = pageRange(clampPage(page, items.length, pageSize), pageSize);
  return items.slice(from, to + 1);
}

/** The page that holds the row at zero-based `index` (page 1 when the row is not found). */
export function pageContaining(index: number, pageSize: number): number {
  return index < 0 ? 1 : Math.floor(index / pageSize) + 1;
}

export type PageWindowItem = number | "ellipsis-start" | "ellipsis-end";

/**
 * Page numbers to render: first, last, the current page and its neighbours,
 * with a gap marker where pages are skipped. A gap of exactly one page shows
 * that page instead, since a marker would take the same space.
 */
export function pageWindow(current: number, count: number, siblings = 1): PageWindowItem[] {
  if (count <= 1) return [1];
  const start = Math.max(2, current - siblings);
  const end = Math.min(count - 1, current + siblings);
  const items: PageWindowItem[] = [1];
  if (start === 3) items.push(2);
  else if (start > 3) items.push("ellipsis-start");
  for (let page = start; page <= end; page++) items.push(page);
  if (end === count - 2) items.push(count - 1);
  else if (end < count - 2) items.push("ellipsis-end");
  items.push(count);
  return items;
}
