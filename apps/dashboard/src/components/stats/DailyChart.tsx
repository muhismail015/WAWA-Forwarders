"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { niceTicks, shortDate, type StatsDay } from "@/lib/channelStats";

// Grafik harian satu deret (design.md §13 / P23), SVG sendiri tanpa dependency.
// Spesifikasi tanda mengikuti skill dataviz: garis 2px, titik ujung r4 dengan cincin 2px warna
// permukaan, batang maks 24px dengan ujung membulat 4px dan pangkal rata, grid hairline 1px.
// Hover dan panah kiri/kanan memilih hari; nilai juga tersedia di tabel (ChannelStatsCard).

const HEIGHT = 176;
const PAD = { top: 12, right: 40, bottom: 26, left: 36 };
const DAY_MS = 24 * 60 * 60 * 1000;

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;
const formatNumber = (n: number) => n.toLocaleString("id-ID");

// Batang dengan ujung atas membulat dan pangkal rata di garis dasar
function barPath(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function DailyChart({
  days,
  kind,
  value,
  label,
  unit,
}: {
  days: StatsDay[];
  kind: "line" | "bar";
  value: (d: StatsDay) => number | null;
  label: string;
  unit: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const hintId = useId();

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const first = days.length ? dayNumber(days[0]!.date) : 0;
  const span = days.length ? dayNumber(days[days.length - 1]!.date) - first + 1 : 1;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const band = plotW / span;
  const xOf = (d: StatsDay) => PAD.left + band * (dayNumber(d.date) - first + 0.5);

  const values = days.map(value);
  const ticks = niceTicks(Math.max(0, ...values.map((v) => v ?? 0)));
  const top = ticks[ticks.length - 1]!;
  const yOf = (v: number) => PAD.top + plotH * (1 - v / top);

  // Garis putus di hari tanpa data
  const segments: string[] = [];
  let current = "";
  days.forEach((d, i) => {
    const v = values[i];
    if (v === null || v === undefined) {
      if (current) segments.push(current);
      current = "";
      return;
    }
    current += `${current ? "L" : "M"}${xOf(d).toFixed(1)},${yOf(v).toFixed(1)}`;
  });
  if (current) segments.push(current);

  const lastIndex = values.findLastIndex((v) => v !== null);
  const barW = Math.min(24, band * 0.6);

  const indexAt = (clientX: number) => {
    const rect = wrapRef.current!.getBoundingClientRect();
    const x = clientX - rect.left;
    let best = 0;
    days.forEach((d, i) => {
      if (Math.abs(xOf(d) - x) < Math.abs(xOf(days[best]!) - x)) best = i;
    });
    return best;
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (days.length) setActive(indexAt(e.clientX));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!days.length) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const step = e.key === "ArrowRight" ? 1 : -1;
      setActive((prev) => Math.min(days.length - 1, Math.max(0, (prev ?? lastIndex) + (prev === null ? 0 : step))));
    } else if (e.key === "Escape") {
      setActive(null);
    }
  };

  const activeDay = active !== null ? days[active] : undefined;
  const activeValue = active !== null ? values[active] : undefined;
  const readout = activeDay
    ? `${shortDate(activeDay.date)}: ${activeValue === null || activeValue === undefined ? "belum ada data" : `${formatNumber(activeValue)} ${unit}`}`
    : "";
  const tooltipLeft = activeDay ? Math.min(Math.max(xOf(activeDay), 56), Math.max(56, width - 56)) : 0;

  const xLabels =
    days.length > 2 ? [days[0]!, days[Math.floor(days.length / 2)]!, days[days.length - 1]!] : days;

  return (
    <div
      ref={wrapRef}
      role="group"
      aria-label={label}
      aria-describedby={hintId}
      tabIndex={0}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setActive(null)}
      onKeyDown={onKeyDown}
      onBlur={() => setActive(null)}
      className="relative rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      style={{ height: HEIGHT }}
    >
      <span id={hintId} className="sr-only">
        Arahkan kursor atau tekan panah kiri dan kanan untuk melihat nilai per hari. Nilai lengkap ada di tabel.
      </span>
      <span className="sr-only" aria-live="polite">
        {readout}
      </span>

      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true" className="block overflow-visible">
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={yOf(t)}
                y2={yOf(t)}
                className="stroke-line"
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
              <text
                x={PAD.left - 8}
                y={yOf(t)}
                dy="0.32em"
                textAnchor="end"
                className="fill-muted text-[11px] tabular-nums"
              >
                {formatNumber(t)}
              </text>
            </g>
          ))}

          {xLabels.map((d, i) => (
            <text
              key={d.date}
              x={xOf(d)}
              y={HEIGHT - 6}
              textAnchor={xLabels.length > 1 && i === 0 ? "start" : i === xLabels.length - 1 && xLabels.length > 1 ? "end" : "middle"}
              className="fill-muted text-[11px]"
            >
              {shortDate(d.date)}
            </text>
          ))}

          {kind === "line" && activeDay && (
            <line
              x1={xOf(activeDay)}
              x2={xOf(activeDay)}
              y1={PAD.top}
              y2={PAD.top + plotH}
              className="stroke-line-strong"
              strokeWidth={1}
            />
          )}

          {kind === "bar" &&
            days.map((d, i) => {
              const v = values[i];
              if (v === null || v === undefined || v <= 0) return null;
              const h = plotH - (yOf(v) - PAD.top);
              return (
                <path
                  key={d.date}
                  d={barPath(xOf(d) - barW / 2, yOf(v), barW, h)}
                  className="fill-chart-series"
                  opacity={active === null || active === i ? 1 : 0.55}
                />
              );
            })}

          {kind === "line" &&
            segments.map((p, i) => (
              <path
                key={i}
                d={p}
                fill="none"
                className="stroke-chart-series"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}

          {kind === "line" && lastIndex >= 0 && (
            <g>
              <circle
                cx={xOf(days[lastIndex]!)}
                cy={yOf(values[lastIndex]!)}
                r={4}
                className="fill-chart-series stroke-surface"
                strokeWidth={2}
              />
              <text
                x={xOf(days[lastIndex]!) + 8}
                y={yOf(values[lastIndex]!)}
                dy="0.32em"
                className="fill-fg-soft text-xs font-semibold"
              >
                {formatNumber(values[lastIndex]!)}
              </text>
            </g>
          )}

          {kind === "line" && activeDay && activeValue !== null && activeValue !== undefined && (
            <circle
              cx={xOf(activeDay)}
              cy={yOf(activeValue)}
              r={4}
              className="fill-chart-series stroke-surface"
              strokeWidth={2}
            />
          )}
        </svg>
      )}

      {activeDay && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs shadow-sm"
          style={{ left: tooltipLeft }}
        >
          <p className="font-semibold text-fg tabular-nums">
            {activeValue === null || activeValue === undefined ? "Belum ada data" : `${formatNumber(activeValue)} ${unit}`}
          </p>
          <p className="text-muted">{shortDate(activeDay.date)}</p>
        </div>
      )}
    </div>
  );
}
