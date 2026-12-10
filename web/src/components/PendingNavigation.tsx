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
import { useRouter } from "next/navigation";
import { getFilterOptionsCached } from "@/lib/filterOptionsCache";

type PendingNavContextValue = {
  isPending: boolean;
  /** Soft-navigate; no-ops when href matches current URL. */
  navigate: (href: string, mode?: "push" | "replace") => void;
};

const PendingNavContext = createContext<PendingNavContextValue | null>(null);

function normalizeHref(href: string): string {
  try {
    const u = new URL(href, "http://local.invalid");
    const q = u.searchParams.toString();
    return q ? `${u.pathname}?${q}` : u.pathname;
  } catch {
    return href;
  }
}

function currentBrowserHref(): string {
  if (typeof window === "undefined") return "";
  return normalizeHref(
    `${window.location.pathname}${window.location.search}`,
  );
}

/**
 * Soft navigation for filter/URL updates — exposes isPending for content UX.
 */
export function PendingNavigationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const [isPending, startNav] = useTransition();
  const lastHrefRef = useRef<string | null>(null);

  useEffect(() => {
    void getFilterOptionsCached();
  }, []);

  const navigate = useCallback(
    (href: string, mode: "push" | "replace" = "push") => {
      const target = normalizeHref(href);
      if (target === currentBrowserHref()) return;
      if (lastHrefRef.current === target && isPending) return;
      lastHrefRef.current = target;
      startNav(() => {
        if (mode === "replace") router.replace(target);
        else router.push(target);
      });
    },
    [router, isPending],
  );

  // Keep navigate identity stable across isPending flips for effect deps
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const stableNavigate = useCallback(
    (href: string, mode?: "push" | "replace") => {
      navigateRef.current(href, mode);
    },
    [],
  );

  const value = useMemo(
    () => ({ isPending, navigate: stableNavigate }),
    [isPending, stableNavigate],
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
  const ctx = useContext(PendingNavContext);
  const navigateFn = ctx?.navigate;

  const navigate = useCallback(
    (href: string, mode: "push" | "replace" = "push") => {
      if (navigateFn) {
        navigateFn(href, mode);
        return;
      }
      const target = normalizeHref(href);
      if (target === currentBrowserHref()) return;
      startTransition(() => {
        if (mode === "replace") router.replace(target);
        else router.push(target);
      });
    },
    [navigateFn, router],
  );

  return { isPending: ctx?.isPending ?? false, navigate };
}
