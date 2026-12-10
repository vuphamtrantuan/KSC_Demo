import { NextResponse } from "next/server";
import { recomputeScores } from "@/lib/recompute";
import {
  normalizeRuleRow,
  replaceLiveRules,
  snapshotCurrentRules,
} from "@/lib/rulesVersions";
import { createServerClient } from "@/lib/supabase/server";
import type { Rule } from "@/lib/types";

/**
 * POST /api/rules/restore — archive current rules, copy version snapshot live, recompute.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { versionId?: number };
    const versionId = Number(body.versionId);
    if (!versionId) {
      return NextResponse.json(
        { ok: false, error: "versionId bắt buộc" },
        { status: 400 },
      );
    }

    const supabase = createServerClient();
    const { data: version, error: loadError } = await supabase
      .from("rules_versions")
      .select("*")
      .eq("id", versionId)
      .maybeSingle();
    if (loadError) throw new Error(loadError.message);
    if (!version) {
      return NextResponse.json(
        { ok: false, error: "Không tìm thấy phiên bản" },
        { status: 404 },
      );
    }

    const snapshotRules = (
      Array.isArray(version.rules) ? version.rules : []
    ).map((r: unknown) =>
      normalizeRuleRow(r as Record<string, unknown>),
    ) as Rule[];

    if (snapshotRules.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Phiên bản không có quy định" },
        { status: 400 },
      );
    }

    const archived = await snapshotCurrentRules(supabase, {
      source: "restore",
      summaryPrefix: `Trước khi phục hồi v${version.version_no}`,
      actorRole: "executive",
    });

    await replaceLiveRules(supabase, snapshotRules);
    const scores = await recomputeScores();

    await supabase.from("audit_log").insert({
      actor_role: "executive",
      action: "RESTORE_RULES_VERSION",
      entity_type: "rules_versions",
      entity_id: String(version.version_no),
      detail: {
        restored_version_no: version.version_no,
        archived_version_no: archived?.version_no ?? null,
        rule_count: snapshotRules.length,
        score_rows: scores.rows,
      },
    });

    return NextResponse.json({
      ok: true,
      restored_version_no: version.version_no,
      archived_version_no: archived?.version_no ?? null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
