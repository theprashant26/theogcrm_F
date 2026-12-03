import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Shuffle, Trash2, UserRound, X } from "lucide-react";
import { useState, type FormEvent } from "react";

import { api, unwrap } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import type { BulkAction, BulkJob } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Button } from "../../design-system/Button";
import { Field } from "../../design-system/Field";
import { Select } from "../../design-system/Inputs";
import { Alert } from "../../design-system/Panel";
import { can, scopeOf } from "../../lib/can";
import { fromLocalInput, leadNumber } from "../../lib/leads";
import type { LeadQuery } from "../../lib/leadViews";
import { useLeadOptions } from "./useLeadOptions";

/** ids: the chosen leads, or null for every lead the current view matches. */
export type Selection = { ids: string[] | null; label: string };

const TITLES: Record<BulkAction, string> = {
  assign: "Change owner",
  stage: "Move to a stage",
  follow_up: "Set a follow-up",
  delete: "Delete",
};

export function BulkBar({ selection, query, onClear }: { selection: Selection; query: LeadQuery; onClear: () => void }) {
  const { me } = useSession();
  const [action, setAction] = useState<BulkAction | null>(null);
  const actions: { key: BulkAction; icon: React.ReactNode; show: boolean }[] = [
    { key: "assign", icon: <UserRound className="size-4" />, show: can(me, "leads", "assign") },
    { key: "stage", icon: <Shuffle className="size-4" />, show: can(me, "leads", "edit") },
    { key: "follow_up", icon: <CalendarClock className="size-4" />, show: can(me, "leads", "edit") },
    { key: "delete", icon: <Trash2 className="size-4" />, show: can(me, "leads", "delete") },
  ];
  return (
    <>
      <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
        <div role="toolbar" aria-label="Change the selected leads" className="flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-1.5 shadow-xl">
          <span className="px-2 text-sm font-medium text-ink">{selection.label}</span>
          {actions
            .filter((a) => a.show)
            .map((a) => (
              <Button key={a.key} size="sm" variant={a.key === "delete" ? "danger" : "ghost"} icon={a.icon} onClick={() => setAction(a.key)}>
                {TITLES[a.key]}
              </Button>
            ))}
          <button type="button" aria-label="Clear selection" onClick={onClear} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-primary-soft">
            <X className="size-4" />
          </button>
        </div>
      </div>
      {action && (
        <BulkDialog
          action={action}
          selection={selection}
          query={query}
          onClose={(changed) => {
            setAction(null);
            if (changed) onClear();
          }}
        />
      )}
    </>
  );
}

