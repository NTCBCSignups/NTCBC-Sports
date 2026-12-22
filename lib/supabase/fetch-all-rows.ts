/** PostgREST returns at most this many rows per request by default. */
export const ROW_BATCH_SIZE = 1000;

/**
 * Reads every row of a query by walking it in batches. A single request stops
 * at the project's row limit ({@link ROW_BATCH_SIZE} by default) without
 * saying so, which would silently drop the rest.
 *
 * The query must ask for an exact count (`select(columns, { count: "exact" })`).
 * The count, not the size of a batch, says when the read is complete, so a
 * project whose row limit is lower than the batch size is still read in full.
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
  fetchBatch: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error, count } = await fetchBatch(rows.length, rows.length + ROW_BATCH_SIZE - 1);
    if (error) throw new Error(failure, { cause: error });
    if (count === null) {
      throw new Error(failure, { cause: new Error("The query did not ask for an exact count") });
    }
    rows.push(...(data ?? []));
    if (rows.length >= count) return rows;
    if (!data?.length) {
      throw new Error(failure, {
        cause: new Error(`Read ${rows.length} of ${count} rows before the batches ran out`),
      });
    }
  }
}
