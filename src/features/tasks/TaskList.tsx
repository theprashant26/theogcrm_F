import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Flag, Pencil, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { api, ensureOk, unwrap } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import type { Task } from "../../api/types";
import { useSession } from "../../app/session-context";
import { ToneText } from "../../design-system/Badges";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { Field } from "../../design-system/Field";
import { Select, Textarea } from "../../design-system/Inputs";
import { Alert } from "../../design-system/Panel";
import { can, scopeOf } from "../../lib/can";
import { followUpLabel, fromLocalInput, leadNumber, quickFollowUps, toLocalInput } from "../../lib/leads";
import { useLeadOptions } from "../leads/useLeadOptions";

function useRefresh() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
    queryClient.invalidateQueries({ queryKey: ["task-summary"] });
    queryClient.invalidateQueries({ queryKey: ["lead-timeline"] }); // tasks on a lead show in its timeline
  };
}

/** Who the member may give tasks to: themselves, or people their tasks scope covers. */
function useTaskPeople() {
  const { me } = useSession();
  const { assignees } = useLeadOptions();
  const others = scopeOf(me, "tasks", "edit") === "own" ? [] : assignees.filter((a) => a.id !== me?.membership?.id);
  return { meId: me?.membership?.id ?? "", others };
}

type Draft = { title: string; due: string; priority: "normal" | "high"; assignee: string; notes: string };

function TaskFields({ draft, set, people, errors }: { draft: Draft; set: (d: Partial<Draft>) => void; people: ReturnType<typeof useTaskPeople>; errors: Record<string, string[]> }) {
  return (
    <div className="@container grid gap-3">
      <div className="grid gap-3 @lg:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
        <Field label="Due" type="datetime-local" value={draft.due} error={errors.due_at?.join(" ")} onChange={(e) => set({ due: e.target.value })} />
        <Select label="Priority" value={draft.priority} onChange={(e) => set({ priority: e.target.value as Draft["priority"] })}>
          <option value="normal">Normal</option>
          <option value="high">High</option>
        </Select>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {quickFollowUps().map((q) => (
          <button key={q.label} type="button" onClick={() => set({ due: toLocalInput(q.iso) })} className="h-7 rounded-full border border-line px-2.5 text-[12px] text-muted hover:border-primary/40 hover:text-ink">
            {q.label}
          </button>
        ))}
        {draft.due && (
          <button type="button" onClick={() => set({ due: "" })} className="h-7 rounded-full px-2.5 text-[12px] text-muted hover:text-ink">
            No due time
          </button>
        )}
      </div>
      {people.others.length > 0 && (
        <Select label="For" value={draft.assignee} error={errors.assignee_id?.join(" ")} onChange={(e) => set({ assignee: e.target.value })}>
          <option value={people.meId}>Me</option>
          {people.others.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      )}
      <Textarea label="Notes" rows={2} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
    </div>
  );
}

/** A one-line add, opening up for due time, priority, person and notes. */
export function TaskQuickAdd({ leadId, placeholder = "Add a task…", onAdded }: { leadId?: string; placeholder?: string; onAdded?: (task: Task) => void }) {
  const people = useTaskPeople();
  const refresh = useRefresh();
  const [open, setOpen] = useState(false);
  const empty: Draft = { title: "", due: "", priority: "normal", assignee: people.meId, notes: "" };
  const [draft, setDraft] = useState<Draft>(empty);
  const set = (d: Partial<Draft>) => setDraft((x) => ({ ...x, ...d }));
  const add = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/tasks", {
          body: {
            title: draft.title,
            notes: draft.notes,
            due_at: fromLocalInput(draft.due),
            priority: draft.priority,
            ...(leadId ? { lead_id: leadId } : {}),
            ...(draft.assignee && draft.assignee !== people.meId ? { assignee_id: draft.assignee } : {}),
          },
        }),
      ),
    onSuccess: (task) => {
      setDraft({ ...empty, assignee: people.meId });
      setOpen(false);
      refresh();
      onAdded?.(task);
    },
  });
  const errors = add.error instanceof ApiError ? add.error.fields : {};

  function submit(event: FormEvent) {
    event.preventDefault();
    if (draft.title.trim()) add.mutate();
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <div className="flex gap-2">
        <input
          aria-label="New task"
          value={draft.title}
          onFocus={() => setOpen(true)}
          onChange={(e) => set({ title: e.target.value })}
          placeholder={placeholder}
          maxLength={200}
          className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-[15px] text-ink placeholder:text-muted focus:border-primary focus:outline-2 focus:outline-primary/25"
        />
        <Button type="submit" busy={add.isPending} disabled={!draft.title.trim()}>
          Add
        </Button>
      </div>
      {open && <TaskFields draft={draft} set={set} people={people} errors={errors} />}
      {add.error && Object.keys(errors).length === 0 && <Alert>{errorMessage(add.error)}</Alert>}
    </form>
  );
}

