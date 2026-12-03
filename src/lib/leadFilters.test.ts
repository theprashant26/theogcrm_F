import { describe, expect, it } from "vitest";

import { buildQuery, extraCount, hasChanges, readLeadSearch } from "./leadFilters";

describe("readLeadSearch", () => {
  it("keeps only values the list understands", () => {
    expect(
      readLeadSearch({ view: "open", owner: "me", category: "won", follow_up: "soon", unworked: "true", from: "2026-12-01", to: "bad", sort: "-stage_changed_at" }),
    ).toMatchObject({ view: "open", owner: "me", category: "won", follow_up: undefined, unworked: true, from: "2026-12-01", to: undefined, sort: "-stage_changed_at" });
    expect(readLeadSearch({ view: "everything", category: "maybe" })).toMatchObject({ view: undefined, category: undefined });
  });
});

describe("buildQuery", () => {
  it("lays the address's filters over the view", () => {
    const query = buildQuery({ status: "open", owner: "me" }, { owner: "none", source: "website", category: "qualified", qbd: true, q: "neha" });
    expect(query).toEqual({ status: "open", owner: "none", source: "website", category: ["qualified"], qualified_by_delay: true, q: "neha" });
  });

  it("turns arrival dates into whole local days", () => {
    const query = buildQuery({}, { from: "2026-12-01", to: "2026-12-03" });
    expect(new Date(query.received_after!).getDate()).toBe(1);
    expect(new Date(query.received_before!).getDate()).toBe(4);
  });

  it("only sorts by follow-up when a follow-up filter is on", () => {
    expect(buildQuery({}, { sort: "next_follow_up_at" }).sort).toBeUndefined();
    expect(buildQuery({}, { sort: "next_follow_up_at", follow_up: "overdue" }).sort).toBe("next_follow_up_at");
    expect(buildQuery({ follow_up: "due" }, { sort: "next_follow_up_at" }).sort).toBe("next_follow_up_at");
  });
});

describe("counts", () => {
  it("knows when there is something new to save", () => {
    expect(hasChanges({ view: "open" })).toBe(false);
    expect(hasChanges({ view: "open", q: "neha" })).toBe(true);
    expect(extraCount({ owner: "me", unworked: true, q: "x" })).toBe(2);
  });
});

describe("saved views round trip", () => {
  it("turns saved filters back into the address and compares them by meaning", async () => {
    const { searchFromFilters, sameFilters } = await import("./leadFilters");
    const query = buildQuery({}, { status: "open", source: "meta_ads", category: "qualified", from: "2026-12-01", to: "2026-12-03", unworked: true });
    const stored = { ...query, received_after: new Date(query.received_after!).toISOString().replace(".000Z", "+00:00") };
    const search = searchFromFilters(stored);
    expect(search).toEqual({ status: "open", source: "meta_ads", category: "qualified", from: "2026-12-01", to: "2026-12-03", unworked: true });
    expect(sameFilters(buildQuery({}, search), stored)).toBe(true);
    expect(sameFilters(buildQuery({}, { ...search, source: "website" }), stored)).toBe(false);
  });
});
