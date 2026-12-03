import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { MapPin, Phone } from "lucide-react";

import { api, unwrap, unwrapPage } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { Appointment } from "../../api/types";
import { useSession } from "../../app/session-context";
import { StageBadge } from "../../design-system/Badges";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { Alert, Chip, PageHeader, Panel } from "../../design-system/Panel";
import { VISIT_KIND_LABEL, VISIT_STATUS_LABEL, groupByDay, timeOfDay } from "../../lib/activities";
import { can } from "../../lib/can";
import { formatPhone } from "../../lib/format";
import { leadNumber } from "../../lib/leads";
import { VISIT_TABS, type VisitTab } from "../../lib/visitTabs";
import { VisitActions } from "./VisitActions";

export function VisitsPage() {
  const { me } = useSession();
  const search = useSearch({ from: "/app/visits" });
  const navigate = useNavigate({ from: "/visits" });
  const tab: VisitTab = search.when ?? "upcoming";
  const mine = Boolean(search.mine);
  const canEdit = can(me, "leads", "edit");

  const summary = useQuery({ queryKey: ["visit-summary"], queryFn: () => unwrap(api.GET("/api/v1/appointments/summary")) });
  const query = { when: tab, ...(mine ? { host: "me" } : {}) } as const;
  const visits = useInfiniteQuery({
    queryKey: ["appointments", query],
    queryFn: ({ pageParam }) =>
      unwrapPage(api.GET("/api/v1/appointments", { params: { query: { ...query, limit: 50, ...(pageParam ? { cursor: pageParam } : {}) } } })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
  });
  const rows = visits.data?.pages.flatMap((p) => p.data) ?? [];
  const s = summary.data;
  const weekendLabel = s ? new Date(`${s.weekend_starts}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "";

  return (
    <>
      <PageHeader title="Visits" description="Site visits and meetings for the leads you can see." />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile label="Today" value={s?.today} onClick={() => navigate({ search: (prev) => ({ ...prev, when: "today" }) })} />
        <Tile
          label="To confirm, next 3 days"
          value={s?.to_confirm}
          alert={(s?.to_confirm ?? 0) > 0}
          onClick={() => navigate({ search: (prev) => ({ ...prev, when: "to_confirm" }) })}
        />
        <Tile
          label={`Weekend from ${weekendLabel}`}
          value={s ? `${s.weekend_confirmed} of ${s.weekend_total}` : undefined}
          hint="confirmed"
          onClick={() => navigate({ search: (prev) => ({ ...prev, when: "weekend" }) })}
          className="col-span-2 sm:col-span-1"
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Visit views" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {(Object.keys(VISIT_TABS) as VisitTab[]).map((t) => (
            <Link
              key={t}
              to="/visits"
              search={(prev) => ({ ...prev, when: t })}
              className={cx(
                "inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-sm font-medium transition-colors",
                t === tab ? "bg-primary text-on-primary" : "text-muted hover:bg-surface hover:text-ink",
              )}
            >
              {VISIT_TABS[t]}
            </Link>
          ))}
        </nav>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            className="size-4 accent-[var(--og-primary)]"
            checked={mine}
            onChange={(e) => navigate({ search: (prev) => ({ ...prev, mine: e.target.checked || undefined }) })}
          />
          Only mine
        </label>
      </div>

      {visits.isPending ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : visits.error ? (
        <Alert>{errorMessage(visits.error)}</Alert>
      ) : rows.length === 0 ? (
        <Panel>
          <div className="px-5 py-12 text-center">
            <p className="font-medium text-ink">No visits here</p>
            <p className="mt-1 text-sm text-muted">Schedule visits from a lead's page.</p>
          </div>
        </Panel>
      ) : (
        <div className="grid gap-6">
          {groupByDay(rows, (v) => v.scheduled_at).map((group) => (
            <section key={group.label}>
              <h2 className="mb-2 text-sm font-semibold text-ink">
                {group.label} <span className="font-normal text-muted">· {group.items.length}</span>
              </h2>
              <Panel>
                <ul className="divide-y divide-line">
                  {group.items.map((visit) => (
                    <VisitItem key={visit.id} visit={visit} canEdit={canEdit} />
                  ))}
                </ul>
              </Panel>
            </section>
          ))}
          {visits.hasNextPage && (
            <Button variant="ghost" busy={visits.isFetchingNextPage} onClick={() => visits.fetchNextPage()} className="justify-self-center">
              Show more
            </Button>
          )}
        </div>
      )}
    </>
  );
}

function Tile({
  label,
  value,
  hint,
  alert,
  onClick,
  className,
}: {
  label: string;
  value: number | string | undefined;
  hint?: string;
  alert?: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button type="button" onClick={onClick} className={cx("rounded-xl border border-line bg-surface px-4 py-3.5 text-left transition-colors hover:border-primary", className)}>
      <p className="text-[13px] text-muted">{label}</p>
      <p className={cx("mt-1 text-[28px] leading-none font-semibold tabular-nums", alert ? "text-warning" : "text-ink")}>
        {value ?? "–"}
        {hint && value !== undefined && <span className="ml-1.5 text-sm font-normal text-muted">{hint}</span>}
      </p>
    </button>
  );
}

function VisitItem({ visit, canEdit }: { visit: Appointment; canEdit: boolean }) {
  const phone = visit.lead.phone && !visit.lead.masked.includes("phone") ? visit.lead.phone : null;
  return (
    <li className="grid gap-3 px-5 py-4 sm:grid-cols-[5.5rem_minmax(0,1fr)]">
      <div>
        <p className="text-[15px] font-semibold text-ink tabular-nums">{timeOfDay(visit.scheduled_at)}</p>
        <p className="text-[13px] text-muted">{VISIT_KIND_LABEL[visit.kind]}</p>
      </div>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <Link to="/leads/$leadId" params={{ leadId: visit.lead.id }} className="font-medium text-ink hover:text-primary">
              {visit.lead.name || "No name"}
            </Link>
            <span className="ml-2 text-[13px] text-muted tabular-nums">{leadNumber(visit.lead.number)}</span>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
              {phone ? (
                <a href={`tel:${phone}`} className="inline-flex items-center gap-1 text-ink hover:text-primary">
                  <Phone className="size-3.5" aria-hidden="true" /> {formatPhone(phone)}
                </a>
              ) : (
                visit.lead.phone && <span className="tabular-nums">{visit.lead.phone}</span>
              )}
              {(visit.location || visit.project) && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" aria-hidden="true" />
                  {[visit.project?.name, visit.location].filter(Boolean).join(" · ")}
                </span>
              )}
              {visit.host && <span>with {visit.host.name}</span>}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <StageBadge name={visit.lead.stage.name} category={visit.lead.stage.category} />
            <Chip tone={visit.status === "confirmed" || visit.status === "done" ? "success" : visit.status === "scheduled" ? "primary" : "neutral"}>
              {VISIT_STATUS_LABEL[visit.status]}
            </Chip>
          </div>
        </div>
        {visit.notes && <p className="text-sm text-ink">{visit.notes}</p>}
        {visit.outcome_note && <p className="rounded-lg bg-canvas px-3 py-2 text-sm text-ink">{visit.outcome_note}</p>}
        {canEdit && <VisitActions appointment={visit} />}
      </div>
    </li>
  );
}
