"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { shortDate, type StatsDay } from "@/lib/channelStats";

// Grafik statistik saluran (design.md §14 / P24 A). Satu seri per grafik, jadi satu warna:
// --chart-series (lolos validator palet di tema terang dan gelap, §13). Teks memakai token teks,
// bukan warna seri. Animasi dimatikan: data harian tidak butuh gerak.

const SERIES = "var(--chart-series)";
const TICK = { fill: "var(--muted)", fontSize: 11 };
const formatNumber = (n: number) => n.toLocaleString("id-ID");

// Fokus keyboard (accessibilityLayer Recharts) diberi garis fokus yang terlihat
const FRAME =
  "w-full [&_.recharts-surface]:outline-none [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-offset-2 [&_.recharts-surface:focus-visible]:outline-accent";

type TooltipPayload = { value?: unknown; payload?: { title?: string } };

function TooltipBox({
  active,
  payload,
  unit,
}: {
  active?: boolean;
  payload?: TooltipPayload[];
  unit: string;
}) {
  const item = payload?.[0];
  if (!active || !item || typeof item.value !== "number") return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-fg tabular-nums">
        {formatNumber(item.value)} {unit}
      </p>
      {item.payload?.title && <p className="mt-0.5 text-muted">{item.payload.title}</p>}
    </div>
  );
}

const dailyData = (days: StatsDay[], value: (d: StatsDay) => number | null) =>
  days.map((d) => ({ title: shortDate(d.date), value: value(d) }));

type DailyProps = {
  days: StatsDay[];
  value: (d: StatsDay) => number | null;
  title: string;
  unit: string;
};

export function DailyAreaChart({ days, value, title, unit }: DailyProps) {
  return (
    <div className={FRAME}>
      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={dailyData(days, value)} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} title={title}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="title" tick={TICK} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tick={TICK} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
          <Tooltip content={<TooltipBox unit={unit} />} cursor={{ stroke: "var(--line-strong)" }} />
          {/* Garis lurus antar titik: satu angka per hari, lengkungan akan mengarang nilai di antaranya */}
          <Area
            type="linear"
            dataKey="value"
            stroke={SERIES}
            strokeWidth={2}
            fill={SERIES}
            fillOpacity={0.12}
            dot={false}
            activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2, fill: SERIES }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DailyBarChart({ days, value, title, unit }: DailyProps) {
  return (
    <div className={FRAME}>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={dailyData(days, value)} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} title={title}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="title" tick={TICK} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tick={TICK} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
          <Tooltip content={<TooltipBox unit={unit} />} cursor={{ fill: "var(--surface-muted)" }} />
          <Bar dataKey="value" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// Batang mendatar untuk kategori (jenis postingan, emoji). Nilai ditulis di ujung batang,
// jadi angka terbaca tanpa hover.
export function CategoryBarChart({
  data,
  title,
  unit,
}: {
  data: { title: string; value: number }[];
  title: string;
  unit: string;
}) {
  const height = data.length * 36 + 16;
  return (
    <div className={FRAME}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }} title={title}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis
            type="category"
            dataKey="title"
            tick={{ fill: "var(--fg-soft)", fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={96}
          />
          <Tooltip content={<TooltipBox unit={unit} />} cursor={{ fill: "var(--surface-muted)" }} />
          <Bar dataKey="value" fill={SERIES} radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false}>
            <LabelList
              dataKey="value"
              position="right"
              formatter={(v: unknown) => (typeof v === "number" ? formatNumber(v) : "")}
              style={{ fill: "var(--fg)", fontSize: 12, fontWeight: 600 }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
