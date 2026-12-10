import { createAdminClient } from "@/lib/supabase/admin";
import {
  EVIDENCE_BUCKET,
  evidenceContentType,
} from "@/lib/evidenceStorageShared";

export {
  EVIDENCE_BUCKET,
  evidenceContentType,
  evidencePublicUrl,
} from "@/lib/evidenceStorageShared";

/**
 * Upload a live evidence screenshot. Uses the service role (server only).
 */
export async function uploadEvidenceImage(
  fileName: string,
  bytes: Buffer,
  contentType = evidenceContentType(fileName),
): Promise<void> {
  const base = fileName.replace(/^\/+/, "").split(/[/\\]/).pop() ?? "";
  if (!base || base.includes("..")) {
    throw new Error("Tên file minh chứng không hợp lệ");
  }
  const admin = createAdminClient();
  const { error } = await admin.storage.from(EVIDENCE_BUCKET).upload(base, bytes, {
    contentType,
    upsert: false,
    cacheControl: "3600",
  });
  if (error) throw new Error(error.message);
}

/**
 * Download an uploaded evidence image for hashing / assess.
 */
export async function downloadEvidenceImage(
  fileName: string,
): Promise<Buffer | null> {
  const base = fileName.replace(/^\/+/, "").split(/[/\\]/).pop() ?? "";
  if (!base || base.includes("..")) return null;
  const admin = createAdminClient();
  const { data, error } = await admin.storage.from(EVIDENCE_BUCKET).download(base);
  if (error || !data) return null;
  return Buffer.from(await data.arrayBuffer());
}
