import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { api, unwrap } from "../../api/client";
import { relink } from "../../lib/push";
import { safeRedirect } from "../../lib/redirect";

export const SETTINGS_KEY = ["notification-settings"];

export function useNotificationSettings() {
  return useQuery({ queryKey: SETTINGS_KEY, queryFn: () => unwrap(api.GET("/api/v1/notifications/settings")), staleTime: 5 * 60_000 });
}

/** Keeps this browser's alerts linked to the current sign-in, and listens to the service worker:
 * a push that arrives refreshes the bell, and a clicked alert opens its page in this tab. */
export function usePushSync() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const settings = useNotificationSettings();
  const tried = useRef(false);

  const key = settings.data?.push_ready ? settings.data.vapid_public_key : "";
  const linked = settings.data?.devices.some((d) => d.current) ?? false;
  useEffect(() => {
    if (!key || linked || tried.current) return;
    tried.current = true;
    void relink(key).then((ok) => {
      if (ok) void queryClient.invalidateQueries({ queryKey: SETTINGS_KEY });
    });
  }, [key, linked, queryClient]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string } | undefined;
      if (data?.type === "ogcrm:notification") queryClient.invalidateQueries({ queryKey: ["notifications"] });
      if (data?.type === "ogcrm:open") {
        const url = safeRedirect(data.url);
        if (url) router.history.push(url);
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [queryClient, router]);
}
