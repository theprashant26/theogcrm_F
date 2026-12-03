import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Monitor, Smartphone } from "lucide-react";
import { useState, type FormEvent } from "react";

import { api, ensureOk, unwrap } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import { Button } from "../../design-system/Button";
import { Field } from "../../design-system/Field";
import { Alert, Chip, PageHeader, Panel } from "../../design-system/Panel";
import { describeDevice, timeAgo } from "../../lib/format";

export function SecurityPage() {
  return (
    <>
      <PageHeader title="Security" description="The devices signed in to your account, and your password." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Sessions />
        <ChangePassword />
      </div>
    </>
  );
}

function Sessions() {
  const queryClient = useQueryClient();
  const sessions = useQuery({ queryKey: ["sessions"], queryFn: () => unwrap(api.GET("/api/v1/auth/sessions")) });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["sessions"] });

  const revoke = useMutation({
    mutationFn: (id: string) => ensureOk(api.DELETE("/api/v1/auth/sessions/{session_id}", { params: { path: { session_id: id } } })),
    onSuccess: refresh,
  });
  const revokeOthers = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/auth/sessions/revoke-others")),
    onSuccess: refresh,
  });

  const others = sessions.data?.filter((s) => !s.current).length ?? 0;
  return (
    <Panel
      title="Signed-in devices"
      action={
        others > 0 && (
          <Button variant="secondary" size="sm" busy={revokeOthers.isPending} onClick={() => revokeOthers.mutate()}>
            Sign out other devices
          </Button>
        )
      }
    >
      {sessions.isPending ? (
        <p className="px-5 py-4 text-sm text-muted">Loading…</p>
      ) : sessions.error ? (
        <div className="p-5">
          <Alert>{errorMessage(sessions.error)}</Alert>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {sessions.data.map((session) => {
            const Icon = session.client_type === "mobile" ? Smartphone : Monitor;
            return (
              <li key={session.id} className="flex items-center gap-4 px-5 py-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                    {describeDevice(session.user_agent, session.client_type)}
                    {session.current && <Chip tone="success">This device</Chip>}
                  </p>
                  <p className="text-[13px] text-muted">
                    Active {timeAgo(session.last_used_at)}
                    {session.ip_address ? ` · ${session.ip_address}` : ""}
                  </p>
                </div>
                {!session.current && (
                  <Button
                    variant="ghost"
                    size="sm"
                    busy={revoke.isPending && revoke.variables === session.id}
                    onClick={() => revoke.mutate(session.id)}
                  >
                    Sign out
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function ChangePassword() {
  const queryClient = useQueryClient();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);

  const change = useMutation({
    mutationFn: () => ensureOk(api.POST("/api/v1/auth/password", { body: { current_password: current, new_password: next } })),
    onSuccess: () => {
      setCurrent("");
      setNext("");
      setConfirm("");
      setDone(true);
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
    },
  });

  const mismatch = confirm.length > 0 && confirm !== next;
  const fieldError = change.error instanceof ApiError ? change.error.fields.new_password?.join(" ") : undefined;

  function submit(event: FormEvent) {
    event.preventDefault();
    setDone(false);
    change.mutate();
  }

  return (
    <Panel title="Change password">
      <form onSubmit={submit} className="grid gap-4 p-5">
        {done && <Alert tone="info">Password changed. Your other devices were signed out.</Alert>}
        {change.error && !fieldError && <Alert>{errorMessage(change.error)}</Alert>}
        <Field label="Current password" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          hint="At least 8 characters, not a common password."
          error={fieldError}
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
        <Field
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          required
          error={mismatch ? "The passwords don't match." : undefined}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        <Button type="submit" busy={change.isPending} disabled={!current || !next || next !== confirm} className="justify-self-start">
          Change password
        </Button>
      </form>
    </Panel>
  );
}
