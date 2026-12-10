"use client";

import { SoftLink } from "./SoftLink";

type Tab = { id: string; label: string; count?: number };

/**
 * Catalog tab chips — patch avi_scope.tab via SoftLink absorb, path stays /catalog.
 */
export function CatalogTabs({
  tabs,
  active,
}: {
  tabs: Tab[];
  active: string;
}) {
  return (
    <div className="chips" style={{ marginBottom: 16 }}>
      {tabs.map((t) => {
        const on = active === t.id;
        return (
          <SoftLink
            key={t.id}
            href={`/catalog?tab=${encodeURIComponent(t.id)}`}
            className={`chip ${on ? "on" : ""}`}
          >
            {t.label}
            {typeof t.count === "number" ? ` (${t.count})` : ""}
          </SoftLink>
        );
      })}
    </div>
  );
}
