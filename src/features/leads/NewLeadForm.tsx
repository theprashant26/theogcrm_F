import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { api, unwrapPage } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import type { Lead, LeadCreate, Source } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Button } from "../../design-system/Button";
import { Field } from "../../design-system/Field";
import { Select, Textarea } from "../../design-system/Inputs";
import { Alert, Panel } from "../../design-system/Panel";
import { can } from "../../lib/can";
import { SOURCE_LABEL, fromLocalInput } from "../../lib/leads";
import { useLeadOptions } from "./useLeadOptions";

const MANUAL_SOURCES: Source[] = ["call", "walk_in", "referral", "whatsapp", "website", "meta_ads", "google_ads", "portal", "partner", "manual", "other"];

type Props = { onCreated: (lead: Lead, reEnquiry: boolean) => void; onCancel: () => void };

export function NewLeadForm({ onCreated, onCancel }: Props) {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const { projects, assignees } = useLeadOptions();
  const canAssign = can(me, "leads", "assign");
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    project_id: "",
    source: "call" as Source,
    source_detail: "",
    city: "",
    budget: "",
    notes: "",
    follow_up: "",
    owner_id: "me",
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const create = useMutation({
    mutationFn: () => {
      const body: LeadCreate = {
        name: form.name,
        phone: form.phone,
        email: form.email,
        project_id: form.project_id || null,
        source: form.source,
        source_detail: form.source_detail,
        city: form.city,
        budget: form.budget,
        notes: form.notes,
        next_follow_up_at: fromLocalInput(form.follow_up),
        ...(canAssign && form.owner_id === "rules" ? { auto_assign: true } : {}),
        ...(canAssign && !["me", "rules"].includes(form.owner_id) ? { owner_id: form.owner_id === "none" ? null : form.owner_id } : {}),
      };
      return unwrapPage(api.POST("/api/v1/leads", { body }));
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["lead-summary"] });
      onCreated(result.data, Boolean((result.meta as { re_enquiry?: boolean }).re_enquiry));
    },
  });

  const fields = create.error instanceof ApiError ? create.error.fields : {};
  const fieldError = (name: string) => fields[name]?.join(" ");

  function submit(event: FormEvent) {
    event.preventDefault();
    create.mutate();
  }

  return (
    <Panel title="New lead" className="mb-6">
      <form onSubmit={submit} className="grid gap-5 p-5">
        {create.error && Object.keys(fields).length === 0 && <Alert>{errorMessage(create.error)}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Name" value={form.name} autoFocus onChange={(e) => set({ name: e.target.value })} />
          <Field
            label="Phone"
            type="tel"
            placeholder="+91 98765 43210"
            hint="A phone or an email is needed."
            error={fieldError("phone")}
            value={form.phone}
            onChange={(e) => set({ phone: e.target.value })}
          />
          <Field label="Email" type="email" error={fieldError("email")} value={form.email} onChange={(e) => set({ email: e.target.value })} />
          <Select label="Project" value={form.project_id} error={fieldError("project_id")} onChange={(e) => set({ project_id: e.target.value })}>
            <option value="">No project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Select label="Source" value={form.source} onChange={(e) => set({ source: e.target.value as Source })}>
            {MANUAL_SOURCES.map((s) => (
              <option key={s} value={s}>
                {SOURCE_LABEL[s]}
              </option>
            ))}
          </Select>
          <Field label="Source detail" placeholder="Campaign, form or referrer" value={form.source_detail} onChange={(e) => set({ source_detail: e.target.value })} />
          <Field label="City" value={form.city} onChange={(e) => set({ city: e.target.value })} />
          <Field label="Budget" placeholder="₹60–80 lakh" value={form.budget} onChange={(e) => set({ budget: e.target.value })} />
          <Field label="First follow-up" type="datetime-local" value={form.follow_up} onChange={(e) => set({ follow_up: e.target.value })} />
          {canAssign && (
            <Select label="Owner" value={form.owner_id} error={fieldError("owner_id")} onChange={(e) => set({ owner_id: e.target.value })}>
              <option value="me">Me</option>
              <option value="rules">Let the distribution rules choose</option>
              {assignees
                .filter((a) => a.id !== me?.membership?.id)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              <option value="none">Leave unassigned</option>
            </Select>
          )}
        </div>
        <Textarea label="Notes" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        <div className="flex gap-3">
          <Button type="submit" busy={create.isPending} disabled={!form.phone && !form.email}>
            Create lead
          </Button>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Panel>
  );
}
