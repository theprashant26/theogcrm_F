import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (path: string, headers: Headers) => Response;

function stubFetch(handler: Handler) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      input instanceof Request ? new URL(input.url) : new URL(String(input), "http://test.local");
    const headers = input instanceof Request ? input.headers : new Headers(init?.headers);
    return handler(url.pathname, headers);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("authFetch", () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("refreshes once for parallel 401s and retries with the new token", async () => {
    let refreshes = 0;
    stubFetch((path, headers) => {
      if (path === "/api/v1/auth/refresh") {
        refreshes += 1;
        return json({ data: { access_token: "fresh" } });
      }
      return headers.get("Authorization") === "Bearer fresh" ? json({ data: {} }) : json({}, 401);
    });
    const { authFetch, tokenStore } = await import("./auth");
    tokenStore.set("stale");

    const [me, members] = await Promise.all([
      authFetch(new Request("http://test.local/api/v1/me")),
      authFetch(new Request("http://test.local/api/v1/members")),
    ]);

    expect(me.status).toBe(200);
    expect(members.status).toBe(200);
    expect(refreshes).toBe(1);
    expect(tokenStore.get()).toBe("fresh");
  });

  it("ends the session when the refresh fails", async () => {
    stubFetch(() => json({}, 401));
    const { authFetch, onSessionEnded, tokenStore } = await import("./auth");
    tokenStore.set("stale");
    const ended = vi.fn();
    onSessionEnded(ended);

    const response = await authFetch(new Request("http://test.local/api/v1/me"));

    expect(response.status).toBe(401);
    expect(ended).toHaveBeenCalledOnce();
    expect(tokenStore.get()).toBeNull();
  });

  it("never refreshes on a failed login", async () => {
    const fetchMock = stubFetch(() => json({ error: { code: "invalid_credentials" } }, 401));
    const { authFetch } = await import("./auth");
    await authFetch(new Request("http://test.local/api/v1/auth/login", { method: "POST" }));
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("sends the chosen workspace and remembers it", async () => {
    let seen: string | null = null;
    stubFetch((_path, headers) => {
      seen = headers.get("X-Workspace-Id");
      return json({ data: {} });
    });
    const { authFetch, workspaceStore } = await import("./auth");
    workspaceStore.set("ws-123");

    await authFetch(new Request("http://test.local/api/v1/members"));

    expect(seen).toBe("ws-123");
    expect(localStorage.getItem("ogcrm.workspace")).toBe("ws-123");
  });
});
