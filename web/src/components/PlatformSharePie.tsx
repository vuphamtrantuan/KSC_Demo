"use client";

import { useMemo } from "react";
import {
  ArcElement,
  Chart as ChartJS,
  Legend,
  Tooltip,
  type ChartData,
  type ChartOptions,
  type Plugin,
} from "chart.js";
import { Doughnut } from "react-chartjs-2";
import { pct } from "@/lib/aggregate";
import type { PlatformContribution } from "@/lib/aggregate";
import { ALL_PLATFORMS } from "@/lib/filters";
import { PlatformIcon, platformLabel } from "./PlatformIcon";

ChartJS.register(ArcElement, Tooltip, Legend);

/** High-contrast brand colors for contribution pie. */
const PLATFORM_COLORS: Record<string, string> = {
  YouTube: "#E53935",
  Facebook: "#1877F2",
  TikTok: "#6B7280",
  Zalo: "#2E7D32",
};

type Slice = {
  id: string;
  label: string;
  share: number | null;
  verified: number;
  color: string;
};

type PieCenterMeta = {
  totalVerified: number;
};

/**
 * Center label reads total from chart options (not a closed-over value) so
 * soft-nav filter refreshes cannot leave a stale canvas total.
 */
const centerTextPlugin: Plugin<"doughnut"> = {
  id: "kpiPieCenter",
  afterDraw(chart) {
    const { ctx, chartArea, options } = chart;
    if (!chartArea) return;
    const meta = (
      options.plugins as { kpiPieMeta?: PieCenterMeta } | undefined
    )?.kpiPieMeta;
    const totalVerified = meta?.totalVerified ?? 0;
    const cx = (chartArea.left + chartArea.right) / 2;
    const cy = (chartArea.top + chartArea.bottom) / 2;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#12292e";
    ctx.font = "700 17px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText(
      totalVerified > 0 ? totalVerified.toLocaleString("vi-VN") : "—",
      cx,
      cy - 8,
    );
    ctx.fillStyle = "#4a6166";
    ctx.font = "600 10px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText("ĐÃ XM", cx, cy + 10);
    ctx.restore();
  },
};

/**
 * Chart.js doughnut for platform contribution share (display-only).
 * Remounts when verified totals change so soft-nav filter updates never leave
 * a stale canvas (percent shares can look identical across scopes).
 */
export function PlatformSharePie({
  platformStats,
}: {
  platformStats: Record<string, PlatformContribution>;
}) {
  const slices: Slice[] = useMemo(
    () =>
      ALL_PLATFORMS.map((p) => {
        const stat = platformStats[p];
        return {
          id: p,
          label: platformLabel(p),
          share: stat?.shareRate ?? null,
          verified: stat?.verified ?? 0,
          color: PLATFORM_COLORS[p] ?? "#12414D",
        };
      }),
    [platformStats],
  );

  const totalVerified = useMemo(
    () => slices.reduce((a, s) => a + s.verified, 0),
    [slices],
  );

  /** Fingerprint absolute counts — forces Doughnut remount after filter soft-nav. */
  const chartKey = useMemo(
    () => slices.map((s) => `${s.id}:${s.verified}`).join("|"),
    [slices],
  );

  const data: ChartData<"doughnut"> = useMemo(
    () => ({
      labels: slices.map((s) => s.label),
      datasets: [
        {
          data: slices.map((s) => (totalVerified > 0 ? s.verified : 1)),
          backgroundColor: slices.map((s) =>
            totalVerified === 0 ? "#e8eeef" : s.color,
          ),
          borderColor: "#ffffff",
          borderWidth: 3,
          hoverOffset: 4,
          hoverBorderWidth: 3,
        },
      ],
    }),
    [slices, totalVerified],
  );

  const options: ChartOptions<"doughnut"> = useMemo(() => {
    const opts: ChartOptions<"doughnut"> = {
      responsive: true,
      maintainAspectRatio: true,
      cutout: "62%",
      animation: {
        animateRotate: true,
        duration: 650,
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: totalVerified > 0,
          backgroundColor: "#12414D",
          titleFont: { size: 12, weight: 600 },
          bodyFont: { size: 12 },
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label(ctx) {
              const slice = slices[ctx.dataIndex];
              if (!slice) return "";
              return ` ${pct(slice.share)} · ${slice.verified.toLocaleString("vi-VN")} đã XM`;
            },
          },
        },
      },
    };
    // Custom meta for centerTextPlugin (not in Chart.js typings).
    (
      opts.plugins as ChartOptions<"doughnut">["plugins"] & {
        kpiPieMeta?: PieCenterMeta;
      }
    ).kpiPieMeta = { totalVerified };
    return opts;
  }, [slices, totalVerified]);

  const plugins = useMemo(() => [centerTextPlugin], []);

  return (
    <div className="kpi-pie-wrap">
      <div className="kpi-pie-chart">
        <Doughnut
          key={chartKey}
          data={data}
          options={options}
          plugins={plugins}
        />
      </div>
      <ul className="kpi-pie-legend">
        {slices.map((s) => (
          <li key={s.id}>
            <div
              className="kpi-pie-leg on"
              title={`${s.label} — ${pct(s.share)} · ${s.verified.toLocaleString("vi-VN")} đã XM`}
            >
              <i
                className="kpi-pie-swatch"
                style={{ background: s.color }}
                aria-hidden
              />
              <PlatformIcon platform={s.id} size={14} />
              <span className="kpi-pie-name">{s.label}</span>
              <span className="kpi-pie-pct" style={{ color: s.color }}>
                {pct(s.share)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