export function TaskList({ tasks, showLead = true, empty }: { tasks: Task[]; showLead?: boolean; empty: string }) {
  if (tasks.length === 0) return <p className="px-5 py-8 text-center text-sm text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} showLead={showLead} />
      ))}
    </ul>
  );
}

function TaskRow({ task, showLead }: { task: Task; showLead: boolean }) {
  const { me } = useSession();
  const refresh = useRefresh();
  const people = useTaskPeople();
  const [editing, setEditing] = useState(false);
  const saved = Boolean(task.done_at);
  const [ticked, setTicked] = useState<boolean | null>(null); // shows the tick at once, before the server answers
  const done = ticked ?? saved;
  const toggle = useMutation({
    mutationFn: () => unwrap(api.POST(saved ? "/api/v1/tasks/{task_id}/reopen" : "/api/v1/tasks/{task_id}/done", { params: { path: { task_id: task.id } } })),
    onMutate: () => setTicked(!saved),
    onSuccess: refresh,
    onError: () => setTicked(null),
  });
  const remove = useMutation({
    mutationFn: () => ensureOk(api.DELETE("/api/v1/tasks/{task_id}", { params: { path: { task_id: task.id } } })),
    onSuccess: refresh,
  });
  const due = followUpLabel(task.due_at);
  const mine = task.assignee?.id === me?.membership?.id;

  return (
    <li className="px-5 py-3">
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          aria-label={done ? `Reopen ${task.title}` : `Mark ${task.title} done`}
          checked={done}
          disabled={toggle.isPending || !can(me, "tasks", "edit")}
          onChange={() => toggle.mutate()}
          className="mt-0.5 size-5 shrink-0 cursor-pointer rounded-full accent-[var(--og-primary)]"
        />
        <div className="min-w-0 flex-1">
          <p className={cx("flex items-center gap-1.5 text-sm", done ? "text-muted line-through" : "text-ink")}>
            {task.priority === "high" && !done && <Flag className="size-3.5 shrink-0 text-danger" aria-label="High priority" />}
            <span className="min-w-0">{task.title}</span>
          </p>
          {task.notes && !editing && <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{task.notes}</p>}
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
            {done ? <span>Done {task.done_by ? `by ${task.done_by.name}` : ""}</span> : task.due_at ? <ToneText tone={due.tone}>{due.text}</ToneText> : <span>No due time</span>}
            {showLead && task.lead && (
              <Link to="/leads/$leadId" params={{ leadId: task.lead.id }} className="text-primary hover:underline">
                {task.lead.name || leadNumber(task.lead.number)}
              </Link>
            )}
            {!mine && task.assignee && <span>for {task.assignee.name}</span>}
          </p>
          {editing && <TaskEditor task={task} people={people} onDone={() => setEditing(false)} />}
          {(toggle.error || remove.error) && <p className="mt-1 text-[13px] text-danger">{errorMessage(toggle.error ?? remove.error)}</p>}
        </div>
        {!editing && (
          <div className="flex shrink-0 gap-0.5">
            {can(me, "tasks", "edit") && !done && (
              <button type="button" aria-label={`Edit ${task.title}`} onClick={() => setEditing(true)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-primary-soft hover:text-ink">
                <Pencil className="size-4" />
              </button>
            )}
            {can(me, "tasks", "delete") && (
              <button
                type="button"
                aria-label={`Delete ${task.title}`}
                onClick={() => window.confirm(`Delete "${task.title}"?`) && remove.mutate()}
                className="grid size-8 place-items-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="size-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

function TaskEditor({ task, people, onDone }: { task: Task; people: ReturnType<typeof useTaskPeople>; onDone: () => void }) {
  const refresh = useRefresh();
  const [draft, setDraft] = useState<Draft>({
    title: task.title,
    due: toLocalInput(task.due_at),
    priority: task.priority,
    assignee: task.assignee?.id ?? people.meId,
    notes: task.notes,
  });
  const set = (d: Partial<Draft>) => setDraft((x) => ({ ...x, ...d }));
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PATCH("/api/v1/tasks/{task_id}", {
          params: { path: { task_id: task.id } },
          body: {
            title: draft.title,
            notes: draft.notes,
            due_at: fromLocalInput(draft.due),
            priority: draft.priority,
            ...(draft.assignee && draft.assignee !== task.assignee?.id ? { assignee_id: draft.assignee } : {}),
          },
        }),
      ),
    onSuccess: () => {
      refresh();
      onDone();
    },
  });
  const errors = save.error instanceof ApiError ? save.error.fields : {};

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <form onSubmit={submit} className="mt-3 grid gap-3 rounded-lg border border-line p-3">
      <Field label="Task" required value={draft.title} error={errors.title?.join(" ")} onChange={(e) => set({ title: e.target.value })} />
      <TaskFields draft={draft} set={set} people={people} errors={errors} />
      {save.error && Object.keys(errors).length === 0 && <Alert>{errorMessage(save.error)}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" busy={save.isPending} disabled={!draft.title.trim()}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
