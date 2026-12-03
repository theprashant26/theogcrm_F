import { useState, type FormEvent } from "react";

import { ApiError, errorMessage } from "../../api/errors";
import type { Lead, LeadUpdate } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Button } from "../../design-system/Button";
import { Field } from "../../design-system/Field";
import { Select, Textarea } from "../../design-system/Inputs";
import { Alert, Panel } from "../../design-system/Panel";
import { CONFLICT_MESSAGE, isConflict, useLeadPatch } from "./useLeadMutations";
import { useLeadOptions } from "./useLeadOptions";

/** Edits the lead and its contact. Sends only what changed. */
export function LeadEditForm({ lead, onDone }: { lead: Lead; onDone: () => void }) {
  const { me } = useSession();
  const { projects } = useLeadOptions();
  const patch = useLeadPatch(lead);
  const editable = (field: "phone" | "email") =>
    me?.capabilities?.fields[`leads.${field}`] === "edit" && !lead.masked.includes(field);

  const initial = {
    name: lead.name,
    phone: lead.phone ?? "",
    email: lead.email ?? "",
    project_id: lead.project?.id ?? "",
    source_detail: lead.source_detail,
    city: lead.city,
    budget: lead.budget,
    notes: lead.notes,
  };
  const [form, setForm] = useState(initial);
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const projectOptions = lead.project && !projects.some((p) => p.id === lead.project?.id) ? [lead.project, ...projects] : projects;

  const fields = patch.error instanceof ApiError ? patch.error.fields : {};
  const fieldError = (name: string) => fields[name]?.join(" ");

  function submit(event: FormEvent) {
    event.preventDefault();
    const body: LeadUpdate = {};
    for (const key of Object.keys(form) as (keyof typeof form)[]) {
      if (form[key] === initial[key]) continue;
      if (key === "project_id") body.project_id = form.project_id || null;
      else body[key] = form[key];
    }
    if (Object.keys(body).length === 0) return onDone();
    patch.mutate(body, { onSuccess: onDone });
  }

  return (
    <Panel title="Edit details" className="mb-6">
      <form onSubmit={submit} className="grid gap-5 p-5">
        {patch.error && Object.keys(fields).length === 0 && (
          <Alert>{isConflict(patch.error) ? CONFLICT_MESSAGE : errorMessage(patch.error)}</Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Name" value={form.name} onChange={(e) => set({ name: e.target.value })} />
          <Field
            label="Phone"
            type="tel"
            disabled={!editable("phone")}
            hint={editable("phone") ? "Changes the contact on all of this person's leads." : "Your role can't change this."}
            error={fieldError("phone")}
            value={form.phone}
            onChange={(e) => set({ phone: e.target.value })}
          />
          <Field
            label="Email"
            type="email"
            disabled={!editable("email")}
            error={fieldError("email")}
            value={form.email}
            onChange={(e) => set({ email: e.target.value })}
          />
          <Select label="Project" value={form.project_id} onChange={(e) => set({ project_id: e.target.value })}>
            <option value="">No project</option>
            {projectOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Field label="City" value={form.city} onChange={(e) => set({ city: e.target.value })} />
          <Field label="Budget" value={form.budget} onChange={(e) => set({ budget: e.target.value })} />
          <Field label="Source detail" value={form.source_detail} onChange={(e) => set({ source_detail: e.target.value })} />
        </div>
        <Textarea label="Notes" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        <div className="flex gap-3">
          <Button type="submit" busy={patch.isPending}>
            Save changes
          </Button>
          <Button variant="secondary" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Panel>
  );
}
