import { describe, expect, it } from "vitest";

import { ApiError } from "../api/errors";
import type { Me } from "../api/types";
import { can, scopeOf } from "./can";
import { describeDevice, initials } from "./format";
import { safeRedirect } from "./redirect";
import { readThemePref, resolveTheme, saveThemePref } from "./theme";

describe("theme", () => {
  it("defaults to light and resolves system", () => {
    localStorage.clear();
    expect(readThemePref()).toBe("light");
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });

  it("saves and applies a choice", () => {
    saveThemePref("dark");
    expect(readThemePref()).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});

describe("can", () => {
  const me = { capabilities: { modules: { members: { view: "all", manage: "none" }, leads: { view: "own" } } } } as unknown as Me;

  it("reads scopes from capabilities", () => {
    expect(scopeOf(me, "leads", "view")).toBe("own");
    expect(can(me, "members", "view")).toBe(true);
    expect(can(me, "members", "manage")).toBe(false);
    expect(can(me, "billing", "manage")).toBe(false);
    expect(can(undefined, "members", "view")).toBe(false);
  });
});

describe("format", () => {
  it("makes initials", () => {
    expect(initials("Neha Kapoor")).toBe("NK");
    expect(initials("Farhan")).toBe("FA");
    expect(initials("  ")).toBe("?");
  });

  it("describes devices", () => {
    const chromeWin = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
    const safariIos = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
    expect(describeDevice(chromeWin, "web")).toBe("Chrome on Windows");
    expect(describeDevice(safariIos, "web")).toBe("Safari on iOS");
    expect(describeDevice("", "mobile")).toBe("Mobile app");
  });
});

describe("safeRedirect", () => {
  it("allows only same-site paths", () => {
    expect(safeRedirect("/settings/members")).toBe("/settings/members");
    expect(safeRedirect("//evil.example")).toBeUndefined();
    expect(safeRedirect("/\\evil.example")).toBeUndefined();
    expect(safeRedirect("https://evil.example")).toBeUndefined();
    expect(safeRedirect(42)).toBeUndefined();
  });
});

describe("ApiError.from", () => {
  it("reads the error envelope", () => {
    const error = ApiError.from(422, { error: { code: "validation_error", message: "Fix it", fields: { email: ["Bad"] }, request_id: "r1" } });
    expect(error.code).toBe("validation_error");
    expect(error.fields.email).toEqual(["Bad"]);
    expect(error.requestId).toBe("r1");
  });

  it("falls back for unknown bodies", () => {
    expect(ApiError.from(502, "<html>").code).toBe("server_error");
  });
});
