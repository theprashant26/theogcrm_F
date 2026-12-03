import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BellOff, BellRing, Smartphone } from "lucide-react";
import { useState, type FormEvent } from "react";

import { api, ensureOk, unwrap } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import type { NotificationSettings, NotificationSettingsUpdate } from "../../api/types";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { Field } from "../../design-system/Field";
import { Alert, Chip, PageHeader, Panel } from "../../design-system/Panel";
import { describeDevice, timeAgo } from "../../lib/format";
import { pushErrorText, pushState, turnOff, turnOn, type PushState } from "../../lib/push";
import { SETTINGS_KEY, useNotificationSettings } from "./usePushSync";

const STATE_TEXT: Record<PushState, string> = {
  unsupported: "This browser can't show alerts. Chrome, Edge, Firefox and Safari can.",
  "needs-install":
    "On iPhone and iPad, alerts work once OG CRM is on your home screen: tap Share, then Add to Home Screen, and open it from there.",
  "not-ready": "Push alerts aren't set up on this server yet. Notifications still appear in the bell.",
  blocked: "Alerts are blocked for this site. Allow them in the site settings next to the address bar, then reload.",
  off: "Alerts are off in this browser. Turn them on to hear about new leads, follow-ups and visits even when OG CRM is closed.",
  on: "This browser gets alerts, even when OG CRM is closed.",
};

const hhmm = (value: string | null | undefined) => (value ? value.slice(0, 5) : "");

export function NotificationSettingsPage() {
  const settings = useNotificationSettings();
  return (
    <>
      <PageHeader
        title="Notifications"
        description="Everything shows in the bell. Choose what also reaches you as an alert on this browser and your other signed-in devices."
      />
      {settings.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : settings.error ? (
        <Alert>{errorMessage(settings.error)}</Alert>
      ) : (
        <div className="grid gap-6">
          <ThisBrowser settings={settings.data} />
          <Kinds settings={settings.data} />
          <QuietHours key={`${settings.data.quiet_start}-${settings.data.quiet_end}`} settings={settings.data} />
          <Devices settings={settings.data} />
        </div>
      )}
    </>
  );
}

function useSaveSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: NotificationSettingsUpdate) => unwrap(api.PUT("/api/v1/notifications/settings", { body })),
    onSuccess: (saved) => queryClient.setQueryData(SETTINGS_KEY, saved),
  });
}

function ThisBrowser({ settings }: { settings: NotificationSettings }) {
  const queryClient = useQueryClient();
  const state = pushState(settings);
  const refresh = () => queryClient.invalidateQueries({ queryKey: SETTINGS_KEY });
  const enable = useMutation({ mutationFn: () => turnOn(settings.vapid_public_key), onSuccess: refresh });
  const disable = useMutation({ mutationFn: turnOff, onSuccess: refresh });
  const test = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/notifications/test")),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const error = enable.error ?? disable.error ?? test.error;

  return (
    <Panel title="This browser">
      <div className="grid gap-4 p-5">
        <div className="flex items-start gap-3">
          <span className={cx("grid size-10 shrink-0 place-items-center rounded-lg", state === "on" ? "bg-primary-soft text-primary" : "bg-canvas text-muted")}>
            {state === "on" ? <BellRing className="size-5" /> : <BellOff className="size-5" />}
          </span>
          <p className="pt-2 text-sm text-ink">{STATE_TEXT[state]}</p>
        </div>
        {error && <Alert>{pushErrorText(error, errorMessage)}</Alert>}
        {test.data && (
          <Alert tone="info">
            Sent.{" "}
            {test.data.devices > 0
              ? `It should appear on ${test.data.devices === 1 ? "this browser" : `${test.data.devices} browsers`} in a few seconds, and in the bell.`
              : "No browser gets alerts yet, so it's only in the bell."}
          </Alert>
        )}
        <div className="flex flex-wrap gap-2">
          {state === "off" && (
            <Button busy={enable.isPending} onClick={() => enable.mutate()}>
              Turn on alerts
            </Button>
          )}
          {state === "on" && (
            <Button variant="secondary" busy={disable.isPending} onClick={() => disable.mutate()}>
              Turn off for this browser
            </Button>
          )}
          <Button variant={state === "on" ? "primary" : "secondary"} busy={test.isPending} onClick={() => test.mutate()}>
            Send me a test
          </Button>
        </div>
      </div>
    </Panel>
  );
}

