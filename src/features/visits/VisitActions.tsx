import { useState, type FormEvent } from "react";

import { errorMessage } from "../../api/errors";
import type { Appointment } from "../../api/types";
import { Button } from "../../design-system/Button";
import { Field } from "../../design-system/Field";
import { Textarea } from "../../design-system/Inputs";
import { Alert } from "../../design-system/Panel";
import { isUpcoming, suggestStageForVisit } from "../../lib/activities";
import { fromLocalInput, toLocalInput } from "../../lib/leads";
import { useLeadOptions } from "../leads/useLeadOptions";
import { useVisitReschedule, useVisitStatus } from "./useVisitMutations";

const SOON = 2 * 60 * 60 * 1000;

/** Confirm, mark done or no-show, reschedule or cancel a visit. Done can also move the lead's stage. */
export function VisitActions({ appointment }: { appointment: Appointment }) {
  const { pipelines } = useLeadOptions();
  const [mode, setMode] = useState<"done" | "reschedule" | null>(null);
  const status = useVisitStatus(appointment.id);
  const reschedule = useVisitReschedule(appointment.id);
  const error = status.error ?? reschedule.error;

  const leadStage = appointment.lead.stage;
  const stages = pipelines.find((p) => p.stages.some((s) => s.id === leadStage.id))?.stages ?? [];
  const suggestion = suggestStageForVisit("done", leadStage, stages);
  const startsSoon = new Date(appointment.scheduled_at).getTime() - new Date().getTime() <= SOON;

  if (appointment.status === "done") return null;
  if (mode === "done") return <DoneForm appointment={appointment} suggestionId={suggestion?.id} suggestionName={suggestion?.name} onClose={() => setMode(null)} />;
  if (mode === "reschedule") return <RescheduleForm appointment={appointment} onClose={() => setMode(null)} />;

  const busy = status.isPending || reschedule.isPending;
  return (
    <div className="grid gap-2">
      {error && <Alert>{errorMessage(error)}</Alert>}
      <div className="flex flex-wrap gap-2">
        {isUpcoming(appointment.status) ? (
          <>
            {appointment.status === "scheduled" && (
              <Button size="sm" disabled={busy} onClick={() => status.mutate({ status: "confirmed" })}>
                Confirm
              </Button>
            )}
            {startsSoon && (
              <>
                <Button size="sm" variant={appointment.status === "confirmed" ? "primary" : "secondary"} disabled={busy} onClick={() => setMode("done")}>
                  Mark done
                </Button>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => status.mutate({ status: "no_show" })}>
                  No-show
                </Button>
              </>
            )}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMode("reschedule")}>
              Reschedule
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => status.mutate({ status: "cancelled" })}>
              Cancel
            </Button>
          </>
        ) : (
          <Button size="sm" variant="secondary" onClick={() => setMode("reschedule")}>
            Book again
          </Button>
        )}
      </div>
    </div>
  );
}

function DoneForm({
  appointment,
  suggestionId,
  suggestionName,
  onClose,
}: {
  appointment: Appointment;
  suggestionId?: string;
  suggestionName?: string;
  onClose: () => void;
}) {
  const status = useVisitStatus(appointment.id);
  const [note, setNote] = useState("");
  const [move, setMove] = useState(Boolean(suggestionId));

  function submit(event: FormEvent) {
    event.preventDefault();
    status.mutate({ status: "done", note, stage_id: move && suggestionId ? suggestionId : null }, { onSuccess: onClose });
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-lg border border-line bg-canvas p-3">
      {status.error && <Alert>{errorMessage(status.error)}</Alert>}
      <Textarea label="How did it go?" rows={2} placeholder="Liked tower B, wants a corner unit" value={note} onChange={(e) => setNote(e.target.value)} />
      {suggestionId && (
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="size-4 accent-[var(--og-primary)]" checked={move} onChange={(e) => setMove(e.target.checked)} />
          Move the lead to {suggestionName}
        </label>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" busy={status.isPending}>
          Save as done
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Back
        </Button>
      </div>
    </form>
  );
}

function RescheduleForm({ appointment, onClose }: { appointment: Appointment; onClose: () => void }) {
  const reschedule = useVisitReschedule(appointment.id);
  const [value, setValue] = useState(isUpcoming(appointment.status) ? toLocalInput(appointment.scheduled_at) : "");

  function submit(event: FormEvent) {
    event.preventDefault();
    const iso = fromLocalInput(value);
    if (iso) reschedule.mutate(iso, { onSuccess: onClose });
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-lg border border-line bg-canvas p-3">
      {reschedule.error && <Alert>{errorMessage(reschedule.error)}</Alert>}
      <Field label="New time" type="datetime-local" required value={value} onChange={(e) => setValue(e.target.value)} />
      <p className="text-[13px] text-muted">The visit will need confirming again.</p>
      <div className="flex gap-2">
        <Button type="submit" size="sm" busy={reschedule.isPending} disabled={!value}>
          Save new time
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Back
        </Button>
      </div>
    </form>
  );
}
