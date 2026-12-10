import { AppShell } from "@/components/AppShell";
import { RulesEditor } from "@/components/RulesEditor";
import { RulesVersionsPanel } from "@/components/RulesVersionsPanel";
import { requireScreen } from "@/lib/guard";
import { toSearchParams } from "@/lib/params";
import { listRules, listRulesVersions } from "@/lib/queries";

export default async function RulesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = toSearchParams(await searchParams);
  const filters = requireScreen(sp, "rules");
  const [rules, versions] = await Promise.all([
    listRules(),
    listRulesVersions(),
  ]);

  return (
    <AppShell
      title="Quy định"
      crumb="Quy định KPI"
      active="rules"
      role={filters.role}
      searchParams={sp}
      showFilters={false}
    >
      <RulesEditor initialRules={rules} />
      <RulesVersionsPanel versions={versions} liveRules={rules} />
    </AppShell>
  );
}
