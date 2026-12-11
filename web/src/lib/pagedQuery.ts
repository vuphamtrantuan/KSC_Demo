import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Page through a filtered PostgREST select until all rows load.
 * Avoids the silent ~1000-row default cap on unpaginated queries.
 */
export async function fetchPagedFiltered<T>(
  buildQuery: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  pageSize = 1000,
): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;
  for (;;) {
    const to = from + pageSize - 1;
    const { data, error } = await buildQuery(from, to);
    if (error) throw new Error(error.message);
    const chunk = data ?? [];
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
    from += pageSize;
  }
  return rows;
}

/**
 * Chunk broker ids then page each chunk (URL/filter size + PostgREST row cap).
 */
export async function fetchByBrokerChunks<T>(
  supabase: SupabaseClient,
  table: string,
  columns: string,
  brokerIds: string[],
  applyFilters: (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    q: any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ) => any,
  brokerChunkSize = 80,
  pageSize = 1000,
): Promise<T[]> {
  if (brokerIds.length === 0) return [];
  const rows: T[] = [];
  for (let i = 0; i < brokerIds.length; i += brokerChunkSize) {
    const idChunk = brokerIds.slice(i, i + brokerChunkSize);
    const page = await fetchPagedFiltered<T>(
      (from, to) =>
        applyFilters(
          supabase.from(table).select(columns).in("broker_id", idChunk),
        ).range(from, to),
      pageSize,
    );
    rows.push(...page);
  }
  return rows;
}
