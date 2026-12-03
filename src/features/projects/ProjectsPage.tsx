import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Building2, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import { api, unwrap, unwrapPage } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import type { Project, ProjectInput } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Button } from "../../design-system/Button";
import { Field } from "../../design-system/Field";
import { Select, Textarea } from "../../design-system/Inputs";
import { Alert, Chip, PageHeader, Panel } from "../../design-system/Panel";
import { can } from "../../lib/can";

export function ProjectsPage() {
  const { me } = useSession();
  const [editing, setEditing] = useState<Project | "new" | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => unwrap(api.GET("/api/v1/projects")) });
  const canCreate = can(me, "projects", "create");
  const canEdit = can(me, "projects", "edit");
  const list = (projects.data ?? []).filter((p) => showArchived || p.status === "active");
  const archivedCount = (projects.data ?? []).filter((p) => p.status === "archived").length;

  return (
    <>
      <PageHeader
        title="Projects"
        description="What your leads enquire about. Every lead links to its project by id."
        action={
          canCreate &&
          editing === null && (
            <Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>
              New project
            </Button>
          )
        }
      />
      {editing !== null && (
        <ProjectForm key={editing === "new" ? "new" : editing.id} project={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
      )}

      {projects.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : projects.error ? (
        <Alert>{errorMessage(projects.error)}</Alert>
      ) : list.length === 0 ? (
        <Panel>
          <div className="px-5 py-12 text-center">
            <p className="font-medium text-ink">No projects yet</p>
            <p className="mt-1 text-sm text-muted">Add the developments or products your leads ask about.</p>
          </div>
        </Panel>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((project) => (
            <li key={project.id} className="flex flex-col rounded-xl border border-line bg-surface p-5">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
                  <Building2 className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-semibold text-ink">{project.name}</h2>
                  <p className="truncate text-[13px] text-muted">
                    {[project.category, project.city].filter(Boolean).join(" · ") || "No details yet"}
                  </p>
                </div>
                {project.status === "archived" && <Chip>Archived</Chip>}
              </div>
              {project.price_range && <p className="mt-3 text-sm text-ink">{project.price_range}</p>}
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3">
                <Link
                  to="/leads"
                  search={{ view: "open", project: project.id }}
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  {project.open_lead_count} open lead{project.open_lead_count === 1 ? "" : "s"}
                </Link>
                {canEdit && (
                  <Button variant="ghost" size="sm" onClick={() => setEditing(project)}>
                    Edit
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {archivedCount > 0 && (
        <button type="button" onClick={() => setShowArchived((v) => !v)} className="mt-4 text-sm font-medium text-muted hover:text-ink">
          {showArchived ? "Hide archived projects" : `Show ${archivedCount} archived`}
        </button>
      )}
    </>
  );
}

function ProjectForm({ project, onDone }: { project: Project | null; onDone: () => void }) {
  const queryClient = useQueryClient();
  const partners = useQuery({
    queryKey: ["members"],
    queryFn: () => unwrapPage(api.GET("/api/v1/members", { params: { query: { limit: 200 } } })),
    select: (page) => page.data.filter((m) => m.roles.some((r) => r.key === "partner")),
  });
  const [form, setForm] = useState({
    name: project?.name ?? "",
    code: project?.code ?? "",
    category: project?.category ?? "",
    city: project?.city ?? "",
    location: project?.location ?? "",
    price_range: project?.price_range ?? "",
    description: project?.description ?? "",
    pitch: project?.pitch ?? "",
    status: project?.status ?? "active",
    aliases: (project?.aliases ?? []).join("\n"),
    shared_with_ids: project?.shared_with_ids ?? [],
  });
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));

  const save = useMutation({
    mutationFn: () => {
      const body: ProjectInput = {
        ...form,
        aliases: form.aliases.split("\n").map((a) => a.trim()).filter(Boolean),
      };
      return project
        ? unwrap(api.PATCH("/api/v1/projects/{project_id}", { params: { path: { project_id: project.id } }, body }))
        : unwrap(api.POST("/api/v1/projects", { body }));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      onDone();
    },
  });
  const fields = save.error instanceof ApiError ? save.error.fields : {};
  const fieldError = (name: string) => fields[name]?.join(" ");

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <Panel title={project ? `Edit ${project.name}` : "New project"} className="mb-6">
      <form onSubmit={submit} className="grid gap-5 p-5">
        {save.error && Object.keys(fields).length === 0 && <Alert>{errorMessage(save.error)}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Name" required error={fieldError("name")} value={form.name} onChange={(e) => set({ name: e.target.value })} />
          <Field label="Short code" placeholder="MIGSUN-ROHINI" value={form.code} onChange={(e) => set({ code: e.target.value })} />
          <Field label="Category" placeholder="Apartments, Plots, Villas…" value={form.category} onChange={(e) => set({ category: e.target.value })} />
          <Field label="City" value={form.city} onChange={(e) => set({ city: e.target.value })} />
          <Field label="Location" value={form.location} onChange={(e) => set({ location: e.target.value })} />
          <Field label="Price range" placeholder="₹45 lakh – ₹1.2 crore" value={form.price_range} onChange={(e) => set({ price_range: e.target.value })} />
          {project && (
            <Select label="Status" value={form.status} onChange={(e) => set({ status: e.target.value as "active" | "archived" })}>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </Select>
          )}
        </div>
        <Textarea label="Description" value={form.description} onChange={(e) => set({ description: e.target.value })} />
        <Textarea
          label="WhatsApp pitch"
          hint="Added after the greeting when someone messages this project's leads from the lead page."
          value={form.pitch}
          onChange={(e) => set({ pitch: e.target.value })}
        />
        <Textarea
          label="Old names"
          hint="One per line. Imports from the old CRM map these names to this project."
          value={form.aliases}
          onChange={(e) => set({ aliases: e.target.value })}
        />
        {(partners.data?.length ?? 0) > 0 && (
          <fieldset>
            <legend className="text-sm font-medium text-ink">Share with partners</legend>
            <p className="text-[13px] text-muted">Partners see this project's leads with contact details masked.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {partners.data?.map((partner) => (
                <label key={partner.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--og-primary)]"
                    checked={form.shared_with_ids.includes(partner.id)}
                    onChange={(e) =>
                      set({
                        shared_with_ids: e.target.checked
                          ? [...form.shared_with_ids, partner.id]
                          : form.shared_with_ids.filter((id) => id !== partner.id),
                      })
                    }
                  />
                  {partner.user.full_name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="flex gap-3">
          <Button type="submit" busy={save.isPending} disabled={!form.name.trim()}>
            {project ? "Save project" : "Create project"}
          </Button>
          <Button variant="secondary" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Panel>
  );
}
