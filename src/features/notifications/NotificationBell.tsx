import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { Bell, BellRing } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { api, unwrap, unwrapPage } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { AppNotification } from "../../api/types";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { timeAgo } from "../../lib/format";
import { pushErrorText, pushState, turnOn } from "../../lib/push";
import { KIND_ICON } from "./kindIcons";
import { SETTINGS_KEY, useNotificationSettings, usePushSync } from "./usePushSync";

export function NotificationBell() {
  usePushSync();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const summary = useQuery({
    queryKey: ["notifications", "summary"],
    queryFn: () => unwrap(api.GET("/api/v1/notifications/summary")),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  const unread = summary.data?.unread ?? 0;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="relative grid size-10 place-items-center rounded-lg text-ink hover:bg-primary-soft"
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute top-1.5 right-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-on-primary tabular-nums">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && <NotificationPanel unread={unread} onClose={() => setOpen(false)} />}
    </div>
  );
}

function NotificationPanel({ unread, onClose }: { unread: number; onClose: () => void }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const list = useInfiniteQuery({
    queryKey: ["notifications", "list"],
    queryFn: ({ pageParam }) =>
      unwrapPage(api.GET("/api/v1/notifications", { params: { query: { limit: 20, ...(pageParam ? { cursor: pageParam } : {}) } } })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });
  const readOne = useMutation({
    mutationFn: (id: string) => unwrap(api.POST("/api/v1/notifications/{notification_id}/read", { params: { path: { notification_id: id } } })),
    onSuccess: refresh,
  });
  const readAll = useMutation({ mutationFn: () => unwrap(api.POST("/api/v1/notifications/read-all")), onSuccess: refresh });
  const rows = list.data?.pages.flatMap((p) => p.data) ?? [];

  function open(n: AppNotification) {
    if (!n.read_at) readOne.mutate(n.id);
    onClose();
    if (n.url) router.history.push(n.url);
  }

  return (
    <div
      role="dialog"
      aria-label="Notifications"
      className="absolute top-12 right-0 z-40 flex max-h-[min(36rem,calc(100dvh-5rem))] w-[min(24rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-xl"
    >
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 className="text-[15px] font-semibold text-ink">Notifications</h2>
        {unread > 0 && (
          <Button size="sm" variant="ghost" busy={readAll.isPending} onClick={() => readAll.mutate()}>
            Mark all as read
          </Button>
        )}
      </header>
      <PushPrompt />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.isPending ? (
          <p className="px-4 py-6 text-sm text-muted">Loading…</p>
        ) : list.error ? (
          <p className="px-4 py-6 text-sm text-danger">{errorMessage(list.error)}</p>
        ) : rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted">You're all caught up.</p>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((n) => {
              const Icon = KIND_ICON[n.kind];
              return (
                <li key={n.id}>
                  <button type="button" onClick={() => open(n)} className={cx("flex w-full gap-3 px-4 py-3 text-left hover:bg-primary-soft/50", !n.read_at && "bg-primary-soft/30")}>
                    <span className={cx("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full", n.read_at ? "bg-canvas text-muted" : "bg-primary-soft text-primary")}>
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cx("block text-sm text-ink", !n.read_at && "font-semibold")}>{n.title}</span>
                      {n.body && <span className="mt-0.5 line-clamp-2 block text-[13px] text-muted">{n.body}</span>}
                      <time dateTime={n.created_at} className="mt-0.5 block text-[12px] text-muted">
                        {timeAgo(n.created_at)}
                      </time>
                    </span>
                    {!n.read_at && <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {list.hasNextPage && (
          <div className="border-t border-line px-4 py-2">
            <Button size="sm" variant="ghost" busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
              Show older
            </Button>
          </div>
        )}
      </div>
      <footer className="border-t border-line px-4 py-2.5">
        <Link to="/settings/notifications" onClick={onClose} className="text-sm font-medium text-primary hover:underline">
          Notification settings
        </Link>
      </footer>
    </div>
  );
}

/** The one place the app asks for push permission: a clear prompt the person chooses to act on. */
function PushPrompt() {
  const queryClient = useQueryClient();
  const settings = useNotificationSettings();
  const enable = useMutation({
    mutationFn: () => turnOn(settings.data!.vapid_public_key),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SETTINGS_KEY }),
  });
  if (!settings.data || pushState(settings.data) !== "off") return null;
  return (
    <div className="flex items-center gap-3 border-b border-line bg-canvas px-4 py-3">
      <BellRing className="size-5 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 text-[13px] text-ink">
        {enable.error ? pushErrorText(enable.error, errorMessage) : "Get alerts even when OG CRM is closed."}
      </p>
      <Button size="sm" busy={enable.isPending} onClick={() => enable.mutate()}>
        Turn on
      </Button>
    </div>
  );
}
