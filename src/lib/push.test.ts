import { describe, expect, it } from "vitest";

import { describePushState, isIos, urlBase64ToUint8Array } from "./push";

const base = { supported: true, ios: false, standalone: false, serverReady: true, permission: "default" as const, thisBrowserOn: false };

describe("describePushState", () => {
  it("walks through the questions in order", () => {
    expect(describePushState({ ...base, supported: false })).toBe("unsupported");
    expect(describePushState({ ...base, supported: false, ios: true })).toBe("needs-install");
    expect(describePushState({ ...base, serverReady: false })).toBe("not-ready");
    expect(describePushState({ ...base, permission: "denied" })).toBe("blocked");
    expect(describePushState(base)).toBe("off");
    expect(describePushState({ ...base, permission: "granted", thisBrowserOn: true })).toBe("on");
  });

  it("is off when the server knows the browser but the browser has withdrawn permission", () => {
    expect(describePushState({ ...base, permission: "default", thisBrowserOn: true })).toBe("off");
  });
});

describe("isIos", () => {
  it("spots iPhones and iPads that call themselves Macs", () => {
    expect(isIos("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5)).toBe(true);
    expect(isIos("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe(true);
    expect(isIos("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe(false);
    expect(isIos("Mozilla/5.0 (Linux; Android 15)", 5)).toBe(false);
  });
});

describe("urlBase64ToUint8Array", () => {
  it("decodes URL-safe base64 without padding", () => {
    expect(Array.from(urlBase64ToUint8Array("AQID_-8"))).toEqual([1, 2, 3, 255, 239]);
  });
});
