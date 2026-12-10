import type { SupabaseClient } from "@supabase/supabase-js";
import { activityInWindow } from "./evidenceAssess";
import { mediaUrlForFile } from "./imagesRef";
import { toLocalDate } from "./timeWindow";

type Submission = {
  submission_id: string;
  broker_id: string;
  account_claim: string | null;
  platform: string;
  metric: string;
  post_type_claim: string | null;
  company_post_id: string | null;
  submitted_url: string | null;
  /** Filename only — demo files in data/images_ref; uploads in Storage `evidence`. */
  image_file?: string | null;
  submitted_at: string;
  /** Checklist day stored on the submission. Prefer for activity local_date. */
  task_date?: string | null;
  canonical_object_id: string | null;
  /** When set, stored on post_events. Otherwise derived from submitted_at + windows. */
  in_window?: boolean | null;
};

export type SyncActivityOptions = {
  /** Mark activity row as a duplicate claim (records badge + scoring context). */
  isDuplicate?: boolean;
};

/** Prefer image file path over external submitted_url for activity evidence_url. */
function evidenceMediaUrl(submission: Submission): string | null {
  const fromFile = mediaUrlForFile(submission.image_file);
  if (fromFile) return fromFile;
  return submission.submitted_url || null;
}

/**
 * Activity KPI day: checklist task_date when the submit form sent one,
 * otherwise the Vietnam calendar day of submitted_at.
 */
function activityLocalDate(submission: Submission): string {
  const task = submission.task_date?.trim() ?? "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(task)) return task;
  return toLocalDate(submission.submitted_at);
}

export type EvidenceDecision =
  | "VERIFIED"
  | "REJECTED"
  | "UNAVAILABLE"
  | "PENDING";

/**
 * Map an evidence submission into activity logs so scoring picks up status.
 * occurred_at is the submission activity time (fixture submitted_at, or
 * wall-clock submit time for a live form). local_date follows checklist
 * task_date when present so the expand list / KPI day match the day the
 * broker submitted for.
 */
export async function syncSubmissionToActivity(
  supabase: SupabaseClient,
  submission: Submission,
  status: EvidenceDecision,
  options?: SyncActivityOptions,
) {
  const eventId = `EV-${submission.submission_id}`;
  const postId = `PV-${submission.submission_id}`;

  await supabase.from("interaction_events").delete().eq("event_id", eventId);
  await supabase.from("post_events").delete().eq("post_id", postId);

  if (!submission.submitted_at) {
    throw new Error("Thiếu submitted_at — không thể ghi giờ hoạt động");
  }
  const occurredAt = submission.submitted_at;
  const localDate = activityLocalDate(submission);
  const accountId = submission.account_claim || `${submission.broker_id}-1`;
  const metric = submission.metric;
  const isDuplicate = Boolean(options?.isDuplicate);

  const mediaUrl = evidenceMediaUrl(submission);

  if (metric === "LIKE" || metric === "SHARE" || metric === "COMMENT") {
    const { error } = await supabase.from("interaction_events").insert({
      event_id: eventId,
      broker_id: submission.broker_id,
      account_id: accountId,
      platform: submission.platform,
      company_post_id: submission.company_post_id,
      action: metric,
      occurred_at: occurredAt,
      evidence_status: status,
      source: status === "PENDING" ? "SELF_REPORT" : "MANUAL_REVIEW",
      evidence_url: mediaUrl,
      local_date: localDate,
      is_duplicate: isDuplicate,
      invalid_reason: isDuplicate ? "DUPLICATE_ACTION" : null,
    });
    if (error) throw new Error(error.message);
    return { promoted: true as const, kind: "interaction" as const, id: eventId };
  }

  if (metric === "POST") {
    const canonical = submission.canonical_object_id || postId;
    const postType =
      submission.post_type_claim === "COMPANY_ADAPTED" ||
      submission.post_type_claim === "SELF_CREATED"
        ? submission.post_type_claim
        : "SELF_CREATED";
    const inWindow =
      typeof submission.in_window === "boolean"
        ? submission.in_window
        : activityInWindow({
            metric: "POST",
            postType,
            occurredAt,
          });

    const { error } = await supabase.from("post_events").insert({
      post_id: postId,
      broker_id: submission.broker_id,
      account_id: accountId,
      platform: submission.platform,
      occurred_at: occurredAt,
      post_type: postType,
      company_post_id:
        postType === "COMPANY_ADAPTED" ? submission.company_post_id : null,
      post_url: mediaUrl,
      canonical_post_id: canonical,
      evidence_status: status,
      source: status === "PENDING" ? "SELF_REPORT" : "MANUAL_REVIEW",
      caption_sample: null,
      local_date: localDate,
      in_window: inWindow,
      is_duplicate: isDuplicate,
      invalid_reason: isDuplicate ? "DUPLICATE_CANONICAL_POST" : null,
    });
    if (error) throw new Error(error.message);
    return { promoted: true as const, kind: "post" as const, id: postId };
  }

  return { promoted: false as const };
}
