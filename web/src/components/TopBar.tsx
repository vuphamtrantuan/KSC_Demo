import Link from "next/link";
import { navGroupsForRole, type ScreenId } from "@/lib/access";
import type { DemoRole } from "@/lib/types";
import { TopNav } from "./TopNav";
import { TopbarRoleMenu } from "./TopbarRoleMenu";

/**
 * App top bar — brand, parent menus, in-place role switcher.
 * Nav hrefs are path-only (scope lives in cookie).
 */
export function TopBar({
  role,
  active,
  brokerId,
  departmentId,
}: {
  role: DemoRole;
  active: ScreenId;
  brokerId?: string;
  departmentId?: string;
  /** @deprecated ignored */
  searchParams?: URLSearchParams;
}) {
  const groups = navGroupsForRole(role).map((group) => ({
    label: group.label,
    active: group.items.some((item) => item.id === active),
    items: group.items.map((item) => ({
      id: item.id,
      href: item.href,
      label: item.label,
      active: item.id === active,
    })),
  }));

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <Link className="brand" href="/" title="Về trang chọn hệ thống">
          AVI REALTY
          <span>Giám sát truyền thông</span>
        </Link>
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
