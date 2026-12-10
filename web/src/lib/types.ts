export type DemoRole = "broker" | "manager" | "executive" | "reviewer";

export type Metric = "LIKE" | "SHARE" | "COMMENT" | "POST";
export type PostType = "COMPANY_ADAPTED" | "SELF_CREATED" | "ALL" | "";
export type EvidenceStatus =
  | "VERIFIED"
  | "PENDING"
  | "UNAVAILABLE"
  | "REJECTED";

export type Platform = "Facebook" | "TikTok" | "YouTube" | "Zalo";

export interface Broker {
  broker_id: string;
  display_name: string;
  team: string;
  pilot: boolean;
  active: boolean;
  consent_scope: string;
  department_id: string;
  department_name: string;
}

export interface Rule {
  rule_id: string;
  metric: Metric | string;
  post_type: string | null;
  min_per_day: number;
  window_start: string | null;
  window_end: string | null;
  scope: string;
  /** Platforms this rule applies to (Facebook / TikTok / YouTube / Zalo). */
  platforms: string[];
  /** true = min_per_day across selected platforms; false = per platform. */
  aggregate: boolean;
  effective_from: string;
  note: string | null;
}

export type RulesVersionSource = "save" | "restore" | "seed";

/** Snapshot of a full rules set for history / restore. */
export interface RulesVersion {
  id: number;
  version_no: number;
  created_at: string;
  actor_role: string | null;
  source: RulesVersionSource;
  summary: string;
  rules: Rule[];
}

export interface ScoreDaily {
  broker_id: string;
  local_date: string;
  metric: string;
  post_type: string;
  /** '' = cộng dồn / rollup; else a single platform name. */
  platform: string;
  target: number;
  verified_count: number;
  in_window_count: number;
  pending_count: number;
  unavailable_count: number;
  rejected_count: number;
  shortfall: number;
  achieved: boolean;
  determinable: boolean;
}

export interface SessionContext {
  role: DemoRole;
  brokerId?: string;
  departmentId?: string;
}
