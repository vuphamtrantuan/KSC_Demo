import { aggregateEmployee, aggregateScope, pct } from "./aggregate";
import { buildDailyTasks } from "./dailyTasks";
import { ALL_PLATFORMS, parseAppFilters, withFilters, type AppFilters } from "./filters";
import { listBrokers, listRules } from "./queries";
import { getScopedScores } from "./scopedScores";
import { createServerClient } from "./supabase/server";
import { toLocalDate } from "./timeWindow";
import type { ScoreDaily } from "./types";

const METRICS = ["LIKE", "SHARE", "COMMENT", "POST"] as const;
type MetricName = (typeof METRICS)[number];
type RankMetric = MetricName | "overall";
type RankDirection = "lowest" | "highest";

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 20;
const SEARCH_LIMIT = 20;

/**
 * Stable definition of "chỉ số thấp nhất" / "cao nhất".
 * Quoted by the assistant and returned on every rank_employees payload.
 */
export const RANK_DEFINITION =
  "Chỉ số là tỷ lệ hoàn thành verified/target trong kỳ đang lọc. Mặc định cộng verified và cộng target của LIKE, SHARE, COMMENT và POST; tỷ lệ thấp hơn là kém hơn. Người có tổng target bằng 0 không được xếp. Câu hỏi nêu LIKE, SHARE, COMMENT hoặc POST thì chỉ tính metric đó. POST lấy verified/target của dòng tổng, cùng bảng giám sát. Cùng tỷ lệ là hòa; danh sách cắt theo limit.";

export const AGENT_TOOL_NAMES = [
  "search_employees",
  "employee_kpi",
  "rank_employees",
  "department_summary",
  "platform_posts",
  "backlog",
  "rules",
  "today_tasks",
] as const;

export type AgentToolName = (typeof AGENT_TOOL_NAMES)[number];

type BrokerRow = {
  broker_id: string;
  display_name: string;
  department_id: string;
  department_name: string;
  team: string;
};

type MetricTotals = {
  verified: number;
  target: number;
  inWindow: number;
  pending: number;
  unavailable: number;
};

type RatioRow = {
  broker: BrokerRow;
  verified: number;
  target: number;
};

/**
 * search_employees: name, brokerId, department, team.
 * employee_kpi: brokerId, optional dateFrom/dateTo inside the session window.
 * rank_employees: metric, direction, limit.
 * department_summary: department id or name. Period totals only.
 * platform_posts: one calendar day, post counts by platform for one department.
 * backlog and rules take no extra inputs.
 * Scope always comes from the page query, never from the model.
 */
