import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { useState, type FormEvent } from "react";

import { api, ensureOk, unwrap } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import type { LeadSource, LeadSourceUpdate, Source } from "../../api/types";
import { Button } from "../../design-system/Button";
import { Field } from "../../design-system/Field";
import { Select } from "../../design-system/Inputs";
import { Alert, Chip, Panel } from "../../design-system/Panel";
import { timeAgo } from "../../lib/format";
import { KIND_INFO, curlExample, embedCode } from "../../lib/intake";
import { SOURCE_LABEL } from "../../lib/leads";
import { useLeadOptions } from "../leads/useLeadOptions";
import { CopyBox } from "./CopyBox";
import { FieldMatching } from "./FieldMatching";
import { KIND_ICON } from "./kindIcons";
import { SourceEvents } from "./SourceEvents";

function useSaveSource(source: LeadSource) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: LeadSourceUpdate) =>
      unwrap(api.PATCH("/api/v1/lead-sources/{source_id}", { params: { path: { source_id: source.id } }, body })),
    onSuccess: (saved) => {
      queryClient.setQueryData(["lead-source", source.id], saved);
      queryClient.invalidateQueries({ queryKey: ["lead-sources"] });
    },
  });
}

export function LeadSourcePage() {
  const { sourceId } = useParams({ from: "/app/settings/lead-sources/$sourceId" });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const source = useQuery({
    queryKey: ["lead-source", sourceId],
    queryFn: () => unwrap(api.GET("/api/v1/lead-sources/{source_id}", { params: { path: { source_id: sourceId } } })),
  });
  const remove = useMutation({
    mutationFn: () => ensureOk(api.DELETE("/api/v1/lead-sources/{source_id}", { params: { path: { source_id: sourceId } } })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lead-sources"] });
      navigate({ to: "/settings/lead-sources" });
    },
  });

  const back = (
    <Link to="/settings/lead-sources" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
      <ArrowLeft className="size-4" /> Lead sources
    </Link>
  );
  if (source.isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (source.error) {
    return (
      <>
        {back}
        <Alert>{errorMessage(source.error)}</Alert>
      </>
    );
  }
  const s = source.data;

  return (
    <>
      {back}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">{KIND_ICON[s.kind]}</span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">{s.name}</h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted">
              {KIND_INFO[s.kind].label}
              {!s.is_active && <Chip>Paused</Chip>}
              <span>· {s.last_event_at ? `last lead ${timeAgo(s.last_event_at)}` : "nothing received yet"}</span>
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <PauseButton source={s} />
          <Button
            variant="danger"
            busy={remove.isPending}
            onClick={() => {
              if (window.confirm(`Delete ${s.name}? Its address stops working at once. Leads it already brought in stay.`)) remove.mutate();
            }}
          >
            Delete
          </Button>
        </div>
      </div>
      {remove.error && (
        <div className="mb-4">
          <Alert>{errorMessage(remove.error)}</Alert>
        </div>
      )}
      {!s.is_active && (
        <div className="mb-4">
          <Alert tone="info">Paused: anything that arrives is kept as ignored, and can be replayed once you turn it back on.</Alert>
        </div>
      )}

      <div className="grid gap-6">
        {s.kind === "meta" ? <MetaPanel source={s} /> : <AddressPanel source={s} />}
        <SettingsPanel key={s.id} source={s} />
        <FieldMatching source={s} />
        <SourceEvents source={s} />
      </div>
    </>
  );
}

function PauseButton({ source }: { source: LeadSource }) {
  const save = useSaveSource(source);
  return (
    <Button variant="secondary" busy={save.isPending} onClick={() => save.mutate({ is_active: !source.is_active })}>
      {source.is_active ? "Pause" : "Turn on"}
    </Button>
  );
}

function AddressPanel({ source }: { source: LeadSource }) {
  const queryClient = useQueryClient();
  const rotate = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/lead-sources/{source_id}/rotate-key", { params: { path: { source_id: source.id } } })),
    onSuccess: (saved) => queryClient.setQueryData(["lead-source", source.id], saved),
  });
  return (
    <Panel
      title={source.kind === "website" ? "Put it on your website" : "Where to send leads"}
      action={
        <Button
          size="sm"
          variant="ghost"
          icon={<RefreshCw className="size-4" />}
          busy={rotate.isPending}
          onClick={() => {
            if (window.confirm("Make a new address? The old one stops working at once, so update everything that uses it.")) rotate.mutate();
          }}
        >
          New address
        </Button>
      }
    >
      <div className="grid gap-5 p-5">
        {rotate.error && <Alert>{errorMessage(rotate.error)}</Alert>}
        <CopyBox
          label="Address"
          value={source.url}
          hint="Keep it private: anyone with this address can send leads. JSON, form posts, a list of up to 100 leads, or plain URL parameters all work."
        />
        {source.kind === "website" ? (
          <CopyBox
            label="A form you can paste into any page"
            value={embedCode(source.url)}
            multiline
            hint="Style it like the rest of your site. Your own form works too: point its action at the address above."
          />
        ) : (
          <CopyBox label="Try it from a terminal" value={curlExample(source.url)} multiline />
        )}
      </div>
    </Panel>
  );
}

