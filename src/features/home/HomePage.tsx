import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { api, unwrap, unwrapPage } from "../../api/client";
import type { Lead, Me } from "../../api/types";
import { useSession } from "../../app/session-context";
import { StageBadge, ToneText } from "../../design-system/Badges";
import { cx } from "../../design-system/cx";
import { Chip, PageHeader, Panel } from "../../design-system/Panel";
import { SCOPE_LABEL, can, scopeOf, type Scope } from "../../lib/can";
import { greeting, longDate, timeAgo } from "../../lib/format";
import { VISIT_KIND_LABEL, VISIT_STATUS_LABEL, timeOfDay } from "../../lib/activities";
import { followUpLabel } from "../../lib/leads";
import { ClaimQueue } from "../distribution/ClaimQueue";
import { MyTasks } from "../tasks/TasksPage";
import { LEAD_VIEWS, type LeadView } from "../../lib/leadViews";

export function HomePage() {
  const { me } = useSession();
  if (!me?.workspace) return null;
  const now = new Date();
  const timeZone = me.workspace.timezone;
  const firstName = me.user.first_name || me.user.full_name;

  return (
    <>
      <PageHeader title={`${greeting(now, timeZone)}, ${firstName}`} description={`${longDate(now, timeZone)} · ${me.workspace.name}`} />
      {can(me, "leads", "edit") ? (
        <WorkToday />
      ) : can(me, "leads", "view") ? (
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <p className="text-sm text-ink">Leads shared with you are on the Leads page.</p>
            <Link to="/leads" className="text-sm font-medium text-primary hover:underline">
              Open leads
            </Link>
          </div>
        </Panel>
      ) : null}
      <div className="mt-6">
        <MyTasks />
      </div>
      <AccessPanel me={me} />
    </>
  );
}

