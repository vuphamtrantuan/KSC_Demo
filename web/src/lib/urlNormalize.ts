/**
 * Normalize social URLs for dedupe: strip tracking params, lowercase the
 * host, drop the fragment, and map to a stable object id when the path or
 * query string carries one.
 */

const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "igshid",
  "igsh",
  "si",
  "feature",
  "ref",
  "mibextid",
  "fb_action_ids",
  "fb_action_types",
  "fb_source",
  "mc_cid",
  "mc_eid",
]);

function isTrackingParam(key: string): boolean {
  const name = key.toLowerCase();
  return name.startsWith("utm_") || TRACKING_PARAMS.has(name);
}

/**
 * Strip tracking query params, fragment, and trailing-slash noise.
 * Host is lowercased. Meaningful params such as `v` and `story_fbid` stay.
 */
export function normalizeUrl(raw: string): string {
  try {
    const url = new URL(raw.trim());
    url.protocol = url.protocol.toLowerCase();
    url.hostname = url.hostname.toLowerCase();
    url.hash = "";
    const kept = new URLSearchParams();
    url.searchParams.forEach((value, key) => {
      if (!isTrackingParam(key)) kept.set(key, value);
    });
    url.search = kept.toString();
    if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
      url.pathname = url.pathname.slice(0, -1);
    }
    return url.toString();
  } catch {
    return raw.trim();
  }
}

/**
 * Declared platform for a real network host.
 * `example.invalid` and other non-platform hosts return null.
 */
export function platformFromHost(hostname: string): string | null {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  if (
    host === "facebook.com" ||
    host.endsWith(".facebook.com") ||
    host === "fb.com" ||
    host.endsWith(".fb.com") ||
    host === "fb.watch"
  ) {
    return "Facebook";
  }
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) return "TikTok";
  if (
    host === "youtube.com" ||
    host.endsWith(".youtube.com") ||
    host === "youtu.be"
  ) {
    return "YouTube";
  }
  if (
    host === "zalo.me" ||
    host.endsWith(".zalo.me") ||
    host === "zalo.vn" ||
    host.endsWith(".zalo.vn")
  ) {
    return "Zalo";
  }
  return null;
}

/**
 * Stable post id from a URL path or query, without a lookup table.
 * YouTube `watch?v=` and `youtu.be/{id}` share the same id.
 */
export function fallbackCanonicalId(raw: string): string {
  const normalized = normalizeUrl(raw);
  try {
    const url = new URL(normalized);
    const fromQuery =
      url.searchParams.get("v") || url.searchParams.get("story_fbid");
    if (fromQuery) return fromQuery;
    const parts = url.pathname.split("/").filter(Boolean);
    const marker = parts.findIndex((part) =>
      part === "video" ||
      part === "videos" ||
      part === "reel" ||
      part === "posts" ||
      part === "permalink",
    );
    if (marker >= 0 && parts[marker + 1]) return parts[marker + 1];
    return parts[parts.length - 1] || normalized;
  } catch {
    return normalized;
  }
}
