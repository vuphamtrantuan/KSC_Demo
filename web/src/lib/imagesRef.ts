/**
 * Demo evidence images live on disk under web/data/images_ref/ — not in the DB.
 * Live uploads live in Supabase Storage bucket `evidence`.
 * Resolve a displayable URL from filename, mock URL, or stable id.
 */

import { evidencePublicUrl } from "./evidenceStorageShared";

/** Interaction (LIKE/SHARE/COMMENT) mock screenshots. */
export const ACT_REF_FILES = [
  "ACT_A.png",
  "ACT_B.png",
  "ACT_C.png",
  "ACT_D.png",
] as const;

/** Post mock screenshots. */
export const POST_REF_FILES = [
  "POST_A.png",
  "POST_B.png",
  "POST_C.png",
  "POST_D.png",
  "POST_E.png",
  "POST_F.png",
  "POST_OLD.png",
  "POST_A_crop.jpg",
] as const;

const KNOWN = new Set<string>([...ACT_REF_FILES, ...POST_REF_FILES]);

const NAME_IN_URL =
  /\b((?:ACT|POST)_[A-Za-z0-9]+(?:_crop)?)\b(?:\.(?:png|jpe?g|webp))?/i;

/** True when filename is a known images_ref asset. */
export function isImagesRefFile(name: string): boolean {
  const base = name.replace(/^\/+/, "").split("/").pop() ?? "";
  return KNOWN.has(base);
}

function matchKnownStem(stem: string): string | null {
  const upper = stem.toUpperCase();
  for (const f of KNOWN) {
    const fStem = f.replace(/\.(png|jpe?g|webp|gif)$/i, "");
    if (fStem.toUpperCase() === upper) return f;
  }
  return null;
}

/** Public URL for a file under data/images_ref. */
export function imagesRefUrl(fileName: string): string {
  const base = fileName.replace(/^\/+/, "").split("/").pop() ?? fileName;
  return `/api/images-ref/${encodeURIComponent(base)}`;
}

/**
 * Prefer images_ref for named demo files; live uploads use Supabase Storage.
 */
export function mediaUrlForFile(fileName: string | null | undefined): string | null {
  if (!fileName?.trim()) return null;
  const base = fileName.replace(/^\/+/, "").split("/").pop() ?? "";
  if (!base) return null;
  if (isImagesRefFile(base)) return imagesRefUrl(base);
  return evidencePublicUrl(base) ?? `/evidence/${base}`;
}

/** Stable non-crypto hash → pool index. */
function hashIndex(key: string, mod: number): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return mod > 0 ? h % mod : 0;
}

/** Pull ACT_X / POST_X(.ext) from a mock or path URL. */
export function extractRefFileFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("/api/images-ref/")) {
    const base = decodeURIComponent(trimmed.slice("/api/images-ref/".length));
    return isImagesRefFile(base) ? base.split("/").pop()! : null;
  }
  if (trimmed.startsWith("/evidence/")) {
    const base = trimmed.slice("/evidence/".length).split("/").pop() ?? "";
    return isImagesRefFile(base) ? base : null;
  }
  if (trimmed.includes("/storage/v1/object/public/evidence/")) {
    const base = decodeURIComponent(trimmed.split("/").pop() ?? "");
    return isImagesRefFile(base) ? base : null;
  }

  const m = trimmed.match(NAME_IN_URL);
  if (!m) return null;
  return matchKnownStem(m[1]);
}

/**
 * Resolve thumbnail URL for a record without reading image bytes from DB.
 * Priority: image_file → known name in url → local path → stable pool by id.
 */
export function resolveRecordImageSrc(input: {
  kind: "interaction" | "post";
  id: string;
  url?: string | null;
  imageFile?: string | null;
}): string {
  const fromFile = mediaUrlForFile(input.imageFile);
  if (fromFile) return fromFile;

  const fromUrlName = extractRefFileFromUrl(input.url);
  if (fromUrlName) return imagesRefUrl(fromUrlName);

  const url = input.url?.trim() ?? "";
  if (
    url.startsWith("/evidence/") ||
    url.startsWith("/api/images-ref/") ||
    url.includes("/storage/v1/object/public/evidence/")
  ) {
    return url;
  }

  const pool =
    input.kind === "post" ? POST_REF_FILES : ACT_REF_FILES;
  return imagesRefUrl(pool[hashIndex(input.id || "x", pool.length)]);
}

/** True when src is a local evidence / images_ref / storage image (for thumbnails). */
export function isLocalEvidenceImage(url: string | null | undefined): boolean {
  if (!url) return false;
  if (
    url.startsWith("/evidence/") ||
    url.startsWith("/api/images-ref/") ||
    url.includes("/storage/v1/object/public/evidence/")
  ) {
    return true;
  }
  try {
    const path = new URL(url, "http://local.invalid").pathname;
    return /\.(png|jpe?g|gif|webp|bmp)$/i.test(path);
  } catch {
    return false;
  }
}
