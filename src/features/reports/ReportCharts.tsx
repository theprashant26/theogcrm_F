import { ArrowDownRight, ArrowUpRight, Info, Minus } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import type { ReportTrendPoint } from "../../api/types";
import { cx } from "../../design-system/cx";
import { axisTicks, bucketLabel, change, formatCount, share } from "../../lib/reports";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** A headline number: label, value, change against the previous period, and a note. */
export function StatTile({
  label,
  value,
  previous,
  upIsGood = true,
  note,
  help,
  onOpen,
}: {
  label: string;
  value: number | string;
  previous?: number;
  upIsGood?: boolean;
  note?: ReactNode;
  help?: string;
  onOpen?: () => void;
}) {
  const delta = typeof value === "number" && previous !== undefined ? change(value, previous) : null;
  const good = delta && delta.direction !== "flat" && (delta.direction === "up") === upIsGood;
  const Arrow = !delta || delta.direction === "flat" ? Minus : delta.direction === "up" ? ArrowUpRight : ArrowDownRight;
  const body = (
    <>
      <span className="flex items-center gap-1.5 text-[13px] text-muted">
        {label}
        {help && (
          <span title={help} className="text-muted/70">
            <Info className="size-3.5" aria-label={help} />
          </span>
        )}
      </span>
      <span className="mt-1 block text-[28px] leading-tight font-semibold text-ink">{typeof value === "number" ? formatCount(value) : value}</span>
      {delta && (
        <span className={cx("mt-1 inline-flex items-center gap-0.5 text-[13px] font-medium", delta.direction === "flat" ? "text-muted" : good ? "text-success" : "text-danger")}>
          <Arrow className="size-3.5" aria-hidden="true" />
          {delta.label}
          <span className="hidden font-normal text-muted sm:inline">&nbsp;vs before</span>
        </span>
      )}
      {note && <span className="mt-1 block text-[13px] text-muted">{note}</span>}
    </>
  );
  const style = "rounded-xl border border-line bg-surface px-4 py-3.5 text-left";
  return onOpen ? (
    <button type="button" onClick={onOpen} className={cx(style, "transition-colors hover:border-primary/40")}>
      {body}
    </button>
  ) : (
    <div className={style}>{body}</div>
  );
}

export type FunnelStep = { key: string; label: string; value: number; onOpen?: () => void };

