import type { LeadFilters, Me, Source, StageCategory } from "../api/types";
import { can, scopeOf } from "./can";
import { isLeadView, type LeadQuery, type LeadView } from "./leadViews";

export const FOLLOW_UPS = [
  ["overdue", "Overdue"],
  ["today", "Due later today"],
  ["upcoming", "After today"],
  ["scheduled", "Any set"],
  ["none", "Not set"],
] as const;
export type FollowUp = (typeof FOLLOW_UPS)[number][0];

export const SORTS = [
  ["-received_at", "Newest arrivals"],
  ["created_at", "Oldest first"],
  ["-stage_changed_at", "Recently moved"],
  ["next_follow_up_at", "Next follow-up first"],
] as const;
export type Sort = (typeof SORTS)[number][0];

const CATEGORIES: StageCategory[] = ["open", "qualified", "won", "lost", "disqualified"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Everything the Leads page keeps in its address, so a view can be bookmarked and Back works. */
export type LeadSearch = {
  view?: LeadView;
  saved?: string;
  q?: string;
  project?: string;
  stage?: string;
  status?: "open" | "closed";
  owner?: string;
  source?: Source;
  category?: StageCategory;
  follow_up?: FollowUp;
  unworked?: true;
  qbd?: true;
  from?: string;
  to?: string;
  sort?: Sort;
};

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const flag = (v: unknown) => (v === true || v === "true" || v === "1" ? (true as const) : undefined);
const oneOf = <T extends string>(v: unknown, options: readonly (readonly [T, string])[]) =>
  options.some(([k]) => k === v) ? (v as T) : undefined;

export function readLeadSearch(search: Record<string, unknown>): LeadSearch {
  const category = text(search.category);
  const from = text(search.from);
  const to = text(search.to);
  return {
    view: isLeadView(search.view) ? search.view : undefined,
    saved: text(search.saved),
    q: text(search.q),
    project: text(search.project),
    stage: text(search.stage),
    status: search.status === "open" || search.status === "closed" ? search.status : undefined,
    owner: text(search.owner),
    source: text(search.source) as Source | undefined,
    category: category && (CATEGORIES as string[]).includes(category) ? (category as StageCategory) : undefined,
    follow_up: oneOf(search.follow_up, FOLLOW_UPS),
    unworked: flag(search.unworked),
    qbd: flag(search.qbd),
    from: from && DATE.test(from) ? from : undefined,
    to: to && DATE.test(to) ? to : undefined,
    sort: oneOf(search.sort, SORTS),
  };
}

/** The start of a local calendar day, as the API wants it. */
function dayStart(date: string, plusDays = 0): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d + plusDays).toISOString();
}

/** The filters set in the address, on top of a built-in or saved view. */
export function buildQuery(base: LeadQuery, s: LeadSearch): LeadQuery {
  return {
    ...base,
    ...(s.q ? { q: s.q } : {}),
    ...(s.project ? { project: s.project } : {}),
    ...(s.stage ? { stage: [s.stage] } : {}),
    ...(s.status ? { status: s.status } : {}),
    ...(s.owner ? { owner: s.owner } : {}),
    ...(s.source ? { source: s.source } : {}),
    ...(s.category ? { category: [s.category] } : {}),
    ...(s.follow_up ? { follow_up: s.follow_up } : {}),
    ...(s.unworked ? { unworked: true } : {}),
    ...(s.qbd ? { qualified_by_delay: true } : {}),
    ...(s.from ? { received_after: dayStart(s.from) } : {}),
    ...(s.to ? { received_before: dayStart(s.to, 1) } : {}),
    ...(s.sort && (s.sort !== "next_follow_up_at" || s.follow_up || base.follow_up) ? { sort: s.sort } : {}),
  };
}

export const EXTRA_KEYS = ["status", "owner", "source", "category", "follow_up", "unworked", "qbd", "from", "to", "sort"] as const;

/** How many of the extra filters (beyond search, project and stage) are set. */
export function extraCount(s: LeadSearch): number {
  return EXTRA_KEYS.filter((k) => s[k] !== undefined).length;
}

/** Whether the address narrows the current view at all, i.e. there is something new to save. */
export function hasChanges(s: LeadSearch): boolean {
  return Boolean(s.q || s.project || s.stage) || extraCount(s) > 0;
}

export function clearedFilters(): Partial<LeadSearch> {
  return Object.fromEntries([...EXTRA_KEYS, "q", "project", "stage"].map((k) => [k, undefined]));
}

/** Managers and admins share views with everyone; anyone can keep their own. */
export function canShareViews(me: Me | undefined): boolean {
  return can(me, "workspace", "manage") || ["all", "team_plus"].includes(scopeOf(me, "leads", "view"));
}

function localDate(iso: string, minusDays = 0): string {
  const d = new Date(iso);
  d.setDate(d.getDate() - minusDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A saved view's filters, as the Leads page's address and filter panel show them. */
export function searchFromFilters(f: LeadFilters): Partial<LeadSearch> {
  const search: Partial<LeadSearch> = {
    q: f.q || undefined,
    project: f.project || undefined,
    stage: f.stage?.[0],
    status: f.status,
    owner: f.owner || undefined,
    source: f.source,
    category: f.category?.[0],
    follow_up: f.follow_up as FollowUp | undefined,
    unworked: f.unworked ? true : undefined,
    qbd: f.qualified_by_delay ? true : undefined,
    from: f.received_after ? localDate(f.received_after) : undefined,
    to: f.received_before ? localDate(f.received_before, 1) : undefined,
    sort: f.sort as Sort | undefined,
  };
  return Object.fromEntries(Object.entries(search).filter(([, v]) => v !== undefined));
}

const DATE_KEYS = new Set(["received_after", "received_before"]);

/** Whether two sets of filters ask for the same leads (dates compared as moments). */
export function sameFilters(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const norm = (f: Record<string, unknown>) =>
    JSON.stringify(
      Object.keys(f)
        .filter((k) => f[k] !== undefined && f[k] !== "" && !(Array.isArray(f[k]) && (f[k] as unknown[]).length === 0))
        .sort()
        .map((k) => [k, DATE_KEYS.has(k) ? new Date(f[k] as string).getTime() : f[k]]),
    );
  return norm(a) === norm(b);
}
