import type { Me } from "../api/types";
import type { paths } from "../api/schema";
import { can, scopeOf } from "./can";

export type LeadQuery = NonNullable<paths["/api/v1/leads"]["get"]["parameters"]["query"]>;

/** Saved views shown as tabs on the Leads page. */
export const LEAD_VIEWS = {
  mine: { label: "My open leads", query: { owner: "me", status: "open" } },
  due: { label: "Follow-ups due", query: { owner: "me", follow_up: "due", sort: "next_follow_up_at" } },
  unworked: { label: "Not worked yet", query: { owner: "me", unworked: true, status: "open" } },
  unassigned: { label: "Unassigned", query: { owner: "none", status: "open" } },
  open: { label: "All open", query: { status: "open" } },
  delayed: { label: "Qualified by delay", query: { qualified_by_delay: true } },
  closed: { label: "Closed", query: { status: "closed" } },
} satisfies Record<string, { label: string; query: LeadQuery }>;

export type LeadView = keyof typeof LEAD_VIEWS;

export function isLeadView(value: unknown): value is LeadView {
  return typeof value === "string" && value in LEAD_VIEWS;
}

/** Personal views need the right to work leads; Unassigned needs to see and assign every lead. */
export function visibleViews(me: Me | undefined): LeadView[] {
  const views: LeadView[] = [];
  if (can(me, "leads", "edit")) views.push("mine", "due", "unworked");
  if (scopeOf(me, "leads", "view") === "all" && can(me, "leads", "assign")) views.push("unassigned");
  views.push("open", "delayed", "closed");
  return views;
}
