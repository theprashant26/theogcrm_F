import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { api, unwrap, unwrapPage } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { Lead } from "../../api/types";
import { useSession } from "../../app/session-context";
import { cx } from "../../design-system/cx";
import { Alert, PageHeader, Panel } from "../../design-system/Panel";
import { can, scopeOf } from "../../lib/can";
import { useLeadOptions } from "../leads/useLeadOptions";
import { TaskList, TaskQuickAdd } from "./TaskList";

type When = "due" | "upcoming" | "no_date" | "done";
const TABS: { key: When; label: string }[] = [
  { key: "due", label: "Today and overdue" },
  { key: "upcoming", label: "Upcoming" },
  { key: "no_date", label: "No due time" },
  { key: "done", label: "Done" },
];

function landsIn(due: string | null): When {
  if (!due) return "no_date";
  const endOfToday = new Date();
  endOfToday.setHours(24, 0, 0, 0);
  return new Date(due) < endOfToday ? "due" : "upcoming";
}

export function TasksPage() {
  const { me } = useSession();
  const { assignees } = useLeadOptions();
  const [when, setWhen] = useState<When>("due");
  const [assignee, setAssignee] = useState("me");
  const wide = scopeOf(me, "tasks", "view") !== "own";
  const summary = useQuery({ queryKey: ["task-summary"], queryFn: () => unwrap(api.GET("/api/v1/tasks/summary")), enabled: can(me, "tasks", "view") });
  const tasks = useQuery({
    queryKey: ["tasks", { when, assignee }],
    queryFn: async () => unwrapPage(api.GET("/api/v1/tasks", { params: { query: { when, assignee } } })),
    enabled: can(me, "tasks", "view"),
  });

  if (!can(me, "tasks", "view")) {
    return (
      <>
        <PageHeader title="Tasks" />
        <Alert tone="info">Your role doesn't include tasks.</Alert>
      </>
    );
  }
  const counts = summary.data;
  const badge: Partial<Record<When, number>> = counts ? { due: counts.overdue + counts.today, upcoming: counts.upcoming, no_date: counts.no_date } : {};
  const rows = tasks.data?.data ?? [];

  return (
    <>
      <PageHeader
        title="Tasks"
        description={counts && counts.overdue > 0 ? `${counts.overdue} overdue. Follow-ups on leads stay on each lead and in My day.` : "Your to-dos. Follow-ups on leads stay on each lead and in My day."}
      />
      {can(me, "tasks", "create") && (
        <Panel className="mb-6">
          <div className="p-5">
            <TaskQuickAdd
              onAdded={(task) => {
                // Show the new task where it landed, so it never seems to vanish.
                setWhen(landsIn(task.due_at));
                if (task.assignee?.id !== me?.membership?.id && assignee === "me") setAssignee("any");
              }}
            />
          </div>
        </Panel>
      )}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Tasks by due time" className="flex gap-1 overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              aria-pressed={when === tab.key}
              onClick={() => setWhen(tab.key)}
              className={cx("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium", when === tab.key ? "bg-primary text-on-primary" : "text-muted hover:bg-surface hover:text-ink")}
            >
              {tab.label}
              {badge[tab.key] ? <span className={cx("rounded-full px-1.5 text-[12px] tabular-nums", when === tab.key ? "bg-on-primary/20" : "bg-canvas")}>{badge[tab.key]}</span> : null}
            </button>
          ))}
        </nav>
        {wide && (
          <select aria-label="Whose tasks" value={assignee} onChange={(e) => setAssignee(e.target.value)} className="h-9 rounded-lg border border-line bg-surface px-2.5 text-sm text-ink">
            <option value="me">Mine</option>
            <option value="any">Everyone I can see</option>
            {assignees
              .filter((a) => a.id !== me?.membership?.id)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        )}
      </div>
      <Panel>
        {tasks.isPending ? (
          <p className="px-5 py-6 text-sm text-muted">Loading…</p>
        ) : tasks.error ? (
          <div className="p-5">
            <Alert>{errorMessage(tasks.error)}</Alert>
          </div>
        ) : (
          <TaskList tasks={rows} empty={when === "due" ? "Nothing due. Nicely done." : when === "done" ? "Nothing finished yet." : "No tasks here."} />
        )}
        {(tasks.data?.meta as { truncated?: boolean } | undefined)?.truncated && <p className="border-t border-line px-5 py-3 text-[13px] text-muted">Showing the first 300.</p>}
      </Panel>
    </>
  );
}

/** Tasks on one lead, with a quick add. */
export function LeadTasks({ lead }: { lead: Lead }) {
  const { me } = useSession();
  const [showDone, setShowDone] = useState(false);
  const open = useQuery({
    queryKey: ["tasks", { lead: lead.id, when: "open" }],
    queryFn: () => unwrapPage(api.GET("/api/v1/tasks", { params: { query: { lead: lead.id, when: "open", assignee: "any" } } })),
    enabled: can(me, "tasks", "view"),
  });
  const done = useQuery({
    queryKey: ["tasks", { lead: lead.id, when: "done" }],
    queryFn: () => unwrapPage(api.GET("/api/v1/tasks", { params: { query: { lead: lead.id, when: "done", assignee: "any" } } })),
    enabled: showDone && can(me, "tasks", "view"),
  });
  if (!can(me, "tasks", "view")) return null;
  return (
    <Panel title="Tasks">
      {can(me, "tasks", "create") && (
        <div className="border-b border-line p-4">
          <TaskQuickAdd leadId={lead.id} placeholder="Add a task for this lead…" />
        </div>
      )}
      <TaskList tasks={open.data?.data ?? []} showLead={false} empty="No open tasks." />
      <div className="border-t border-line px-5 py-2.5">
        <button type="button" className="text-[13px] font-medium text-primary hover:underline" onClick={() => setShowDone((s) => !s)}>
          {showDone ? "Hide finished tasks" : "Show finished tasks"}
        </button>
      </div>
      {showDone && <TaskList tasks={done.data?.data ?? []} showLead={false} empty="No finished tasks." />}
    </Panel>
  );
}

/** My day: tasks due today and overdue. */
export function MyTasks() {
  const { me } = useSession();
  const tasks = useQuery({
    queryKey: ["tasks", { when: "due", assignee: "me" }],
    queryFn: () => unwrapPage(api.GET("/api/v1/tasks", { params: { query: { when: "due", assignee: "me" } } })),
    enabled: can(me, "tasks", "view"),
  });
  if (!can(me, "tasks", "view")) return null;
  const rows = tasks.data?.data ?? [];
  return (
    <Panel
      title="My tasks"
      action={
        <Link to="/tasks" className="text-sm font-medium text-primary hover:underline">
          All tasks
        </Link>
      }
    >
      <TaskList tasks={rows.slice(0, 8)} empty="No tasks due today." />
      {rows.length > 8 && <p className="border-t border-line px-5 py-2.5 text-[13px] text-muted">and {rows.length - 8} more</p>}
    </Panel>
  );
}