/** Ordered steps as one-hue horizontal bars, each labelled with its count and share of the first. */
export function Funnel({ steps }: { steps: FunnelStep[] }) {
  const top = Math.max(1, steps[0]?.value ?? 0);
  return (
    <ol className="grid gap-3">
      {steps.map((step, i) => {
        const previous = i > 0 ? steps[i - 1].value : null;
        return (
          <li key={step.key}>
            <button type="button" onClick={step.onOpen} className="group w-full text-left" aria-label={`${step.label}: ${step.value}`}>
              <span className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-ink group-hover:text-primary">{step.label}</span>
                <span className="text-muted tabular-nums">
                  <span className="font-semibold text-ink">{formatCount(step.value)}</span>
                  {i > 0 && ` · ${share(step.value, top)}`}
                </span>
              </span>
              <span className="mt-1 block h-2.5 rounded-full bg-chart-grid">
                <span className="block h-full rounded-full bg-chart-strong" style={{ width: `${Math.max(step.value ? 1.5 : 0, (step.value / top) * 100)}%` }} />
              </span>
              {previous !== null && previous > 0 && (
                <span className="mt-0.5 block text-[12px] text-muted">{share(step.value, previous)} of the step before</span>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export type RankedRow = { key: string; label: string; value: number; onOpen?: () => void };

/** Ranked horizontal bars, largest first, one hue. */
export function RankedBars({ rows, empty }: { rows: RankedRow[]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  const top = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="grid gap-2.5">
      {rows.map((row) => (
        <li key={row.key}>
          <button type="button" onClick={row.onOpen} className="group grid w-full grid-cols-[minmax(0,10rem)_minmax(0,1fr)_2.5rem] items-center gap-3 text-left text-sm">
            <span className="truncate text-ink group-hover:text-primary">{row.label}</span>
            <span className="h-2.5 rounded-full bg-chart-grid">
              <span className="block h-full rounded-full bg-chart-strong" style={{ width: `${(row.value / top) * 100}%` }} />
            </span>
            <span className="text-right font-medium text-ink tabular-nums">{formatCount(row.value)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const PLOT_HEIGHT = 200;
const AXIS = { left: 40, right: 8, top: 10, bottom: 26 };

function topRounded(x: number, y: number, w: number, h: number, r: number) {
  if (h <= 0) return "";
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/** New leads per day, week or month, split into qualified and not (yet): one axis, two steps of one hue. */
export function TrendChart({ points, bucket }: { points: ReportTrendPoint[]; bucket: "day" | "week" | "month" }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const ticks = axisTicks(Math.max(0, ...points.map((p) => p.leads)));
  const top = ticks[ticks.length - 1];
  const plotW = Math.max(0, width - AXIS.left - AXIS.right);
  const band = points.length ? plotW / points.length : 0;
  const barW = Math.max(2, Math.min(24, band * 0.62));
  const y = (v: number) => AXIS.top + PLOT_HEIGHT - (v / top) * PLOT_HEIGHT;
  const every = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(plotW / 64))));
  const hovered = hover !== null ? points[hover] : null;
  const total = points.reduce((sum, p) => sum + p.leads, 0);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-[13px] text-muted" aria-hidden={asTable}>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-chart-strong" /> Qualified
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-chart-soft" /> Not qualified yet
          </span>
        </div>
        <button type="button" className="text-[13px] font-medium text-primary hover:underline" onClick={() => setAsTable((t) => !t)}>
          {asTable ? "Show chart" : "Show as table"}
        </button>
      </div>
      {asTable ? (
        <div className="max-h-80 overflow-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-[13px] text-muted">
              <tr>
                <th className="px-3 py-2 text-left font-medium">{bucket === "day" ? "Day" : bucket === "week" ? "Week" : "Month"}</th>
                <th className="px-3 py-2 text-right font-medium">New leads</th>
                <th className="px-3 py-2 text-right font-medium">Qualified</th>
                <th className="px-3 py-2 text-right font-medium">Won</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {points.map((p) => (
                <tr key={p.start} className="border-t border-line">
                  <td className="px-3 py-1.5 text-ink">{bucketLabel(p.start, bucket)}</td>
                  <td className="px-3 py-1.5 text-right text-ink">{formatCount(p.leads)}</td>
                  <td className="px-3 py-1.5 text-right text-ink">{formatCount(p.qualified)}</td>
                  <td className="px-3 py-1.5 text-right text-ink">{formatCount(p.won)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className="relative" onPointerLeave={() => setHover(null)}>
          {width > 0 && (
            <svg width={width} height={AXIS.top + PLOT_HEIGHT + AXIS.bottom} role="img" aria-label={`${formatCount(total)} new leads across ${points.length} ${bucket}s`}>
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={AXIS.left} x2={width - AXIS.right} y1={y(t)} y2={y(t)} className={t === 0 ? "stroke-chart-axis" : "stroke-chart-grid"} strokeWidth={1} shapeRendering="crispEdges" />
                  <text x={AXIS.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted text-[11px] tabular-nums">
                    {t >= 10000 ? `${t / 1000}K` : formatCount(t)}
                  </text>
                </g>
              ))}
              {points.map((p, i) => {
                const cx = AXIS.left + band * i + band / 2;
                const x = cx - barW / 2;
                const qualifiedTop = y(p.qualified);
                const restHeight = y(p.qualified) - y(p.leads) - (p.qualified > 0 ? 2 : 0);
                const dim = hover !== null && hover !== i;
                return (
                  <g key={p.start} opacity={dim ? 0.55 : 1}>
                    {p.qualified > 0 && (
                      <path d={p.leads > p.qualified ? `M${x},${y(0)}V${qualifiedTop}H${x + barW}V${y(0)}Z` : topRounded(x, qualifiedTop, barW, y(0) - qualifiedTop, 4)} className="fill-chart-strong" />
                    )}
                    {p.leads > p.qualified && restHeight > 0 && <path d={topRounded(x, y(p.leads), barW, restHeight, 4)} className="fill-chart-soft" />}
                    {i % every === 0 && (
                      <text x={cx} y={AXIS.top + PLOT_HEIGHT + 17} textAnchor="middle" className="fill-muted text-[11px]">
                        {bucketLabel(p.start, bucket).replace("Week of ", "")}
                      </text>
                    )}
                    <rect x={AXIS.left + band * i} y={AXIS.top} width={band} height={PLOT_HEIGHT} fill="transparent" onPointerEnter={() => setHover(i)} />
                  </g>
                );
              })}
            </svg>
          )}
          {hovered && hover !== null && (
            <div
              className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-lg border border-line bg-surface px-3 py-2 text-[13px] shadow-lg"
              style={{ left: Math.min(Math.max(0, AXIS.left + band * hover + band / 2 - 72), Math.max(0, width - 150)) }}
            >
              <p className="mb-1 text-muted">{bucketLabel(hovered.start, bucket)}</p>
              <p className="flex items-center justify-between gap-4">
                <span className="font-semibold text-ink tabular-nums">{formatCount(hovered.leads)}</span>
                <span className="text-muted">new leads</span>
              </p>
              <p className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink tabular-nums">
                  <span className="h-0.5 w-3 rounded bg-chart-strong" />
                  {formatCount(hovered.qualified)}
                </span>
                <span className="text-muted">qualified</span>
              </p>
              {hovered.won > 0 && (
                <p className="flex items-center justify-between gap-4">
                  <span className="font-semibold text-ink tabular-nums">{formatCount(hovered.won)}</span>
                  <span className="text-muted">won</span>
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
