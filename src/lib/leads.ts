import type { AppointmentKind, CallOutcome, LeadEvent, Source, StageCategory } from "../api/types";
import { OUTCOME_LABEL, VISIT_KIND_LABEL, formatDuration } from "./activities";

const VISIT_VERB: Record<string, string> = {
  visit_scheduled: "scheduled for",
  visit_rescheduled: "moved to",
  visit_updated: "updated for",
  visit_confirmed: "confirmed for",
  visit_done: "done",
  visit_no_show: "missed: they didn't come",
  visit_cancelled: "cancelled",
};

function describeVisit(kind: string, d: Record<string, unknown>): string {
  const what = VISIT_KIND_LABEL[d.visit_kind as AppointmentKind] ?? "Visit";
  const at = d.at ? shortDateTime(d.at as string) : "";
  const where = d.location ? ` · ${d.location}` : "";
  const withTime = ["visit_scheduled", "visit_rescheduled", "visit_updated", "visit_confirmed"].includes(kind);
  return withTime ? `${what} ${VISIT_VERB[kind]} ${at}${where}` : `${what} ${VISIT_VERB[kind]}${at ? ` (${at})` : ""}`;
}

export const SOURCE_LABEL: Record<Source, string> = {
  meta_ads: "Meta ads",
  google_ads: "Google ads",
  website: "Website",
  portal: "Listing portal",
  whatsapp: "WhatsApp",
  call: "Phone call",
  walk_in: "Walk-in",
  referral: "Referral",
  partner: "Channel partner",
  import: "Import",
  api: "API",
  manual: "Added by hand",
  other: "Other",
};

export const CATEGORY_LABEL: Record<StageCategory, string> = {
  open: "Open",
  qualified: "Qualified",
  won: "Won",
  lost: "Lost",
  disqualified: "Disqualified",
};

export const leadNumber = (n: number) => `L-${n}`;

export type Tone = "muted" | "neutral" | "warning" | "danger" | "success";

const time = (d: Date) => d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** "Overdue by 2 days", "Today 4:30 pm", "Tomorrow 10:00 am", "Thu 5 Dec, 10:00 am". */
export function followUpLabel(iso: string | null | undefined, now: Date = new Date()): { text: string; tone: Tone } {
  if (!iso) return { text: "Not set", tone: "muted" };
  const at = new Date(iso);
  const diff = at.getTime() - now.getTime();
  if (sameDay(at, now)) return diff < 0 ? { text: `Overdue · ${time(at)}`, tone: "danger" } : { text: `Today ${time(at)}`, tone: "warning" };
  if (diff < 0) {
    const days = Math.max(1, Math.round(-diff / 86_400_000));
    return { text: `Overdue by ${days} day${days === 1 ? "" : "s"}`, tone: "danger" };
  }
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (sameDay(at, tomorrow)) return { text: `Tomorrow ${time(at)}`, tone: "neutral" };
  const day = at.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  return { text: `${day}, ${time(at)}`, tone: "neutral" };
}

export function shortDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** Value for <input type="datetime-local"> in the browser's time zone. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

/** Quick follow-up picks, in the browser's time zone. */
export function quickFollowUps(now: Date = new Date()): { label: string; iso: string }[] {
  const inAnHour = new Date(now.getTime() + 60 * 60 * 1000);
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);
  const nextWeek = new Date(tomorrow);
  nextWeek.setDate(tomorrow.getDate() + 6);
  return [
    { label: "In 1 hour", iso: inAnHour.toISOString() },
    { label: "Tomorrow 10 am", iso: tomorrow.toISOString() },
    { label: "Next week", iso: nextWeek.toISOString() },
  ];
}

/** wa.me link with a greeting and the project's pitch, like today's "Send template". */
export function whatsappLink(phone: string, name: string, pitch?: string | null): string {
  const firstName = name.trim().split(/\s+/)[0] || "there";
  const body = pitch?.trim() || "Thank you for your enquiry. When is a good time to talk?";
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(`Hello ${firstName},\n\n${body}`)}`;
}

const FIELD_LABEL: Record<string, string> = {
  name: "name",
  phone: "phone",
  email: "email",
  project: "project",
  city: "city",
  budget: "budget",
  notes: "notes",
  source_detail: "source detail",
  custom: "custom fields",
};

/** One line describing a timeline event. Notes carry their own text. */
export function describeEvent(event: LeadEvent): string {
  const d = (event.data ?? {}) as Record<string, unknown>;
  const source = SOURCE_LABEL[d.source as Source] ?? "unknown source";
  const detail = (d.source_detail ? ` · ${d.source_detail}` : "") + (d.via ? ` · ${d.via}` : "");
  switch (event.kind) {
    case "created":
      return `Lead created from ${source}${detail}`;
    case "re_enquiry":
      return `Enquired again via ${source}${detail}`;
    case "stage_changed":
      return `Moved from ${d.from_stage} to ${d.to_stage}${d.reason ? ` · ${d.reason}` : ""}`;
    case "assigned":
      if (!d.to_owner) return "Left unassigned";
      return d.from_owner ? `Owner changed from ${d.from_owner} to ${d.to_owner}` : `Assigned to ${d.to_owner}`;
    case "updated":
      return `Updated ${((d.fields as string[]) ?? []).map((f) => FIELD_LABEL[f] ?? f).join(", ")}`;
    case "follow_up":
      return d.at ? `Follow-up set for ${shortDateTime(d.at as string)}` : "Follow-up cleared";
    case "note":
      return "Note";
    case "call": {
      const outcome = OUTCOME_LABEL[d.outcome as CallOutcome] ?? "Call";
      const who = d.direction === "inbound" ? "Incoming call" : "Call";
      const length = formatDuration(d.duration_seconds as number | null);
      return `${who}: ${outcome}${length ? ` · ${length}` : ""}`;
    }
    case "visit_scheduled":
    case "visit_rescheduled":
    case "visit_updated":
    case "visit_confirmed":
    case "visit_done":
    case "visit_no_show":
    case "visit_cancelled":
      return describeVisit(event.kind, d);
    case "qualified_by_delay":
      return `Counted as qualified: not worked within ${d.hours} hours`;
    case "deleted":
      return "Deleted";
    case "restored":
      return "Restored";
    case "task_added": {
      const due = d.due_at ? `, due ${shortDateTime(d.due_at as string)}` : "";
      return `Task added${d.assignee ? ` for ${d.assignee}` : ""}${due}`;
    }
    case "task_done":
      return "Task done";
    default:
      return "Updated";
  }
}