function MetaPanel({ source }: { source: LeadSource }) {
  const queryClient = useQueryClient();
  const meta = source.meta!;
  const [pageId, setPageId] = useState(meta.page_id);
  const [token, setToken] = useState("");
  const save = useSaveSource(source);
  const sync = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/lead-sources/{source_id}/meta/sync", { params: { path: { source_id: source.id } } })),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["lead-source", source.id] });
      queryClient.invalidateQueries({ queryKey: ["lead-source-events", source.id] });
    },
  });
  const fields = save.error instanceof ApiError ? save.error.fields : {};
  const connected = Boolean(meta.page_id && meta.has_token);

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate({ page_id: pageId, ...(token ? { page_token: token } : {}) }, { onSuccess: () => setToken("") });
  }

  return (
    <Panel
      title="Facebook and Instagram lead forms"
      action={
        connected && (
          <Button size="sm" variant="secondary" icon={<RefreshCw className="size-4" />} busy={sync.isPending} onClick={() => sync.mutate()}>
            Fetch now
          </Button>
        )
      }
    >
      <div className="@container grid gap-5 p-5">
        <p className="text-sm text-ink">
          {connected ? (
            <>
              Connected to <strong className="font-semibold">{meta.page_name || `page ${meta.page_id}`}</strong>.{" "}
              <span className="text-muted">
                {meta.last_sync_at ? `Last checked ${timeAgo(meta.last_sync_at)}.` : "Not checked yet."} New leads are fetched every 15 minutes as well.
              </span>
            </>
          ) : (
            <span className="text-muted">Not connected yet. Add the page id and a page access token with the leads_retrieval permission.</span>
          )}
        </p>
        {meta.last_sync_error && <Alert>Last check failed: {meta.last_sync_error}</Alert>}
        {sync.data && (
          <Alert tone="info">
            Found {sync.data.found} {sync.data.found === 1 ? "lead" : "leads"}; {sync.data.new} new
            {sync.data.retried ? `, ${sync.data.retried} failed ones tried again` : ""}.
          </Alert>
        )}
        {sync.error && <Alert>{errorMessage(sync.error)}</Alert>}

        <form onSubmit={submit} className="grid gap-4 @xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] @xl:items-end">
          <Field label="Page id" inputMode="numeric" value={pageId} error={fields.page_id?.join(" ")} onChange={(e) => setPageId(e.target.value.trim())} />
          <Field
            label="Page access token"
            type="password"
            autoComplete="off"
            placeholder={meta.has_token ? "Saved. Paste a new one to replace it." : "EAAB…"}
            value={token}
            error={fields.page_token?.join(" ")}
            onChange={(e) => setToken(e.target.value)}
          />
          <Button type="submit" busy={save.isPending} disabled={pageId === meta.page_id && !token} className="h-11">
            {connected ? "Update" : "Connect"}
          </Button>
        </form>
        {save.error && Object.keys(fields).length === 0 && <Alert>{errorMessage(save.error)}</Alert>}

        <details className="rounded-lg border border-line px-4 py-3 text-sm">
          <summary className="cursor-pointer font-medium text-ink">Instant delivery (webhook)</summary>
          <div className="mt-3 grid gap-3">
            {meta.webhook_ready ? (
              <p className="text-muted">
                In your Meta app, subscribe the page to <strong className="text-ink">leadgen</strong> with this callback address and the server's verify token.
              </p>
            ) : (
              <Alert tone="info">
                This server isn't set up for Meta webhooks yet (META_APP_SECRET and META_VERIFY_TOKEN). Until it is, leads still arrive through the
                15-minute check.
              </Alert>
            )}
            <CopyBox label="Callback address" value={meta.webhook_url} />
          </div>
        </details>
      </div>
    </Panel>
  );
}

