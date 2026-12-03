import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { FullPageLoader } from "../design-system/Loader";

/** Navigates once and shows the loader meanwhile. Unlike <Navigate>, it never fires again when
 * the parent re-renders mid-navigation, so a redirect can't feed on its own address and loop. */
export function RedirectOnce({ to, search, href }: { to?: string; search?: Record<string, unknown>; href?: string }) {
  const router = useRouter();
  const target = useRef({ to, search, href });
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const { to: path, search: query, href: full } = target.current;
    if (full) router.history.replace(full); // a full in-app address, filters included
    else void router.navigate({ to: path, search: query, replace: true } as Parameters<typeof router.navigate>[0]);
  }, [router]);
  return <FullPageLoader />;
}
