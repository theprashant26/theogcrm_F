import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useState, type FormEvent } from "react";

import { api, ensureOk, unwrap, unwrapPage } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import type { AssignmentRule, AssignmentRuleInput, Source, Strategy } from "../../api/types";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { Field } from "../../design-system/Field";
import { Select } from "../../design-system/Inputs";
import { Alert, Panel } from "../../design-system/Panel";
import { DAYS, STRATEGIES } from "../../lib/distribution";
import { SOURCE_LABEL } from "../../lib/leads";
import { useLeadOptions } from "../leads/useLeadOptions";

type MemberRow = { member_id: string; name: string; is_active: boolean; daily_quota: string; daily_cap: string };

const hhmm = (value: string | null | undefined) => (value ? value.slice(0, 5) : "");
const num = (value: string) => (value.trim() ? Number(value) : null);

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        "h-8 rounded-full border px-3 text-[13px] font-medium transition-colors",
        on ? "border-primary bg-primary-soft text-primary" : "border-line bg-surface text-muted hover:text-ink",
      )}
    >
      {label}
    </button>
  );
}

export function RuleEditor({ rule, onDone }: { rule: AssignmentRule | null; onDone: () => void }) {
  const queryClient = useQueryClient();
  const { projects } = useLeadOptions();
  const people = useQuery({
    queryKey: ["members"],
    queryFn: () => unwrapPage(api.GET("/api/v1/members", { params: { query: { limit: 200 } } })),
  });

  const [name, setName] = useState(rule?.name ?? "");
  const [strategy, setStrategy] = useState<Strategy>(rule?.strategy ?? "round_robin");
  const [projectIds, setProjectIds] = useState<string[]>(rule?.projects.map((p) => p.id) ?? []);
  const [sources, setSources] = useState<Source[]>(rule?.sources ?? []);
  const [cities, setCities] = useState((rule?.cities ?? []).join(", "));
  const [days, setDays] = useState<number[]>(rule?.days ?? []);
  const [hoursStart, setHoursStart] = useState(hhmm(rule?.hours_start));
  const [hoursEnd, setHoursEnd] = useState(hhmm(rule?.hours_end));
  const [sticky, setSticky] = useState(rule?.sticky ?? true);
  const [sla, setSla] = useState(rule?.sla_minutes ? String(rule.sla_minutes) : "");
  const [maxMoves, setMaxMoves] = useState(rule?.max_reassignments ?? 1);
  const [fallbackId, setFallbackId] = useState(rule?.fallback_owner?.id ?? "");
  const [members, setMembers] = useState<MemberRow[]>(
    rule?.members.map((m) => ({
      member_id: m.member.id,
      name: m.member.name,
      is_active: m.is_active,
      daily_quota: m.daily_quota ? String(m.daily_quota) : "",
      daily_cap: m.daily_cap ? String(m.daily_cap) : "",
    })) ?? [],
  );
  const [adding, setAdding] = useState("");

  const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  const setRow = (id: string, change: Partial<MemberRow>) => setMembers((rows) => rows.map((r) => (r.member_id === id ? { ...r, ...change } : r)));
  const candidates = (people.data?.data ?? []).filter((m) => m.status === "active" && !members.some((r) => r.member_id === m.id));

  const save = useMutation({
    mutationFn: () => {
      const body: AssignmentRuleInput = {
        name,
        strategy,
        project_ids: projectIds,
        sources,
        cities: cities.split(",").map((c) => c.trim()).filter(Boolean),
        days,
        hours_start: hoursStart || null,
        hours_end: hoursEnd || null,
        sticky,
        sla_minutes: num(sla),
        max_reassignments: maxMoves,
        fallback_owner_id: fallbackId || null,
        members: members.map((m) => ({
          member_id: m.member_id,
          is_active: m.is_active,
          daily_quota: strategy === "weighted" ? num(m.daily_quota) : null,
          daily_cap: num(m.daily_cap),
        })),
      };
      return rule
        ? unwrap(api.PATCH("/api/v1/assignment-rules/{rule_id}", { params: { path: { rule_id: rule.id } }, body }))
        : unwrap(api.POST("/api/v1/assignment-rules", { body }));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assignment-rules"] });
      onDone();
    },
  });
  const remove = useMutation({
    mutationFn: () => ensureOk(api.DELETE("/api/v1/assignment-rules/{rule_id}", { params: { path: { rule_id: rule!.id } } })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assignment-rules"] });
      onDone();
    },
  });
  const fields = save.error instanceof ApiError ? save.error.fields : {};
  const fieldError = (key: string) => fields[key]?.join(" ");

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <Panel title={rule ? `Edit ${rule.name}` : "New rule"} className="mb-6">
      <form onSubmit={submit} className="@container grid gap-6 p-5">
        {(save.error || remove.error) && Object.keys(fields).length === 0 && <Alert>{errorMessage(save.error ?? remove.error)}</Alert>}
        <Field label="Name" required placeholder="Meta leads, weekdays" error={fieldError("name")} value={name} onChange={(e) => setName(e.target.value)} className="max-w-md" />

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium text-ink">How to share leads</legend>
          <div className="grid gap-2 @xl:grid-cols-2">
            {STRATEGIES.map((s) => (
              <label key={s.value} className="flex cursor-pointer gap-3 rounded-lg border border-line bg-surface p-3 has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                <input type="radio" name="strategy" className="mt-0.5 size-4 accent-[var(--og-primary)]" checked={strategy === s.value} onChange={() => setStrategy(s.value)} />
                <span>
                  <span className="block text-sm font-medium text-ink">{s.label}</span>
                  <span className="block text-[13px] text-muted">{s.help}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="grid gap-4">
          <legend className="text-sm font-medium text-ink">
            Which leads <span className="font-normal text-muted">(leave a group empty to match everything)</span>
          </legend>
          <div className="grid gap-2">
            <p className="text-[13px] text-muted">Projects</p>
            <div className="flex flex-wrap gap-2">
              {projects.map((p) => (
                <Toggle key={p.id} on={projectIds.includes(p.id)} label={p.name} onClick={() => setProjectIds((ids) => toggle(ids, p.id))} />
              ))}
              {projects.length === 0 && <span className="text-[13px] text-muted">No projects yet.</span>}
            </div>
          </div>
          <div className="grid gap-2">
            <p className="text-[13px] text-muted">Sources</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(SOURCE_LABEL) as Source[]).map((s) => (
                <Toggle key={s} on={sources.includes(s)} label={SOURCE_LABEL[s]} onClick={() => setSources((list) => toggle(list, s))} />
              ))}
            </div>
          </div>
          <div className="grid gap-2">
            <p className="text-[13px] text-muted">Days</p>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((d, i) => (
                <Toggle key={d} on={days.includes(i)} label={d} onClick={() => setDays((list) => toggle(list, i))} />
              ))}
            </div>
          </div>
          <div className="grid gap-4 @lg:grid-cols-3">
            <Field label="Cities" placeholder="Noida, Gurugram" hint="Separate with commas." value={cities} onChange={(e) => setCities(e.target.value)} />
            <Field label="From" type="time" error={fieldError("hours_start")} value={hoursStart} onChange={(e) => setHoursStart(e.target.value)} />
            <Field label="Until" type="time" hint="Overnight works, e.g. 20:00 to 09:00." error={fieldError("hours_end")} value={hoursEnd} onChange={(e) => setHoursEnd(e.target.value)} />
          </div>
        </fieldset>

        <fieldset className="grid gap-3">
          <legend className="text-sm font-medium text-ink">Who gets them</legend>
          {fieldError("members") && <p className="text-[13px] text-danger">{fieldError("members")}</p>}
          {members.length === 0 ? (
            <p className="text-sm text-muted">Nobody yet. Leads matching this rule will wait unassigned.</p>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {members.map((m) => (
                <li key={m.member_id} className="flex flex-wrap items-end gap-3 px-3 py-2.5">
                  <span className={cx("min-w-32 flex-1 self-center text-sm font-medium", m.is_active ? "text-ink" : "text-muted line-through")}>{m.name}</span>
                  {strategy === "weighted" && (
                    <Field label="Per day" type="number" min={1} placeholder="Share" className="w-24" value={m.daily_quota} onChange={(e) => setRow(m.member_id, { daily_quota: e.target.value })} />
                  )}
                  <Field label="Daily limit" type="number" min={1} placeholder="None" className="w-24" value={m.daily_cap} onChange={(e) => setRow(m.member_id, { daily_cap: e.target.value })} />
                  <Button size="sm" variant="secondary" onClick={() => setRow(m.member_id, { is_active: !m.is_active })}>
                    {m.is_active ? "Pause" : "Resume"}
                  </Button>
                  <button
                    type="button"
                    aria-label={`Remove ${m.name}`}
                    onClick={() => setMembers((rows) => rows.filter((r) => r.member_id !== m.member_id))}
                    className="grid size-8 place-items-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <Select label="Add a person" className="min-w-0 flex-1 @md:max-w-xs" value={adding} onChange={(e) => setAdding(e.target.value)}>
              <option value="">Choose…</option>
              {candidates.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.user.full_name}
                </option>
              ))}
            </Select>
            <Button
              variant="secondary"
              disabled={!adding}
              onClick={() => {
                const person = candidates.find((m) => m.id === adding);
                if (person) setMembers((rows) => [...rows, { member_id: person.id, name: person.user.full_name, is_active: true, daily_quota: "", daily_cap: "" }]);
                setAdding("");
              }}
            >
              Add
            </Button>
          </div>
          <p className="text-[13px] text-muted">Pausing keeps someone's numbers for when they're back. People who are away or off shift are skipped automatically.</p>
        </fieldset>

        <fieldset className="grid gap-4">
          <legend className="text-sm font-medium text-ink">Safety nets</legend>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" className="size-4 accent-[var(--og-primary)]" checked={sticky} onChange={(e) => setSticky(e.target.checked)} />
            Send returning contacts back to whoever handled them before
          </label>
          <div className="grid gap-4 @lg:grid-cols-3">
            <Field label="Move on if not worked within (minutes)" type="number" min={5} placeholder="Off" error={fieldError("sla_minutes")} value={sla} onChange={(e) => setSla(e.target.value)} />
            <Select label="How many times" disabled={!sla} value={maxMoves} onChange={(e) => setMaxMoves(Number(e.target.value))}>
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? "Once" : `Up to ${n} times`}
                </option>
              ))}
            </Select>
            <Select label="If nobody is free, give it to" error={fieldError("fallback_owner_id")} value={fallbackId} onChange={(e) => setFallbackId(e.target.value)}>
              <option value="">Nobody: leave it unassigned</option>
              {(people.data?.data ?? [])
                .filter((m) => m.status === "active")
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.user.full_name}
                  </option>
                ))}
            </Select>
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" busy={save.isPending} disabled={!name.trim()}>
            {rule ? "Save rule" : "Create rule"}
          </Button>
          <Button variant="secondary" onClick={onDone}>
            Cancel
          </Button>
          {rule && (
            <Button variant="danger" className="ml-auto" busy={remove.isPending} onClick={() => remove.mutate()}>
              Delete rule
            </Button>
          )}
        </div>
      </form>
    </Panel>
  );
}
