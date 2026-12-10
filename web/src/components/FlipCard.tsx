"use client";

import { useId, useState, type ReactNode } from "react";

/**
 * CSS 3D flip card — front summary, back detail. Flip via corner control only
 * so the front face can keep its own click handlers (e.g. filter toggle).
 */
export function FlipCard({
  front,
  back,
  className = "",
  flippedClassName = "",
  frontLabel = "Xem bảng",
  backLabel = "Quay lại",
}: {
  front: ReactNode;
  back: ReactNode;
  className?: string;
  flippedClassName?: string;
  frontLabel?: string;
  backLabel?: string;
}) {
  const [flipped, setFlipped] = useState(false);
  const panelId = useId();

  return (
    <div
      className={`flip-card ${flipped ? "is-flipped" : ""} ${className} ${
        flipped ? flippedClassName : ""
      }`.trim()}
    >
      <div className="flip-card-inner">
        <div
          className="flip-card-face flip-card-front"
          id={`${panelId}-front`}
          aria-hidden={flipped}
        >
          <button
            type="button"
            className="flip-card-toggle"
            aria-expanded={flipped}
            aria-controls={`${panelId}-back`}
            title={frontLabel}
            onClick={(e) => {
              e.stopPropagation();
              setFlipped(true);
            }}
          >
            ↻
          </button>
          {front}
        </div>
        <div
          className="flip-card-face flip-card-back"
          id={`${panelId}-back`}
          aria-hidden={!flipped}
        >
          <button
            type="button"
            className="flip-card-toggle"
            aria-expanded={flipped}
            aria-controls={`${panelId}-front`}
            title={backLabel}
            onClick={(e) => {
              e.stopPropagation();
              setFlipped(false);
            }}
          >
            ←
          </button>
          {back}
        </div>
      </div>
    </div>
  );
}
