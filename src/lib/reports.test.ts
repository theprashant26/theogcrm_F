import { describe, expect, it } from "vitest";

import { axisTicks, bucketLabel, change, describeIndex, formatDuration, periodRange, readReportSearch, reportQuery, share, toCsv } from "./reports";

describe("report filters", () => {
  it("reads only valid values from the address bar", () => {
    expect(readReportSearch({ period: "this_week", start: "2026-12-01", end: "bad", owner: " x " })).toEqual({
      period: "this_week",
      start: "2026-12-01",
      end: undefined,
      project: undefined,
      source: undefined,
      owner: "x",
      team: undefined,
    });
    expect(readReportSearch({ period: "forever" }).period).toBeUndefined();
  });

  it("sends custom dates only for a custom period", () => {
    expect(reportQuery({ start: "2026-12-01", end: "2026-12-03" })).toEqual({ period: "this_month" });
    expect(reportQuery({ period: "custom", start: "2026-12-01", end: "2026-12-03", source: "website" })).toEqual({
      period: "custom",
      start: "2026-12-01",
      end: "2026-12-03",
      source: "website",
    });
  });
});

describe("numbers", () => {
  it("compares with the previous period", () => {
    expect(change(12, 10)).toEqual({ label: "+20%", direction: "up" });
    expect(change(7, 10)).toEqual({ label: "−30%", direction: "down" });
    expect(change(5, 0)).toEqual({ label: "New", direction: "up" });
    expect(change(3, 3)).toEqual({ label: "No change", direction: "flat" });
    expect(change(1001, 1000)).toEqual({ label: "Up slightly", direction: "up" });
  });

  it("formats shares and durations", () => {
    expect(share(1, 3)).toBe("33%");
    expect(share(1, 0)).toBe("—");
    expect([formatDuration(null), formatDuration(42), formatDuration(600), formatDuration(7500), formatDuration(3 * 86400)]).toEqual([
      "—",
      "42 sec",
      "10 min",
      "2 h 5 min",
      "3 days",
    ]);
  });

  it("reads the qualification index like the old team page", () => {
    expect(describeIndex(1.2, true)).toEqual({ label: "1.20", tone: "up" });
    expect(describeIndex(0.8, true)).toEqual({ label: "0.80", tone: "down" });
    expect(describeIndex(1.0, true)).toEqual({ label: "1.00", tone: "flat" });
    expect(describeIndex(1.4, false)).toEqual({ label: "Not ranked", tone: "none" });
  });
});

describe("dates", () => {
  const tz = "Asia/Kolkata";
  it("names a period in the workspace's time zone", () => {
    expect(periodRange({ start: "2026-11-30T18:30:00Z", end: "2026-12-03T10:00:00Z", time_zone: tz })).toBe("1 – 3 Dec 2026");
    expect(periodRange({ start: "2026-11-27T18:30:00Z", end: "2026-12-03T10:00:00Z", time_zone: tz })).toBe("28 Nov – 3 Dec 2026");
    expect(periodRange({ start: "2026-12-02T18:30:00Z", end: "2026-12-03T18:30:00Z", time_zone: tz })).toBe("3 Dec 2026");
  });

  it("labels buckets", () => {
    expect(bucketLabel("2026-12-03", "day")).toBe("3 Dec");
    expect(bucketLabel("2026-11-30", "week")).toBe("Week of 30 Nov");
    expect(bucketLabel("2026-12-01", "month")).toBe("Dec 2026");
  });
});

describe("axisTicks", () => {
  it("rounds the top to a clean number", () => {
    expect(axisTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(axisTicks(130)).toEqual([0, 50, 100, 150]);
    expect(axisTicks(0)).toEqual([0, 1]);
  });
});

describe("toCsv", () => {
  it("quotes what needs quoting and defuses formulas", () => {
    expect(toCsv([["Name", "Leads"], ['Rao, "A"', 3], ["=HYPERLINK(1)", null]])).toBe('Name,Leads\r\n"Rao, ""A""",3\r\n\'=HYPERLINK(1),');
  });
});
