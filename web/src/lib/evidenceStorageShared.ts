/** Supabase Storage bucket for live evidence screenshots. */
export const EVIDENCE_BUCKET = "evidence";

const EXT_CONTENT_TYPE: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

/** Content-Type for a stored evidence filename. */
export function evidenceContentType(fileName: string): string {
  const lower = fileName.toLowerCase();
  const ext = lower.includes(".") ? lower.slice(lower.lastIndexOf(".")) : "";
  return EXT_CONTENT_TYPE[ext] ?? "application/octet-stream";
}

/**
 * Public CDN URL for an uploaded evidence object.
 * Safe for Client Components — only needs NEXT_PUBLIC_SUPABASE_URL.
 */
export function evidencePublicUrl(fileName: string): string | null {
  const base = fileName.replace(/^\/+/, "").split(/[/\\]/).pop() ?? "";
  if (!base || base.includes("..")) return null;
  const root = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  if (!root) return null;
  return `${root}/storage/v1/object/public/${EVIDENCE_BUCKET}/${encodeURIComponent(base)}`;
}