export const AGENT_TOOLS = [
  {
    name: "search_employees",
    description:
      "Tìm nhân viên trong phạm vi phiên theo tên, mã, phòng hoặc team. Không trả KPI.",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Tên hoặc một phần tên." },
        brokerId: { type: "string", description: "Mã nhân viên." },
        department: { type: "string", description: "Mã hoặc tên phòng." },
        team: { type: "string", description: "Team." },
      },
    },
  },
  {
    name: "employee_kpi",
    description:
      "KPI một nhân viên trong kỳ phiên: verified, target, in_window, pending, unavailable, achieved hoặc missing. Kỳ chỉ được thu hẹp bên trong bộ lọc, không được mở rộng.",
    input_schema: {
      type: "object",
      properties: {
        brokerId: { type: "string", description: "Mã nhân viên trong phạm vi phiên." },
        dateFrom: { type: "string", description: "YYYY-MM-DD, nằm trong kỳ phiên." },
        dateTo: { type: "string", description: "YYYY-MM-DD, nằm trong kỳ phiên." },
      },
    },
  },
  {
    name: "rank_employees",
    description:
      "Xếp hạng nhân viên theo tỷ lệ verified/target. metric overall cộng LIKE, SHARE, COMMENT, POST. Metric được nêu thì chỉ tính metric đó. direction lowest là chỉ số thấp nhất. Người có target 0 bị loại. Hòa khi cùng tỷ lệ. Phạm vi là phiên, không truyền phòng hay pilot.",
    input_schema: {
      type: "object",
      properties: {
        metric: {
          type: "string",
          enum: ["overall", "LIKE", "SHARE", "COMMENT", "POST"],
          description: "Mặc định overall.",
        },
        direction: {
          type: "string",
          enum: ["lowest", "highest"],
          description: "lowest = tỷ lệ nhỏ hơn. highest = tỷ lệ lớn hơn.",
        },
        limit: {
          type: "integer",
          description: "Số người trả về. Mặc định 5, tối đa 20.",
        },
      },
    },
  },
  {
    name: "department_summary",
    description:
      "Tổng hợp KPI một phòng trong kỳ đang lọc, theo metric. Không tách ngày và không tách nền tảng. Không dùng cho câu hỏi số bài theo nền tảng hoặc theo một ngày.",
    input_schema: {
      type: "object",
      properties: {
        department: { type: "string", description: "Mã hoặc tên phòng. Bỏ trống để lấy phạm vi hiện tại." },
      },
    },
  },
  {
    name: "platform_posts",
    description:
      "Số bài đăng của một phòng trong đúng một ngày lịch, tách Facebook, TikTok, YouTube, Zalo. Đọc post_events, không đọc tổng kỳ. Dùng khi hỏi thống kê số bài theo nền tảng hoặc theo một ngày. date dạng YYYY-MM-DD. Bỏ trống department khi người dùng nói phòng này.",
    input_schema: {
      type: "object",
      properties: {
        date: { type: "string", description: "Ngày local_date, YYYY-MM-DD. Ví dụ 09/12/2026 là 2026-12-09." },
        department: { type: "string", description: "Mã hoặc tên phòng. Bỏ trống để lấy phòng của phiên hoặc bộ lọc đang mở." },
      },
      required: ["date"],
    },
  },
  {
    name: "today_tasks",
    description:
      "Việc cần làm trong ngày lịch hôm nay (Asia/Ho_Chi_Minh), không phải kỳ dateFrom–dateTo trên màn hình. Trả checklist quy định của một nhân viên: đã xong, thiếu, sai giờ, chờ duyệt. Dùng cho câu «hôm nay tôi cần làm gì».",
    input_schema: {
      type: "object",
      properties: {
        brokerId: {
          type: "string",
          description: "Mã nhân viên trong phạm vi phiên. Bỏ trống nếu phiên đã là một nhân viên.",
        },
      },
    },
  },
  {
    name: "backlog",
    description:
      "Số hồ sơ chờ duyệt và tương tác không thể xác minh của nhân viên trong phạm vi phiên.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "rules",
    description: "Quy định đang áp dụng: metric, loại bài, min mỗi ngày, khung giờ, ngày hiệu lực.",
    input_schema: { type: "object", properties: {} },
  },
];

function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase();
}

function textArg(value: unknown, max = 80): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function asRecord(input: unknown): Record<string, unknown> {
  if (typeof input === "string") {
    try {
      return asRecord(JSON.parse(input) as unknown);
    } catch {
      return {};
    }
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  return input as Record<string, unknown>;
}

function clampLimit(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(parsed)));
}

function rankMetric(value: unknown): RankMetric {
  const raw = textArg(value, 20).toUpperCase();
  if (raw === "LIKE" || raw === "SHARE" || raw === "COMMENT" || raw === "POST") return raw;
  return "overall";
}

function rankDirection(value: unknown): RankDirection {
  const raw = textArg(value, 20).toLowerCase();
  if (raw === "highest" || raw === "high") return "highest";
  return "lowest";
}

function sameRatio(a: { verified: number; target: number }, b: { verified: number; target: number }): boolean {
  return a.verified * b.target === b.verified * a.target;
}

function roundRatio(verified: number, target: number): number {
  return Math.round((verified / target) * 10000) / 10000;
}

function mentionsMetric(folded: string, metric: string): boolean {
  return new RegExp(`(^|[^a-z])${metric.toLowerCase()}([^a-z]|$)`).test(folded);
}

/**
 * A one-day platform breakdown of posts, not the period rollup.
 */
export function asksPlatformPosts(message: string): boolean {
  const folded = fold(message);
  const platform = /nen tang|facebook|tiktok|youtube|zalo/.test(folded);
  const posts = /bai|post/.test(folded);
  return platform && posts;
}

