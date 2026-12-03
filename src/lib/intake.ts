import type { ImportJob, ImportJobStatus, InboundEvent, InboundEventStatus, LeadSourceKind } from "../api/types";

export const KIND_INFO: Record<LeadSourceKind, { label: string; help: string }> = {
  website: {
    label: "Website form",
    help: "Paste a ready-made form into any site, or point your own form at this address.",
  },
  webhook: {
    label: "Webhook",
    help: "For portals, Zapier, IVR and missed-call services, or your own systems. JSON, form posts or a plain URL.",
  },
  meta: {
    label: "Meta Lead Ads",
    help: "Leads from Facebook and Instagram lead forms arrive within seconds, and are checked again every 15 minutes.",
  },
};

export const EVENT_STATUS: Record<InboundEventStatus, { label: string; tone: "neutral" | "primary" | "success" | "danger" }> = {
  received: { label: "Waiting", tone: "neutral" },
  processed: { label: "Saved", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  ignored: { label: "Ignored", tone: "neutral" },
};

export const IMPORT_STATUS: Record<ImportJobStatus, string> = {
  uploaded: "Not imported yet",
  running: "Importing…",
  done: "Imported",
  failed: "Stopped",
  undone: "Undone",
};

const NOT_A_PERSON = /proj|campaign|form|^ad|adset|page|company|property|product|utm|file|city|source/;

/** A one-line summary of a stored payload, whatever the sender called its fields: a name-like
 * field, then the first value that looks like a phone number (or an email). */
export function eventSummary(event: InboundEvent): string {
  const entries = Object.entries(flatten(event.payload)).filter(([key, value]) => value && !key.startsWith("_"));
  const last = (key: string) => key.split(".").pop()!.toLowerCase().replace(/[^a-z0-9]/g, "");
  const name = entries.find(([key]) => last(key).includes("name") && !NOT_A_PERSON.test(last(key)))?.[1] ?? "";
  const phone = entries.find(([, value]) => /^\+?[\d\s()-]{7,20}$/.test(value) && value.replace(/\D/g, "").length >= 7)?.[1] ?? "";
  const email = entries.find(([, value]) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value))?.[1] ?? "";
  return [name, phone || email].filter(Boolean).join(" · ") || (event.external_id ? `Id ${event.external_id}` : "No name or number");
}

export function describeOutcome(event: InboundEvent): string {
  if (event.status === "processed") return event.outcome === "re_enquiry" ? "Added as a repeat enquiry" : "New lead";
  if (event.status === "received") return "Being saved";
  return event.error || "Not saved";
}

/** Like the server's flatten, for showing payloads: nested keys become "a.b". */
export function flatten(value: unknown, prefix = "", depth = 0): Record<string, string> {
  const out: Record<string, string> = {};
  if (depth > 4 || value === null || value === undefined) return out;
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v !== "object" || v === null)) {
      if (prefix) out[prefix] = value.map(String).join(", ");
    } else {
      value.forEach((v, i) => Object.assign(out, flatten(v, prefix ? `${prefix}.${i}` : String(i), depth + 1)));
    }
    return out;
  }
  if (typeof value === "object") {
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (key === "field_data" && Array.isArray(v)) {
        for (const item of v as { name?: string; values?: unknown[] }[]) {
          if (item?.name) out[item.name] = (item.values ?? []).map(String).join(", ");
        }
      } else if (typeof v === "object" && v !== null) {
        Object.assign(out, flatten(v, path, depth + 1));
      } else {
        out[path] = typeof v === "boolean" ? (v ? "yes" : "no") : String(v ?? "");
      }
    }
    return out;
  }
  if (prefix) out[prefix] = String(value);
  return out;
}

/** A pasted sample: JSON, or name=value pairs (a query string or one pair per line). */
export function parseSample(text: string): { ok: true; payload: Record<string, unknown> } | { ok: false; message: string } {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, message: "Paste what the sender posts." };
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const first = Array.isArray(parsed) ? parsed[0] : parsed;
      if (first && typeof first === "object") return { ok: true, payload: first as Record<string, unknown> };
      return { ok: false, message: "The JSON should be an object, like {\"name\": \"…\"}." };
    } catch {
      return { ok: false, message: "That isn't valid JSON." };
    }
  }
  const pairs = trimmed.includes("\n") ? trimmed.split(/\r?\n/) : trimmed.replace(/^\?/, "").split("&");
  const payload: Record<string, string> = {};
  for (const pair of pairs) {
    const at = pair.search(/[=:]/);
    if (at < 1) continue;
    const decode = (s: string) => {
      try {
        return decodeURIComponent(s.replace(/\+/g, " ")).trim();
      } catch {
        return s.trim();
      }
    };
    payload[decode(pair.slice(0, at))] = decode(pair.slice(at + 1));
  }
  return Object.keys(payload).length ? { ok: true, payload } : { ok: false, message: "Use JSON, or one name=value per line." };
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A plain form that works on any site. The hidden _gotcha field catches spam bots. */
export function embedCode(url: string): string {
  return `<form action="${escapeHtml(url)}" method="post">
  <input name="name" placeholder="Your name" required>
  <input name="phone" type="tel" placeholder="Phone number" required>
  <input name="email" type="email" placeholder="Email (optional)">
  <textarea name="message" placeholder="What are you looking for?"></textarea>
  <input name="_gotcha" tabindex="-1" autocomplete="off" style="display:none">
  <button type="submit">Send</button>
</form>`;
}

export function curlExample(url: string): string {
  return `curl -X POST '${url}' \\
  -H 'Content-Type: application/json' \\
  -d '{"name": "Neha Kapoor", "phone": "+91 98765 43210", "project": "Skyline Towers", "campaign": "Diwali offer"}'`;
}

/** "152 imported · 3 repeat enquiries · 2 failed" */
export function importSummary(job: Pick<ImportJob, "counts" | "status">): string {
  const c = job.counts ?? {};
  const parts: string[] = [];
  if (c.created) parts.push(`${c.created.toLocaleString()} new`);
  if (c.re_enquiry) parts.push(`${c.re_enquiry.toLocaleString()} repeat ${c.re_enquiry === 1 ? "enquiry" : "enquiries"}`);
  if (c.failed) parts.push(`${c.failed.toLocaleString()} failed`);
  if (c.ignored) parts.push(`${c.ignored.toLocaleString()} ignored`);
  if (job.status === "undone") parts.push(`${c.removed ?? 0} removed by undo${c.kept ? `, ${c.kept} kept (already worked)` : ""}`);
  return parts.join(" · ");
}
