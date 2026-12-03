import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Bookmark, Users } from "lucide-react";
import { useState, type FormEvent } from "react";

import { api, ensureOk, unwrap } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import type { LeadFilters, SavedView, Source, StageCategory } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Button } from "../../design-system/Button";
import { Field } from "../../design-system/Field";
import { Alert } from "../../design-system/Panel";
import { can, scopeOf } from "../../lib/can";
import { CATEGORY_LABEL, SOURCE_LABEL } from "../../lib/leads";
import { FOLLOW_UPS, SORTS, canShareViews, clearedFilters, type FollowUp, type LeadSearch, type Sort } from "../../lib/leadFilters";
import type { LeadQuery } from "../../lib/leadViews";
import { useLeadOptions } from "./useLeadOptions";

const CONTROL = "h-10 w-full min-w-0 rounded-lg border border-line bg-surface px-2.5 text-sm text-ink";

/** More ways to narrow the list. Each choice goes into the address. */
export function FilterPanel({ search }: { search: LeadSearch }) {
  const { me } = useSession();
  const navigate = useNavigate({ from: "/leads" });
  const { assignees } = useLeadOptions();
  const set = (change: Partial<LeadSearch>) => navigate({ search: (prev) => ({ ...prev, ...change }), replace: true });
  const seesOthers = scopeOf(me, "leads", "view") !== "own";

  return (
    <div className="@container mb-4 rounded-xl border border-line bg-surface p-4">
      <div className="grid gap-3 @lg:grid-cols-2 @3xl:grid-cols-4">
        {seesOthers && (
          <label className="grid gap-1 text-[13px] text-muted">
            Owner
            <select className={CONTROL} value={search.owner ?? ""} onChange={(e) => set({ owner: e.target.value || undefined })}>
              <option value="">Anyone</option>
              <option value="me">Me</option>
              <option value="none">Unassigned</option>
              {assignees
                .filter((a) => a.id !== me?.membership?.id)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label className="grid gap-1 text-[13px] text-muted">
          Open or closed
          <select className={CONTROL} value={search.status ?? ""} onChange={(e) => set({ status: (e.target.value || undefined) as LeadSearch["status"] })}>
            <option value="">Either</option>
            <option value="open">Open</option>
            <option value="closed">Closed (won, lost or disqualified)</option>
          </select>
        </label>
        <label className="grid gap-1 text-[13px] text-muted">
          Source
          <select className={CONTROL} value={search.source ?? ""} onChange={(e) => set({ source: (e.target.value || undefined) as Source | undefined })}>
            <option value="">Any source</option>
            {(Object.keys(SOURCE_LABEL) as Source[]).map((key) => (
              <option key={key} value={key}>
                {SOURCE_LABEL[key]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-[13px] text-muted">
          Stage group
          <select className={CONTROL} value={search.category ?? ""} onChange={(e) => set({ category: (e.target.value || undefined) as StageCategory | undefined })}>
            <option value="">Any</option>
            {(Object.keys(CATEGORY_LABEL) as StageCategory[]).map((key) => (
              <option key={key} value={key}>
                {CATEGORY_LABEL[key]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-[13px] text-muted">
          Follow-up
          <select className={CONTROL} value={search.follow_up ?? ""} onChange={(e) => set({ follow_up: (e.target.value || undefined) as FollowUp | undefined })}>
            <option value="">Any</option>
            {FOLLOW_UPS.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-[13px] text-muted">
          Arrived from
          <input type="date" className={CONTROL} value={search.from ?? ""} max={search.to} onChange={(e) => set({ from: e.target.value || undefined })} />
        </label>
        <label className="grid gap-1 text-[13px] text-muted">
          Arrived until
          <input type="date" className={CONTROL} value={search.to ?? ""} min={search.from} onChange={(e) => set({ to: e.target.value || undefined })} />
        </label>
        <label className="grid gap-1 text-[13px] text-muted">
          Sort
          <select className={CONTROL} value={search.sort ?? ""} onChange={(e) => set({ sort: (e.target.value || undefined) as Sort | undefined })}>
            <option value="">Newest first</option>
            {SORTS.filter(([key]) => key !== "next_follow_up_at" || search.follow_up).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="grid content-end gap-2 text-sm text-ink">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-[var(--og-primary)]" checked={Boolean(search.unworked)} onChange={(e) => set({ unworked: e.target.checked || undefined })} />
            Not worked yet
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-[var(--og-primary)]" checked={Boolean(search.qbd)} onChange={(e) => set({ qbd: e.target.checked || undefined })} />
            Qualified by delay
          </label>
        </div>
      </div>
      <div className="mt-3 flex justify-end">
        <Button size="sm" variant="ghost" onClick={() => set(clearedFilters())}>
          Clear filters
        </Button>
      </div>
    </div>
  );
}

/** Saves what's on screen as a view, or updates the saved view being looked at. */
export function SaveViewDialog({ query, current, onClose }: { query: LeadQuery; current: SavedView | null; onClose: () => void }) {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const navigate = useNavigate({ from: "/leads" });
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  const [mode, setMode] = useState<"new" | "update">(current?.mine ? "update" : "new");
  const filters = { ...query } as LeadFilters;
  const save = useMutation({
    mutationFn: () =>
      mode === "update" && current
        ? unwrap(api.PATCH("/api/v1/saved-views/{view_id}", { params: { path: { view_id: current.id } }, body: { filters } }))
        : unwrap(api.POST("/api/v1/saved-views", { body: { name, filters, shared } })),
    onSuccess: (view) => {
      queryClient.invalidateQueries({ queryKey: ["saved-views"] });
      navigate({ search: { saved: view.id } });
      onClose();
    },
  });
  const fields = save.error instanceof ApiError ? save.error.fields : {};

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <form onSubmit={submit} role="dialog" aria-label="Save this view" className="relative grid w-full max-w-sm gap-4 rounded-xl bg-surface p-5 shadow-2xl">
        <h2 className="text-[15px] font-semibold text-ink">Save this view</h2>
        {current?.mine && (
          <div className="grid gap-2 text-sm text-ink">
            <label className="flex items-center gap-2">
              <input type="radio" name="mode" className="size-4 accent-[var(--og-primary)]" checked={mode === "update"} onChange={() => setMode("update")} />
              Update “{current.name}”
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="mode" className="size-4 accent-[var(--og-primary)]" checked={mode === "new"} onChange={() => setMode("new")} />
              Save as a new view
            </label>
          </div>
        )}
        {mode === "new" && (
          <>
            <Field label="Name" required autoFocus maxLength={60} placeholder="Hot Meta leads this week" value={name} error={fields.name?.join(" ")} onChange={(e) => setName(e.target.value)} />
            {canShareViews(me) && (
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" className="size-4 accent-[var(--og-primary)]" checked={shared} onChange={(e) => setShared(e.target.checked)} />
                Share with everyone in the workspace
              </label>
            )}
            <p className="text-[13px] text-muted">Everyone still only sees the leads their own role allows. “Me” means whoever opens the view.</p>
          </>
        )}
        {save.error && Object.keys(fields).length === 0 && <Alert>{errorMessage(save.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={save.isPending} disabled={mode === "new" && !name.trim()}>
            Save
          </Button>
        </div>
      </form>
    </div>
  );
}

/** The saved view being looked at: who saved it, whether it's shared, and rename or delete. */
export function SavedViewBar({ view }: { view: SavedView }) {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const navigate = useNavigate({ from: "/leads" });
  const editable = view.mine || can(me, "workspace", "manage");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["saved-views"] });
  const rename = useMutation({
    mutationFn: (name: string) => unwrap(api.PATCH("/api/v1/saved-views/{view_id}", { params: { path: { view_id: view.id } }, body: { name } })),
    onSuccess: refresh,
  });
  const share = useMutation({
    mutationFn: () => unwrap(api.PATCH("/api/v1/saved-views/{view_id}", { params: { path: { view_id: view.id } }, body: { shared: !view.shared } })),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: () => ensureOk(api.DELETE("/api/v1/saved-views/{view_id}", { params: { path: { view_id: view.id } } })),
    onSuccess: () => {
      refresh();
      navigate({ search: {} });
    },
  });
  const error = rename.error ?? share.error ?? remove.error;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
      <span className="inline-flex items-center gap-1">
        {view.shared ? <Users className="size-3.5" /> : <Bookmark className="size-3.5" />}
        {view.shared ? `Shared view${view.mine ? "" : ` by ${view.owner.name}`}` : "Your saved view"}
      </span>
      {editable && (
        <>
          <button type="button" className="font-medium text-primary hover:underline" onClick={() => {
            const name = window.prompt("Rename this view", view.name);
            if (name?.trim()) rename.mutate(name.trim());
          }}>
            Rename
          </button>
          {view.mine && canShareViews(me) && (
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => share.mutate()}>
              {view.shared ? "Stop sharing" : "Share with everyone"}
            </button>
          )}
          <button type="button" className="font-medium text-danger hover:underline" onClick={() => window.confirm(`Delete the view “${view.name}”?`) && remove.mutate()}>
            Delete
          </button>
        </>
      )}
      {error && <span className="text-danger">{errorMessage(error)}</span>}
    </div>
  );
}
