import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { EvidenceReview } from "@/components/EvidenceReview";
import { QueueFilters } from "@/components/QueueFilters";
import { assessSubmission, submissionFromRecord } from "@/lib/evidenceAssess";
import { loadEvidenceContext } from "@/lib/evidenceContext";
import { requireScreen } from "@/lib/guard";
import { toSearchParams } from "@/lib/params";
import {
  matchesQueueFilters,
  parseQueueFilters,
  type QueueFilterRow,
} from "@/lib/queueFilters";
import { listBrokers } from "@/lib/queries";
import { createServerClient } from "@/lib/supabase/server";

/**
 * Hàng đợi duyệt — chỉ hồ sơ nộp (evidence_submissions / S01…).
 * Assessment still sees every submission (duplicate checks). Filters apply to the rendered list.
 * Sheet posts/interactions stay on Bản ghi with their evidence_status.
 */
export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = toSearchParams(await searchParams);
  const filters = requireScreen(sp, "queue");
  const scopeBroker =
    filters.role === "broker" ? filters.brokerId : filters.filterBroker;
  const brokers = await listBrokers({
    pilotOnly: filters.pilotOnly,
    departmentId:
      filters.role === "manager" ? filters.departmentId : filters.filterDept,
    brokerId: scopeBroker,
    team: filters.role === "broker" ? undefined : filters.team,
    session: filters.session,
  });
  const ids = new Set(brokers.map((b) => b.broker_id));

  const supabase = createServerClient();
  const { data } = await supabase
    .from("evidence_submissions")
    .select("*")
    .order("submitted_at", { ascending: true });

  const all = (data ?? []).map((row) => submissionFromRecord(row));
  const context = await loadEvidenceContext(supabase, all);
  const assessments = Object.fromEntries(
    all
      .filter((row) => ids.has(row.broker_id))
      .map((row) => [row.submission_id, assessSubmission(row, context)]),
  );
  const queueFilters = parseQueueFilters(sp);
  const scoped = (data ?? []).filter((row) => {
    const id = String((row as { broker_id?: unknown }).broker_id ?? "");
    if (!ids.has(id)) return false;
    const submissionId = String(
      (row as { submission_id?: unknown }).submission_id ?? "",
    );
    return matchesQueueFilters(
      row as QueueFilterRow,
      assessments[submissionId],
      queueFilters,
    );
  });

  const crumb =
    filters.role === "manager"
      ? `Trưởng phòng › Hàng đợi duyệt`
      : `Ban điều hành › Hàng đợi duyệt`;

  const listKey = [
    queueFilters.status,
    queueFilters.dateFrom,
    queueFilters.dateTo,
    queueFilters.metric,
    queueFilters.warn,
    queueFilters.find,
    filters.filterDept ?? "",
    filters.filterBroker ?? "",
    filters.team ?? "",
    filters.departmentId,
    filters.role,
    filters.pilotOnly ? "1" : "0",
  ].join("|");

  return (
    <AppShell
      title="Hàng đợi duyệt"
      crumb={crumb}
      active="queue"
      role={filters.role}
      searchParams={sp}
      showFilters={false}
    >
      <Suspense fallback={<div className="filters is-loading" />}>
        <QueueFilters role={filters.role} />
      </Suspense>
      <EvidenceReview
        key={listKey}
        initial={scoped}
        assessments={assessments}
        actorRole={filters.role === "manager" ? "manager" : filters.role}
        reviewedBy={
          filters.role === "manager"
            ? `TP-${filters.departmentId}`
            : filters.role
        }
      />
    </AppShell>
  );
}
