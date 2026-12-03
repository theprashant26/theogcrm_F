import type { AppointmentKind, AppointmentStatus, CallOutcome, Reason, Stage } from "../api/types";

export const OUTCOMES: { value: CallOutcome; label: string }[] = [
  { value: "connected", label: "Connected" },
  { value: "not_picked", label: "Didn't pick up" },
  { value: "not_reachable", label: "Not reachable" },
  { value: "switched_off", label: "Switched off" },
  { value: "busy", label: "Busy" },
  { value: "call_back", label: "Asked to call back" },
  { value: "wrong_number", label: "Wrong number" },
];

export const OUTCOME_LABEL = Object.fromEntries(OUTCOMES.map((o) => [o.value, o.label])) as Record<CallOutcome, string>;

/** Outcomes where the caller actually spoke to the person. */
export const REACHED: CallOutcome[] = ["connected", "call_back"];

export const VISIT_KIND_LABEL: Record<AppointmentKind, string> = { site_visit: "Site visit", meeting: "Meeting" };

export const VISIT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  scheduled: "Scheduled",
  confirmed: "Confirmed",
  done: "Done",
  no_show: "No-show",
  cancelled: "Cancelled",
};

export const isUpcoming = (status: AppointmentStatus) => status === "scheduled" || status === "confirmed";

const named = (stages: Stage[], name: string) => stages.find((s) => s.name.toLowerCase() === name.toLowerCase());

/** Only ever suggests moving forward (or disqualifying). Works with the default stage names. */
function forward(current: Stage, target: Stage | undefined): Stage | undefined {
  if (!target || target.id === current.id) return undefined;
  if (target.category === "disqualified") return target;
  return target.order > current.order ? target : undefined;
}

export function suggestStageForCall(outcome: CallOutcome, current: Stage, stages: Stage[]): Stage | undefined {
  const first = Math.min(...stages.map((s) => s.order));
  const atStart = current.order === first || current.name.toLowerCase() === "attempting contact";
  if (outcome === "wrong_number") return forward(current, named(stages, "Disqualified"));
  if (REACHED.includes(outcome)) return atStart ? forward(current, named(stages, "In follow-up")) : undefined;
  return current.order === first ? forward(current, named(stages, "Attempting contact")) : undefined;
}

export function suggestReasonForCall(outcome: CallOutcome, reasons: Reason[]): Reason | undefined {
  return outcome === "wrong_number" ? reasons.find((r) => r.kind === "disqualified" && r.label === "Invalid number") : undefined;
}

export function suggestStageForVisit(event: "scheduled" | "done", current: Stage, stages: Stage[]): Stage | undefined {
  if (current.category !== "open" && current.category !== "qualified") return undefined;
  return forward(current, named(stages, event === "scheduled" ? "Visit scheduled" : "Visit done"));
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return "";
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return `${rest}s`;
  return rest ? `${minutes}m ${rest}s` : `${minutes} min`;
}

export function timeOfDay(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

/** Groups items by the local calendar day of `at`, in order, with readable headings. */
export function groupByDay<T>(items: T[], at: (item: T) => string, now: Date = new Date()): { label: string; items: T[] }[] {
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const groups: { key: string; label: string; items: T[] }[] = [];
  for (const item of items) {
    const day = new Date(at(item));
    const key = day.toDateString();
    let group = groups.find((g) => g.key === key);
    if (!group) {
      const date = day.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
      const prefix = key === now.toDateString() ? "Today · " : key === tomorrow.toDateString() ? "Tomorrow · " : key === yesterday.toDateString() ? "Yesterday · " : "";
      group = { key, label: prefix + date, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups.map(({ label, items }) => ({ label, items }));
}
