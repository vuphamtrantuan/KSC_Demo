import type { DemoPart, DemoSurface, DemoTone } from "./a2uiDemo";

const TONES = new Set<DemoTone>(["miss", "pend", "ok", "neutral"]);

const ALLOWED_ROOTS = new Set([
  "monitor",
  "queue",
  "rules",
  "audit",
  "records",
  "catalog",
  "import",
  "company",
  "department",
  "employee",
  "ops",
  "submit",
  "evidence",
]);

const SESSION_KEYS = [
  "role",
  "brokerId",
  "departmentId",
  "pilot",
  "dateFrom",
  "dateTo",
] as const;

function clip(value: unknown, max: number): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * Keep a relative in-app href and fill missing session params from the page.
 */
export function safeHref(raw: string, pageQuery: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  let url: URL;
  try {
    url = new URL(trimmed, "http://app.local");
  } catch {
    return null;
  }
  if (url.origin !== "http://app.local") return null;
  const root = url.pathname.split("/").filter(Boolean)[0] ?? "";
  if (!ALLOWED_ROOTS.has(root)) return null;
  if (!/^\/[a-z0-9/-]*$/i.test(url.pathname)) return null;

  const page = new URLSearchParams(pageQuery);
  for (const key of SESSION_KEYS) {
    const value = page.get(key);
    if (value && !url.searchParams.has(key)) url.searchParams.set(key, value);
  }
  const query = url.searchParams.toString();
  return query ? `${url.pathname}?${query}` : url.pathname;
}

function readPart(value: unknown, pageQuery: string): DemoPart | null {
  if (!value || typeof value !== "object") return null;
  const part = value as Record<string, unknown>;
  if (part.kind === "text") {
    const text = clip(part.text, 500);
    return text ? { kind: "text", text } : null;
  }
  if (part.kind === "metric") {
    const label = clip(part.label, 80);
    const metricValue = clip(part.value, 40);
    if (!label || !metricValue) return null;
    const tone = TONES.has(part.tone as DemoTone) ? (part.tone as DemoTone) : "neutral";
    const hint = clip(part.hint, 160);
    const href = safeHref(String(part.href ?? ""), pageQuery);
    const action = clip(part.action, 80);
    return {
      kind: "metric",
      label,
      value: metricValue,
      tone,
      ...(hint ? { hint } : {}),
      ...(href ? { href, action: action || "Xem chi tiết" } : {}),
    };
  }
  if (part.kind === "link") {
    const label = clip(part.label, 80);
    const href = safeHref(String(part.href ?? ""), pageQuery);
    if (!label || !href) return null;
    return { kind: "link", label, href };
  }
  return null;
}

/**
 * Turn model text into the local surface shape. Null when the JSON is unusable.
 */
export function parseModelPayload(
  raw: string,
  pageQuery: string,
): { text: string; surface?: DemoSurface } | null {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
      parsed = JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object") return null;
  const body = parsed as Record<string, unknown>;
  const text = clip(body.text, 600);
  if (!text) return null;

  const surfaceRaw = body.surface;
  if (!surfaceRaw || typeof surfaceRaw !== "object") return { text };
  const surface = surfaceRaw as Record<string, unknown>;
  const title = clip(surface.title, 120);
  const parts = Array.isArray(surface.parts)
    ? surface.parts
        .slice(0, 16)
        .map((part) => readPart(part, pageQuery))
        .filter((part): part is DemoPart => part !== null)
    : [];
  if (!title || parts.length === 0) return { text };

  const id = clip(surface.id, 40).replace(/[^a-z0-9-]/gi, "") || "reply";
  return { text, surface: { id, title, parts } };
}