/** Pull a calendar day out of a Vietnamese question. 09/12 uses the current year. */
export function dateFromMessage(message: string): string | null {
  const iso = message.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso && calendarDay(iso[0])) return iso[0];
  const dmy = message.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?\b/);
  if (!dmy) return null;
  const year = dmy[3] || toLocalDate(new Date().toISOString()).slice(0, 4);
  return calendarDay(`${year}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`);
}

/**
 * The day named in the question wins. "Phòng này" stays the session department.
 */
export function alignPlatformInput(
  message: string,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...input };
  const named = dateFromMessage(message);
  if (named) next.date = named;
  const department = fold(textArg(next.department, 80));
  if (!department || department === "phong nay" || department === "phong nay nay") {
    delete next.department;
  }
  return next;
}

function calendarDay(value: string): string | null {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }
  return value;
}

/**
 * "What should I do today" uses the Vietnam calendar day, not the screen filter.
 */
export function asksTodayWork(message: string): boolean {
  const folded = fold(message);
  if (!/hom nay/.test(folded)) return false;
  return /lam gi|can lam|phai lam|viec|cong viec/.test(folded);
}

/**
 * A ranking question about a person (or a named metric), not a department.
 */
export function asksEmployeeRank(message: string): boolean {
  const folded = fold(message);
  const rank = /thap nhat|cao nhat|kem nhat|tot nhat/.test(folded);
  if (!rank) return false;
  const person = /nhan vien|nguoi |ai co|ai la|broker|mg\d/.test(folded);
  if (/phong/.test(folded) && !person) return false;
  const metric = METRICS.some((item) => mentionsMetric(folded, item));
  return person || metric || /chi so/.test(folded);
}

function singleMetric(message: string): MetricName | null {
  const folded = fold(message);
  const found = METRICS.filter((metric) => mentionsMetric(folded, metric));
  return found.length === 1 ? found[0] : null;
}

function singleDirection(message: string): RankDirection | null {
  const folded = fold(message);
  const low = /thap nhat|kem nhat/.test(folded);
  const high = /cao nhat|tot nhat/.test(folded);
  if (low && !high) return "lowest";
  if (high && !low) return "highest";
  return null;
}

/**
 * Keep the rank key on the words the user actually used.
 * A limit below 5 is raised so a tie can be listed. Scope is untouched.
 */
export function alignRankInput(
  message: string,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...input };
  const metric = singleMetric(message);
  const direction = singleDirection(message);
  if (metric) next.metric = metric;
  if (direction) next.direction = direction;
  const requested = typeof next.limit === "number" ? next.limit : Number(next.limit);
  if (!Number.isFinite(requested) || requested < DEFAULT_LIMIT) next.limit = DEFAULT_LIMIT;
  return next;
}

/**
 * Brokers the page session is allowed to read.
 * Broker: own row. Manager: own department. Executive and reviewer: current filters, including pilot.
 */
async function allowedBrokers(filters: AppFilters): Promise<BrokerRow[]> {
  const raw = await listBrokers({
    pilotOnly: filters.pilotOnly,
    departmentId: filters.role === "manager" ? filters.departmentId : filters.filterDept,
    brokerId: filters.role === "broker" ? filters.brokerId : filters.filterBroker,
    team: filters.team,
    session: filters.session,
  });
  return raw.map((row) => ({
    broker_id: String(row.broker_id),
    display_name: String(row.display_name ?? row.broker_id),
    department_id: String(row.department_id ?? ""),
    department_name: String(row.department_name ?? ""),
    team: String(row.team ?? ""),
  }));
}

function monitorHref(pageQuery: string, filters: AppFilters, broker: BrokerRow): string {
  const sp = new URLSearchParams(pageQuery);
  if (filters.role === "broker") {
    return withFilters("/monitor", sp, { broker: null });
  }
  return withFilters("/monitor", sp, {
    broker: broker.broker_id,
    filterDept: broker.department_id,
  });
}

function departmentMatches(broker: BrokerRow, query: string): boolean {
  const folded = fold(query);
  if (!folded) return true;
  const id = fold(broker.department_id);
  const name = fold(broker.department_name);
  return id === folded || name === folded || name.includes(folded) || id.includes(folded);
}

