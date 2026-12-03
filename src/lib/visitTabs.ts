export const VISIT_TABS = {
  upcoming: "Upcoming",
  to_confirm: "To confirm",
  today: "Today",
  weekend: "This weekend",
  past: "Past",
} as const;

export type VisitTab = keyof typeof VISIT_TABS;

export function isVisitTab(value: unknown): value is VisitTab {
  return typeof value === "string" && value in VISIT_TABS;
}
