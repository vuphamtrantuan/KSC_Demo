import { AppShell } from "@/components/AppShell";
import { RulesEditor } from "@/components/RulesEditor";
import { RulesVersionsPanel } from "@/components/RulesVersionsPanel";
import { requireScreen } from "@/lib/guard";
import { listRules, listRulesVersions } from "@/lib/queries";

export default async function RulesPage() {
  const filters = await requireScreen("rules");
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
      brokerId={filters.brokerId}
      departmentId={filters.departmentId}
      showFilters={false}
    >
      <RulesEditor initialRules={rules} />
      <RulesVersionsPanel versions={versions} liveRules={rules} />
    </AppShell>
  );
}
