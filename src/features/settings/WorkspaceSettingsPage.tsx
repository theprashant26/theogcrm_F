import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { api, unwrap } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import type { LeadSettings, Workspace } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Button } from "../../design-system/Button";
import { Field } from "../../design-system/Field";
import { Alert, PageHeader, Panel } from "../../design-system/Panel";
import { can } from "../../lib/can";

export function WorkspaceSettingsPage() {
  const { me } = useSession();
  const settings = useQuery({ queryKey: ["lead-settings"], queryFn: () => unwrap(api.GET("/api/v1/leads/settings")) });
  const canManage = can(me, "workspace", "manage");

  return (
    <>
      <PageHeader title="Workspace" description="Settings that apply to everyone in this workspace." />
      {!canManage && (
        <div className="mb-6">
          <Alert tone="info">Only workspace admins can change these settings.</Alert>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        {me?.workspace && <WorkspaceDetails key={me.workspace.id} workspace={me.workspace} canManage={canManage} />}
        {settings.data && <LeadRules key={JSON.stringify(settings.data)} settings={settings.data} canManage={canManage} />}
      </div>
    </>
  );
}

function WorkspaceDetails({ workspace, canManage }: { workspace: Workspace; canManage: boolean }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(workspace.name);
  const [timeZone, setTimeZone] = useState(workspace.timezone);
  const save = useMutation({
    mutationFn: () => unwrap(api.PATCH("/api/v1/workspace", { body: { name, timezone: timeZone } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
  });
  const fields = save.error instanceof ApiError ? save.error.fields : {};

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <Panel title="Workspace">
      <form onSubmit={submit} className="grid gap-4 p-5">
        {save.isSuccess && <Alert tone="info">Saved.</Alert>}
        {save.error && Object.keys(fields).length === 0 && <Alert>{errorMessage(save.error)}</Alert>}
        <Field label="Name" disabled={!canManage} value={name} error={fields.name?.join(" ")} onChange={(e) => setName(e.target.value)} />
        <Field
          label="Time zone"
          disabled={!canManage}
          hint="Decides when 'today' starts for follow-ups and reports, e.g. Asia/Kolkata."
          error={fields.timezone?.join(" ")}
          value={timeZone}
          onChange={(e) => setTimeZone(e.target.value)}
        />
        {canManage && (
          <Button type="submit" busy={save.isPending} className="justify-self-start">
            Save
          </Button>
        )}
      </form>
    </Panel>
  );
}

function LeadRules({ settings, canManage }: { settings: LeadSettings; canManage: boolean }) {
  const queryClient = useQueryClient();
  const [enabled, setEnabled] = useState(settings.qualify_by_delay_enabled);
  const [hours, setHours] = useState(String(settings.qualify_by_delay_hours));
  const save = useMutation({
    mutationFn: () =>
      unwrap(api.PATCH("/api/v1/leads/settings", { body: { qualify_by_delay_enabled: enabled, qualify_by_delay_hours: Number(hours) } })),
    onSuccess: (data) => queryClient.setQueryData(["lead-settings"], data),
  });
  const fields = save.error instanceof ApiError ? save.error.fields : {};

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <Panel title="Qualified by delay (QDTD)">
      <form onSubmit={submit} className="grid gap-4 p-5">
        <p className="text-sm text-muted">
          A lead that nobody works (no stage move or note) within the time limit after it arrives counts as qualified. It is
          marked once and stays marked, and it shows separately in lists and reports.
        </p>
        {save.isSuccess && <Alert tone="info">Saved.</Alert>}
        {save.error && Object.keys(fields).length === 0 && <Alert>{errorMessage(save.error)}</Alert>}
        <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-ink">
          <input
            type="checkbox"
            className="size-5 accent-[var(--og-primary)]"
            disabled={!canManage}
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          Count unworked leads as qualified
        </label>
        <Field
          label="Time limit (hours)"
          type="number"
          min={1}
          max={720}
          disabled={!canManage || !enabled}
          error={fields.qualify_by_delay_hours?.join(" ")}
          value={hours}
          onChange={(e) => setHours(e.target.value)}
          className="max-w-48"
        />
        {canManage && (
          <Button type="submit" busy={save.isPending} className="justify-self-start">
            Save
          </Button>
        )}
      </form>
    </Panel>
  );
}
