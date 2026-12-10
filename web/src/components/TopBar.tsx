import { navGroupsForRole, type ScreenId } from "@/lib/access";
import { withFilters } from "@/lib/filters";
import type { DemoRole } from "@/lib/types";
import { TopNav } from "./TopNav";
import { TopbarRoleMenu } from "./TopbarRoleMenu";

/**
 * App top bar — brand, parent menus, in-place role switcher.
 * Child screens open from each parent on hover or click.
 */
export function TopBar({
  role,
  active,
  searchParams,
}: {
  role: DemoRole;
  active: ScreenId;
  searchParams: URLSearchParams;
}) {
  const groups = navGroupsForRole(role).map((group) => ({
    label: group.label,
    active: group.items.some((item) => item.id === active),
    items: group.items.map((item) => ({
      id: item.id,
      href: withFilters(item.href, searchParams),
      label: item.label,
      active: item.id === active,
    })),
  }));

  const brokerId = searchParams.get("brokerId") || undefined;
  const departmentId = searchParams.get("departmentId") || undefined;

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <div className="brand">
          AVI REALTY
          <span>Giám sát truyền thông</span>
        </div>
      </div>
      <TopNav groups={groups} />
      <div className="topbar-actions">
        <TopbarRoleMenu
          role={role}
          brokerId={brokerId}
          departmentId={departmentId}
        />
      </div>
    </header>
  );
}
