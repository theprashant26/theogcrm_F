import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { api, unwrap } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import type { Availability } from "../../api/types";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { Field } from "../../design-system/Field";
import { Alert, PageHeader, Panel } from "../../design-system/Panel";
import { DAYS } from "../../lib/distribution";
import { fromLocalInput, shortDateTime, toLocalInput } from "../../lib/leads";

export function AvailabilityPage() {
  const availability = useQuery({ queryKey: ["availability"], queryFn: () => unwrap(api.GET("/api/v1/availability/me")) });
  return (
    <>
      <PageHeader title="My availability" description="Lead distribution skips you while you're away or off shift." />
      {availability.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : availability.error ? (
        <Alert>{errorMessage(availability.error)}</Alert>
      ) : (
        <AvailabilityForm key={JSON.stringify(availability.data)} value={availability.data} />
      )}
    </>
  );
}

function AvailabilityForm({ value }: { value: Availability }) {
  const queryClient = useQueryClient();
  const [awayUntil, setAwayUntil] = useState(toLocalInput(value.away_until));
  const [days, setDays] = useState<number[]>(value.work_days ?? []);
  const [start, setStart] = useState(value.work_start?.slice(0, 5) ?? "");
  const [end, setEnd] = useState(value.work_end?.slice(0, 5) ?? "");

  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PUT("/api/v1/availability/me", {
          body: { away_until: fromLocalInput(awayUntil), work_days: days, work_start: start || null, work_end: end || null },
        }),
      ),
    onSuccess: (data) => queryClient.setQueryData(["availability"], data),
  });
  const fields = save.error instanceof ApiError ? save.error.fields : {};
  const away = value.away_until && new Date(value.away_until) > new Date();

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-2">
      <Panel title="Right now">
        <div className="grid gap-4 p-5">
          <p className={cx("text-lg font-medium", away ? "text-warning" : "text-success")}>
            {away ? `Away until ${shortDateTime(value.away_until!)}` : "Taking new leads"}
          </p>
          <Field label="Away until" type="datetime-local" hint="On leave or out of the field. Leave empty when you're back." value={awayUntil} onChange={(e) => setAwayUntil(e.target.value)} />
          {awayUntil && (
            <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setAwayUntil("")}>
              I'm back
            </Button>
          )}
        </div>
      </Panel>
      <Panel title="Working hours">
        <div className="grid gap-4 p-5">
          <div className="grid gap-2">
            <p className="text-sm font-medium text-ink">Days</p>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((d, i) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={days.includes(i)}
                  onClick={() => setDays((list) => (list.includes(i) ? list.filter((x) => x !== i) : [...list, i]))}
                  className={cx(
                    "h-9 w-12 rounded-lg border text-sm font-medium",
                    days.includes(i) ? "border-primary bg-primary-soft text-primary" : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  {d}
                </button>
              ))}
            </div>
            <p className="text-[13px] text-muted">None selected means every day.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="From" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            <Field label="Until" type="time" error={fields.work_end?.join(" ")} value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
      </Panel>
      <div className="flex items-center gap-3 lg:col-span-2">
        <Button type="submit" busy={save.isPending}>
          Save
        </Button>
        {save.isSuccess && <span className="text-sm text-success">Saved.</span>}
        {save.error && Object.keys(fields).length === 0 && <span className="text-sm text-danger">{errorMessage(save.error)}</span>}
      </div>
    </form>
  );
}
