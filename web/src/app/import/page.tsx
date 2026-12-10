import { AppShell } from "@/components/AppShell";
import { ImportPanel } from "@/components/ImportPanel";
import { requireScreen } from "@/lib/guard";

export default async function ImportPage() {
  const filters = await requireScreen("import");

  return (
    <AppShell
      title="Nhập dữ liệu"
      crumb="Ban điều hành › Nhập dữ liệu"
      active="import"
      role={filters.role}
      brokerId={filters.brokerId}
      departmentId={filters.departmentId}
      showFilters={false}
    >
      <ImportPanel />
    </AppShell>
  );
}