function BulkDialog({ action, selection, query, onClose }: { action: BulkAction; selection: Selection; query: LeadQuery; onClose: (changed: boolean) => void }) {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const { stages, reasons, assignees } = useLeadOptions();
  const [ownerId, setOwnerId] = useState("");
  const [stageId, setStageId] = useState("");
  const [reasonId, setReasonId] = useState("");
  const [at, setAt] = useState("");
  const [clearFollowUp, setClearFollowUp] = useState(false);
  const [job, setJob] = useState<BulkJob | null>(null);

  const params = { query: selection.ids ? {} : query };
  const scope = selection.ids ? { ids: selection.ids } : {};
  const preview = useQuery({
    queryKey: ["bulk-preview", action, selection.ids, query],
    queryFn: () => unwrap(api.POST("/api/v1/leads/bulk/preview", { params, body: { action, ...scope } })),
    staleTime: 0,
  });
  const stage = stages.find((s) => s.id === stageId);
  const needsReason = stage?.category === "lost" || stage?.category === "disqualified";
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["leads"] });
    queryClient.invalidateQueries({ queryKey: ["lead-summary"] });
  };

  const apply = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/leads/bulk", {
          params,
          body: {
            action,
            ...scope,
            expected_count: preview.data!.count,
            ...(action === "assign" ? { owner_id: ownerId === "none" ? null : ownerId } : {}),
            ...(action === "stage" ? { stage_id: stageId, ...(needsReason ? { reason_id: reasonId } : {}) } : {}),
            ...(action === "follow_up" ? { at: clearFollowUp ? null : fromLocalInput(at) } : {}),
          },
        }),
      ),
    onSuccess: (done) => {
      setJob(done);
      refresh();
    },
    onError: (error) => error instanceof ApiError && error.code === "count_changed" && preview.refetch(),
  });
  const undo = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/bulk-jobs/{job_id}/undo", { params: { path: { job_id: job!.id } } })),
    onSuccess: (undone) => {
      setJob(undone);
      refresh();
    },
  });

  const ready =
    preview.data && preview.data.count > 0 && preview.data.count <= preview.data.limit &&
    (action === "assign" ? ownerId !== "" : action === "stage" ? stageId !== "" && (!needsReason || reasonId !== "") : action === "follow_up" ? clearFollowUp || at !== "" : true);
  const fields = apply.error instanceof ApiError ? apply.error.fields : {};

  function submit(event: FormEvent) {
    event.preventDefault();
    apply.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={() => onClose(Boolean(job))} />
      <form onSubmit={submit} role="dialog" aria-label={TITLES[action]} className="relative grid w-full max-w-md gap-4 rounded-xl bg-surface p-5 shadow-2xl">
        <h2 className="text-[15px] font-semibold text-ink">{TITLES[action]}</h2>

        {job ? (
          <>
            <Alert tone="info">
              {job.status === "undone"
                ? `Undone. ${job.undo_counts.restored ?? 0} leads are back as they were${job.undo_counts.skipped ? `; ${job.undo_counts.skipped} were left alone because someone changed them since` : ""}.`
                : `Done: ${job.count} ${job.count === 1 ? "lead" : "leads"} changed. You can undo this for 7 days from the audit log.`}
            </Alert>
            {undo.error && <Alert>{errorMessage(undo.error)}</Alert>}
            <div className="flex justify-end gap-2">
              {job.can_undo && (
                <Button variant="secondary" busy={undo.isPending} onClick={() => undo.mutate()}>
                  Undo
                </Button>
              )}
              <Button onClick={() => onClose(true)}>Close</Button>
            </div>
          </>
        ) : (
          <>
            {preview.isPending ? (
              <p className="text-sm text-muted">Checking which leads this covers…</p>
            ) : preview.error ? (
              <Alert>{errorMessage(preview.error)}</Alert>
            ) : (
              preview.data && (
                <div className="rounded-lg bg-canvas px-4 py-3 text-sm">
                  <p className="font-medium text-ink">
                    {preview.data.count === 0 ? "None of these leads can be changed this way." : `${preview.data.count.toLocaleString()} ${preview.data.count === 1 ? "lead" : "leads"} will change.`}
                  </p>
                  {preview.data.skipped > 0 && (
                    <p className="mt-0.5 text-[13px] text-muted">{preview.data.skipped.toLocaleString()} more are selected, but your role doesn't allow this on them.</p>
                  )}
                  {preview.data.count > preview.data.limit && <p className="mt-0.5 text-[13px] text-danger">Up to {preview.data.limit.toLocaleString()} at a time. Narrow the view.</p>}
                  {preview.data.sample.length > 0 && (
                    <p className="mt-1 truncate text-[13px] text-muted">
                      {preview.data.sample.map((s) => s.name || leadNumber(s.number)).join(", ")}
                      {preview.data.count > preview.data.sample.length ? "…" : ""}
                    </p>
                  )}
                </div>
              )
            )}

            {action === "assign" && (
              <Select label="New owner" value={ownerId} error={fields.owner_id?.join(" ")} onChange={(e) => setOwnerId(e.target.value)}>
                <option value="">Choose…</option>
                {scopeOf(me, "leads", "assign") === "all" && <option value="none">Nobody: leave them unassigned</option>}
                {assignees.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            )}
            {action === "stage" && (
              <>
                <Select label="Stage" value={stageId} error={fields.stage_id?.join(" ")} onChange={(e) => (setStageId(e.target.value), setReasonId(""))}>
                  <option value="">Choose…</option>
                  {stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
                {needsReason && (
                  <Select label="Why" value={reasonId} error={fields.reason_id?.join(" ")} onChange={(e) => setReasonId(e.target.value)}>
                    <option value="">Choose…</option>
                    {reasons
                      .filter((r) => r.kind === stage?.category)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                  </Select>
                )}
              </>
            )}
            {action === "follow_up" && (
              <>
                <Field label="Follow up on" type="datetime-local" value={at} disabled={clearFollowUp} onChange={(e) => setAt(e.target.value)} />
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input type="checkbox" className="size-4 accent-[var(--og-primary)]" checked={clearFollowUp} onChange={(e) => setClearFollowUp(e.target.checked)} />
                  Clear their follow-ups instead
                </label>
              </>
            )}
            {action === "delete" && <p className="text-sm text-muted">They leave every list. Undo brings them back, for 7 days.</p>}

            {apply.error && Object.keys(fields).length === 0 && <Alert>{errorMessage(apply.error)}</Alert>}
            {apply.error && fields.expected_count && <Alert>{errorMessage(apply.error)}</Alert>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => onClose(false)}>
                Cancel
              </Button>
              <Button type="submit" variant={action === "delete" ? "danger" : "primary"} busy={apply.isPending} disabled={!ready}>
                {action === "delete" ? "Delete" : "Change"} {preview.data ? `${preview.data.count.toLocaleString()} ${preview.data.count === 1 ? "lead" : "leads"}` : ""}
              </Button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