function WorkToday() {
  const summary = useQuery({ queryKey: ["lead-summary"], queryFn: () => unwrap(api.GET("/api/v1/leads/summary")) });
  const listOf = (view: LeadView) => ({
    queryKey: ["leads", "home", view],
    queryFn: () => unwrapPage(api.GET("/api/v1/leads", { params: { query: { ...LEAD_VIEWS[view].query, limit: 8 } } })),
  });
  const due = useQuery(listOf("due"));
  const fresh = useQuery(listOf("unworked"));
  const visits = useQuery({
    queryKey: ["appointments", "home-today"],
    queryFn: () => unwrapPage(api.GET("/api/v1/appointments", { params: { query: { when: "today", host: "me", limit: 20 } } })),
  });
  const s = summary.data;

  const tiles: { label: string; value: number | null | undefined; view: LeadView; alert?: boolean }[] = [
    { label: "My open leads", value: s?.my_open, view: "mine" },
    { label: "Overdue follow-ups", value: s?.overdue, view: "due", alert: (s?.overdue ?? 0) > 0 },
    { label: "Due later today", value: s?.due_today, view: "due" },
    { label: "Not worked yet", value: s?.unworked, view: "unworked" },
  ];
  if (s?.unassigned != null) tiles.push({ label: "Unassigned", value: s.unassigned, view: "unassigned", alert: s.unassigned > 0 });
  const tileClass = "rounded-xl border border-line bg-surface px-4 py-3.5 transition-colors";
  const figure = (value: number | null | undefined, alert?: boolean) => (
    <p className={cx("mt-1 text-[28px] leading-none font-semibold tabular-nums", alert ? "text-danger" : "text-ink")}>{value ?? "–"}</p>
  );

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]">
        {tiles.map((tile) => (
          <Link key={tile.label} to="/leads" search={{ view: tile.view }} className={cx(tileClass, "hover:border-primary")}>
            <p className="text-[13px] text-muted">{tile.label}</p>
            {figure(tile.value, tile.alert)}
          </Link>
        ))}
        <Link to="/visits" search={{ when: "today" }} className={cx(tileClass, "hover:border-primary")}>
          <p className="text-[13px] text-muted">Visits today</p>
          {figure(s?.visits_today)}
        </Link>
        <div className={tileClass}>
          <p className="text-[13px] text-muted">Calls I logged today</p>
          {figure(s?.calls_today)}
        </div>
      </div>
      <ClaimQueue />
      {(visits.data?.data.length ?? 0) > 0 && (
        <Panel
          title="My visits today"
          className="mb-6"
          action={
            <Link to="/visits" search={{ when: "today" }} className="text-sm font-medium text-primary hover:underline">
              Open visits
            </Link>
          }
        >
          <ul className="divide-y divide-line">
            {visits.data?.data.map((visit) => (
              <li key={visit.id}>
                <Link to="/leads/$leadId" params={{ leadId: visit.lead.id }} className="flex items-center gap-4 px-5 py-3 hover:bg-canvas">
                  <span className="w-20 shrink-0 text-sm font-semibold text-ink tabular-nums">{timeOfDay(visit.scheduled_at)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{visit.lead.name || "No name"}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {[VISIT_KIND_LABEL[visit.kind], visit.project?.name, visit.location].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <Chip tone={visit.status === "confirmed" || visit.status === "done" ? "success" : "primary"}>{VISIT_STATUS_LABEL[visit.status]}</Chip>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <MiniList
          title="Follow-ups due"
          rows={due.data?.data}
          empty="Nothing due. Nicely done."
          view="due"
          aside={(lead) => {
            const label = followUpLabel(lead.next_follow_up_at);
            return <ToneText tone={label.tone}>{label.text}</ToneText>;
          }}
        />
        <MiniList
          title="New, not worked yet"
          rows={fresh.data?.data}
          empty="Every lead you own has been worked."
          view="unworked"
          aside={(lead) => <span className="whitespace-nowrap text-muted">{timeAgo(lead.received_at)}</span>}
        />
      </div>
    </>
  );
}

function MiniList({
  title,
  rows,
  empty,
  view,
  aside,
}: {
  title: string;
  rows: Lead[] | undefined;
  empty: string;
  view: LeadView;
  aside: (lead: Lead) => React.ReactNode;
}) {
  return (
    <Panel
      title={title}
      action={
        <Link to="/leads" search={{ view }} className="text-sm font-medium text-primary hover:underline">
          See all
        </Link>
      }
    >
      {rows === undefined ? (
        <p className="px-5 py-4 text-sm text-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((lead) => (
            <li key={lead.id}>
              <Link to="/leads/$leadId" params={{ leadId: lead.id }} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{lead.name || "No name"}</p>
                  <p className="truncate text-[13px] text-muted">{lead.project?.name ?? "No project"}</p>
                </div>
                <StageBadge name={lead.stage.name} category={lead.stage.category} />
                <span className="hidden w-36 text-right text-[13px] sm:block">{aside(lead)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function AccessPanel({ me }: { me: Me }) {
  const registry = useQuery({ queryKey: ["permission-registry"], queryFn: () => unwrap(api.GET("/api/v1/permissions/registry")) });
  return (
    <details className="group rounded-xl border border-line bg-surface">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <span className="text-[15px] font-semibold text-ink">Your role and access</span>
        <span className="flex flex-wrap items-center gap-1.5">
          {me.membership?.roles.map((role) => (
            <Chip key={role.id} tone="primary">
              {role.name}
            </Chip>
          ))}
          <span className="ml-1 text-[13px] text-muted group-open:hidden">Show</span>
          <span className="ml-1 hidden text-[13px] text-muted group-open:inline">Hide</span>
        </span>
      </summary>
      {registry.data && (
        <ul className="divide-y divide-line border-t border-line">
          {registry.data.modules.map((module) => {
            const granted = module.actions
              .map((action) => ({ action, scope: scopeOf(me, module.key, action) }))
              .filter((g): g is { action: string; scope: Exclude<Scope, "none"> } => g.scope !== "none");
            const uniform = module.actions.length > 1 && granted.length === module.actions.length && new Set(granted.map((g) => g.scope)).size === 1;
            return (
              <li key={module.key} className="grid gap-2 px-5 py-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] sm:items-center">
                <span className="text-sm font-medium text-ink">{module.label}</span>
                {granted.length === 0 ? (
                  <span className="text-[13px] text-muted">Not included</span>
                ) : (
                  <span className="flex flex-wrap gap-1.5">
                    {(uniform ? [{ action: "All actions", scope: granted[0].scope }] : granted).map(({ action, scope }) => (
                      <Chip key={action}>
                        <span className="first-letter:uppercase">{action}</span>
                        <span className="mx-1 text-muted">·</span>
                        <span className="text-muted">{SCOPE_LABEL[scope]}</span>
                      </Chip>
                    ))}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </details>
  );
}