async function loadScope(pageQuery: string, period?: { dateFrom: string; dateTo: string }) {
  const filters = parseAppFilters(new URLSearchParams(pageQuery));
  const brokers = await allowedBrokers(filters);
  const applied = period
    ? { ...filters, dateFrom: period.dateFrom, dateTo: period.dateTo }
    : filters;
  const scores = await getScopedScores(
    brokers.map((broker) => broker.broker_id),
    applied,
  );
  return {
    filters,
    brokers,
    scores,
    period: { from: applied.dateFrom, to: applied.dateTo },
  };
}

function totalsFromEmployee(scores: ScoreDaily[]): Record<MetricName, MetricTotals> {
  const { byMetric } = aggregateEmployee(scores);
  const out = {} as Record<MetricName, MetricTotals>;
  for (const metric of METRICS) {
    const row = byMetric.get(metric);
    out[metric] = {
      verified: row?.verified ?? 0,
      target: row?.target ?? 0,
      inWindow: row?.inWindow ?? 0,
      pending: row?.pending ?? 0,
      unavailable: row?.unavailable ?? 0,
    };
  }
  return out;
}

function overallTotals(metrics: Record<MetricName, MetricTotals>): { verified: number; target: number } | null {
  let verified = 0;
  let target = 0;
  for (const metric of METRICS) {
    const row = metrics[metric];
    if (row.target <= 0) continue;
    verified += row.verified;
    target += row.target;
  }
  if (target <= 0) return null;
  return { verified, target };
}

function oneMetricTotals(
  metrics: Record<MetricName, MetricTotals>,
  metric: MetricName,
): { verified: number; target: number } | null {
  const row = metrics[metric];
  if (row.target <= 0) return null;
  return { verified: row.verified, target: row.target };
}

function metricStatus(verified: number, target: number): "achieved" | "missing" | "no_target" {
  if (target <= 0) return "no_target";
  return verified >= target ? "achieved" : "missing";
}

function metricPayload(row: MetricTotals) {
  const status = metricStatus(row.verified, row.target);
  return {
    verified: row.verified,
    target: row.target,
    in_window: row.inWindow,
    pending: row.pending,
    unavailable: row.unavailable,
    status,
    ...(row.target > 0
      ? {
          figure: `${row.verified}/${row.target}`,
          ratio: roundRatio(row.verified, row.target),
          percent: pct(row.verified / row.target),
        }
      : {}),
  };
}

function ratioPayload(verified: number, target: number) {
  return {
    verified,
    target,
    figure: `${verified}/${target}`,
    ratio: roundRatio(verified, target),
    percent: pct(verified / target),
    status: metricStatus(verified, target),
  };
}

function scoresByBroker(scores: ScoreDaily[]): Map<string, ScoreDaily[]> {
  const grouped = new Map<string, ScoreDaily[]>();
  for (const row of scores) {
    const list = grouped.get(row.broker_id);
    if (list) list.push(row);
    else grouped.set(row.broker_id, [row]);
  }
  return grouped;
}

function clampPeriod(filters: AppFilters, from: unknown, to: unknown): { dateFrom: string; dateTo: string } {
  let dateFrom = filters.dateFrom;
  let dateTo = filters.dateTo;
  const start = textArg(from, 10);
  const end = textArg(to, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(start) && start >= filters.dateFrom && start <= filters.dateTo) {
    dateFrom = start;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(end) && end >= dateFrom && end <= filters.dateTo) {
    dateTo = end;
  }
  return { dateFrom, dateTo };
}

/**
 * search_employees
 * Inputs: name?, brokerId?, department?, team? (AND, max 20 rows).
 * Returns id, name, department, team.
 */
