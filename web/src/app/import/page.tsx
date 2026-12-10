import { AppShell } from "@/components/AppShell";
import { ImportPanel } from "@/components/ImportPanel";
import { requireScreen } from "@/lib/guard";
import { toSearchParams } from "@/lib/params";

export default async function ImportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = toSearchParams(await searchParams);
  const filters = requireScreen(sp, "import");

  return (
    <AppShell
      title="Nhập dữ liệu"
      crumb="Ban điều hành › Nhập dữ liệu"
      active="import"
      role={filters.role}
      searchParams={sp}
      showFilters={false}
    >
      <ImportPanel />
    </AppShell>
  );
}
