import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { api, unwrap, unwrapPage } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { LeadSource, TryResult } from "../../api/types";
import { Button } from "../../design-system/Button";
import { Textarea } from "../../design-system/Inputs";
import { Alert, Panel } from "../../design-system/Panel";
import { formatPhone, timeAgo } from "../../lib/format";
import { parseSample } from "../../lib/intake";

const AUTO = "__auto";
const OFF = "__off";
const sameMapping = (a: Record<string, string>, b: Record<string, string>) =>
  JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

/** Which incoming field fills which CRM field, tried live on a real or pasted sample. */
export function FieldMatching({ source }: { source: LeadSource }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Record<string, string>>(source.mapping);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [pastedPayload, setPastedPayload] = useState<Record<string, unknown> | null>(null);

  const crmFields = useQuery({ queryKey: ["intake-fields"], queryFn: () => unwrap(api.GET("/api/v1/intake/fields")), staleTime: Infinity });
  const latest = useQuery({
    queryKey: ["lead-source-events", source.id, "latest"],
    queryFn: () =>
      unwrapPage(api.GET("/api/v1/lead-sources/{source_id}/events", { params: { path: { source_id: source.id }, query: { limit: 1 } } })),
  });
  const latestEvent = latest.data?.data[0];
  const payload = pastedPayload ?? (latestEvent?.payload as Record<string, unknown> | undefined) ?? null;

  const tried = useQuery({
    queryKey: ["lead-source-try", source.id, payload, draft],
    queryFn: () =>
      unwrap(api.POST("/api/v1/lead-sources/{source_id}/try", { params: { path: { source_id: source.id } }, body: { payload, mapping: draft } })),
    enabled: payload !== null,
    placeholderData: keepPreviousData,
  });
  const save = useMutation({
    mutationFn: () => unwrap(api.PATCH("/api/v1/lead-sources/{source_id}", { params: { path: { source_id: source.id } }, body: { mapping: draft } })),
    onSuccess: (saved) => queryClient.setQueryData(["lead-source", source.id], saved),
  });

  const parsed = pasted ? parseSample(pasted) : null;
  const result = tried.data;
  const incoming = Object.keys(result?.fields ?? {});
  const dirty = !sameMapping(draft, source.mapping);

  function choose(field: string, value: string) {
    setDraft((d) => {
      const next = { ...d };
      if (value === AUTO) delete next[field];
      else next[field] = value === OFF ? "" : value;
      return next;
    });
  }

  return (
    <Panel
      title="Field matching"
      action={
        <Button size="sm" variant="ghost" onClick={() => setPasting((p) => !p)}>
          {pasting ? "Close" : "Paste a sample"}
        </Button>
      }
    >
      <div className="@container grid gap-5 p-5">
        <p className="text-sm text-muted">
          Common names like “Mobile No”, “full_name” or “utm_campaign” are matched on their own. Choose here when a sender uses its own names.
          Anything not matched is still kept on the lead.
        </p>

        {pasting && (
          <div className="grid gap-2">
            <Textarea
              label="What the sender posts"
              rows={5}
              placeholder={'{"cust_name": "Neha", "cust_mobile": "9876543210", "proj": "Skyline Towers"}'}
              value={pasted}
              error={parsed && !parsed.ok ? parsed.message : undefined}
              onChange={(e) => setPasted(e.target.value)}
              className="font-mono"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={!parsed?.ok}
                onClick={() => {
                  if (!parsed?.ok) return;
                  setPastedPayload(parsed.payload);
                  setPasting(false);
                }}
              >
                Use this sample
              </Button>
              {pastedPayload && (
                <Button size="sm" variant="ghost" onClick={() => setPastedPayload(null)}>
                  Back to the latest lead
                </Button>
              )}
            </div>
          </div>
        )}

        {payload === null ? (
          <Alert tone="info">
            {latest.isPending ? "Loading…" : "Nothing has arrived yet. Send a test lead, or paste a sample of what the sender posts, to check the matching."}
          </Alert>
        ) : (
          <p className="text-[13px] text-muted">
            {pastedPayload
              ? "Trying your pasted sample."
              : `Trying the latest lead received${latestEvent ? `, ${timeAgo(latestEvent.created_at)}` : ""}.`}
          </p>
        )}
        {tried.error && <Alert>{errorMessage(tried.error)}</Alert>}

        <div className="grid gap-x-6 gap-y-3 @3xl:grid-cols-2">
          {(crmFields.data?.fields ?? []).map(({ key, label }) => {
            const choice = draft[key];
            const value = choice === undefined ? AUTO : choice === "" ? OFF : choice;
            const guessed = result?.mapping[key];
            return (
              <div key={key} className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)] items-center gap-3">
                <label htmlFor={`map-${key}`} className="text-sm text-ink">
                  {label}
                </label>
                <div className="min-w-0">
                  <select
                    id={`map-${key}`}
                    value={value}
                    onChange={(e) => choose(key, e.target.value)}
                    className="h-9 w-full min-w-0 rounded-lg border border-line bg-surface px-2.5 text-sm text-ink focus:border-primary focus:outline-2 focus:outline-primary/25"
                  >
                    <option value={AUTO}>{choice === undefined && guessed ? `Guess: ${guessed}` : "Guess"}</option>
                    <option value={OFF}>Don't use</option>
                    {[...new Set([...incoming, ...(choice ? [choice] : [])])].map((k) => (
                      <option key={k} value={k}>
                        {k}
                        {result && !(k in result.fields) ? " (not in this sample)" : ""}
                      </option>
                    ))}
                  </select>
                  {result?.values[key] ? <p className="mt-0.5 truncate text-[13px] text-muted">“{result.values[key]}”</p> : null}
                </div>
              </div>
            );
          })}
        </div>

        {result && <TryOutcome result={result} />}

        <div className="flex items-center gap-3">
          <Button busy={save.isPending} disabled={!dirty} onClick={() => save.mutate()}>
            Save matching
          </Button>
          {dirty && (
            <Button variant="ghost" onClick={() => setDraft(source.mapping)}>
              Undo changes
            </Button>
          )}
          {save.isSuccess && !dirty && <span className="text-sm text-muted">Saved. Replay failed leads below to use it.</span>}
          {save.error && <span className="text-sm text-danger">{errorMessage(save.error)}</span>}
        </div>
      </div>
    </Panel>
  );
}

function TryOutcome({ result }: { result: TryResult }) {
  const extras = Object.keys(result.extras);
  const rows: [string, string][] = [
    ["Name", result.values.name || "—"],
    ["Phone", result.phone ? formatPhone(result.phone) : "—"],
    ["Email", result.email || "—"],
    ["Project", result.project?.name ?? "None"],
  ];
  return (
    <div className="grid gap-3 rounded-lg border border-line bg-canvas p-4">
      <p className="text-sm font-medium text-ink">This sample would be saved as</p>
      <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
        {rows.map(([term, value]) => (
          <div key={term} className="flex gap-2">
            <dt className="w-16 shrink-0 text-muted">{term}</dt>
            <dd className="min-w-0 truncate text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      {extras.length > 0 && <p className="text-[13px] text-muted">Also kept on the lead: {extras.join(", ")}</p>}
      {result.spam && <Alert>Looks like spam: the hidden form field is filled. It would be ignored.</Alert>}
      {result.problems.map((p) => (
        <Alert key={p}>{p} It would fail until this is fixed.</Alert>
      ))}
      {result.warnings.map((w) => (
        <Alert key={w} tone="info">
          {w}
        </Alert>
      ))}
    </div>
  );
}
