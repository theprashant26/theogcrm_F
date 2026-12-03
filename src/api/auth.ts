/**
 * Session plumbing shared by every API call.
 *
 * - The access token lives only in memory (never in localStorage).
 * - The refresh token is an httpOnly cookie the browser sends to /api/v1/auth/ only.
 * - A 401 triggers one refresh; parallel 401s share that single refresh.
 * - The chosen workspace is remembered and sent as X-Workspace-Id.
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const WORKSPACE_KEY = "ogcrm.workspace";

export const apiUrl = (path: string) => `${API_BASE}${path}`;

let accessToken: string | null = null;
let refreshing: Promise<string | null> | null = null;
const endedListeners = new Set<() => void>();

function readStoredWorkspace(): string | null {
  try {
    return localStorage.getItem(WORKSPACE_KEY);
  } catch {
    return null;
  }
}

let workspaceId: string | null = readStoredWorkspace();

export const tokenStore = {
  get: () => accessToken,
  set: (token: string | null) => {
    accessToken = token;
  },
};

export const workspaceStore = {
  get: () => workspaceId,
  set: (id: string | null) => {
    workspaceId = id;
    try {
      if (id) localStorage.setItem(WORKSPACE_KEY, id);
      else localStorage.removeItem(WORKSPACE_KEY);
    } catch {
      /* storage unavailable: keep it for this page load only */
    }
  },
};

/** Called when the server says the session is over and refreshing could not save it. */
export function onSessionEnded(listener: () => void): () => void {
  endedListeners.add(listener);
  return () => endedListeners.delete(listener);
}

function endSession() {
  accessToken = null;
  endedListeners.forEach((listener) => listener());
}

export function refreshAccessToken(): Promise<string | null> {
  refreshing ??= (async () => {
    try {
      const response = await fetch(apiUrl("/api/v1/auth/refresh"), {
        method: "POST",
        credentials: "include",
        headers: { "X-Requested-With": "ogcrm" },
      });
      if (!response.ok) {
        accessToken = null;
        return null;
      }
      const body = await response.json();
      accessToken = body.data.access_token as string;
      return accessToken;
    } catch {
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

const NO_REFRESH_PATHS = ["/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/logout"];

/** fetch() for the API client: adds the token and workspace, refreshes once on 401. */
export async function authFetch(request: Request): Promise<Response> {
  const send = (token: string | null) => {
    const attempt = request.clone();
    if (token) attempt.headers.set("Authorization", `Bearer ${token}`);
    if (workspaceId && !attempt.headers.has("X-Workspace-Id")) attempt.headers.set("X-Workspace-Id", workspaceId);
    return fetch(attempt);
  };

  const response = await send(accessToken);
  const path = new URL(request.url).pathname;
  if (response.status !== 401 || NO_REFRESH_PATHS.some((p) => path.startsWith(p))) return response;

  const token = await refreshAccessToken();
  if (!token) {
    endSession();
    return response;
  }
  const retried = await send(token);
  if (retried.status === 401) endSession();
  return retried;
}
