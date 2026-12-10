"use client";

import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useTransition,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { getFilterOptionsCached } from "@/lib/filterOptionsCache";
import { resetMonitorUi } from "@/lib/monitorEntry";
import {
  absorbQueryIntoScope,
  patchScopeCookieClient,
  type ScopePatch,
} from "@/lib/scopeCookie";
import type { SessionContext } from "@/lib/types";

type NavigateOptions = {
  mode?: "push" | "replace";
  /** Applied after a feature-switch reset (or alone on same-path nav). */
  scope?: ScopePatch;
};

type PendingNavContextValue = {
  isPending: boolean;
  /** Soft-navigate to a path; absorbs legacy query into scope cookie. */
  navigate: (href: string, modeOrOptions?: "push" | "replace" | NavigateOptions) => void;
  /** Apply scope patch and refresh RSC without changing the URL. */
  applyScope: (patch: ScopePatch) => void;
};

const PendingNavContext = createContext<PendingNavContextValue | null>(null);

function normalizePath(href: string): string {
  try {
    const u = new URL(href, "http://local.invalid");
    return u.pathname;
  } catch {
    return href.split("?")[0] || href;
  }
}

function parseNavigateArgs(
  modeOrOptions?: "push" | "replace" | NavigateOptions,
): { mode: "push" | "replace"; scope?: ScopePatch } {
  if (!modeOrOptions) return { mode: "push" };
  if (modeOrOptions === "push" || modeOrOptions === "replace") {
    return { mode: modeOrOptions };
  }
  return {
    mode: modeOrOptions.mode ?? "push",
    scope: modeOrOptions.scope,
  };
}

/**
 * Soft navigation for filter/URL updates — exposes isPending for content UX.
 * Filter state lives in avi_scope; the address bar stays path-only.
 * Switching pathname resets filters and closes the assistant.
 */
export function PendingNavigationProvider({
  children,
  session,
}: {
  children: ReactNode;
  /** Demo session used when resetting filters on feature-screen change. */
  session: SessionContext;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startNav] = useTransition();
  const lastHrefRef = useRef<string | null>(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  useEffect(() => {
    void getFilterOptionsCached();
  }, []);

  const navigate = useCallback(
    (
      href: string,
      modeOrOptions?: "push" | "replace" | NavigateOptions,
    ) => {
      const { mode, scope: extraScope } = parseNavigateArgs(modeOrOptions);
      const { path, patch } = absorbQueryIntoScope(href);
      const target = normalizePath(path);
      const switching = target !== pathname;

      if (switching) {
        // New feature screen: clear KPI/queue filters + close chat.
        resetMonitorUi(sessionRef.current);
      }

      const merged: ScopePatch = { ...(patch ?? {}), ...(extraScope ?? {}) };
      if (Object.keys(merged).length > 0) {
        patchScopeCookieClient(merged);
      }

      if (!switching) {
        lastHrefRef.current = target;
        startNav(() => {
          router.refresh();
        });
        return;
      }
      if (lastHrefRef.current === target && isPending) return;
      lastHrefRef.current = target;
      startNav(() => {
        if (mode === "replace") router.replace(target);
        else router.push(target);
      });
    },
    [router, pathname, isPending],
  );

  const applyScope = useCallback(
    (patch: ScopePatch) => {
      patchScopeCookieClient(patch);
      lastHrefRef.current = pathname;
      startNav(() => {
        router.refresh();
      });
    },
    [router, pathname],
  );

  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const applyScopeRef = useRef(applyScope);
  applyScopeRef.current = applyScope;

  const stableNavigate = useCallback(
    (
      href: string,
      modeOrOptions?: "push" | "replace" | NavigateOptions,
    ) => {
      navigateRef.current(href, modeOrOptions);
    },
    [],
  );
  const stableApplyScope = useCallback((patch: ScopePatch) => {
    applyScopeRef.current(patch);
  }, []);

  const value = useMemo(
    () => ({
      isPending,
      navigate: stableNavigate,
      applyScope: stableApplyScope,
    }),
    [isPending, stableNavigate, stableApplyScope],
  );

  return (
    <PendingNavContext.Provider value={value}>
      {children}
    </PendingNavContext.Provider>
  );
}

export function usePendingNavigation(): PendingNavContextValue {
  const ctx = useContext(PendingNavContext);
  if (!ctx) {
    throw new Error("usePendingNavigation requires PendingNavigationProvider");
  }
  return ctx;
}

/** Safe hook when provider may be absent (falls back to plain router). */
export function useSoftNavigate() {
  const router = useRouter();
  const pathname = usePathname();
  const ctx = useContext(PendingNavContext);
  const navigateFn = ctx?.navigate;
  const applyScopeFn = ctx?.applyScope;
  const isPending = ctx?.isPending ?? false;

  const navigate = useCallback(
    (
      href: string,
      modeOrOptions?: "push" | "replace" | NavigateOptions,
    ) => {
      if (navigateFn) {
        navigateFn(href, modeOrOptions);
        return;
      }
      const { mode, scope: extraScope } = parseNavigateArgs(modeOrOptions);
      const { path, patch } = absorbQueryIntoScope(href);
      const target = normalizePath(path);
      const merged: ScopePatch = { ...(patch ?? {}), ...(extraScope ?? {}) };
      if (Object.keys(merged).length > 0) {
        patchScopeCookieClient(merged);
      }
      startTransition(() => {
        if (target === pathname) router.refresh();
        else if (mode === "replace") router.replace(target);
        else router.push(target);
      });
    },
    [navigateFn, router, pathname],
  );

  const applyScope = useCallback(
    (patch: ScopePatch) => {
      if (applyScopeFn) {
        applyScopeFn(patch);
        return;
      }
      patchScopeCookieClient(patch);
      startTransition(() => {
        router.refresh();
      });
    },
    [applyScopeFn, router],
  );

  return { isPending, navigate, applyScope };
}
