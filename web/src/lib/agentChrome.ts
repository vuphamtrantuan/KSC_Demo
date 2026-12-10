import { A2UI_DEMO_STORAGE_KEY } from "./a2uiDemo";

/** sessionStorage key for open/collapsed chrome of the floating assistant. */
export const AGENT_CHROME_KEY = `${A2UI_DEMO_STORAGE_KEY}:chrome`;

/** Browser event so a mounted AgentChat closes without remount. */
export const AGENT_CHROME_EVENT = "avi:agent-chrome";

export type AgentChrome = { collapsed: boolean };

/** Read persisted chrome; missing/invalid → closed. */
export function readAgentChrome(): AgentChrome {
  if (typeof sessionStorage === "undefined") return { collapsed: true };
  try {
    const raw = sessionStorage.getItem(AGENT_CHROME_KEY);
    if (!raw) return { collapsed: true };
    const parsed = JSON.parse(raw) as AgentChrome;
    return { collapsed: Boolean(parsed.collapsed) };
  } catch {
    sessionStorage.removeItem(AGENT_CHROME_KEY);
    return { collapsed: true };
  }
}

/** Persist chrome and notify listeners. */
export function writeAgentChrome(chrome: AgentChrome) {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.setItem(AGENT_CHROME_KEY, JSON.stringify(chrome));
  window.dispatchEvent(
    new CustomEvent(AGENT_CHROME_EVENT, { detail: chrome }),
  );
}

/** Close the floating assistant (enter monitor / switch screen). */
export function closeAgentChat() {
  writeAgentChrome({ collapsed: true });
}
