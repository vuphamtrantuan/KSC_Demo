import type { DemoRole } from "./types";

export type ScreenId =
  | "monitor"
  | "company"
  | "department"
  | "employee"
  | "records"
  | "submit"
  | "queue"
  | "catalog"
  | "import"
  | "rules"
  | "audit";

export const ROLE_LABEL: Record<DemoRole, string> = {
  broker: "Nhân viên",
  manager: "Trưởng phòng",
  executive: "Ban điều hành",
  reviewer: "Reviewer",
};

/** First screen after role selection. */
export function homeForRole(_role: DemoRole): string {
  return "/monitor";
}

const ACCESS: Record<ScreenId, DemoRole[]> = {
  monitor: ["broker", "manager", "executive", "reviewer"],
  // Legacy routes redirect to /monitor; keep access for guard during redirect
  employee: ["broker", "manager", "executive", "reviewer"],
  department: ["manager", "executive", "reviewer"],
  company: ["executive", "reviewer"],
  records: ["broker", "manager", "executive", "reviewer"],
  submit: ["broker"],
  queue: ["manager", "executive", "reviewer"],
  catalog: ["executive", "reviewer", "manager"],
  import: ["executive", "reviewer"],
  rules: ["executive", "reviewer"],
  audit: ["manager", "executive", "reviewer"],
};

export function canAccess(role: DemoRole, screen: ScreenId): boolean {
  return ACCESS[screen].includes(role);
}

export type NavItem = {
  id: ScreenId;
  href: string;
  label: string;
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

/** Left sidebar groups — filtered by role. */
export function navGroupsForRole(role: DemoRole): NavGroup[] {
  const groups: NavGroup[] = [
    {
      label: "Giám sát KPI",
      items: [
        { id: "monitor", href: "/monitor", label: "Giám sát KPI" },
      ],
    },
    {
      label: "Chứng cứ",
      items: [
        { id: "records", href: "/records", label: "Bản ghi chứng cứ" },
        { id: "queue", href: "/queue", label: "Hàng đợi duyệt" },
      ],
    },
    {
      label: "Vận hành",
      items: [
        { id: "catalog", href: "/catalog", label: "Danh mục" },
        { id: "import", href: "/import", label: "Nhập dữ liệu" },
        { id: "rules", href: "/rules", label: "Quy định" },
        { id: "audit", href: "/audit", label: "Nhật ký" },
      ],
    },
  ];

  return groups
    .map((g) => ({
      ...g,
      items: g.items.filter((item) => canAccess(role, item.id)),
    }))
    .filter((g) => g.items.length > 0);
}
