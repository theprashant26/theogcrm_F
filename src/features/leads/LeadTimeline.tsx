import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { api, unwrap, unwrapPage } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { Lead, LeadEvent } from "../../api/types";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { Textarea } from "../../design-system/Inputs";
import { Alert, Panel } from "../../design-system/Panel";
import { timeAgo } from "../../lib/format";
import { describeEvent } from "../../lib/leads";

const DOT: Record<string, string> = {
  note: "bg-primary",
  stage_changed: "bg-accent",
  qualified_by_delay: "bg-accent",
  created: "bg-success",
  re_enquiry: "bg-success",
};

export function LeadTimeline({ lead, canNote }: { lead: Lead; canNote: boolean }) {
  const timeline = useInfiniteQuery({
    queryKey: ["lead-timeline", lead.id],
    queryFn: ({ pageParam }) =>
      unwrapPage(
        api.GET("/api/v1/leads/{lead_id}/timeline", {
          params: { path: { lead_id: lead.id }, query: pageParam ? { cursor: pageParam } : {} },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
  });
  const events = timeline.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <Panel title="Timeline">
      {canNote && <NoteComposer lead={lead} />}
      {timeline.isPending ? (
        <p className="px-5 py-4 text-sm text-muted">Loading…</p>
      ) : timeline.error ? (
        <div className="p-5">
          <Alert>{errorMessage(timeline.error)}</Alert>
        </div>
      ) : (
        <ol className="px-5 py-4">
          {events.map((event, i) => (
            <TimelineItem key={event.id} event={event} last={i === events.length - 1 && !timeline.hasNextPage} />
          ))}
        </ol>
      )}
      {timeline.hasNextPage && (
        <div className="border-t border-line p-3 text-center">
          <Button variant="ghost" busy={timeline.isFetchingNextPage} onClick={() => timeline.fetchNextPage()}>
            Show older
          </Button>
        </div>
      )}
    </Panel>
  );
}

function TimelineItem({ event, last }: { event: LeadEvent; last: boolean }) {
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!last && <span className="absolute top-4 bottom-0 left-[5px] w-px bg-line" aria-hidden="true" />}
      <span className={cx("relative mt-1.5 size-[11px] shrink-0 rounded-full ring-4 ring-surface", DOT[event.kind] ?? "bg-muted")} />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-ink">{describeEvent(event)}</p>
        {typeof (event.data as { reason?: unknown }).reason === "string" && (
          <p className="mt-0.5 text-[13px] text-muted">{(event.data as { reason: string }).reason}</p>
        )}
        {event.text && (
          <p className={cx("mt-1 text-sm whitespace-pre-wrap text-ink", event.kind === "note" && "rounded-lg bg-canvas px-3 py-2")}>{event.text}</p>
        )}
        <p className="mt-0.5 text-[13px] text-muted">
          {event.actor?.name ?? "System"} · <time dateTime={event.created_at}>{timeAgo(event.created_at)}</time>
        </p>
      </div>
    </li>
  );
}

function NoteComposer({ lead }: { lead: Lead }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const add = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/leads/{lead_id}/notes", { params: { path: { lead_id: lead.id } }, body: { text } })),
    onSuccess: () => {
      setText("");
      queryClient.invalidateQueries({ queryKey: ["lead-timeline", lead.id] });
      queryClient.invalidateQueries({ queryKey: ["lead", lead.id] });
      queryClient.invalidateQueries({ queryKey: ["lead-summary"] });
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (text.trim()) add.mutate();
  }

  return (
    <form onSubmit={submit} className="grid gap-3 border-b border-line p-5">
      {add.error && <Alert>{errorMessage(add.error)}</Alert>}
      <Textarea
        aria-label="Add a note"
        rows={2}
        placeholder="Add a note: what was said, what happens next"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(e);
        }}
      />
      <div className="flex items-center justify-between gap-3">
        <span className="hidden text-[13px] text-muted sm:inline">Ctrl + Enter to save</span>
        <Button type="submit" size="sm" busy={add.isPending} disabled={!text.trim()}>
          Add note
        </Button>
      </div>
    </form>
  );
}