export async function searchEmployees(pageQuery: string, input: unknown) {
  const args = asRecord(input);
  const name = textArg(args.name, 80);
  const brokerId = textArg(args.brokerId ?? args.id, 40);
  const department = textArg(args.department ?? args.departmentId, 80);
  const team = textArg(args.team, 80);
  const filters = parseAppFilters(new URLSearchParams(pageQuery));
  const brokers = await allowedBrokers(filters);
  const foldedName = fold(name);
  const matched = brokers.filter((broker) => {
    if (brokerId && broker.broker_id.toLowerCase() !== brokerId.toLowerCase()) return false;
    if (department && !departmentMatches(broker, department)) return false;
    if (team && !fold(broker.team).includes(fold(team))) return false;
    if (!foldedName) return true;
    const haystack = fold(`${broker.display_name} ${broker.broker_id}`);
    return haystack.includes(foldedName);
  });
  matched.sort((a, b) => a.display_name.localeCompare(b.display_name, "vi") || a.broker_id.localeCompare(b.broker_id));
  return {
    matched: matched.length,
    truncated: matched.length > SEARCH_LIMIT,
    employees: matched.slice(0, SEARCH_LIMIT).map((broker) => ({
      id: broker.broker_id,
      name: broker.display_name,
      department: broker.department_name,
      team: broker.team,
    })),
  };
}

/**
 * employee_kpi
 * Inputs: brokerId (optional when the session is already one broker), dateFrom?, dateTo?.
 * Dates only narrow the session window. Returns each metric plus the overall ratio used by rank.
 */
export async function employeeKpi(pageQuery: string, input: unknown) {
  const args = asRecord(input);
  const filters = parseAppFilters(new URLSearchParams(pageQuery));
  const requested = textArg(args.brokerId ?? args.id ?? args.broker, 40);
  const brokerId =
    requested ||
    (filters.role === "broker" ? filters.brokerId : "") ||
    (filters.filterBroker ?? "");
  if (!brokerId) return { error: "broker_required" };

  const brokers = await allowedBrokers(filters);
  const broker = brokers.find((row) => row.broker_id.toLowerCase() === brokerId.toLowerCase());
  if (!broker) return { error: "outside_scope" };

  const period = clampPeriod(filters, args.dateFrom, args.dateTo);
  const scores = await getScopedScores([broker.broker_id], { ...filters, ...period });
  const metrics = totalsFromEmployee(scores);
  const overall = overallTotals(metrics);
  return {
    period: { from: period.dateFrom, to: period.dateTo },
    broker: {
      id: broker.broker_id,
      name: broker.display_name,
      department: broker.department_name,
      team: broker.team,
    },
    href: monitorHref(pageQuery, filters, broker),
    metrics: {
      LIKE: metricPayload(metrics.LIKE),
      SHARE: metricPayload(metrics.SHARE),
      COMMENT: metricPayload(metrics.COMMENT),
      POST: metricPayload(metrics.POST),
    },
    overall: overall
      ? ratioPayload(overall.verified, overall.target)
      : { verified: 0, target: 0, status: "no_target" as const },
  };
}

/**
 * rank_employees
 * Inputs: metric (default overall), direction (default lowest), limit (default 5, max 20).
 * Lowest is the smaller verified/target. See RANK_DEFINITION.
 */
export async function rankEmployees(pageQuery: string, input: unknown) {
  const args = asRecord(input);
  const metric = rankMetric(args.metric);
  const direction = rankDirection(args.direction);
  const limit = clampLimit(args.limit);
  const scope = await loadScope(pageQuery);
  const grouped = scoresByBroker(scope.scores);
  const ranked: RatioRow[] = [];
  let excludedNoTarget = 0;

  for (const broker of scope.brokers) {
    const metrics = totalsFromEmployee(grouped.get(broker.broker_id) ?? []);
    const key = metric === "overall" ? overallTotals(metrics) : oneMetricTotals(metrics, metric);
    if (!key) {
      excludedNoTarget += 1;
      continue;
    }
    ranked.push({ broker, verified: key.verified, target: key.target });
  }

  ranked.sort((a, b) => {
    const left = a.verified * b.target;
    const right = b.verified * a.target;
    if (left !== right) {
      const lowerFirst = left < right ? -1 : 1;
      return direction === "lowest" ? lowerFirst : -lowerFirst;
    }
    return a.broker.display_name.localeCompare(b.broker.display_name, "vi") || a.broker.broker_id.localeCompare(b.broker.broker_id);
  });

  const people = ranked.slice(0, limit).map((row) => ({
    id: row.broker.broker_id,
    name: row.broker.display_name,
    department: row.broker.department_name,
    team: row.broker.team,
    ...ratioPayload(row.verified, row.target),
    href: monitorHref(pageQuery, scope.filters, row.broker),
  }));
  const extreme = ranked[0];
  const sameRatioCount = extreme ? ranked.filter((row) => sameRatio(row, extreme)).length : 0;
  const leaderCount = extreme ? people.filter((row) => sameRatio(row, extreme)).length : 0;

  return {
    definition: RANK_DEFINITION,
    metric,
    direction,
    period: scope.period,
    brokerCount: scope.brokers.length,
    excludedNoTarget,
    tied: sameRatioCount > 1,
    sameRatioCount,
    leaderCount,
    people,
  };
}

