import type { AssignmentRule, Strategy } from "../api/types";
import { SOURCE_LABEL } from "./leads";

export const STRATEGIES: { value: Strategy; label: string; help: string }[] = [
  { value: "round_robin", label: "Round robin", help: "Everyone takes turns, in the order listed." },
  {
    value: "weighted",
    label: "Daily quotas",
    help: "People with a number get that many a day first; everyone without a number shares what's left.",
  },
  { value: "least_loaded", label: "Fewest open leads", help: "The person with the fewest open leads gets the next one." },
  { value: "claim", label: "Claim queue", help: "Leads wait in a queue and the first person to claim one owns it." },
];

export const STRATEGY_LABEL = Object.fromEntries(STRATEGIES.map((s) => [s.value, s.label])) as Record<Strategy, string>;

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "09:30:00" -> "9:30 am" */
export function formatTime(value: string): string {
  const [h, m] = value.split(":").map(Number);
  const d = new Date(2026, 0, 1, h, m);
  return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

/** [0,1,2,3,4] -> "Mon–Fri"; [5,6] -> "Sat, Sun" */
export function describeDays(days: number[]): string {
  if (days.length === 0 || days.length === 7) return "";
  const sorted = [...days].sort((a, b) => a - b);
  const consecutive = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
  if (consecutive && sorted.length > 2) return `${DAYS[sorted[0]]}–${DAYS[sorted[sorted.length - 1]]}`;
  return sorted.map((d) => DAYS[d]).join(", ");
}

type Conditions = Pick<AssignmentRule, "projects" | "sources" | "cities" | "days" | "hours_start" | "hours_end">;

/** Which leads a rule covers, in one line. */
export function describeConditions(rule: Conditions): string {
  const parts: string[] = [];
  if (rule.projects.length) parts.push(rule.projects.map((p) => p.name).join(", "));
  if (rule.sources.length) parts.push(rule.sources.map((s) => SOURCE_LABEL[s]).join(", "));
  if (rule.cities.length) parts.push(rule.cities.join(", "));
  const days = describeDays(rule.days);
  if (days) parts.push(days);
  if (rule.hours_start && rule.hours_end) parts.push(`${formatTime(rule.hours_start)}–${formatTime(rule.hours_end)}`);
  return parts.length ? parts.join(" · ") : "Every lead";
}

/** The rule's safety nets, in one line. */
export function describeSafetyNets(rule: Pick<AssignmentRule, "sticky" | "sla_minutes" | "max_reassignments" | "fallback_owner">): string {
  const parts: string[] = [];
  if (rule.sticky) parts.push("Returning contacts go back to their earlier owner");
  if (rule.sla_minutes) {
    const times = rule.max_reassignments === 1 ? "once" : `up to ${rule.max_reassignments} times`;
    parts.push(`Moves on if not worked within ${rule.sla_minutes} min (${times})`);
  }
  if (rule.fallback_owner) parts.push(`If nobody's free: ${rule.fallback_owner.name}`);
  return parts.join(" · ");
}
