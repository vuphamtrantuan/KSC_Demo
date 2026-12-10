"use client";

import { useEffect, useRef, useState } from "react";
import { SoftLink } from "./SoftLink";
import {
  A2UI_DEMO_STORAGE_KEY,
  DEMO_PROMPTS,
  WELCOME_TURN,
  chatStorageKey,
  formatReplyMeta,
  productErrorTurn,
  replyFor,
  replyUsage,
  type ChatTurn,
  type DemoPart,
  type DemoSurface,
} from "@/lib/a2uiDemo";
import {
  AGENT_CHROME_EVENT,
  readAgentChrome,
  writeAgentChrome,
  type AgentChrome,
} from "@/lib/agentChrome";
import {
  AGENT_CHAT_HOUR_LIMIT,
  type AgentChatQuota,
} from "@/lib/agentChatQuotaShared";

type StoredTurns = { turns: ChatTurn[] };

function quotaLabel(quota: AgentChatQuota | null): string {
  if (!quota) return `…/${AGENT_CHAT_HOUR_LIMIT} lượt · giờ này`;
  return `${quota.used}/${quota.limit} lượt · giờ này`;
}

function quotaExhaustedTurn(quota: AgentChatQuota): ChatTurn {
  return {
    id: `quota-${Date.now().toString(36)}`,
    role: "agent",
    text: `Đã hết ${quota.limit} lượt chat trong giờ này. Thử lại sau khi sang giờ mới.`,
  };
}

type MetricPart = Extract<DemoPart, { kind: "metric" }>;
type LinkPart = Extract<DemoPart, { kind: "link" }>;

function personName(label: string): string {
  return label
    .replace(/^xem\s+/i, "")
    .split(/[–—-]/)[0]
    .trim()
    .toLowerCase();
}

function brokerIdOf(href: string): string {
  const query = href.split("?")[1] ?? "";
  return (new URLSearchParams(query).get("broker") ?? "").toUpperCase();
}

/** A person link belongs on that person's card, not in a list underneath. */
function linkBelongsToMetric(link: LinkPart, metric: MetricPart): boolean {
  const id = brokerIdOf(link.href);
  if (id && new RegExp(`\\b${id}\\b`, "i").test(`${metric.label} ${metric.hint ?? ""} ${metric.value}`)) {
    return true;
  }
  const name = personName(link.label);
  if (name.length < 4) return false;
  const label = metric.label.toLowerCase();
  return label === name || label.startsWith(`${name} `) || label.startsWith(`${name}–`) || label.startsWith(`${name}-`);
}

function SurfaceCard({ surface }: { surface: DemoSurface }) {
  const usedLinks = new Set<number>();
  const cards = surface.parts.map((part, index) => {
    if (part.kind !== "metric" || part.href) return null;
    const linkIndex = surface.parts.findIndex(
      (candidate, candidateIndex) =>
        candidate.kind === "link" &&
        !usedLinks.has(candidateIndex) &&
        linkBelongsToMetric(candidate, part),
    );
    if (linkIndex < 0) return null;
    usedLinks.add(linkIndex);
    return linkIndex;
  });

  return (
    <article className="agent-surface">
      <h3>{surface.title}</h3>
      <div className="agent-metrics">
        {surface.parts.map((part, index) => {
          if (part.kind === "link" && usedLinks.has(index)) return null;
          if (part.kind === "text") {
            return (
              <p key={index} className="agent-surface-text">
                {part.text}
              </p>
            );
          }
          if (part.kind === "metric") {
            const paired = cards[index];
            const link = paired != null ? (surface.parts[paired] as LinkPart) : undefined;
            const href = part.href || link?.href;
            const action = part.action || link?.label || "Xem chi tiết";
            return (
              <div
                key={index}
                className={`agent-metric tone-${part.tone}${href ? " has-action" : ""}`}
              >
                <span>{part.label}</span>
                <strong>{part.value}</strong>
                {part.hint ? <em>{part.hint}</em> : null}
                {href ? (
                  <SoftLink className="agent-surface-link" href={href}>
                    {action}
                  </SoftLink>
                ) : null}
              </div>
            );
          }
          return (
            <SoftLink key={index} className="agent-surface-link" href={part.href}>
              {part.label}
            </SoftLink>
          );
        })}
      </div>
    </article>
  );
}

function RobotIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 4.2V2.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="12" cy="2.2" r="1" fill="currentColor" />
      <rect
        x="4.5"
        y="6.5"
        width="15"
        height="12"
        rx="3.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx="9.2" cy="11.4" r="1.15" fill="currentColor" />
      <circle cx="14.8" cy="11.4" r="1.15" fill="currentColor" />
      <path
        d="M9 15.2h6M4.5 12H3M20.9 12H19.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Floating assistant. The server returns a local catalog; this component renders it.
 */