/**
 * department_summary
 * Inputs: department? (id or name). Empty means the session scope.
 * A broker session returns that one person's totals only.
 */
export async function departmentSummary(pageQuery: string, input: unknown) {
  const args = asRecord(input);
  const requested = textArg(args.department ?? args.departmentId ?? args.id, 80);
  const scope = await loadScope(pageQuery);
  const brokers = requested
    ? scope.brokers.filter((broker) => departmentMatches(broker, requested))
    : scope.brokers;
  if (requested && brokers.length === 0) return { error: "outside_scope" };

  const ids = new Set(brokers.map((broker) => broker.broker_id));
  const scores = scope.scores.filter((row) => ids.has(row.broker_id));
  const rollup = aggregateScope(brokers, scores);
  const pack = (metrics: (typeof rollup.company.metrics)) => {
    const out: Record<string, unknown> = {};
    for (const metric of METRICS) {
      const row = metrics[metric];
      const verified = row?.verified ?? 0;
      const target = row?.target ?? 0;
      out[metric] =
        target > 0
          ? {
              ...ratioPayload(verified, target),
              pending: row?.pendingCount ?? 0,
              unavailable: row?.unavailableCount ?? 0,
            }
          : {
              verified,
              target,
              pending: row?.pendingCount ?? 0,
              unavailable: row?.unavailableCount ?? 0,
              status: "no_target",
            };
    }
    return out;
  };

  return {
    period: scope.period,
    sessionLimited: scope.filters.role === "broker",
    brokerCount: brokers.length,
    departments: rollup.departments.map((dept) => ({
      id: dept.department_id,
      name: dept.department_name,
      members: dept.memberCount,
      metrics: pack(dept.metrics),
    })),
    ...(rollup.departments.length > 1
      ? { company: { members: brokers.length, metrics: pack(rollup.company.metrics) } }
      : {}),
  };
}

function scopeLabel(filters: AppFilters): string {
  if (filters.role === "broker") return "Một nhân viên trong phiên. Không cắt theo kỳ KPI.";
  const parts = ["Nhân viên trong bộ lọc phiên"];
  if (filters.pilotOnly) parts.push("nhóm pilot");
  if (filters.role === "manager") parts.push(`phòng ${filters.departmentId}`);
  else if (filters.filterDept) parts.push(`phòng ${filters.filterDept}`);
  if (filters.team) parts.push(`team ${filters.team}`);
  if (filters.filterBroker) parts.push(`mã ${filters.filterBroker}`);
  return `${parts.join(", ")}. Không cắt theo kỳ KPI.`;
}

async function countScoped(
  table: "evidence_submissions" | "interaction_events",
  column: "status" | "evidence_status",
  value: string,
  brokerIds: string[],
): Promise<number> {
  if (brokerIds.length === 0) return 0;
  const supabase = createServerClient();
  let total = 0;
  for (let i = 0; i < brokerIds.length; i += 80) {
    const chunk = brokerIds.slice(i, i + 80);
    const { count, error } = await supabase
      .from(table)
      .select("*", { count: "exact", head: true })
      .eq(column, value)
      .in("broker_id", chunk);
    if (error) throw new Error(error.message);
    total += count ?? 0;
  }
  return total;
}

/**
 * today_tasks
 * Inputs: brokerId? Session broker is used when the role is broker.
 * The day is the Vietnam calendar date, even when it sits outside the screen filter.
 */
