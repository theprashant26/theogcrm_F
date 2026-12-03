import { describe, expect, it } from "vitest";

import type { InboundEvent } from "../api/types";
import { embedCode, eventSummary, flatten, importSummary, parseSample } from "./intake";

const event = (payload: unknown, extra: Partial<InboundEvent> = {}) => ({ payload, external_id: "", ...extra }) as InboundEvent;

describe("flatten", () => {
  it("nests keys and reads Meta's field_data like the server", () => {
    expect(
      flatten({
        contact: { name: "Neha", tags: ["a", "b"] },
        field_data: [{ name: "phone_number", values: ["+91 98"] }],
        ok: true,
      }),
    ).toEqual({ "contact.name": "Neha", "contact.tags": "a, b", phone_number: "+91 98", ok: "yes" });
  });
});

describe("eventSummary", () => {
  it("picks a name and number from common field names", () => {
    expect(eventSummary(event({ "Customer Name": "Neha", "Mobile No": "98765 43210" }))).toBe("Neha · 98765 43210");
    expect(eventSummary(event({ field_data: [{ name: "full_name", values: ["Ravi"] }], email: "r@x.in" }))).toBe("Ravi · r@x.in");
  });

  it("copes with a sender's own field names but skips project and campaign names", () => {
    expect(eventSummary(event({ proj_name: "Skyline", cust_name: "Arjun", cust_mob: "98765 00002", ref: "99A-1" }))).toBe("Arjun · 98765 00002");
    expect(eventSummary(event({ campaign_name: "Diwali", lead: { phone: "+919876500002" } }))).toBe("+919876500002");
  });

  it("falls back to the sender's id", () => {
    expect(eventSummary(event({ leadgen_id: "77" }, { external_id: "77" }))).toBe("Id 77");
    expect(eventSummary(event({}))).toBe("No name or number");
  });
});

describe("parseSample", () => {
  it("reads JSON objects and the first item of a list", () => {
    expect(parseSample('{"name": "Neha"}')).toEqual({ ok: true, payload: { name: "Neha" } });
    expect(parseSample('[{"phone": "1"}, {"phone": "2"}]')).toEqual({ ok: true, payload: { phone: "1" } });
  });

  it("reads query strings and one pair per line", () => {
    expect(parseSample("?name=Neha+Kapoor&phone=%2B9198")).toEqual({ ok: true, payload: { name: "Neha Kapoor", phone: "+9198" } });
    expect(parseSample("name: Neha\nphone=98")).toEqual({ ok: true, payload: { name: "Neha", phone: "98" } });
  });

  it("explains what's wrong", () => {
    expect(parseSample("")).toMatchObject({ ok: false });
    expect(parseSample("{oops")).toEqual({ ok: false, message: "That isn't valid JSON." });
    expect(parseSample("just words")).toMatchObject({ ok: false });
  });
});

describe("embedCode", () => {
  it("escapes the address and includes the spam trap", () => {
    const code = embedCode('https://api.example.com/in/a"b');
    expect(code).toContain('action="https://api.example.com/in/a&quot;b"');
    expect(code).toContain('name="_gotcha"');
  });
});

describe("importSummary", () => {
  it("lists only what happened", () => {
    expect(importSummary({ status: "done", counts: { created: 1520, re_enquiry: 1, failed: 2 } })).toBe(
      "1,520 new · 1 repeat enquiry · 2 failed",
    );
    expect(importSummary({ status: "undone", counts: { created: 3, removed: 2, kept: 1 } })).toBe(
      "3 new · 2 removed by undo, 1 kept (already worked)",
    );
  });
});