export function AgentChat({ query = "" }: { query?: string }) {
  // Default closed — open only when the user clicks the launcher.
  const [collapsed, setCollapsed] = useState(true);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([WELCOME_TURN]);
  const [ready, setReady] = useState(false);
  const [quota, setQuota] = useState<AgentChatQuota | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Chat history keyed by demo session cookie presence — not URL query.
  const sessionKey = chatStorageKey(query || "cookie-session");
  const sessionKeyRef = useRef(sessionKey);
  const skipSave = useRef(true);
  const epochRef = useRef(0);
  sessionKeyRef.current = sessionKey;
  const historyEmpty =
    !draft.trim() && !pending && turns.length === 1 && turns[0]?.id === "welcome";
  const quotaBlocked = Boolean(quota && !quota.allowed);

  async function refreshQuota() {
    try {
      const res = await fetch("/api/agent/quota", { method: "GET", cache: "no-store" });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        quota?: AgentChatQuota;
      } | null;
      if (res.ok && data?.quota) setQuota(data.quota);
    } catch {
      // Keep last known counter if the peek fails.
    }
  }

  useEffect(() => {
    setCollapsed(readAgentChrome().collapsed);

    sessionStorage.removeItem(A2UI_DEMO_STORAGE_KEY);
    const raw = sessionStorage.getItem(sessionKey);
    let nextTurns: ChatTurn[] = [WELCOME_TURN];
    if (raw) {
      try {
        const stored = JSON.parse(raw) as StoredTurns;
        if (Array.isArray(stored.turns) && stored.turns.length > 0) {
          nextTurns = stored.turns.map((turn) => {
            if (turn.id === "welcome") return WELCOME_TURN;
            const usage = replyUsage(turn.usage);
            return usage ? { ...turn, usage } : { ...turn, usage: undefined };
          });
        }
      } catch {
        sessionStorage.removeItem(sessionKey);
      }
    }
    skipSave.current = true;
    setTurns(nextTurns);
    setDraft("");
    setPending(false);
    setReady(true);
    void refreshQuota();
  }, [sessionKey]);

  useEffect(() => {
    if (collapsed) return;
    void refreshQuota();
  }, [collapsed]);

  useEffect(() => {
    if (!quota?.resetsAt || quota.allowed) return;
    const resetMs = Date.parse(quota.resetsAt);
    if (!Number.isFinite(resetMs)) return;
    const delay = Math.max(resetMs - Date.now() + 250, 1000);
    const timer = window.setTimeout(() => {
      void refreshQuota();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [quota?.allowed, quota?.resetsAt]);

  useEffect(() => {
    function onChrome(event: Event) {
      const detail = (event as CustomEvent<AgentChrome>).detail;
      if (detail && typeof detail.collapsed === "boolean") {
        setCollapsed(detail.collapsed);
      }
    }
    window.addEventListener(AGENT_CHROME_EVENT, onChrome);
    return () => window.removeEventListener(AGENT_CHROME_EVENT, onChrome);
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    const stored: StoredTurns = { turns };
    sessionStorage.setItem(sessionKey, JSON.stringify(stored));
    writeAgentChrome({ collapsed });
  }, [collapsed, ready, sessionKey, turns]);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    list.scrollTop = list.scrollHeight;
  }, [turns, pending, collapsed]);

  function clearHistory() {
    epochRef.current += 1;
    sessionStorage.removeItem(sessionKey);
    setTurns([WELCOME_TURN]);
    setDraft("");
    setPending(false);
  }

  async function push(text: string) {
    const clean = text.trim();
    if (!clean || pending || quotaBlocked) return;
    const askedEpoch = epochRef.current;
    const history = turns
      .filter((turn) => turn.id !== "welcome")
      .slice(-8)
      .map((turn) => ({ role: turn.role, text: turn.text }));
    const userTurn: ChatTurn = {
      id: `user-${Date.now().toString(36)}`,
      role: "user",
      text: clean,
    };
    const askedAs = sessionKey;
    setTurns((current) => [...current, userTurn]);
    setDraft("");
    setPending(true);
    const started = performance.now();
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean, query, turns: history }),
      });
      if (sessionKeyRef.current !== askedAs || epochRef.current !== askedEpoch) return;
      const data = (await res.json().catch(() => null)) as {
        text?: string;
        surface?: DemoSurface;
        usage?: { inputTokens?: number; outputTokens?: number };
        quota?: AgentChatQuota;
        error?: string;
      } | null;
      if (data?.quota) setQuota(data.quota);
      if (res.status === 429 && data?.quota) {
        setTurns((current) => [...current, quotaExhaustedTurn(data.quota!)]);
        return;
      }
      if (res.status === 401 || res.status === 503) {
        setTurns((current) => [...current, replyFor(clean, query, [...turns, userTurn])]);
        return;
      }
      const responseMs = Math.round(performance.now() - started);
      if (sessionKeyRef.current !== askedAs || epochRef.current !== askedEpoch) return;
      const replyText = data?.text?.trim();
      if (!res.ok || !replyText) {
        setTurns((current) => [...current, productErrorTurn()]);
        return;
      }
      const agentTurn: ChatTurn = {
        id: `agent-${Date.now().toString(36)}`,
        role: "agent",
        text: replyText,
        surface: data?.surface,
        usage: replyUsage({
          responseMs,
          inputTokens: data?.usage?.inputTokens,
          outputTokens: data?.usage?.outputTokens,
        }),
      };
      setTurns((current) => [...current, agentTurn]);
    } catch {
      if (sessionKeyRef.current !== askedAs || epochRef.current !== askedEpoch) return;
      setTurns((current) => [...current, replyFor(clean, query, [...turns, userTurn])]);
    } finally {
      if (sessionKeyRef.current === askedAs && epochRef.current === askedEpoch) setPending(false);
    }
  }

  useEffect(() => {
    if (collapsed) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setCollapsed(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [collapsed]);

  return (
    <div className="agent-float">
    {collapsed ? null : (
    <aside className="agent-dock" aria-label="Trợ lý giám sát truyền thông">
      <header className="agent-head">
        <div>
          <strong>Trợ lý</strong>
          <span>Giám sát truyền thông</span>
          <span
            className={`agent-quota${quotaBlocked ? " is-limited" : ""}`}
            aria-live="polite"
          >
            {quotaLabel(quota)}
          </span>
        </div>
        <div className="agent-head-actions">
          <button
            type="button"
            className="agent-clear"
            onClick={clearHistory}
            disabled={historyEmpty}
            aria-label="Xóa lịch sử chat"
          >
            Xóa lịch sử
          </button>
          <button type="button" onClick={() => setCollapsed(true)} aria-label="Đóng trợ lý">
            ×
          </button>
        </div>
      </header>

      <div className="agent-log" ref={listRef} aria-live="polite">
        {turns.map((turn) => (
          <div key={turn.id} className={`agent-turn is-${turn.role}`}>
            {turn.usage ? <p className="agent-meta">{formatReplyMeta(turn.usage)}</p> : null}
            <p>{turn.text}</p>
            {turn.surface ? <SurfaceCard surface={turn.surface} /> : null}
          </div>
        ))}
        {pending ? <p className="agent-pending">Đang trả lời…</p> : null}
        {quotaBlocked ? (
          <p className="agent-pending">Đã hết lượt trong giờ này — đợi giờ mới để chat tiếp.</p>
        ) : null}
      </div>

      <div className="agent-chips">
        {DEMO_PROMPTS.map((prompt) => (
          <button
            key={prompt.id}
            type="button"
            disabled={pending || quotaBlocked}
            onClick={() => push(prompt.text)}
          >
            {prompt.label}
          </button>
        ))}
      </div>

      <form
        className="agent-form"
        onSubmit={(event) => {
          event.preventDefault();
          push(draft);
        }}
      >
        <label className="agent-sr" htmlFor="agent-draft">
          Tin nhắn
        </label>
        <textarea
          id="agent-draft"
          rows={2}
          value={draft}
          placeholder={
            quotaBlocked
              ? "Hết lượt chat giờ này…"
              : "Hỏi tồn đọng, KPI, quy định, phòng…"
          }
          disabled={pending || quotaBlocked}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              push(draft);
            }
          }}
        />
        <button type="submit" disabled={!draft.trim() || pending || quotaBlocked}>
          Gửi
        </button>
      </form>
    </aside>
    )}
    <button
      type="button"
      className={`agent-launcher${collapsed ? "" : " is-open"}`}
      aria-label={collapsed ? "Mở trợ lý" : "Đóng trợ lý"}
      aria-expanded={!collapsed}
      onClick={() => setCollapsed((open) => !open)}
    >
      {collapsed ? <RobotIcon /> : <span aria-hidden="true">×</span>}
    </button>
    </div>
  );
}
