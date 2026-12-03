import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import { api, unwrap } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { AssignmentRule, Preview } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { Field } from "../../design-system/Field";
import { Alert, Chip, PageHeader, Panel } from "../../design-system/Panel";
import { can } from "../../lib/can";
import { STRATEGY_LABEL, describeConditions, describeSafetyNets } from "../../lib/distribution";
import { RuleEditor } from "./RuleEditor";

export function DistributionPage() {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AssignmentRule | "new" | null>(null);
  const rules = useQuery({
    queryKey: ["assignment-rules"],
    queryFn: () => unwrap(api.GET("/api/v1/assignment-rules")),
    enabled: can(me, "assignment", "configure"),
  });
  const reorder = useMutation({
    mutationFn: (ids: string[]) => unwrap(api.POST("/api/v1/assignment-rules/order", { body: { rule_ids: ids } })),
    onSuccess: (data) => queryClient.setQueryData(["assignment-rules"], data),
  });
  const setActive = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      unwrap(api.PATCH("/api/v1/assignment-rules/{rule_id}", { params: { path: { rule_id: id } }, body: { is_active: active } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["assignment-rules"] }),
  });

  if (!can(me, "assignment", "configure")) {
    return (
      <>
        <PageHeader title="Lead distribution" />
        <Alert tone="info">Your role doesn't include setting up distribution rules.</Alert>
      </>
    );
  }

  const list = rules.data ?? [];
  const move = (index: number, by: -1 | 1) => {
    const ids = list.map((r) => r.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    reorder.mutate(ids);
  };

  return (
    <>
      <PageHeader
        title="Lead distribution"
        description="Rules decide who gets each new lead. They're checked from the top, and the first one that matches wins."
        action={
          editing === null && (
            <Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>
              New rule
            </Button>
          )
        }
      />
      {editing !== null && <RuleEditor key={editing === "new" ? "new" : editing.id} rule={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      {(reorder.error || setActive.error) && (
        <div className="mb-4">
          <Alert>{errorMessage(reorder.error ?? setActive.error)}</Alert>
        </div>
      )}

      {rules.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : rules.error ? (
        <Alert>{errorMessage(rules.error)}</Alert>
      ) : list.length === 0 ? (
        <Panel>
          <div className="px-5 py-12 text-center">
            <p className="font-medium text-ink">No rules yet</p>
            <p className="mt-1 text-sm text-muted">Until there is one, new leads wait unassigned for someone to hand them out.</p>
          </div>
        </Panel>
      ) : (
        <ol className="grid gap-4">
          {list.map((rule, i) => (
            <li key={rule.id} className={cx("rounded-xl border border-line bg-surface", !rule.is_active && "opacity-70")}>
              <div className="flex flex-wrap items-start gap-3 px-5 py-4">
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    aria-label={`Move ${rule.name} up`}
                    disabled={i === 0 || reorder.isPending}
                    onClick={() => move(i, -1)}
                    className="grid size-7 place-items-center rounded-md text-muted hover:bg-primary-soft hover:text-primary disabled:opacity-30"
                  >
                    <ArrowUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${rule.name} down`}
                    disabled={i === list.length - 1 || reorder.isPending}
                    onClick={() => move(i, 1)}
                    className="grid size-7 place-items-center rounded-md text-muted hover:bg-primary-soft hover:text-primary disabled:opacity-30"
                  >
                    <ArrowDown className="size-4" />
                  </button>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-ink">{rule.name}</h2>
                    <Chip tone="primary">{STRATEGY_LABEL[rule.strategy]}</Chip>
                    {!rule.is_active && <Chip>Off</Chip>}
                  </div>
                  <p className="mt-1 text-sm text-ink">
                    <span className="text-muted">Covers </span>
                    {describeConditions(rule)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {rule.members.length === 0 && <span className="text-[13px] text-muted">Nobody in this rule yet</span>}
                    {rule.members.map((m) => (
                      <span
                        key={m.member.id}
                        title={m.available ? undefined : "Paused, away or off shift right now"}
                        className={cx(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[13px]",
                          m.available ? "border-line bg-canvas text-ink" : "border-dashed border-line text-muted",
                        )}
                      >
                        {m.member.name}
                        <span className="text-muted tabular-nums">
                          {m.assigned_today}
                          {m.daily_quota ? `/${m.daily_quota}` : ""} today
                        </span>
                        {!m.is_active ? <span className="text-muted">· paused</span> : !m.available && <span className="text-muted">· away</span>}
                      </span>
                    ))}
                  </div>
                  {describeSafetyNets(rule) && <p className="mt-3 text-[13px] text-muted">{describeSafetyNets(rule)}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="ghost" disabled={setActive.isPending} onClick={() => setActive.mutate({ id: rule.id, active: !rule.is_active })}>
                    {rule.is_active ? "Turn off" : "Turn on"}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setEditing(rule)}>
                    Edit
                  </Button>
                </div>
              </div>
              {rule.strategy !== "claim" && rule.members.length > 0 && <RulePreview rule={rule} />}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

/** Today's split: what the next N leads would do, without assigning anything. */
function RulePreview({ rule }: { rule: AssignmentRule }) {
  const [count, setCount] = useState("10");
  const preview = useMutation({
    mutationFn: () =>
      unwrap(api.POST("/api/v1/assignment-rules/{rule_id}/preview", { params: { path: { rule_id: rule.id } }, body: { count: Number(count) } })),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    preview.mutate();
  }

  return (
    <div className="border-t border-line px-5 py-4">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <Field label="Preview the next" type="number" min={1} max={500} className="w-28" value={count} onChange={(e) => setCount(e.target.value)} />
        <span className="pb-2.5 text-sm text-muted">leads today</span>
        <Button type="submit" size="sm" variant="secondary" busy={preview.isPending} disabled={!Number(count)} className="mb-1">
          Preview
        </Button>
      </form>
      {preview.error && (
        <div className="mt-3">
          <Alert>{errorMessage(preview.error)}</Alert>
        </div>
      )}
      {preview.data && <PreviewResult data={preview.data} />}
    </div>
  );
}

function PreviewResult({ data }: { data: Preview }) {
  const most = Math.max(1, ...data.members.map((m) => m.would_get));
  return (
    <div className="mt-4 grid gap-2">
      {data.members.map((m) => (
        <div key={m.member.id} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3rem] items-center gap-3 text-sm">
          <span className="truncate text-ink">{m.member.name}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-canvas">
            <span className="block h-full rounded-full bg-primary" style={{ width: `${(m.would_get / most) * 100}%` }} />
          </span>
          <span className="text-right font-medium text-ink tabular-nums">+{m.would_get}</span>
        </div>
      ))}
      {(data.waiting > 0 || data.unavailable.length > 0) && (
        <p className="mt-1 text-[13px] text-muted">
          {data.waiting > 0 && `${data.waiting} would wait unassigned. `}
          {data.unavailable.length > 0 && `Skipped now: ${data.unavailable.map((m) => m.name).join(", ")}.`}
        </p>
      )}
    </div>
  );
}
