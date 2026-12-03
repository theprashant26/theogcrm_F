import { describe, expect, it } from "vitest";

import type { AssignmentRule } from "../api/types";
import { describeConditions, describeDays, describeSafetyNets, formatTime } from "./distribution";

const base = { projects: [], sources: [], cities: [], days: [], hours_start: null, hours_end: null } as unknown as AssignmentRule;

describe("describeDays", () => {
  it("reads ranges and lists", () => {
    expect(describeDays([0, 1, 2, 3, 4])).toBe("Mon–Fri");
    expect(describeDays([5, 6])).toBe("Sat, Sun");
    expect(describeDays([0, 2, 4])).toBe("Mon, Wed, Fri");
    expect(describeDays([])).toBe("");
    expect(describeDays([0, 1, 2, 3, 4, 5, 6])).toBe("");
  });
});

describe("describeConditions", () => {
  it("says every lead when nothing narrows it", () => {
    expect(describeConditions(base)).toBe("Every lead");
  });

  it("joins the conditions in order", () => {
    const rule = {
      ...base,
      projects: [{ id: "p", name: "Skyline Towers", code: "", pitch: "" }],
      sources: ["meta_ads", "website"],
      days: [0, 1, 2, 3, 4],
      hours_start: "09:00:00",
      hours_end: "19:00:00",
    } as unknown as AssignmentRule;
    expect(describeConditions(rule)).toBe(`Skyline Towers · Meta ads, Website · Mon–Fri · ${formatTime("09:00:00")}–${formatTime("19:00:00")}`);
  });
});

describe("describeSafetyNets", () => {
  it("lists what protects a lead", () => {
    const rule = { sticky: true, sla_minutes: 30, max_reassignments: 1, fallback_owner: { id: "m", name: "Priya" } } as unknown as AssignmentRule;
    expect(describeSafetyNets(rule)).toBe(
      "Returning contacts go back to their earlier owner · Moves on if not worked within 30 min (once) · If nobody's free: Priya",
    );
    expect(describeSafetyNets({ ...rule, sticky: false, sla_minutes: null, fallback_owner: null })).toBe("");
  });
});
