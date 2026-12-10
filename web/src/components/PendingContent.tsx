"use client";

import type { ReactNode } from "react";
import { ContentSkeleton } from "./ContentSkeleton";
import { useSoftNavigate } from "./PendingNavigation";

/**
 * Keeps previous content mounted while soft-nav is pending; skeleton overlays
 * so the screen never goes blank / unclickable forever.
 */
export function PendingContent({ children }: { children: ReactNode }) {
  const { isPending } = useSoftNavigate();

  return (
    <div
      className={`shell-content ${isPending ? "is-pending" : ""}`}
      aria-busy={isPending}
    >
      <div className={isPending ? "shell-content-dim" : undefined}>{children}</div>
      {isPending ? (
        <div className="shell-content-skel" aria-hidden>
          <ContentSkeleton />
        </div>
      ) : null}
    </div>
  );
}
