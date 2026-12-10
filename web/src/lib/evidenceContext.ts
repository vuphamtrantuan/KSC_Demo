import { createHash } from "crypto";
import { readFile } from "fs/promises";
import path from "path";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  resolveCanonicalId,
  type AssessContext,
  type CompanyPostRef,
  type EvidenceSubmissionInput,
  type ExistingPostRef,
  type UrlLookupRow,
  type VerificationActionRow,
  type VerificationPostRow,
  type WindowRule,
} from "./evidenceAssess";
import { downloadEvidenceImage } from "./evidenceStorage";

/** SHA-256 of a stored screenshot. Missing files are skipped. */
async function hashImageFile(fileName: string): Promise<string | null> {
  const base = fileName.split(/[/\\]/).pop() ?? "";
  if (!base || base.includes("..")) return null;
  // Keep paths statically scoped under public/evidence + data/images_ref
  // so Turbopack does not trace the whole project into the serverless bundle.
  const candidates = [
    path.join(process.cwd(), "public", "evidence", base),
    path.join(process.cwd(), "data", "images_ref", base),
  ];
  for (const file of candidates) {
    try {
      const buf = await readFile(/*turbopackIgnore: true*/ file);
      return createHash("sha256").update(buf).digest("hex");
    } catch {
      // Try the next folder.
    }
  }
  try {
    const remote = await downloadEvidenceImage(base);
    if (remote) return createHash("sha256").update(remote).digest("hex");
  } catch {
    // Storage miss — treat as no hash.
  }
  return null;
}

/**
 * Independent sources for assessSubmission.
 * `submissions` is the full queue (caller-supplied) so duplicate checks see every claim.
 */
export async function loadEvidenceContext(
  supabase: SupabaseClient,
  submissions: EvidenceSubmissionInput[],
): Promise<AssessContext> {
  const [lookup, posts, actions, rules, company, vCompany] = await Promise.all([
    supabase.from("url_lookup").select("*"),
    supabase.from("verification_posts").select("*"),
    supabase.from("verification_actions").select("*"),
    supabase
      .from("rules")
      .select("metric, post_type, window_start, window_end, effective_from"),
    supabase
      .from("company_posts")
      .select("company_post_id, platform, approval, post_url"),
    supabase
      .from("verification_company_posts")
      .select("company_post_id, platform, approval, source_url"),
  ]);
  const failed = [lookup, posts, actions, rules, company, vCompany].find(
    (res) => res.error,
  );
  if (failed?.error) throw new Error(failed.error.message);

  const urlLookup = (lookup.data ?? []) as UrlLookupRow[];
  const canonicalIds = [
    ...new Set(
      submissions
        .map((row) => resolveCanonicalId(row.submitted_url, urlLookup))
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  let existingPosts: ExistingPostRef[] = [];
  if (canonicalIds.length > 0) {
    const { data, error } = await supabase
      .from("post_events")
      .select("post_id, canonical_post_id, platform, evidence_status")
      .in("canonical_post_id", canonicalIds);
    if (error) throw new Error(error.message);
    existingPosts = (data ?? []) as ExistingPostRef[];
  }

  const companyPosts: CompanyPostRef[] = [
    ...(
      (vCompany.data ?? []) as Array<
        CompanyPostRef & { source_url?: string | null }
      >
    ).map((row) => ({
      company_post_id: row.company_post_id,
      platform: row.platform,
      approval: row.approval,
      post_url: row.source_url ?? row.post_url ?? null,
    })),
    ...((company.data ?? []) as CompanyPostRef[]).map((row) => ({
      company_post_id: row.company_post_id,
      platform: row.platform,
      approval: row.approval,
      post_url: row.post_url ?? null,
    })),
  ];

  const names = [
    ...new Set(
      submissions
        .map((row) => row.image_file?.split(/[/\\]/).pop() ?? "")
        .filter(Boolean),
    ),
  ];
  const imageHashes: Record<string, string> = {};
  await Promise.all(
    names.map(async (name) => {
      const hash = await hashImageFile(name);
      if (hash) imageHashes[name] = hash;
    }),
  );

  return {
    urlLookup,
    verificationPosts: (posts.data ?? []) as VerificationPostRow[],
    verificationActions: (actions.data ?? []) as VerificationActionRow[],
    rules: (rules.data ?? []) as WindowRule[],
    companyPosts,
    submissions,
    existingPosts,
    imageHashes,
  };
}
