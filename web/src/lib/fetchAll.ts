import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Page through a Supabase table select until all rows are loaded.
 * Default PostgREST max is 1000 rows per request.
 */
export async function fetchAll<T extends Record<string, unknown>>(
  supabase: SupabaseClient,
  table: string,
  columns = "*",
  pageSize = 1000,
): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;
  for (;;) {
    const to = from + pageSize - 1;
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .range(from, to);
    if (error) throw new Error(`${table}: ${error.message}`);
    const chunk = (data ?? []) as T[];
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
    from += pageSize;
  }
  return rows;
}
