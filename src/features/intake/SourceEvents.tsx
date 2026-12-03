import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { api, unwrap, unwrapPage } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { InboundEvent, InboundEventStatus, LeadSource } from "../../api/types";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { Alert, Chip, Panel } from "../../design-system/Panel";
import { timeAgo } from "../../lib/format";
import { EVENT_STATUS, describeOutcome, eventSummary } from "../../lib/intake";
import { leadNumber } from "../../lib/leads";

const TABS: { key: InboundEventStatus | "all"; label: string }[] = [
  { key: "all", label: "Everything" },
  { key: "failed", label: "Failed" },
  { key: "ignored", label: "Ignored" },
];

/** Everything this source received, kept as it came. Failed ones can be replayed. */
export function SourceEvents({ source }: { source: LeadSource }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<InboundEventStatus | "all">("all");
  const events = useInfiniteQuery({
    queryKey: ["lead-source-events", source.id, tab],
    queryFn: ({ pageParam }) =>
      unwrapPage(
        api.GET("/api/v1/lead-sources/{source_id}/events", {
          params: {
            path: { source_id: source.id },
            query: { limit: 25, ...(tab === "all" ? {} : { status: tab }), ...(pageParam ? { cursor: pageParam } : {}) },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
  });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["lead-source-events", source.id] });
    queryClient.invalidateQueries({ queryKey: ["lead-source", source.id] });
  };
  const replayAll = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/lead-sources/{source_id}/replay-failed", { params: { path: { source_id: source.id } } })),
    onSuccess: refresh,
  });
  const rows = events.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <Panel
      title="Received"
      action={
        (tab === "failed" || tab === "ignored") &&
        rows.length > 0 && (
          <Button size="sm" variant="secondary" busy={replayAll.isPending} onClick={() => replayAll.mutate()}>
            Replay all
          </Button>
        )
      }
    >
      <nav aria-label="Filter" className="flex gap-1 border-b border-line px-4 py-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cx(
              "h-8 rounded-full px-3 text-[13px] font-medium transition-colors",
              tab === t.key ? "bg-primary text-on-primary" : "text-muted hover:bg-primary-soft hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {replayAll.data && (
        <div className="px-5 pt-4">
          <Alert tone="info">
            Replayed {replayAll.data.replayed}: {replayAll.data.processed} saved, {replayAll.data.failed} still failing.
          </Alert>
        </div>
      )}
      {replayAll.error && (
        <div className="px-5 pt-4">
          <Alert>{errorMessage(replayAll.error)}</Alert>
        </div>
      )}
      {events.isPending ? (
        <p className="px-5 py-6 text-sm text-muted">Loading…</p>
      ) : events.error ? (
        <div className="p-5">
          <Alert>{errorMessage(events.error)}</Alert>
        </div>
      ) : rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted">{tab === "all" ? "Nothing has arrived yet." : "Nothing here."}</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((event) => (
            <EventRow key={event.id} event={event} onReplayed={refresh} />
          ))}
        </ul>
      )}
      {events.hasNextPage && (
        <div className="border-t border-line px-5 py-3">
          <Button size="sm" variant="ghost" busy={events.isFetchingNextPage} onClick={() => events.fetchNextPage()}>
            Show more
          </Button>
        </div>
      )}
    </Panel>
  );
}

function EventRow({ event, onReplayed }: { event: InboundEvent; onReplayed: () => void }) {
  const [open, setOpen] = useState(false);
  const replay = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/intake-events/{event_id}/replay", { params: { path: { event_id: event.id } } })),
    onSuccess: onReplayed,
  });
  const status = EVENT_STATUS[event.status];
  return (
    <li className="px-5 py-3.5">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium text-ink">{eventSummary(event)}</span>
            <Chip tone={status.tone}>{status.label}</Chip>
          </div>
          <p className={cx("mt-0.5 text-[13px]", event.status === "failed" ? "text-danger" : "text-muted")}>
            <time dateTime={event.created_at}>{timeAgo(event.created_at)}</time> · {describeOutcome(event)}
            {event.lead_id && event.lead_number !== null && (
              <>
                {" · "}
                <Link to="/leads/$leadId" params={{ leadId: event.lead_id }} className="font-medium text-primary hover:underline">
                  {leadNumber(event.lead_number)}
                </Link>
              </>
            )}
          </p>
          {event.warnings.map((w) => (
            <p key={w} className="mt-0.5 text-[13px] text-muted">
              {w}
            </p>
          ))}
          {replay.error && <p className="mt-1 text-[13px] text-danger">{errorMessage(replay.error)}</p>}
        </div>
        <div className="flex gap-1">
          {(event.status === "failed" || event.status === "ignored") && (
            <Button size="sm" variant="secondary" busy={replay.isPending} onClick={() => replay.mutate()}>
              Replay
            </Button>
          )}
          <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? "Hide data" : "Data"}
          </Button>
        </div>
      </div>
      {open && (
        <pre className="mt-3 max-h-72 overflow-auto rounded-lg border border-line bg-canvas p-3 font-mono text-[12px] leading-relaxed text-ink">
          {JSON.stringify(event.payload, null, 2)}
        </pre>
      )}
    </li>
  );
}
