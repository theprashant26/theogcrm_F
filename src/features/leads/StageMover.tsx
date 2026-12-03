import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { api, unwrap } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { Lead, Stage, StageCategory } from "../../api/types";
import { Button } from "../../design-system/Button";
import { Select, Textarea } from "../../design-system/Inputs";
import { Alert, Panel } from "../../design-system/Panel";
import { timeAgo } from "../../lib/format";
import { CATEGORY_LABEL } from "../../lib/leads";
import { CONFLICT_MESSAGE, isConflict, useLeadCache } from "./useLeadMutations";
import { useLeadOptions } from "./useLeadOptions";

const CATEGORY_ORDER: StageCategory[] = ["open", "qualified", "won", "lost", "disqualified"];

/** Moves a lead to another stage. Lost and Disqualified ask why. */
export function StageMover({ lead }: { lead: Lead }) {
  const { pipelines, reasons } = useLeadOptions();
  const cache = useLeadCache(lead.id);
  const [stageId, setStageId] = useState(lead.stage.id);
  const [reasonId, setReasonId] = useState("");
  const [note, setNote] = useState("");

  const stages: Stage[] = pipelines.find((p) => p.id === lead.pipeline_id)?.stages ?? [];
  const target = stages.find((s) => s.id === stageId);
  const needsReason = target?.category === "lost" || target?.category === "disqualified";
  const reasonOptions = reasons.filter((r) => r.kind === target?.category);

  const move = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/leads/{lead_id}/stage", {
          params: { path: { lead_id: lead.id }, header: { "If-Match": String(lead.version) } },
          body: { stage_id: stageId, reason_id: needsReason ? reasonId : null, note },
        }),
      ),
    onSuccess: cache.put,
    onError: (error) => {
      if (isConflict(error)) cache.reload();
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    move.mutate();
  }

  return (
    <Panel title="Stage">
      <form onSubmit={submit} className="@container grid gap-4 p-5">
        <p className="text-sm text-muted">
          In <span className="font-medium text-ink">{lead.stage.name}</span> since {timeAgo(lead.stage_changed_at)}.
        </p>
        {move.error && <Alert>{isConflict(move.error) ? CONFLICT_MESSAGE : errorMessage(move.error)}</Alert>}
        <div className="grid gap-4 @md:grid-cols-2">
          <Select
            label="Move to"
            value={stageId}
            onChange={(e) => {
              setStageId(e.target.value);
              setReasonId("");
            }}
          >
            {CATEGORY_ORDER.map((category) => {
              const group = stages.filter((s) => s.category === category);
              return group.length === 0 ? null : (
                <optgroup key={category} label={CATEGORY_LABEL[category]}>
                  {group.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.id === lead.stage.id ? " (current)" : ""}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </Select>
          {needsReason && (
            <Select label="Why" required value={reasonId} onChange={(e) => setReasonId(e.target.value)}>
              <option value="">Choose a reason</option>
              {reasonOptions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </Select>
          )}
        </div>
        <Textarea label="Note" rows={2} placeholder="Optional: what happened" value={note} onChange={(e) => setNote(e.target.value)} />
        <Button
          type="submit"
          busy={move.isPending}
          disabled={stageId === lead.stage.id || (needsReason && !reasonId)}
          className="justify-self-start"
        >
          Move lead
        </Button>
      </form>
    </Panel>
  );
}