function SettingsPanel({ source }: { source: LeadSource }) {
  const { projects } = useLeadOptions();
  const save = useSaveSource(source);
  const [form, setForm] = useState({
    name: source.name,
    project_id: source.project?.id ?? "",
    lead_source: source.lead_source,
    source_detail: source.source_detail,
    auto_assign: source.auto_assign,
    redirect_url: source.redirect_url,
    allowed_origins: source.allowed_origins.join(", "),
  });
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const fields = save.error instanceof ApiError ? save.error.fields : {};
  const fieldError = (key: string) => fields[key]?.join(" ");

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate({
      name: form.name,
      project_id: form.project_id || null,
      lead_source: form.lead_source,
      source_detail: form.source_detail,
      auto_assign: form.auto_assign,
      ...(source.kind === "website"
        ? { redirect_url: form.redirect_url, allowed_origins: form.allowed_origins.split(/[\s,]+/).filter(Boolean) }
        : {}),
    });
  }

  return (
    <Panel title="How its leads are saved">
      <form onSubmit={submit} className="@container grid gap-5 p-5">
        {save.error && Object.keys(fields).length === 0 && <Alert>{errorMessage(save.error)}</Alert>}
        {save.isSuccess && <Alert tone="info">Saved.</Alert>}
        <div className="grid gap-4 @xl:grid-cols-2">
          <Field label="Name" required value={form.name} error={fieldError("name")} onChange={(e) => set({ name: e.target.value })} />
          <Select label="Project" value={form.project_id} error={fieldError("project_id")} onChange={(e) => set({ project_id: e.target.value })}>
            <option value="">Only when the lead names one</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Select label="Show the source as" value={form.lead_source} onChange={(e) => set({ lead_source: e.target.value as Source })}>
            {(Object.keys(SOURCE_LABEL) as Source[]).map((key) => (
              <option key={key} value={key}>
                {SOURCE_LABEL[key]}
              </option>
            ))}
          </Select>
          <Field
            label="Campaign or form"
            placeholder="Used when the lead doesn't say"
            value={form.source_detail}
            error={fieldError("source_detail")}
            onChange={(e) => set({ source_detail: e.target.value })}
          />
          {source.kind === "website" && (
            <>
              <Field
                label="After sending, take visitors to"
                type="url"
                placeholder="https://www.example.com/thank-you"
                hint="Leave empty for a simple thank-you page."
                value={form.redirect_url}
                error={fieldError("redirect_url")}
                onChange={(e) => set({ redirect_url: e.target.value })}
              />
              <Field
                label="Only accept from these sites"
                placeholder="https://www.example.com"
                hint="Separate with commas. Leave empty to accept from any site."
                value={form.allowed_origins}
                error={fieldError("allowed_origins")}
                onChange={(e) => set({ allowed_origins: e.target.value })}
              />
            </>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="size-4 accent-[var(--og-primary)]" checked={form.auto_assign} onChange={(e) => set({ auto_assign: e.target.checked })} />
          Hand new leads to the distribution rules
          <span className="text-muted">(otherwise they wait unassigned)</span>
        </label>
        <div>
          <Button type="submit" busy={save.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Panel>
  );
}