export async function todayTasks(pageQuery: string, input: unknown) {
  const args = asRecord(input);
  const filters = parseAppFilters(new URLSearchParams(pageQuery));
  const today = toLocalDate(new Date().toISOString());
  const requested = textArg(args.brokerId ?? args.id ?? args.broker, 40);
  const brokerId =
    requested ||
    (filters.role === "broker" ? filters.brokerId : "") ||
    (filters.filterBroker ?? "");
  if (!brokerId) return { error: "broker_required" };

  const brokers = await allowedBrokers(filters);
  const broker = brokers.find((row) => row.broker_id.toLowerCase() === brokerId.toLowerCase());
  if (!broker) return { error: "outside_scope" };

  const [scores, ruleRows] = await Promise.all([
    getScopedScores([broker.broker_id], { ...filters, dateFrom: today, dateTo: today }),
    listRules(),
  ]);
  const tasks = buildDailyTasks(ruleRows, scores, today);
  const sp = new URLSearchParams(pageQuery);
  const href = withFilters("/monitor", sp, {
    broker: filters.role === "broker" ? null : broker.broker_id,
    brokerId: filters.role === "broker" ? broker.broker_id : sp.get("brokerId"),
    filterDept: filters.role === "broker" ? null : broker.department_id,
    dateFrom: today,
    dateTo: today,
    period: "today",
  });

  return {
    today,
    screenPeriod: { from: filters.dateFrom, to: filters.dateTo },
    todayInsideScreenPeriod: today >= filters.dateFrom && today <= filters.dateTo,
    broker: {
      id: broker.broker_id,
      name: broker.display_name,
      department: broker.department_name,
    },
    href,
    tasks: tasks.map((task) => ({
      label: task.label,
      window: task.windowHint || "cả ngày",
      done: task.done,
      target: task.target,
      status: task.status,
      statusLabel: task.statusLabel,
    })),
    remaining: tasks
      .filter((task) => task.status !== "verified")
      .map((task) => task.label),
  };
}

type PostCount = {
  verified: number;
  pending: number;
  unavailable: number;
  rejected: number;
  total: number;
  companyAdapted: number;
  selfCreated: number;
};

function emptyPostCount(): PostCount {
  return {
    verified: 0,
    pending: 0,
    unavailable: 0,
    rejected: 0,
    total: 0,
    companyAdapted: 0,
    selfCreated: 0,
  };
}

function addPost(bucket: PostCount, status: string, postType: string) {
  bucket.total += 1;
  if (status === "VERIFIED") bucket.verified += 1;
  else if (status === "PENDING") bucket.pending += 1;
  else if (status === "UNAVAILABLE") bucket.unavailable += 1;
  else if (status === "REJECTED") bucket.rejected += 1;
  if (postType === "COMPANY_ADAPTED") bucket.companyAdapted += 1;
  else if (postType === "SELF_CREATED") bucket.selfCreated += 1;
}

/**
 * platform_posts
 * Inputs: date (YYYY-MM-DD), department? (id or name).
 * Counts post_events for that local date. The screen period is not applied.
 */
