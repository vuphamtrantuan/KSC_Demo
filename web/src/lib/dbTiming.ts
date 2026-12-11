/**
 * Lightweight server-side timing for DB-heavy paths.
 * Logs to stdout (Vercel / next logs); no PII.
 */
export async function timed<T>(
  label: string,
  fn: () => Promise<T>,
): Promise<T> {
  const t0 = Date.now();
  try {
    return await fn();
  } finally {
    console.info(`[db] ${label} ${Date.now() - t0}ms`);
  }
}
