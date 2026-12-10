import { AppShell } from "@/components/AppShell";
import { requireScreen } from "@/lib/guard";
import { toSearchParams } from "@/lib/params";
import { createServerClient } from "@/lib/supabase/server";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = toSearchParams(await searchParams);
  const filters = requireScreen(sp, "audit");
  const supabase = createServerClient();
  const { data } = await supabase
    .from("audit_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <AppShell
      title="Nhật ký"
      crumb="Nhật ký nguồn & thay đổi quy định"
      active="audit"
      role={filters.role}
      searchParams={sp}
      showFilters={false}
    >
      <div className="tw card" style={{ padding: 0 }}>
        <table className="data">
          <thead>
            <tr>
              <th>Thời điểm</th>
              <th>Actor</th>
              <th>Action</th>
              <th>Entity</th>
              <th>Chi tiết</th>
            </tr>
          </thead>
          <tbody>
            {(data ?? []).map((a) => (
              <tr key={a.id}>
                <td>{a.created_at}</td>
                <td>{a.actor_role}</td>
                <td>{a.action}</td>
                <td>
                  {a.entity_type}
                  {a.entity_id ? ` · ${a.entity_id}` : ""}
                </td>
                <td>
                  <code style={{ fontSize: 12 }}>
                    {JSON.stringify(a.detail)}
                  </code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
