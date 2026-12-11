import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  assessSubmission,
  submissionFromRecord,
  warningLabels,
} from "@/lib/evidenceAssess";
import { loadEvidenceContext } from "@/lib/evidenceContext";
import { syncSubmissionToActivity } from "@/lib/promoteEvidence";
import { recomputeScoresForScope } from "@/lib/recompute";
import { createServerClient } from "@/lib/supabase/server";

/**
 * Trưởng phòng duyệt minh chứng:
 * - chấm cảnh báo bằng assessSubmission (cùng hàm với nộp và seed)
 * - chặn VERIFIED khi còn cờ cứng
 * - VERIFIED / REJECTED / UNAVAILABLE ghi nhật ký rồi tính lại KPI
 * Ngoài giờ vẫn VERIFIED được; in_window = false nên không tính đạt.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      submission_id: string;
      status: "VERIFIED" | "REJECTED" | "UNAVAILABLE" | "PENDING";
      review_note?: string;
      actor_role?: string;
      reviewed_by?: string;
    };

    const supabase: SupabaseClient = createServerClient();
    const [{ data: submission, error }, { data: peers, error: peerErr }] =
      await Promise.all([
        supabase
          .from("evidence_submissions")
          .select("*")
          .eq("submission_id", body.submission_id)
          .single(),
        supabase.from("evidence_submissions").select("*"),
      ]);
    if (error || !submission) throw new Error(error?.message ?? "Not found");
    if (peerErr) throw new Error(peerErr.message);

    const submissions = (peers ?? []).map((row) => submissionFromRecord(row));
    const context = await loadEvidenceContext(supabase, submissions);
    const current = submissionFromRecord(submission);
    const assessed = assessSubmission(current, context);

    if (body.status === "VERIFIED" && assessed.hardBlocks.length > 0) {
      const labels = warningLabels(assessed.hardBlocks);
      return NextResponse.json(
        {
          ok: false,
          error: `Không duyệt được: ${labels.join(", ")}. Dùng Từ chối hoặc yêu cầu bổ sung.`,
          warnings: assessed.flags,
          hard_blocks: assessed.hardBlocks,
        },
        { status: 400 },
      );
    }

    const actorRole = body.actor_role || "manager";
    const reviewedBy = body.reviewed_by || "truong-phong";

    const { error: upErr } = await supabase
      .from("evidence_submissions")
      .update({
        status: body.status,
        review_note: body.review_note ?? null,
        reviewed_at: new Date().toISOString(),
        reviewed_by: reviewedBy,
        warning_flags: assessed.flags,
        canonical_object_id: assessed.canonicalObjectId,
      })
      .eq("submission_id", body.submission_id);
    if (upErr) throw new Error(upErr.message);

    const isDuplicate = assessed.hardBlocks.some(
      (flag) =>
        flag === "DUPLICATE_ACTION" || flag === "DUPLICATE_CANONICAL_POST",
    );
    const promoted = await syncSubmissionToActivity(
      supabase,
      {
        ...current,
        canonical_object_id: assessed.canonicalObjectId,
        in_window: assessed.inWindow,
      },
      body.status,
      { isDuplicate },
    );

    const scopeDate =
      current.task_date && /^\d{4}-\d{2}-\d{2}$/.test(current.task_date)
        ? current.task_date
        : current.submitted_at.slice(0, 10);
    const recompute = await recomputeScoresForScope({
      brokerIds: [current.broker_id],
      dates: [scopeDate],
    });

    await supabase.from("audit_log").insert({
      actor_role: actorRole,
      action: "REVIEW_EVIDENCE",
      entity_type: "evidence_submissions",
      entity_id: body.submission_id,
      detail: {
        status: body.status,
        warnings: assessed.flags,
        hard_blocks: assessed.hardBlocks,
        in_window: assessed.inWindow,
        promoted,
        recompute,
      },
    });

    return NextResponse.json({
      ok: true,
      warnings: assessed.flags,
      hard_blocks: assessed.hardBlocks,
      in_window: assessed.inWindow,
      promoted,
      recompute,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
