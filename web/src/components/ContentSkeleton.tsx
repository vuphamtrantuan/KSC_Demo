/**
 * KPI content placeholder while filter-driven navigation is in flight.
 */
export function ContentSkeleton() {
  return (
    <div className="content-skel" aria-busy="true" aria-live="polite">
      <div className="kpis">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="card kpi-card content-skel-card">
            <div className="content-skel-line w-40" />
            <div className="content-skel-line w-24 lg" />
            <div className="content-skel-line w-70" />
            <div className="content-skel-bar" />
          </div>
        ))}
      </div>
      <div className="card content-skel-card">
        <div className="content-skel-line w-50" />
        <div className="content-skel-line w-80" />
        <div className="content-skel-table">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="content-skel-row">
              <div className="content-skel-line w-30" />
              <div className="content-skel-line w-16" />
              <div className="content-skel-line w-16" />
              <div className="content-skel-line w-16" />
              <div className="content-skel-line w-16" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
