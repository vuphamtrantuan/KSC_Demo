import { NextResponse } from "next/server";
import { ALL_PLATFORMS } from "@/lib/filters";
import { createServerClient } from "@/lib/supabase/server";
import type { Rule } from "@/lib/types";
import {
  createRulesVersion,
  snapshotCurrentRules,
} from "@/lib/rulesVersions";

function sanitize(rule: Rule) {
  const platforms = (
    Array.isArray(rule.platforms) ? rule.platforms : []
  ).filter((p) => ALL_PLATFORMS.includes(p));
  const safePlatforms = platforms.length > 0 ? platforms : [...ALL_PLATFORMS];
  const aggregate =
    safePlatforms.length <= 1 ? true : rule.aggregate !== false;
  return { safePlatforms, aggregate };
}

/**
 * PUT /api/rules — snapshot current set as a version, then sync live rules.
 */
export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as { rules: Rule[] };
    const incoming = body.rules ?? [];
    if (incoming.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Cần giữ ít nhất 1 quy định" },
        { status: 400 },
      );
    }

    const supabase = createServerClient();

    const archived = await snapshotCurrentRules(supabase, {
      source: "save",
      summaryPrefix: "Trước khi lưu",
      actorRole: "executive",
    });

    const incomingIds = new Set(incoming.map((r) => r.rule_id));

    const { data: existingRows, error: listError } = await supabase
      .from("rules")
      .select("rule_id");
    if (listError) throw new Error(listError.message);

    for (const row of existingRows ?? []) {
      const id = String(row.rule_id);
      if (incomingIds.has(id)) continue;
      const { error: delError } = await supabase
        .from("rules")
        .delete()
        .eq("rule_id", id);
      if (delError) throw new Error(delError.message);
    }

    for (const rule of incoming) {
      if (!rule.rule_id || !rule.metric) {
        return NextResponse.json(
          { ok: false, error: "rule_id và metric bắt buộc" },
          { status: 400 },
        );
      }
      if (rule.metric === "POST") {
        const pt = rule.post_type ?? "";
        if (pt !== "COMPANY_ADAPTED" && pt !== "SELF_CREATED") {
          return NextResponse.json(
            {
              ok: false,
              error:
                "POST chỉ khai báo COMPANY_ADAPTED hoặc SELF_CREATED (POST tổng = cộng 2 loại, không có rule ALL)",
            },
            { status: 400 },
          );
        }
      }
      const { safePlatforms, aggregate } = sanitize(rule);
      const row = {
        rule_id: rule.rule_id,
        metric: rule.metric,
        post_type: rule.post_type || null,
        min_per_day: Number(rule.min_per_day) || 0,
        window_start: rule.window_start || null,
        window_end: rule.window_end || null,
        scope: rule.scope || "ALL_PLATFORMS",
        platforms: safePlatforms,
        aggregate,
        effective_from: rule.effective_from || "2026-12-07",
        note: rule.note || null,
      };

      const { data: existing } = await supabase
        .from("rules")
        .select("rule_id")
        .eq("rule_id", rule.rule_id)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase
          .from("rules")
          .update({
            min_per_day: row.min_per_day,
            window_start: row.window_start,
            window_end: row.window_end,
            note: row.note,
            platforms: row.platforms,
            aggregate: row.aggregate,
            post_type: row.post_type,
            metric: row.metric,
            effective_from: row.effective_from,
            scope: row.scope,
          })
          .eq("rule_id", rule.rule_id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabase.from("rules").insert(row);
        if (error) throw new Error(error.message);
      }
    }

    // Snapshot bộ vừa lưu để danh sách phiên bản có bản "đang áp dụng".
    const active = await createRulesVersion(supabase, {
      rules: incoming,
      source: "save",
      summaryPrefix: "Đang áp dụng",
      actorRole: "executive",
    });

    await supabase.from("audit_log").insert({
      actor_role: "executive",
      action: "SAVE_RULES_VERSION",
      entity_type: "rules_versions",
      entity_id: String(active.version_no),
      detail: {
        archived_version_no: archived?.version_no ?? null,
        active_version_no: active.version_no,
        rule_count: incoming.length,
      },
    });

    return NextResponse.json({
      ok: true,
      archived_version_no: archived?.version_no ?? null,
      active_version_no: active.version_no,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
