import { describe, expect, it } from "vitest";

import type { LeadEvent, Reason, Stage } from "../api/types";
import { formatDuration, groupByDay, suggestReasonForCall, suggestStageForCall, suggestStageForVisit } from "./activities";
import { describeEvent } from "./leads";

const names = ["New", "Attempting contact", "In follow-up", "Interested", "Visit scheduled", "Visit done", "Negotiation", "Booked", "Nurture", "Lost", "Disqualified"];
const categories = ["open", "open", "open", "qualified", "qualified", "qualified", "qualified", "won", "open", "lost", "disqualified"];
const stages = names.map((name, order) => ({ id: `s${order}`, name, order, category: categories[order] })) as Stage[];
const at = (name: string) => stages.find((s) => s.name === name)!;

describe("suggestStageForCall", () => {
  it("moves a fresh lead on, never backwards", () => {
    expect(suggestStageForCall("not_picked", at("New"), stages)?.name).toBe("Attempting contact");
    expect(suggestStageForCall("connected", at("New"), stages)?.name).toBe("In follow-up");
    expect(suggestStageForCall("connected", at("Attempting contact"), stages)?.name).toBe("In follow-up");
    expect(suggestStageForCall("busy", at("Attempting contact"), stages)).toBeUndefined();
    expect(suggestStageForCall("connected", at("Interested"), stages)).toBeUndefined();
    expect(suggestStageForCall("wrong_number", at("Interested"), stages)?.name).toBe("Disqualified");
  });

  it("suggests Invalid number for a wrong number", () => {
    const reasons = [{ id: "r1", kind: "disqualified", label: "Invalid number" }] as Reason[];
    expect(suggestReasonForCall("wrong_number", reasons)?.id).toBe("r1");
    expect(suggestReasonForCall("busy", reasons)).toBeUndefined();
  });
});

describe("suggestStageForVisit", () => {
  it("follows the visit forward only while the lead is in play", () => {
    expect(suggestStageForVisit("scheduled", at("Interested"), stages)?.name).toBe("Visit scheduled");
    expect(suggestStageForVisit("done", at("Visit scheduled"), stages)?.name).toBe("Visit done");
    expect(suggestStageForVisit("scheduled", at("Negotiation"), stages)).toBeUndefined();
    expect(suggestStageForVisit("done", at("Lost"), stages)).toBeUndefined();
  });
});

describe("formatting", () => {
  it("formats call length", () => {
    expect(formatDuration(null)).toBe("");
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(120)).toBe("2 min");
    expect(formatDuration(95)).toBe("1m 35s");
  });

  it("groups by local day with friendly headings", () => {
    const now = new Date(2026, 11, 3, 12, 0);
    const items = [new Date(2026, 11, 3, 15), new Date(2026, 11, 3, 17), new Date(2026, 11, 4, 11), new Date(2026, 11, 6, 10)].map((d) => ({
      at: d.toISOString(),
    }));
    const groups = groupByDay(items, (i) => i.at, now);
    expect(groups.map((g) => g.items.length)).toEqual([2, 1, 1]);
    expect(groups[0].label.startsWith("Today · ")).toBe(true);
    expect(groups[1].label.startsWith("Tomorrow · ")).toBe(true);
  });

  it("describes calls and visits on the timeline", () => {
    const event = (kind: string, data: Record<string, unknown>) => ({ kind, data }) as unknown as LeadEvent;
    expect(describeEvent(event("call", { outcome: "not_picked", direction: "outbound" }))).toBe("Call: Didn't pick up");
    expect(describeEvent(event("call", { outcome: "connected", direction: "inbound", duration_seconds: 300 }))).toBe("Incoming call: Connected · 5 min");
    expect(describeEvent(event("visit_no_show", { visit_kind: "site_visit" }))).toBe("Site visit missed: they didn't come");
    expect(describeEvent(event("visit_scheduled", { visit_kind: "meeting", at: new Date(2026, 11, 6, 11).toISOString(), location: "Office" }))).toMatch(
      /^Meeting scheduled for .+ · Office$/,
    );
  });
});
