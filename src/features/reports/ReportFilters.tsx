import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";

import { api, unwrap } from "../../api/client";
import type { Source } from "../../api/types";
import { cx } from "../../design-system/cx";
import { PERIODS, type PeriodKey, type ReportSearch } from "../../lib/reports";
import { SOURCE_LABEL } from "../../lib/leads";

const CONTROL =
  "h-10 min-w-0 rounded-lg border border-line bg-surface px-2.5 text-sm text-ink focus:border-primary focus:outline-2 focus:outline-primary/25";

function useReportOptions() {
  return useQuery({ queryKey: ["report-options"], queryFn: () => unwrap(api.GET("/api/v1/reports/options")), staleTime: 5 * 60_000 });
}

/** Overview and Team performance, keeping the same filters when switching. */
export function ReportTabs({ search }: { search: ReportSearch }) {
  const { pathname } = useLocation();
  const tabs = [
    { to: "/reports" as const, label: "Overview" },
    { to: "/reports/team" as const, label: "Team performance" },
  ];
  return (
    <nav aria-label="Reports" className="mb-5 flex gap-1 border-b border-line">
      {tabs.map((tab) => (
        <Link
          key={tab.to}
          to={tab.to}
          search={{ ...search, owner: tab.to === "/reports/team" ? undefined : search.owner }}
          className={cx(
            "-mb-px border-b-2 px-3 pb-2.5 text-sm font-medium transition-colors",
            pathname === tab.to ? "border-primary text-ink" : "border-transparent text-muted hover:text-ink",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/** One row of filters above everything they scope. They live in the URL. */
export function ReportFilters({ search, people = true }: { search: ReportSearch; people?: boolean }) {
  const navigate = useNavigate();
  const options = useReportOptions();
  const set = (change: Partial<ReportSearch>) =>
    navigate({ to: ".", search: (prev: ReportSearch) => ({ ...prev, ...change }), replace: true });
  const period = search.period ?? "this_month";
  const o = options.data;

  return (
    <div className="mb-6 flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
      <select aria-label="Period" className={CONTROL} value={period} onChange={(e) => set({ period: e.target.value as PeriodKey })}>
        {PERIODS.map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
      {period === "custom" && (
        <>
          <input type="date" aria-label="From" className={CONTROL} value={search.start ?? ""} max={search.end} onChange={(e) => set({ start: e.target.value || undefined })} />
          <span className="text-sm text-muted">to</span>
          <input type="date" aria-label="To" className={CONTROL} value={search.end ?? ""} min={search.start} onChange={(e) => set({ end: e.target.value || undefined })} />
        </>
      )}
      {o && o.projects.length > 0 && (
        <select aria-label="Project" className={CONTROL} value={search.project ?? ""} onChange={(e) => set({ project: e.target.value || undefined })}>
          <option value="">All projects</option>
          {o.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
      <select aria-label="Source" className={CONTROL} value={search.source ?? ""} onChange={(e) => set({ source: (e.target.value || undefined) as Source | undefined })}>
        <option value="">All sources</option>
        {(Object.keys(SOURCE_LABEL) as Source[]).map((key) => (
          <option key={key} value={key}>
            {SOURCE_LABEL[key]}
          </option>
        ))}
      </select>
      {people && o && o.owners.length > 1 && (
        <select aria-label="Owner" className={CONTROL} value={search.owner ?? ""} onChange={(e) => set({ owner: e.target.value || undefined })}>
          <option value="">Everyone</option>
          {o.scope === "all" && <option value="none">Unassigned</option>}
          {o.owners.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      )}
      {o && o.teams.length > 0 && (
        <select aria-label="Team" className={CONTROL} value={search.team ?? ""} onChange={(e) => set({ team: e.target.value || undefined })}>
          <option value="">All teams</option>
          {o.teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      )}
      {(search.project || search.source || search.owner || search.team) && (
        <button
          type="button"
          className="h-10 rounded-lg px-3 text-sm font-medium text-primary hover:bg-primary-soft"
          onClick={() => set({ project: undefined, source: undefined, owner: undefined, team: undefined })}
        >
          Clear filters
        </button>
      )}
    </div>
  );
}
