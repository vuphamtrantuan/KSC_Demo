import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";

/**
 * Distinct phòng / team / nhân viên for filter comboboxes.
 */
export async function GET() {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("brokers")
    .select(
      "broker_id, display_name, team, department_id, department_name, pilot",
    )
    .eq("active", true)
    .order("broker_id");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = data ?? [];
  const deptMap = new Map<string, string>();
  const teamSet = new Set<string>();

  for (const b of rows) {
    if (b.department_id) {
      deptMap.set(b.department_id, b.department_name || b.department_id);
    }
    if (b.team) teamSet.add(b.team);
  }

  return NextResponse.json({
    departments: Array.from(deptMap.entries())
      .map(([id, name]) => ({
        value: id,
        label: name === id ? id : `${id} — ${name}`,
      }))
      .sort((a, b) => a.value.localeCompare(b.value)),
    teams: Array.from(teamSet)
      .sort()
      .map((t) => ({ value: t, label: t })),
    brokers: rows.map((b) => ({
      value: b.broker_id,
      label: `${b.broker_id} — ${b.display_name}`,
      departmentId: b.department_id as string,
      team: (b.team as string) || "",
      pilot: !!b.pilot,
    })),
  });
}
