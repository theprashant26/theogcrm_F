import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarPlus } from "lucide-react";
import { useState, type FormEvent } from "react";

import { api, unwrap } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import type { Appointment, AppointmentKind, Lead } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { Field } from "../../design-system/Field";
import { Select, Textarea } from "../../design-system/Inputs";
import { Alert, Chip, Panel } from "../../design-system/Panel";
import { VISIT_KIND_LABEL, VISIT_STATUS_LABEL, isUpcoming, suggestStageForVisit } from "../../lib/activities";
import { fromLocalInput, shortDateTime } from "../../lib/leads";
import { VisitActions } from "../visits/VisitActions";
import { useVisitCache } from "../visits/useVisitMutations";
import { useLeadOptions } from "./useLeadOptions";

export function LeadVisits({ lead, canEdit }: { lead: Lead; canEdit: boolean }) {
  const [scheduling, setScheduling] = useState(false);
  const visits = useQuery({
    queryKey: ["lead-appointments", lead.id],
    queryFn: () => unwrap(api.GET("/api/v1/leads/{lead_id}/appointments", { params: { path: { lead_id: lead.id } } })),
  });

  return (
    <Panel
      title="Visits and meetings"
      action={
        canEdit &&
        !scheduling && (
          <Button size="sm" variant="secondary" icon={<CalendarPlus className="size-4" />} onClick={() => setScheduling(true)}>
            Schedule
          </Button>
        )
      }
    >
      {scheduling && <ScheduleForm lead={lead} onClose={() => setScheduling(false)} />}
      {visits.isPending ? (
        <p className="px-5 py-4 text-sm text-muted">Loading…</p>
      ) : visits.error ? (
        <div className="p-5">
          <Alert>{errorMessage(visits.error)}</Alert>
        </div>
      ) : visits.data.length === 0 ? (
        !scheduling && <p className="px-5 py-4 text-sm text-muted">No visits or meetings yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {visits.data.map((visit) => (
            <VisitRow key={visit.id} visit={visit} canEdit={canEdit} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function VisitRow({ visit, canEdit }: { visit: Appointment; canEdit: boolean }) {
  const upcoming = isUpcoming(visit.status);
  return (
    <li className="grid gap-2 px-5 py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={cx("text-sm font-medium", upcoming ? "text-ink" : "text-muted")}>
            {VISIT_KIND_LABEL[visit.kind]} · {shortDateTime(visit.scheduled_at)}
          </p>
          <p className="text-[13px] text-muted">
            {[visit.location, visit.host?.name && `with ${visit.host.name}`].filter(Boolean).join(" · ") || "No location set"}
          </p>
        </div>
        <Chip tone={visit.status === "confirmed" || visit.status === "done" ? "success" : visit.status === "scheduled" ? "primary" : "neutral"}>
          {VISIT_STATUS_LABEL[visit.status]}
        </Chip>
      </div>
      {visit.notes && <p className="text-sm text-ink">{visit.notes}</p>}
      {visit.outcome_note && <p className="rounded-lg bg-canvas px-3 py-2 text-sm text-ink">{visit.outcome_note}</p>}
      {canEdit && <VisitActions appointment={visit} />}
    </li>
  );
}

const DURATIONS = [30, 45, 60, 90, 120];

function ScheduleForm({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const { me } = useSession();
  const { pipelines, assignees } = useLeadOptions();
  const put = useVisitCache();
  const stages = pipelines.find((p) => p.id === lead.pipeline_id)?.stages ?? [];
  const suggestion = suggestStageForVisit("scheduled", lead.stage, stages);
  const [kind, setKind] = useState<AppointmentKind>("site_visit");
  const [when, setWhen] = useState("");
  const [duration, setDuration] = useState(60);
  const [location, setLocation] = useState("");
  const [hostId, setHostId] = useState("");
  const [notes, setNotes] = useState("");
  const [move, setMove] = useState(Boolean(suggestion));
  const hosts = assignees.length ? assignees : me?.membership ? [{ id: me.membership.id, name: me.user.full_name }] : [];

  const schedule = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/leads/{lead_id}/appointments", {
          params: { path: { lead_id: lead.id } },
          body: {
            kind,
            scheduled_at: fromLocalInput(when)!,
            duration_minutes: duration,
            location,
            host_id: hostId || null,
            notes,
            stage_id: move && suggestion ? suggestion.id : null,
          },
        }),
      ),
    onSuccess: (result) => {
      put(result);
      onClose();
    },
  });
  const fields = schedule.error instanceof ApiError ? schedule.error.fields : {};

  function submit(event: FormEvent) {
    event.preventDefault();
    schedule.mutate();
  }

  return (
    <form onSubmit={submit} className="@container grid gap-4 border-b border-line p-5">
      {schedule.error && Object.keys(fields).length === 0 && <Alert>{errorMessage(schedule.error)}</Alert>}
      <div role="radiogroup" aria-label="Kind" className="inline-flex justify-self-start rounded-lg border border-line bg-surface p-0.5">
        {(["site_visit", "meeting"] as AppointmentKind[]).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={cx("h-8 rounded-md px-3 text-sm font-medium", kind === k ? "bg-primary-soft text-primary" : "text-muted hover:text-ink")}
          >
            {VISIT_KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="grid gap-4 @md:grid-cols-2">
        <Field label="When" type="datetime-local" required error={fields.scheduled_at?.join(" ")} value={when} onChange={(e) => setWhen(e.target.value)} />
        <Select label="Length" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
          {DURATIONS.map((d) => (
            <option key={d} value={d}>
              {d < 60 ? `${d} minutes` : `${d / 60} hour${d === 60 ? "" : "s"}`}
            </option>
          ))}
        </Select>
        <Field label="Where" placeholder={lead.project ? "The project's location" : "Address or meeting link"} value={location} onChange={(e) => setLocation(e.target.value)} />
        <Select label="Who meets them" error={fields.host_id?.join(" ")} value={hostId} onChange={(e) => setHostId(e.target.value)}>
          <option value="">{lead.owner ? `${lead.owner.name} (owner)` : "Me"}</option>
          {hosts
            .filter((h) => h.id !== lead.owner?.id)
            .map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
        </Select>
      </div>
      <Textarea label="Plan" rows={2} placeholder="Who is coming, what to show" value={notes} onChange={(e) => setNotes(e.target.value)} />
      {suggestion && (
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="size-4 accent-[var(--og-primary)]" checked={move} onChange={(e) => setMove(e.target.checked)} />
          Move the lead to {suggestion.name}
        </label>
      )}
      <div className="flex gap-2">
        <Button type="submit" busy={schedule.isPending} disabled={!when}>
          Schedule {VISIT_KIND_LABEL[kind].toLowerCase()}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
