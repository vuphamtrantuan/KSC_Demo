/** Convert Next.js searchParams object into URLSearchParams. */
export function toSearchParams(
  raw: Record<string, string | string[] | undefined>,
): URLSearchParams {
  const sp = new URLSearchParams();
  Object.entries(raw).forEach(([k, v]) => {
    if (typeof v === "string") sp.set(k, v);
  });
  return sp;
}
