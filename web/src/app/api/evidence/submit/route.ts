import { randomBytes } from "crypto";
import path from "path";
import { NextResponse } from "next/server";
import { assessSubmission, submissionFromRecord } from "@/lib/evidenceAssess";
import { loadEvidenceContext } from "@/lib/evidenceContext";
import {
  evidenceContentType,
  uploadEvidenceImage,
} from "@/lib/evidenceStorage";
import { syncSubmissionToActivity } from "@/lib/promoteEvidence";
import { recomputeScoresForScope } from "@/lib/recompute";
import { createServerClient } from "@/lib/supabase/server";
import { toLocalDate } from "@/lib/timeWindow";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

/**
 * POST /api/evidence/submit — broker self-report into review queue.
 * Accepts multipart/form-data (preferred) or JSON.
 */
export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    let brokerId = "";
    let accountClaim = "";
    let platform = "";
    let metric = "";
    let postTypeClaim = "";
    let companyPostId = "";
    let submittedUrl = "";
    let localDateHint = "";
    let imageFileName: string | null = null;
    let imageBuffer: Buffer | null = null;
    let originalName = "";

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      brokerId = String(form.get("broker_id") ?? "");
      accountClaim = String(form.get("account_claim") ?? "");
      platform = String(form.get("platform") ?? "");
      metric = String(form.get("metric") ?? "");
      postTypeClaim = String(form.get("post_type_claim") ?? "");
      companyPostId = String(form.get("company_post_id") ?? "");
      submittedUrl = String(form.get("submitted_url") ?? "");
      localDateHint = String(form.get("local_date") ?? "");
      const image = form.get("image");
      if (image && typeof image !== "string" && image.size > 0) {
        if (image.size > MAX_IMAGE_BYTES) {
          return NextResponse.json(
            { ok: false, error: "Ảnh tối đa 5MB" },
            { status: 400 },
          );
        }
        originalName = image.name || "upload.png";
        const ext = path.extname(originalName).toLowerCase() || ".png";
        if (!ALLOWED_EXT.has(ext)) {
          return NextResponse.json(
            { ok: false, error: "Định dạng ảnh không hỗ trợ" },
            { status: 400 },
          );
        }
        imageBuffer = Buffer.from(await image.arrayBuffer());
        imageFileName = `${Date.now()}_${randomBytes(4).toString("hex")}${ext}`;
      }
    } else {
      const body = await request.json();
      brokerId = String(body.broker_id ?? "");
      accountClaim = String(body.account_claim ?? "");
      platform = String(body.platform ?? "");
      metric = String(body.metric ?? "");
      postTypeClaim = String(body.post_type_claim ?? "");
      companyPostId = String(body.company_post_id ?? "");
      submittedUrl = String(body.submitted_url ?? "");
      localDateHint = String(body.local_date ?? "");
      imageFileName = body.image_file ? String(body.image_file) : null;
    }

    if (!brokerId || !accountClaim || !platform || !metric || !submittedUrl) {
      return NextResponse.json(
        { ok: false, error: "Thiếu thông tin bắt buộc" },
        { status: 400 },
      );
    }

    if (metric === "POST") {
      if (
        postTypeClaim !== "COMPANY_ADAPTED" &&
        postTypeClaim !== "SELF_CREATED"
      ) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "POST phải chọn COMPANY_ADAPTED hoặc SELF_CREATED (không nộp cho ALL)",
          },
          { status: 400 },
        );
      }
    }

    const needsCompany =
      metric === "LIKE" ||
      metric === "SHARE" ||
      metric === "COMMENT" ||
      (metric === "POST" && postTypeClaim === "COMPANY_ADAPTED");
    if (needsCompany && !companyPostId) {
      return NextResponse.json(
        { ok: false, error: "Chỉ tiêu này cần chọn mã bài công ty" },
        { status: 400 },
      );
    }

    if (imageBuffer && imageFileName) {
      // Vercel /var/task is read-only — store in Supabase Storage, not public/.
      await uploadEvidenceImage(
        imageFileName,
        imageBuffer,
        evidenceContentType(imageFileName),
      );
    }

    const supabase = createServerClient();
    const submissionId = `S${Date.now()}`;

    // Wall-clock submit time vs checklist task day. Fixture rows keep their
    // own submitted_at; this route only stamps new live submissions.
    const submittedAt = new Date().toISOString();
    const taskDate = /^\d{4}-\d{2}-\d{2}$/.test(localDateHint)
      ? localDateHint
      : toLocalDate(submittedAt);

    const { data: existing, error: existingErr } = await supabase
      .from("evidence_submissions")
      .select("*");
    if (existingErr) throw new Error(existingErr.message);

    const self = submissionFromRecord({
      submission_id: submissionId,
      broker_id: brokerId,
      account_claim: accountClaim,
      platform,
      metric,
      post_type_claim: postTypeClaim || null,
      company_post_id: companyPostId || null,
      submitted_url: submittedUrl,
      image_file: imageFileName,
      submitted_at: submittedAt,
      task_date: taskDate,
      status: "PENDING",
    });
    const peers = (existing ?? []).map((row) => submissionFromRecord(row));
    const context = await loadEvidenceContext(supabase, [...peers, self]);
    const assessed = assessSubmission(self, context);
    if (
      originalName.toLowerCase().includes("crop") &&
      !assessed.flags.includes("NEAR_DUPLICATE_IMAGE_SUSPECTED")
    ) {
      assessed.flags.push("NEAR_DUPLICATE_IMAGE_SUSPECTED");
    }
    const warnings = assessed.flags;
    const hardBlocks = assessed.hardBlocks;
    const canonical = assessed.canonicalObjectId;
    const isDuplicate = hardBlocks.some(
      (flag) =>
        flag === "DUPLICATE_ACTION" || flag === "DUPLICATE_CANONICAL_POST",
    );

    const row = {
      submission_id: submissionId,
      broker_id: brokerId,
      account_claim: accountClaim,
      platform,
      metric,
      post_type_claim: postTypeClaim || null,
      company_post_id: companyPostId || null,
      submitted_url: submittedUrl,
      image_file: imageFileName,
      submitted_at: submittedAt,
      task_date: taskDate,
      canonical_object_id: canonical,
      status: "PENDING" as const,
      warning_flags: warnings,
    };

    const { error } = await supabase.from("evidence_submissions").insert(row);
    if (error) throw new Error(error.message);

    // Write PENDING into activity logs so score_daily / checklist update immediately.
    await syncSubmissionToActivity(
      supabase,
      {
        submission_id: submissionId,
        broker_id: brokerId,
        account_claim: accountClaim,
        platform,
        metric,
        post_type_claim: postTypeClaim || null,
        company_post_id: companyPostId || null,
        submitted_url: submittedUrl,
        image_file: imageFileName,
        submitted_at: submittedAt,
        task_date: taskDate,
        canonical_object_id: canonical,
        in_window: assessed.inWindow,
      },
      "PENDING",
      { isDuplicate },
    );
    const recompute = await recomputeScoresForScope({
      brokerIds: [brokerId],
      dates: [taskDate],
    });

    await supabase.from("audit_log").insert({
      actor_role: "broker",
      action: "SUBMIT_EVIDENCE",
      entity_type: "evidence_submissions",
      entity_id: submissionId,
      detail: {
        warnings,
        hard_blocks: hardBlocks,
        duplicate_of: assessed.duplicateOfId,
        image_file: imageFileName,
        task_date: taskDate,
        recompute,
      },
    });

    return NextResponse.json({
      ok: true,
      submission_id: submissionId,
      status: "PENDING",
      submitted_at: submittedAt,
      task_date: taskDate,
      warnings,
      warning_messages: assessed.messages,
      hard_blocks: hardBlocks,
      can_verify: hardBlocks.length === 0,
      duplicate_of: assessed.duplicateOfId,
      image_file: imageFileName,
      recompute,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
