"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
  PITCH_SLIDES,
  type PitchBlock,
  type PitchSlide,
} from "@/lib/pitchSlides";
import { MonitorEntryButton } from "./MonitorEntryButton";

/**
 * Full-viewport opening pitch deck. Keyboard ←/→/Space, click zones, dots,
 * and horizontal swipe on touch devices.
 */
export function PitchDeck() {
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const total = PITCH_SLIDES.length;
  const slide = PITCH_SLIDES[index]!;

  const go = useCallback(
    (next: number) => {
      setIndex(Math.max(0, Math.min(total - 1, next)));
    },
    [total],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        go(index + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        go(index - 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        go(0);
      } else if (e.key === "End") {
        e.preventDefault();
        go(total - 1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index, total]);

  function onTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.changedTouches[0]?.clientX ?? null;
  }

  function onTouchEnd(e: React.TouchEvent) {
    const start = touchStartX.current;
    const end = e.changedTouches[0]?.clientX;
    touchStartX.current = null;
    if (start == null || end == null) return;
    const delta = end - start;
    if (Math.abs(delta) < 48) return;
    go(delta < 0 ? index + 1 : index - 1);
  }

  return (
    <div
      className="pitch"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <header className="pitch-top">
        <Link className="brand pitch-brand" href="/" title="Về trang chọn hệ thống">
          AVI REALTY
          <span>Thuyết trình mở đầu</span>
        </Link>
        <div className="pitch-top-actions">
          <Link className="btn o pitch-top-link" href="/">
            Về portal
          </Link>
          <MonitorEntryButton />
        </div>
      </header>

      <div className="pitch-stage">
        <button
          type="button"
          className="pitch-zone pitch-zone-prev"
          aria-label="Slide trước"
          disabled={index === 0}
          onClick={() => go(index - 1)}
        />
        <article
          className={`pitch-slide pitch-slide-${slide.kind}`}
          aria-live="polite"
        >
          <SlideBody slide={slide} />
        </article>
        <button
          type="button"
          className="pitch-zone pitch-zone-next"
          aria-label="Slide sau"
          disabled={index === total - 1}
          onClick={() => go(index + 1)}
        />
      </div>

      <footer className="pitch-nav">
        <button
          type="button"
          className="btn o pitch-nav-btn"
          disabled={index === 0}
          onClick={() => go(index - 1)}
        >
          ← Trước
        </button>
        <div className="pitch-dots" role="tablist" aria-label="Các slide">
          {PITCH_SLIDES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Slide ${i + 1}: ${s.title}`}
              className={`pitch-dot${i === index ? " on" : ""}`}
              onClick={() => go(i)}
            />
          ))}
        </div>
        <span className="pitch-count">
          {index + 1} / {total}
        </span>
        <button
          type="button"
          className="btn pitch-nav-btn"
          disabled={index === total - 1}
          onClick={() => go(index + 1)}
        >
          Sau →
        </button>
      </footer>
    </div>
  );
}

/** Renders one slide title + blocks. */
function SlideBody({ slide }: { slide: PitchSlide }) {
  if (slide.kind === "cover" || slide.kind === "thanks") {
    return (
      <div className="pitch-hero">
        <p className="pitch-eyebrow">Đề 05 · Social Media Monitoring</p>
        <h1>{slide.title}</h1>
        {slide.subtitle ? <p className="pitch-subtitle">{slide.subtitle}</p> : null}
      </div>
    );
  }

  return (
    <>
      <h1 className="pitch-title">{slide.title}</h1>
      <div className="pitch-body">
        {slide.blocks.map((block, i) => (
          <Block key={`${slide.id}-${i}`} block={block} />
        ))}
      </div>
    </>
  );
}

/** One content block inside a slide. */
function Block({ block }: { block: PitchBlock }) {
  switch (block.type) {
    case "lead":
      return <p className="pitch-lead">{block.text}</p>;
    case "quote":
      return <p className="pitch-quote">{block.text}</p>;
    case "metrics":
      return (
        <ul className="pitch-metrics">
          {block.items.map((item) => (
            <li key={item.label}>
              <span className="pitch-metric-label">{item.label}</span>
              <strong className="pitch-metric-value">{item.value}</strong>
              {item.note ? (
                <span className="pitch-metric-note">{item.note}</span>
              ) : null}
            </li>
          ))}
        </ul>
      );
    case "table":
      return (
        <div className="pitch-table-wrap">
          <table className="pitch-table">
            <thead>
              <tr>
                {block.headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "columns":
      return (
        <div className="pitch-columns">
          {block.items.map((item) => (
            <section key={item.title} className="pitch-column">
              <h2>{item.title}</h2>
              <p>{item.body}</p>
            </section>
          ))}
        </div>
      );
    case "audiencePains":
      return (
        <div className="pitch-audiences">
          {block.groups.map((group) => (
            <section key={group.audience} className="pitch-audience">
              <h2>{group.audience}</h2>
              <p className="pitch-audience-meta">
                <strong>Muốn làm:</strong> {group.want}
              </p>
              <p className="pitch-audience-meta">
                <strong>Nỗi đau hiện tại:</strong> {group.currentPain}
              </p>
              <div className="pitch-table-wrap">
                <table className="pitch-table">
                  <thead>
                    <tr>
                      <th>Nhóm</th>
                      <th>Vấn đề</th>
                      <th>Hậu quả nếu sai</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.pains.map((pain) => (
                      <tr key={pain.group}>
                        <td>{pain.group}</td>
                        <td>{pain.issue}</td>
                        <td>{pain.consequence}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      );
    case "flow":
      return (
        <ol className="pitch-flow">
          {block.steps.map((step, i) => (
            <li key={step.title}>
              {i > 0 ? <span className="pitch-flow-arrow" aria-hidden>→</span> : null}
              <div className="pitch-flow-card">
                <h2>{step.title}</h2>
                <p>{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      );
    case "solution":
      return (
        <div className="pitch-solution">
          <p className="pitch-eyebrow">{block.eyebrow}</p>
          <h2>{block.title}</h2>
          {block.body ? <p className="pitch-lead">{block.body}</p> : null}
          {block.pros ? (
            <p className="pitch-pro">
              <strong>Ưu:</strong> {block.pros}
            </p>
          ) : null}
          {block.cons ? (
            <p className="pitch-con">
              <strong>Đánh đổi:</strong> {block.cons}
            </p>
          ) : null}
        </div>
      );
    case "approaches":
      return (
        <div className="pitch-approaches" role="list">
          {block.items.map((item) => (
            <Fragment key={item.eyebrow}>
              <div className="pitch-approach-cell pitch-approach-head" role="listitem">
                <p className="pitch-eyebrow">{item.eyebrow}</p>
                {item.badge ? (
                  <span className="pitch-approach-badge">{item.badge}</span>
                ) : (
                  <span className="pitch-approach-badge-slot" aria-hidden />
                )}
              </div>
              <h2 className="pitch-approach-cell pitch-approach-title">
                {item.title}
              </h2>
              <p className="pitch-approach-cell pitch-approach-flow">
                <strong>Luồng:</strong> {item.flow}
              </p>
              <p className="pitch-approach-cell pitch-pro">
                <strong>Ưu:</strong> {item.pros}
              </p>
              <p className="pitch-approach-cell pitch-con">
                <strong>Đánh đổi:</strong> {item.cons}
              </p>
            </Fragment>
          ))}
        </div>
      );
    default:
      return null;
  }
}
