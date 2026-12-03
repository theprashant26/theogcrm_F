import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { apiUrl, onSessionEnded, refreshAccessToken, tokenStore, workspaceStore } from "../api/auth";
import { api, unwrap } from "../api/client";
import { ApiError } from "../api/errors";
import { turnOff } from "../lib/push";
import type { Me } from "../api/types";
import { SessionContext, type SessionStatus } from "./session-context";

const STALE_WORKSPACE = new Set(["workspace_forbidden", "workspace_invalid"]);

/** Loads /me, recovering from a remembered workspace that is no longer valid. */
async function fetchMe(): Promise<Me> {
  let me: Me;
  try {
    me = await unwrap(api.GET("/api/v1/me"));
  } catch (error) {
    if (!(error instanceof ApiError && STALE_WORKSPACE.has(error.code))) throw error;
    workspaceStore.set(null);
    me = await unwrap(api.GET("/api/v1/me"));
  }
  if (!me.workspace && me.workspaces.length > 0) {
    workspaceStore.set(me.workspaces[0].id);
    me = await unwrap(api.GET("/api/v1/me"));
  } else if (me.workspace) {
    workspaceStore.set(me.workspace.id);
  }
  return me;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SessionStatus>("booting");

  useEffect(() => {
    let active = true;
    refreshAccessToken().then((token) => {
      if (active) setStatus(token ? "signed_in" : "signed_out");
    });
    const off = onSessionEnded(() => {
      setStatus("signed_out");
      queryClient.clear();
    });
    return () => {
      active = false;
      off();
    };
  }, [queryClient]);

  const meQuery = useQuery({ queryKey: ["me"], queryFn: fetchMe, enabled: status === "signed_in" });

  const signedIn = useCallback((accessToken: string) => {
    tokenStore.set(accessToken);
    setStatus("signed_in");
  }, []);

  const signOut = useCallback(async () => {
    // The next person on this browser shouldn't get this person's alerts.
    await turnOff().catch(() => undefined);
    try {
      await fetch(apiUrl("/api/v1/auth/logout"), {
        method: "POST",
        credentials: "include",
        headers: { "X-Requested-With": "ogcrm", ...(tokenStore.get() ? { Authorization: `Bearer ${tokenStore.get()}` } : {}) },
      });
    } finally {
      tokenStore.set(null);
      queryClient.clear();
      setStatus("signed_out");
    }
  }, [queryClient]);

  const switchWorkspace = useCallback(
    (workspaceId: string) => {
      workspaceStore.set(workspaceId);
      // Every cached answer belongs to the old workspace.
      queryClient.resetQueries();
    },
    [queryClient],
  );

  const value = useMemo(
    () => ({
      status,
      me: meQuery.data,
      meError: meQuery.error instanceof ApiError ? meQuery.error : meQuery.error ? ApiError.from(0, undefined) : null,
      signedIn,
      signOut,
      switchWorkspace,
    }),
    [status, meQuery.data, meQuery.error, signedIn, signOut, switchWorkspace],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
