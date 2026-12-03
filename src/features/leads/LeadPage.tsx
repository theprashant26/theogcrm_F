import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, Mail, MessageCircle, Phone } from "lucide-react";
import { useState, type ReactNode } from "react";

import { api, unwrap } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { Lead } from "../../api/types";
import { useSession } from "../../app/session-context";
import { DelayBadge, StageBadge, ToneText } from "../../design-system/Badges";
import { Button } from "../../design-system/Button";
import { buttonClass } from "../../design-system/buttonStyles";
import { Field } from "../../design-system/Field";
import { Select } from "../../design-system/Inputs";
import { Alert, Chip, Panel } from "../../design-system/Panel";
import { can, scopeOf } from "../../lib/can";
import { formatPhone, timeAgo } from "../../lib/format";
import { SOURCE_LABEL, followUpLabel, fromLocalInput, leadNumber, quickFollowUps, shortDateTime, toLocalInput, whatsappLink } from "../../lib/leads";
import { CallLogger } from "./CallLogger";
import { LeadEditForm } from "./LeadEditForm";
import { LeadTasks } from "../tasks/TasksPage";
import { LeadTimeline } from "./LeadTimeline";
import { LeadVisits } from "./LeadVisits";
import { StageMover } from "./StageMover";
import { CONFLICT_MESSAGE, isConflict, useLeadCache, useLeadPatch } from "./useLeadMutations";
import { useLeadOptions } from "./useLeadOptions";