function Kinds({ settings }: { settings: NotificationSettings }) {
  const save = useSaveSettings();
  return (
    <Panel title="What to alert me about">
      <ul className="divide-y divide-line">
        {settings.kinds.map((kind) => (
          <li key={kind.key} className="flex items-start justify-between gap-4 px-5 py-3.5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">{kind.label}</p>
              <p className="text-[13px] text-muted">{kind.help}</p>
            </div>
            <label className="flex shrink-0 cursor-pointer items-center gap-2 pt-0.5 text-[13px] text-muted">
              <span className="hidden sm:inline">{kind.push ? "Alert" : "Bell only"}</span>
              <input
                type="checkbox"
                role="switch"
                aria-label={`Alert me: ${kind.label}`}
                className="peer sr-only"
                checked={kind.push}
                disabled={save.isPending}
                onChange={(e) => save.mutate({ push: { [kind.key]: e.target.checked } })}
              />
              <span
                aria-hidden="true"
                className="relative h-6 w-10 rounded-full bg-line transition-colors peer-checked:bg-primary peer-focus-visible:outline-2 peer-focus-visible:outline-primary/40 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-surface after:shadow after:transition-transform peer-checked:after:translate-x-4"
              />
            </label>
          </li>
        ))}
      </ul>
      {save.error && (
        <div className="px-5 pb-4">
          <Alert>{errorMessage(save.error)}</Alert>
        </div>
      )}
    </Panel>
  );
}

function QuietHours({ settings }: { settings: NotificationSettings }) {
  const save = useSaveSettings();
  const [start, setStart] = useState(hhmm(settings.quiet_start));
  const [end, setEnd] = useState(hhmm(settings.quiet_end));
  const fields = save.error instanceof ApiError ? save.error.fields : {};
  const on = Boolean(settings.quiet_start && settings.quiet_end);

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate({ quiet_start: start || null, quiet_end: end || null });
  }

  return (
    <Panel title="Quiet hours">
      <form onSubmit={submit} className="@container grid gap-4 p-5">
        <p className="text-sm text-muted">
          No alerts between these times, in your own time zone. Notifications still collect in the bell.
          {on && ` Now: ${hhmm(settings.quiet_start)} to ${hhmm(settings.quiet_end)}.`}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="From" type="time" className="w-36" value={start} onChange={(e) => setStart(e.target.value)} />
          <Field label="Until" type="time" className="w-36" value={end} error={fields.quiet_end?.join(" ")} onChange={(e) => setEnd(e.target.value)} />
          <Button type="submit" variant="secondary" busy={save.isPending} disabled={!start !== !end} className="mb-0.5">
            Save
          </Button>
          {on && (
            <Button
              variant="ghost"
              className="mb-0.5"
              onClick={() => {
                setStart("");
                setEnd("");
                save.mutate({ quiet_start: null, quiet_end: null });
              }}
            >
              Turn off
            </Button>
          )}
        </div>
        {save.error && Object.keys(fields).length === 0 && <Alert>{errorMessage(save.error)}</Alert>}
      </form>
    </Panel>
  );
}

function Devices({ settings }: { settings: NotificationSettings }) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: (id: string) => ensureOk(api.DELETE("/api/v1/push-subscriptions/{subscription_id}", { params: { path: { subscription_id: id } } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SETTINGS_KEY }),
  });
  if (settings.devices.length === 0) return null;
  return (
    <Panel title="Browsers that get alerts">
      <ul className="divide-y divide-line">
        {settings.devices.map((device) => (
          <li key={device.id} className="flex items-center gap-3 px-5 py-3">
            <Smartphone className="size-5 shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
                {describeDevice(device.user_agent, "web")}
                {device.current && <Chip tone="primary">This browser</Chip>}
              </p>
              <p className="text-[13px] text-muted">
                Turned on {timeAgo(device.created_at)}
                {device.last_success_at && ` · last alert ${timeAgo(device.last_success_at)}`}
              </p>
            </div>
            {!device.current && (
              <Button size="sm" variant="ghost" busy={remove.isPending && remove.variables === device.id} onClick={() => remove.mutate(device.id)}>
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
