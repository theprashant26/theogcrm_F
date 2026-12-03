import { useRouter, useSearch } from "@tanstack/react-router";
import { useEffect } from "react";

import { workspaceStore } from "../../api/auth";
import { useSession } from "../../app/session-context";
import { safeRedirect } from "../../lib/redirect";

/** Where a clicked alert lands: switches to the alert's workspace if needed, then opens the page. */
export function GoPage() {
  const { ws, to } = useSearch({ from: "/app/go" }) as { ws?: string; to?: string };
  const { me } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (!me) return;
    const target = safeRedirect(to) ?? "/";
    if (ws && ws !== me.workspace?.id && me.workspaces.some((w) => w.id === ws)) {
      workspaceStore.set(ws);
      window.location.replace(target); // a clean start in the other workspace
      return;
    }
    router.history.replace(target);
  }, [me, ws, to, router]);

  return <p className="text-sm text-muted">Opening…</p>;
}