export function LeadPage() {
  const { leadId } = useParams({ from: "/app/leads/$leadId" });
  const lead = useQuery({
    queryKey: ["lead", leadId],
    queryFn: () => unwrap(api.GET("/api/v1/leads/{lead_id}", { params: { path: { lead_id: leadId } } })),
  });

  if (lead.isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (lead.error) {
    return (
      <Panel>
        <div className="px-5 py-12 text-center">
          <p className="font-medium text-ink">This lead isn't available</p>
          <p className="mt-1 text-sm text-muted">It doesn't exist, was deleted, or isn't shared with you.</p>
          <Link to="/leads" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
            Back to leads
          </Link>
        </div>
      </Panel>
    );
  }
  return <LeadDetail lead={lead.data} />;
}

function LeadDetail({ lead }: { lead: Lead }) {
  const { me } = useSession();
  const [editing, setEditing] = useState(false);
  const canEdit = can(me, "leads", "edit");
  const canAssign = can(me, "leads", "assign");
  const phone = lead.phone && !lead.masked.includes("phone") ? lead.phone : null;
  const email = lead.email && !lead.masked.includes("email") ? lead.email : null;

  return (
    <>
      <Link to="/leads" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden="true" /> Leads
      </Link>

      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] text-muted tabular-nums">{leadNumber(lead.number)}</p>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{lead.name || "No name"}</h1>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StageBadge name={lead.stage.name} category={lead.stage.category} />
            {lead.reason && <Chip>{lead.reason.label}</Chip>}
            {lead.qualified_by_delay_at && <DelayBadge />}
            {lead.enquiry_count > 1 && <Chip>Enquired {lead.enquiry_count} times</Chip>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {phone && (
            <a
              href={`tel:${phone}`}
              className={buttonClass("secondary")}
              onClick={() => canEdit && document.getElementById("log-call")?.scrollIntoView({ behavior: "smooth", block: "center" })}
            >
              <Phone className="size-4" aria-hidden="true" /> Call
            </a>
          )}
          {phone && (
            <a href={whatsappLink(phone, lead.name, lead.project?.pitch)} target="_blank" rel="noreferrer" className={buttonClass("secondary")}>
              <MessageCircle className="size-4" aria-hidden="true" /> WhatsApp
            </a>
          )}
          {email && (
            <a href={`mailto:${email}`} className={buttonClass("secondary")}>
              <Mail className="size-4" aria-hidden="true" /> Email
            </a>
          )}
          {canEdit && (
            <Button variant={editing ? "secondary" : "primary"} onClick={() => setEditing((on) => !on)}>
              {editing ? "Close editor" : "Edit details"}
            </Button>
          )}
        </div>
      </header>

      {editing && <LeadEditForm key={lead.version} lead={lead} onDone={() => setEditing(false)} />}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="grid content-start gap-6">
          <Details lead={lead} showOwner={!canAssign} />
          <FollowUp key={`f${lead.version}`} lead={lead} canEdit={canEdit} />
          {canAssign && <Owner key={`o${lead.version}`} lead={lead} />}
          <LeadVisits lead={lead} canEdit={canEdit} />
          <LeadTasks lead={lead} />
        </div>
        <div className="grid content-start gap-6">
          {canEdit && <CallLogger key={`c${lead.id}`} lead={lead} />}
          {canEdit && <StageMover key={`s${lead.version}`} lead={lead} />}
          <LeadTimeline lead={lead} canNote={canEdit} />
        </div>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-sm break-words text-ink">{children}</dd>
    </div>
  );
}

const none = <span className="text-muted">—</span>;

function Details({ lead, showOwner }: { lead: Lead; showOwner: boolean }) {
  const hidden = <span className="text-muted">Hidden for your role</span>;
  return (
    <Panel title="Details">
      <dl className="grid gap-3.5 px-5 py-4">
        <Row label="Phone">
          {lead.phone ? <span className="tabular-nums">{formatPhone(lead.phone)}</span> : lead.masked.includes("phone") ? hidden : none}
        </Row>
        <Row label="Email">{lead.email || (lead.masked.includes("email") ? hidden : none)}</Row>
        <Row label="Project">
          {lead.project ? (
            <>
              {lead.project.name}
              {lead.project.code && <span className="text-muted"> · {lead.project.code}</span>}
            </>
          ) : (
            none
          )}
        </Row>
        <Row label="Source">
          {SOURCE_LABEL[lead.source]}
          {lead.source_detail && <span className="text-muted"> · {lead.source_detail}</span>}
        </Row>
        <Row label="City">{lead.city || none}</Row>
        <Row label="Budget">{lead.budget || none}</Row>
        {showOwner && <Row label="Owner">{lead.owner?.name ?? <span className="text-muted">Unassigned</span>}</Row>}
        <Row label="Received">
          {shortDateTime(lead.received_at)} <span className="text-muted">· {timeAgo(lead.received_at)}</span>
        </Row>
        <Row label="Calls">
          {lead.call_attempts === 0 ? (
            <span className="text-muted">None yet</span>
          ) : (
            <>
              {lead.call_attempts} attempt{lead.call_attempts === 1 ? "" : "s"}
              <span className="text-muted">
                {" · "}
                {lead.last_contacted_at ? `last reached ${timeAgo(lead.last_contacted_at)}` : "not reached yet"}
              </span>
            </>
          )}
        </Row>
        <Row label="First worked">{lead.first_worked_at ? timeAgo(lead.first_worked_at) : <span className="text-muted">Not yet</span>}</Row>
        {lead.notes && (
          <Row label="Notes">
            <span className="whitespace-pre-wrap">{lead.notes}</span>
          </Row>
        )}
      </dl>
    </Panel>
  );
}

function FollowUp({ lead, canEdit }: { lead: Lead; canEdit: boolean }) {
  const [value, setValue] = useState(toLocalInput(lead.next_follow_up_at));
  const patch = useLeadPatch(lead);
  const label = followUpLabel(lead.next_follow_up_at);
  const save = (iso: string | null) => patch.mutate({ next_follow_up_at: iso });

  return (
    <Panel title="Next follow-up">
      <div className="grid gap-4 px-5 py-4">
        <p className="text-lg">
          <ToneText tone={label.tone}>{label.text}</ToneText>
        </p>
        {patch.error && <Alert>{isConflict(patch.error) ? CONFLICT_MESSAGE : errorMessage(patch.error)}</Alert>}
        {canEdit && (
          <>
            <div className="flex flex-wrap gap-2">
              {quickFollowUps().map((pick) => (
                <Button key={pick.label} variant="secondary" size="sm" disabled={patch.isPending} onClick={() => save(pick.iso)}>
                  {pick.label}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Pick a time" type="datetime-local" className="min-w-0 flex-1" value={value} onChange={(e) => setValue(e.target.value)} />
              <Button busy={patch.isPending} disabled={!value || value === toLocalInput(lead.next_follow_up_at)} onClick={() => save(fromLocalInput(value))}>
                Save
              </Button>
              {lead.next_follow_up_at && (
                <Button variant="ghost" disabled={patch.isPending} onClick={() => save(null)}>
                  Clear
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}

function Owner({ lead }: { lead: Lead }) {
  const { me } = useSession();
  const { assignees } = useLeadOptions();
  const cache = useLeadCache(lead.id);
  const [ownerId, setOwnerId] = useState(lead.owner?.id ?? "none");
  const canUnassign = scopeOf(me, "leads", "assign") === "all";
  const assign = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/leads/{lead_id}/assign", {
          params: { path: { lead_id: lead.id } },
          body: { owner_id: ownerId === "none" ? null : ownerId },
        }),
      ),
    onSuccess: cache.put,
  });
  const options = lead.owner && !assignees.some((a) => a.id === lead.owner?.id) ? [lead.owner, ...assignees] : assignees;
  const runRules = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/leads/{lead_id}/auto-assign", { params: { path: { lead_id: lead.id } } })),
    onSuccess: cache.put,
  });

  return (
    <Panel title="Owner">
      <div className="grid gap-3 px-5 py-4">
        {(assign.error || runRules.error) && <Alert>{errorMessage(assign.error ?? runRules.error)}</Alert>}
        <div className="flex flex-wrap items-end gap-2">
          <Select label="Owned by" className="min-w-0 flex-1" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
            {(canUnassign || !lead.owner) && <option value="none">Unassigned</option>}
            {options.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
                {a.id === me?.membership?.id ? " (me)" : ""}
              </option>
            ))}
          </Select>
          <Button busy={assign.isPending} disabled={ownerId === (lead.owner?.id ?? "none")} onClick={() => assign.mutate()}>
            Assign
          </Button>
        </div>
        {canUnassign && (
          <Button variant="ghost" size="sm" className="justify-self-start" busy={runRules.isPending} onClick={() => runRules.mutate()}>
            Let the distribution rules choose
          </Button>
        )}
      </div>
    </Panel>
  );
}
