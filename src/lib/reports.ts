import type { ReportPeriod, Source } from "../api/types";

export const PERIODS = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["this_week", "This week"],
  ["last_7_days", "Last 7 days"],
  ["this_month", "This month"],
  ["last_month", "Last month"],
  ["last_30_days", "Last 30 days"],
  ["this_quarter", "This quarter"],
  ["this_year", "This year"],
  ["custom", "Custom dates"],
] as const;
export type PeriodKey = (typeof PERIODS)[number][0];
const PERIOD_KEYS = new Set<string>(PERIODS.map(([k]) => k));

/** Report filters live in the URL, so a view can be bookmarked or shared. */
export type ReportSearch = {
  period?: PeriodKey;
  start?: string;
  end?: string;
  project?: string;
  source?: Source;
  owner?: string;
  team?: string;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export function readReportSearch(search: Record<string, unknown>): ReportSearch {
  const period = text(search.period);
  const start = text(search.start);
  const end = text(search.end);
  return {
    period: period && PERIOD_KEYS.has(period) ? (period as PeriodKey) : undefined,
    start: start && DATE.test(start) ? start : undefined,
    end: end && DATE.test(end) ? end : undefined,
    project: text(search.project),
    source: text(search.source) as Source | undefined,
    owner: text(search.owner),
    team: text(search.team),
  };
}

/** The API query for these filters. Custom dates are only sent for a custom period. */
export function reportQuery(search: ReportSearch) {
  const period = search.period ?? "this_month";
  return {
    period,
    ...(period === "custom" && search.start && search.end ? { start: search.start, end: search.end } : {}),
    ...(search.project ? { project: search.project } : {}),
    ...(search.source ? { source: search.source } : {}),
    ...(search.owner ? { owner: search.owner } : {}),
    ...(search.team ? { team: search.team } : {}),
  };
}

export function isReady(search: ReportSearch): boolean {
  return search.period !== "custom" || Boolean(search.start && search.end);
}

export function share(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—";
}

export type Change = { label: string; direction: "up" | "down" | "flat" };

/** "+12%" against the previous period. "New" when there was nothing before. */
export function change(now: number, before: number): Change {
  if (now === before) return { label: "No change", direction: "flat" };
  if (before === 0) return { label: "New", direction: "up" };
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return { label: now > before ? "Up slightly" : "Down slightly", direction: now > before ? "up" : "down" };
  return { label: `${pct > 0 ? "+" : "−"}${Math.abs(pct)}%`, direction: pct > 0 ? "up" : "down" };
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "—";
  if (seconds < 60) return `${Math.round(seconds)} sec`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
  return `${Math.round(hours / 24)} days`;
}

export function formatCount(n: number): string {
  return n.toLocaleString("en-IN");
}

function dayParts(iso: string | Date, timeZone: string) {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const get = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { ...opts, timeZone }).format(d);
  return { day: get({ day: "numeric" }), month: get({ month: "short" }), year: get({ year: "numeric" }) };
}

/** "1 – 3 Dec 2026", "28 Nov – 3 Dec 2026", "Dec 2025 – Jan 2026" style, in the workspace's time zone. */
export function periodRange(period: Pick<ReportPeriod, "start" | "end" | "time_zone">, which: "current" | "previous" = "current", previous?: Pick<ReportPeriod, "previous_start" | "previous_end">): string {
  const startIso = which === "current" ? period.start : previous!.previous_start;
  const endIso = which === "current" ? period.end : previous!.previous_end;
  const a = dayParts(startIso, period.time_zone);
  const b = dayParts(new Date(new Date(endIso).getTime() - 1), period.time_zone);
  if (a.year !== b.year) return `${a.day} ${a.month} ${a.year} – ${b.day} ${b.month} ${b.year}`;
  if (a.month !== b.month) return `${a.day} ${a.month} – ${b.day} ${b.month} ${b.year}`;
  if (a.day !== b.day) return `${a.day} – ${b.day} ${b.month} ${b.year}`;
  return `${a.day} ${a.month} ${a.year}`;
}

/** Labels for a trend chart's buckets. `start` is a local date, YYYY-MM-DD. */
export function bucketLabel(start: string, bucket: "day" | "week" | "month"): string {
  const [y, m, d] = start.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { ...opts, timeZone: "UTC" }).format(date);
  if (bucket === "month") return fmt({ month: "short", year: "numeric" });
  if (bucket === "week") return `Week of ${fmt({ day: "numeric", month: "short" })}`;
  return fmt({ day: "numeric", month: "short" });
}

/** A clean top for a value axis (1, 2 or 5 × 10ⁿ) and evenly spaced ticks up to it. */
export function axisTicks(max: number, target = 4): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / target;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power;
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks: number[] = [];
  for (let t = 0; t <= top + step / 2; t += step) ticks.push(Math.round(t * 1e6) / 1e6);
  return ticks;
}

/** CSV for spreadsheets. Cells that a spreadsheet would run as a formula are made plain text. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (value: string | number | null | undefined) => {
    let s = value === null || value === undefined ? "" : String(value);
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}

export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const blob = new Blob(["﻿" + toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** The qualification index as people read it. */
export function describeIndex(index: number | null, ranked: boolean): { label: string; tone: "up" | "down" | "flat" | "none" } {
  if (!ranked || index === null) return { label: "Not ranked", tone: "none" };
  const label = index.toFixed(2);
  if (index >= 1.15) return { label, tone: "up" };
  if (index <= 0.85) return { label, tone: "down" };
  return { label, tone: "flat" };
}
