import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { api, unwrap } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { CallDirection, CallOutcome, Lead } from "../../api/types";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { Field } from "../../design-system/Field";
import { Select, Textarea } from "../../design-system/Inputs";
import { Alert, Panel } from "../../design-system/Panel";
import { OUTCOMES, REACHED, suggestReasonForCall, suggestStageForCall } from "../../lib/activities";
import { fromLocalInput } from "../../lib/leads";
import { CONFLICT_MESSAGE, isConflict, useLeadCache } from "./useLeadMutations";
import { useLeadOptions } from "./useLeadOptions";

/** Pick an outcome, add anything useful, save. The stage move is suggested, never forced. */
export function CallLogger({ lead }: { lead: Lead }) {
  const { pipelines, reasons } = useLeadOptions();
  const queryClient = useQueryClient();
  const cache = useLeadCache(lead.id);
  const [outcome, setOutcome] = useState<CallOutcome | null>(null);
  const [direction, setDirection] = useState<CallDirection>("outbound");
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  const [callBack, setCallBack] = useState("");
  const [stageId, setStageId] = useState("");
  const [reasonId, setReasonId] = useState("");
  const [saved, setSaved] = useState<string | null>(null);

  const stages = pipelines.find((p) => p.id === lead.pipeline_id)?.stages ?? [];
  const target = stages.find((s) => s.id === stageId);
  const needsReason = target?.category === "lost" || target?.category === "disqualified";

  function choose(next: CallOutcome) {
    setOutcome(next);
    setSaved(null);
    const stage = suggestStageForCall(next, lead.stage, stages);
    setStageId(stage?.id ?? "");
    setReasonId(suggestReasonForCall(next, reasons)?.id ?? "");
  }

  const log = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/leads/{lead_id}/calls", {
          params: { path: { lead_id: lead.id }, header: { "If-Match": String(lead.version) } },
          body: {
            outcome: outcome!,
            direction,
            duration_seconds: minutes ? Math.round(Number(minutes) * 60) : null,
            note,
            ...(callBack ? { call_back_at: fromLocalInput(callBack) } : {}),
            stage_id: stageId || null,
            reason_id: needsReason ? reasonId || null : null,
          },
        }),
      ),
    onSuccess: (result) => {
      cache.put(result.lead);
      queryClient.invalidateQueries({ queryKey: ["lead-calls", lead.id] });
      setSaved(OUTCOMES.find((o) => o.value === outcome)?.label ?? "Call");
      setOutcome(null);
      setMinutes("");
      setNote("");
      setCallBack("");
      setStageId("");
      setReasonId("");
    },
    onError: (error) => {
      if (isConflict(error)) cache.reload();
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (outcome) log.mutate();
  }

  return (
    <Panel title="Log a call" className="scroll-mt-20">
      <form id="log-call" onSubmit={submit} className="@container grid gap-4 p-5">
        {saved && !outcome && <Alert tone="info">Call logged: {saved}.</Alert>}
        {log.error && <Alert>{isConflict(log.error) ? CONFLICT_MESSAGE : errorMessage(log.error)}</Alert>}
        <div role="radiogroup" aria-label="How did the call go?" className="flex flex-wrap gap-2">
          {OUTCOMES.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={outcome === o.value}
              onClick={() => choose(o.value)}
              className={cx(
                "h-9 rounded-full border px-3.5 text-sm font-medium transition-colors",
                outcome === o.value
                  ? "border-primary bg-primary text-on-primary"
                  : REACHED.includes(o.value)
                    ? "border-line bg-surface text-ink hover:border-primary"
                    : "border-line bg-surface text-muted hover:border-primary hover:text-ink",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>

        {outcome && (
          <>
            <div className="grid gap-4 @lg:grid-cols-3">
              <Select label="Direction" value={direction} onChange={(e) => setDirection(e.target.value as CallDirection)}>
                <option value="outbound">I called them</option>
                <option value="inbound">They called</option>
              </Select>
              <Field label="Minutes" type="number" min={0} step={0.5} placeholder="Optional" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
              <Field
                label={outcome === "call_back" ? "Call back at" : "Next follow-up"}
                type="datetime-local"
                hint="Sets the lead's follow-up."
                value={callBack}
                onChange={(e) => setCallBack(e.target.value)}
              />
            </div>
            <div className="grid gap-4 @md:grid-cols-2">
              <Select label="Move the lead to" value={stageId} onChange={(e) => setStageId(e.target.value)}>
                <option value="">Keep it in {lead.stage.name}</option>
                {stages
                  .filter((s) => s.id !== lead.stage.id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </Select>
              {needsReason && (
                <Select label="Why" required value={reasonId} onChange={(e) => setReasonId(e.target.value)}>
                  <option value="">Choose a reason</option>
                  {reasons
                    .filter((r) => r.kind === target?.category)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                </Select>
              )}
            </div>
            <Textarea label="Note" rows={2} placeholder="What was said" value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="flex gap-2">
              <Button type="submit" busy={log.isPending} disabled={needsReason && !reasonId}>
                Save call
              </Button>
              <Button variant="ghost" onClick={() => setOutcome(null)}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </form>
    </Panel>
  );
}
