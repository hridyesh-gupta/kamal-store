"use client";

import { useState, useId, useMemo } from "react";
import type { ChartSeries } from "@/lib/dashboard-types";
import { dashCurrency, formatDashMoney } from "@/lib/dashboard-currencies";

type Gran = "day" | "month" | "year";

function keyFor(t: number, g: Gran): string {
  const d = new Date(t);
  if (g === "year") return `${d.getFullYear()}`;
  if (g === "month") return `${d.getFullYear()}-${d.getMonth()}`;
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
function labelFor(t: number, g: Gran): string {
  const d = new Date(t);
  if (g === "year") return `${d.getFullYear()}`;
  if (g === "month")
    return d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// "Sales over time" panel. A currency dropdown switches which series plots (the
// real dashboard has INR + USD); a Daily/Monthly/Yearly dropdown re-buckets the
// same data on the client and redraws the graph.
export function SalesChart({ series }: { series: ChartSeries[] }) {
  const gradId = useId().replace(/:/g, "");
  const [idx, setIdx] = useState(0);
  const [gran, setGran] = useState<Gran>("day");
  const active = series[idx] ?? series[0];
  const currency = active?.currency ?? "USD";

  // Re-bucket the active series by granularity (points are chronological, so a
  // Map preserves order).
  const pts = useMemo(() => {
    const map = new Map<string, { t: number; value: number }>();
    for (const p of active?.points ?? []) {
      const k = keyFor(p.t, gran);
      const e = map.get(k);
      if (e) e.value += p.value;
      else map.set(k, { t: p.t, value: p.value });
    }
    return [...map.values()];
  }, [active, gran]);

  const W = 720;
  const H = 260;
  const padX = 44;
  const padTop = 16;
  const padBot = 28;
  const n = pts.length;
  const max = Math.max(1, ...pts.map((p) => p.value));

  const x = (i: number) => padX + (i * (W - padX - 12)) / Math.max(1, n - 1);
  const y = (v: number) => padTop + (1 - v / max) * (H - padTop - padBot);
  const baseline = H - padBot;

  const line = pts.map((p, i) => `${x(i)},${y(p.value)}`).join(" ");
  const area =
    n > 0
      ? `M ${x(0)},${baseline} L ${pts
          .map((p, i) => `${x(i)},${y(p.value)}`)
          .join(" L ")} L ${x(n - 1)},${baseline} Z`
      : "";

  const labelEvery = Math.max(1, Math.ceil(n / 5));
  const gridVals = [0, max / 2, max];

  const selectCls =
    "cursor-pointer rounded-lg border border-[var(--admin-border)] bg-[var(--admin-elev)] px-2.5 py-1.5 text-sm font-medium text-[var(--admin-text)] outline-none";

  return (
    <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-bold text-[var(--admin-text)]">
          Sales over time
        </h2>
        <div className="flex items-center gap-2">
          {series.length > 1 && (
            <select
              value={idx}
              onChange={(e) => setIdx(Number(e.target.value))}
              className={selectCls}
              aria-label="Currency"
            >
              {series.map((s, i) => (
                <option key={s.currency} value={i}>
                  {dashCurrency(s.currency).symbol} {s.currency}
                </option>
              ))}
            </select>
          )}
          <select
            value={gran}
            onChange={(e) => setGran(e.target.value as Gran)}
            className={selectCls}
            aria-label="Granularity"
          >
            <option value="day">Daily</option>
            <option value="month">Monthly</option>
            <option value="year">Yearly</option>
          </select>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-[260px] w-full min-w-[520px]"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#ff90e8" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#ff90e8" stopOpacity="0" />
            </linearGradient>
          </defs>

          {gridVals.map((v, i) => (
            <g key={i}>
              <line
                x1={padX}
                x2={W - 12}
                y1={y(v)}
                y2={y(v)}
                stroke="var(--admin-border)"
                strokeWidth="1"
              />
              <text
                x={padX - 8}
                y={y(v) + 4}
                textAnchor="end"
                className="fill-[var(--admin-muted)]"
                style={{ fontSize: 11 }}
              >
                {formatDashMoney(Math.round(v), currency)}
              </text>
            </g>
          ))}

          {area && <path d={area} fill={`url(#${gradId})`} />}
          {n > 1 && (
            <polyline
              points={line}
              fill="none"
              stroke="#ff4dd8"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {n === 1 && (
            <circle cx={x(0)} cy={y(pts[0].value)} r="4" fill="#ff4dd8" />
          )}

          {pts.map((p, i) => {
            const last = i === n - 1;
            // The last label is right-aligned so it doesn't run off the edge;
            // drop a regular label that would collide with it.
            const show =
              last ||
              (i % labelEvery === 0 && (n < 2 || x(n - 1) - x(i) >= 60));
            return show ? (
              <text
                key={i}
                x={x(i)}
                y={H - 8}
                textAnchor={last && n > 1 ? "end" : "middle"}
                className="fill-[var(--admin-muted)]"
                style={{ fontSize: 11 }}
              >
                {labelFor(p.t, gran)}
              </text>
            ) : null;
          })}
        </svg>
      </div>
    </div>
  );
}
