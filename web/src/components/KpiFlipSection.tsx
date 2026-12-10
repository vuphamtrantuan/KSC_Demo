"use client";

import { useState } from "react";

/**
 * Flip section: both faces stay mounted (preloaded) and share one grid cell
 * so height follows the taller face; CSS 3D rotateY for a smooth swap.
 */
export function KpiFlipSection({
  title,
  hint,
  front,
  back,
  frontLabel = "Xem thẻ",
  backLabel = "Xem bảng",
}: {
  title: string;
  hint?: string;
  front: React.ReactNode;
  back: React.ReactNode;
  frontLabel?: string;
  backLabel?: string;
}) {
  const [flipped, setFlipped] = useState(false);

  return (
    <section
      className={`card kpi-flip ${flipped ? "is-flipped" : ""}`}
      data-flipped={flipped ? "1" : "0"}
    >
      <div className="hd kpi-flip-hd">
        <div className="kpi-flip-titles">
          <h2>{title}</h2>
          {hint ? <small>{hint}</small> : null}
        </div>
        <button
          type="button"
          className="kpi-flip-toggle"
          aria-pressed={flipped}
          onClick={() => setFlipped((v) => !v)}
        >
          {flipped ? frontLabel : backLabel}
        </button>
      </div>

      <div className="kpi-flip-scene">
        <div className="kpi-flip-stack">
          <div
            className="kpi-flip-face kpi-flip-front"
            aria-hidden={flipped}
          >
            {front}
          </div>
          <div
            className="kpi-flip-face kpi-flip-back"
            aria-hidden={!flipped}
          >
            {back}
          </div>
        </div>
      </div>
    </section>
  );
}
