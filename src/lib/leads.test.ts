import { describe, expect, it } from "vitest";

import type { LeadEvent, Me } from "../api/types";
import { describeEvent, followUpLabel, fromLocalInput, quickFollowUps, toLocalInput, whatsappLink } from "./leads";
import { visibleViews } from "./leadViews";

const noon = new Date(2026, 11, 3, 12, 0);
const at = (days: number, hours: number) => new Date(2026, 11, 3 + days, hours, 0).toISOString();

describe("followUpLabel", () => {
  it("names the state and picks a tone", () => {
    expect(followUpLabel(null, noon)).toEqual({ text: "Not set", tone: "muted" });
    expect(followUpLabel(at(-2, 12), noon)).toEqual({ text: "Overdue by 2 days", tone: "danger" });
    expect(followUpLabel(at(0, 9), noon).tone).toBe("danger");
    expect(followUpLabel(at(0, 16), noon).text).toMatch(/^Today /);
    expect(followUpLabel(at(1, 10), noon).text).toMatch(/^Tomorrow /);
    expect(followUpLabel(at(5, 10), noon).tone).toBe("neutral");
  });
});

describe("datetime-local helpers", () => {
  it("round-trips local time", () => {
    const iso = at(1, 10);
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
    expect(toLocalInput(null)).toBe("");
    expect(fromLocalInput("")).toBeNull();
  });

  it("offers quick picks in the future", () => {
    const picks = quickFollowUps(noon);
    expect(picks.map((p) => p.label)).toEqual(["In 1 hour", "Tomorrow 10 am", "Next week"]);
    expect(picks.every((p) => new Date(p.iso) > noon)).toBe(true);
  });
});

describe("whatsappLink", () => {
  it("greets by first name and adds the project's pitch", () => {
    const url = new URL(whatsappLink("+91 98765 43210", "Neha Kapoor", "2 and 3 BHK homes by the metro."));
    expect(url.pathname).toBe("/919876543210");
    expect(url.searchParams.get("text")).toBe("Hello Neha,\n\n2 and 3 BHK homes by the metro.");
  });
});

describe("describeEvent", () => {
  const event = (kind: LeadEvent["kind"], data: Record<string, unknown>) => ({ kind, data }) as unknown as LeadEvent;

  it("reads like a sentence", () => {
    expect(describeEvent(event("stage_changed", { from_stage: "New", to_stage: "Lost", reason: "Budget too low" }))).toBe(
      "Moved from New to Lost · Budget too low",
    );
    expect(describeEvent(event("assigned", { from_owner: null, to_owner: "Priya" }))).toBe("Assigned to Priya");
    expect(describeEvent(event("assigned", { from_owner: "Priya", to_owner: null }))).toBe("Left unassigned");
    expect(describeEvent(event("created", { source: "meta_ads", source_detail: "Diwali form" }))).toBe(
      "Lead created from Meta ads · Diwali form",
    );
    expect(describeEvent(event("re_enquiry", { source: "import", via: "expo-leads.csv" }))).toBe("Enquired again via Import · expo-leads.csv");
    expect(describeEvent(event("qualified_by_delay", { hours: 48 }))).toBe("Counted as qualified: not worked within 48 hours");
    expect(describeEvent(event("updated", { fields: ["city", "source_detail"] }))).toBe("Updated city, source detail");
  });
});

describe("visibleViews", () => {
  const me = (modules: Record<string, Record<string, string>>) => ({ capabilities: { modules } }) as unknown as Me;

  it("fits each role", () => {
    expect(visibleViews(me({ leads: { view: "own", edit: "own", assign: "none" } }))).toEqual(["mine", "due", "unworked", "open", "delayed", "closed"]);
    expect(visibleViews(me({ leads: { view: "all", edit: "all", assign: "all" } }))).toContain("unassigned");
    expect(visibleViews(me({ leads: { view: "projects" } }))).toEqual(["open", "delayed", "closed"]);
  });
});
