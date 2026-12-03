import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import { api, unwrap } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import type { LeadSourceKind } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Button } from "../../design-system/Button";
import { Field } from "../../design-system/Field";
import { Alert, Chip, PageHeader, Panel } from "../../design-system/Panel";
import { can } from "../../lib/can";
import { timeAgo } from "../../lib/format";
import { KIND_INFO } from "../../lib/intake";
import { KIND_ICON } from "./kindIcons";

export function LeadSourcesPage() {
  const { me } = useSession();
  const [adding, setAdding] = useState(false);
  const allowed = can(me, "integrations", "manage");
  const sources = useQuery({ queryKey: ["lead-sources"], queryFn: () => unwrap(api.GET("/api/v1/lead-sources")), enabled: allowed });

  if (!allowed) {
    return (
      <>
        <PageHeader title="Lead sources" />
        <Alert tone="info">Your role doesn't include connecting lead sources.</Alert>
      </>
    );
  }

  const list = sources.data ?? [];
  return (
    <>
      <PageHeader
        title="Lead sources"
        description="Where leads come in from. Everything that arrives is kept first, so a lead that can't be saved straight away is never lost."
        action={
          !adding && (
            <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
              New source
            </Button>
          )
        }
      />
      {adding && <NewSource onCancel={() => setAdding(false)} />}

      {sources.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : sources.error ? (
        <Alert>{errorMessage(sources.error)}</Alert>
      ) : list.length === 0 ? (
        !adding && (
          <Panel>
            <div className="px-5 py-12 text-center">
              <p className="font-medium text-ink">No lead sources yet</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted">
                Connect your website, Meta lead forms, listing portals or anything that can send a web request.
              </p>
            </div>
          </Panel>
        )
      ) : (
        <ul className="grid gap-3">
          {list.map((source) => (
            <li key={source.id}>
              <Link
                to="/settings/lead-sources/$sourceId"
                params={{ sourceId: source.id }}
                className="flex items-center gap-4 rounded-xl border border-line bg-surface px-5 py-4 transition-colors hover:border-primary/40"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">{KIND_ICON[source.kind]}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">{source.name}</span>
                    <Chip>{KIND_INFO[source.kind].label}</Chip>
                    {!source.is_active && <Chip>Paused</Chip>}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted">
                    {source.last_event_at ? `Last lead ${timeAgo(source.last_event_at)}` : "Nothing received yet"}
                    {source.stats.total > 0 && ` · ${source.stats.total} in the last 7 days`}
                    {source.stats.failed > 0 && <span className="text-danger"> · {source.stats.failed} failed</span>}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function NewSource({ onCancel }: { onCancel: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<LeadSourceKind>("website");
  const [name, setName] = useState("");
  const create = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/lead-sources", { body: { kind, name } })),
    onSuccess: (source) => {
      queryClient.invalidateQueries({ queryKey: ["lead-sources"] });
      navigate({ to: "/settings/lead-sources/$sourceId", params: { sourceId: source.id } });
    },
  });
  const fields = create.error instanceof ApiError ? create.error.fields : {};

  function submit(event: FormEvent) {
    event.preventDefault();
    create.mutate();
  }

  return (
    <Panel title="New lead source" className="mb-6">
      <form onSubmit={submit} className="@container grid gap-5 p-5">
        {create.error && Object.keys(fields).length === 0 && <Alert>{errorMessage(create.error)}</Alert>}
        <fieldset className="grid gap-2 @xl:grid-cols-3">
          <legend className="mb-2 text-sm font-medium text-ink">What are you connecting?</legend>
          {(Object.keys(KIND_INFO) as LeadSourceKind[]).map((k) => (
            <label key={k} className="flex cursor-pointer gap-3 rounded-lg border border-line bg-surface p-3 has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
              <input type="radio" name="kind" className="mt-0.5 size-4 accent-[var(--og-primary)]" checked={kind === k} onChange={() => setKind(k)} />
              <span>
                <span className="block text-sm font-medium text-ink">{KIND_INFO[k].label}</span>
                <span className="block text-[13px] text-muted">{KIND_INFO[k].help}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Field
          label="Name"
          required
          placeholder={kind === "meta" ? "Facebook: Skyline Homes page" : kind === "website" ? "skylinetowers.in contact form" : "99acres feed"}
          error={fields.name?.join(" ")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="max-w-md"
        />
        <div className="flex gap-2">
          <Button type="submit" busy={create.isPending}>
            Create
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Panel>
  );
}