export async function platformPosts(pageQuery: string, input: unknown) {
  const args = asRecord(input);
  const date = calendarDay(textArg(args.date, 10));
  if (!date) return { error: "date_required" };

  const filters = parseAppFilters(new URLSearchParams(pageQuery));
  const requested = textArg(args.department ?? args.departmentId ?? args.id, 80);
  const brokers = await allowedBrokers(filters);
  const pool = requested ? brokers.filter((broker) => departmentMatches(broker, requested)) : brokers;
  if (requested && pool.length === 0) return { error: "outside_scope" };

  const departmentIds = [...new Set(pool.map((broker) => broker.department_id))];
  let chosen = pool;
  if (!requested) {
    const sessionDept =
      filters.role === "manager"
        ? filters.departmentId
        : filters.filterDept || (departmentIds.length === 1 ? departmentIds[0] : "");
    if (!sessionDept) return { error: "department_required" };
    chosen = pool.filter((broker) => broker.department_id === sessionDept);
  }
  if (chosen.length === 0) return { error: "outside_scope" };

  const rows = await listDayPosts(
    chosen.map((broker) => broker.broker_id),
    date,
  );
  const byPlatform = new Map<string, PostCount>();
  for (const platform of ALL_PLATFORMS) byPlatform.set(platform, emptyPostCount());
  const total = emptyPostCount();
  for (const row of rows) {
    const platform = ALL_PLATFORMS.includes(row.platform as (typeof ALL_PLATFORMS)[number])
      ? row.platform
      : row.platform || "Khác";
    const bucket = byPlatform.get(platform) ?? emptyPostCount();
    addPost(bucket, row.evidence_status, row.post_type);
    byPlatform.set(platform, bucket);
    addPost(total, row.evidence_status, row.post_type);
  }

  const sample = chosen[0];
  const sp = new URLSearchParams(pageQuery);
  const href = withFilters("/monitor", sp, {
    dateFrom: date,
    dateTo: date,
    filterDept: filters.role === "broker" ? null : sample.department_id,
    broker: null,
  });

  return {
    date,
    screenPeriod: { from: filters.dateFrom, to: filters.dateTo },
    department: { id: sample.department_id, name: sample.department_name },
    brokerCount: chosen.length,
    sessionLimited: filters.role === "broker",
    unit: "Mỗi dòng là một bài đăng trong post_events đúng ngày. verified là bài đã xác minh.",
    platforms: [...byPlatform.entries()].map(([platform, count]) => ({ platform, ...count })),
    total,
    href,
  };
}

async function listDayPosts(brokerIds: string[], date: string) {
  if (brokerIds.length === 0) return [];
  const supabase = createServerClient();
  const rows: { platform: string; evidence_status: string; post_type: string }[] = [];
  for (let i = 0; i < brokerIds.length; i += 80) {
    const chunk = brokerIds.slice(i, i + 80);
    let from = 0;
    for (;;) {
      const { data, error } = await supabase
        .from("post_events")
        .select("platform, evidence_status, post_type")
        .in("broker_id", chunk)
        .eq("local_date", date)
        .range(from, from + 999);
      if (error) throw new Error(error.message);
      const page = data ?? [];
      for (const row of page) {
        rows.push({
          platform: String(row.platform ?? ""),
          evidence_status: String(row.evidence_status ?? ""),
          post_type: String(row.post_type ?? ""),
        });
      }
      if (page.length < 1000) break;
      from += 1000;
    }
  }
  return rows;
}

/**
 * backlog
 * Inputs: none. Counts pending submissions and unavailable interactions for allowed brokers.
 */
export async function backlog(pageQuery: string) {
  const filters = parseAppFilters(new URLSearchParams(pageQuery));
  const brokers = await allowedBrokers(filters);
  const ids = brokers.map((broker) => broker.broker_id);
  const [pendingSubmissions, unavailableInteractions] = await Promise.all([
    countScoped("evidence_submissions", "status", "PENDING", ids),
    countScoped("interaction_events", "evidence_status", "UNAVAILABLE", ids),
  ]);
  return {
    pendingSubmissions,
    unavailableInteractions,
    brokerCount: ids.length,
    scope: scopeLabel(filters),
  };
}

/**
 * rules
 * Inputs: none. Active rules only. Does not write.
 */
export async function rules() {
  const rows = await listRules();
  return {
    rules: rows.map((rule) => ({
      ruleId: rule.rule_id,
      metric: rule.metric,
      postType: rule.post_type,
      minPerDay: rule.min_per_day,
      windowStart: rule.window_start,
      windowEnd: rule.window_end,
      effectiveFrom: rule.effective_from,
    })),
  };
}

/** Dispatch a tool name to the matching read-only service. */
export async function runAgentTool(pageQuery: string, name: string, input: unknown) {
  switch (name) {
    case "search_employees":
      return searchEmployees(pageQuery, input);
    case "employee_kpi":
      return employeeKpi(pageQuery, input);
    case "rank_employees":
      return rankEmployees(pageQuery, input);
    case "department_summary":
      return departmentSummary(pageQuery, input);
    case "platform_posts":
      return platformPosts(pageQuery, input);
    case "backlog":
      return backlog(pageQuery);
    case "rules":
      return rules();
    case "today_tasks":
      return todayTasks(pageQuery, input);
    default:
      return { error: "unknown_tool" };
  }
}
