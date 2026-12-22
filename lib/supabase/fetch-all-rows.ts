/** PostgREST returns at most this many rows per request by default. */
export const ROW_BATCH_SIZE = 1000;

/**
 * Reads every row of a query by walking it in batches. A single request stops
 * at {@link ROW_BATCH_SIZE} rows without saying so, which would silently drop
 * the rest.
 *
 * A failed batch throws. Rows from the batches before it are discarded: a
 * partial result looks complete and is wrong, which is worse than an error.
 *
 * @param failure - Message for the thrown error, naming what was being read.
 * @param fetchBatch - Runs the query for one inclusive row range. The query
 *   must sort on something unique, or rows can repeat or go missing between
 *   batches.
 */
export async function fetchAllRows<T>(
  failure: string,
  fetchBatch: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += ROW_BATCH_SIZE) {
    const { data, error } = await fetchBatch(from, from + ROW_BATCH_SIZE - 1);
    if (error) throw new Error(failure, { cause: error });
    rows.push(...(data ?? []));
    if (!data || data.length < ROW_BATCH_SIZE) return rows;
  }
}
