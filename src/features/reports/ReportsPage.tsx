import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useState } from "react";

import { api, unwrap } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { ReportBreakdownRow, ReportOverview } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { Alert, PageHeader, Panel } from "../../design-system/Panel";
import { can } from "../../lib/can";
import { downloadCsv, formatCount, formatDuration, isReady, periodRange, reportQuery, share, type ReportSearch } from "../../lib/reports";
import { DrillDown, type Dimension, type DrillTarget, type Metric } from "./DrillDown";
import { Funnel, RankedBars, StatTile, TrendChart } from "./ReportCharts";
import { ReportFilters, ReportTabs } from "./ReportFilters";

export function ReportsPage() {
  const { me } = useSession();
  const search = useSearch({ from: "/app/reports" }) as ReportSearch;
  const [drill, setDrill] = useState<DrillTarget | null>(null);
  const query = reportQuery(search);
  const ready = isReady(search) && can(me, "reports", "view");
  const overview = useQuery({
    queryKey: ["report-overview", query],
    queryFn: () => unwrap(api.GET("/api/v1/reports/overview", { params: { query } })),
    enabled: ready,
    placeholderData: keepPreviousData,
  });
  const trend = useQuery({
    queryKey: ["report-trend", query],
    queryFn: () => unwrap(api.GET("/api/v1/reports/trend", { params: { query } })),
    enabled: ready,
    placeholderData: keepPreviousData,
  });

  if (!can(me, "reports", "view")) {
    return (
      <>
        <PageHeader title="Reports" />
        <Alert tone="info">Your role doesn't include reports.</Alert>
      </>
    );
  }
  const data = overview.data;
  const open = (metric: Metric, title: string, dimension?: Dimension, key?: string | null) => setDrill({ metric, title, dimension, key });

  return (
    <>
      <PageHeader
        title="Reports"
        description={
          data
            ? `${periodRange(data.period)}, compared with ${periodRange(data.period, "previous", data.period)}. Numbers follow the leads that arrived in this period.`
            : "How leads arrive, move and convert."
        }
      />
      <ReportTabs search={search} />
      <ReportFilters search={search} />
      {!isReady(search) && <Alert tone="info">Choose both dates.</Alert>}
      {overview.error && <Alert>{errorMessage(overview.error)}</Alert>}
      {data && (
        <div className={cx("grid gap-6 transition-opacity [&>*]:min-w-0", overview.isPlaceholderData && "opacity-60")}>
          <Headlines data={data} open={open} />
          <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <Panel title="From arrival to sale">
              <div className="p-5">
                <Funnel
                  steps={[
                    { key: "leads", label: "New leads", value: data.totals.leads, onOpen: () => open("leads", "New leads") },
                    { key: "contacted", label: "Contacted", value: data.totals.contacted, onOpen: () => open("contacted", "Contacted") },
                    { key: "qualified", label: "Qualified", value: data.totals.qualified, onOpen: () => open("qualified", "Qualified") },
                    { key: "visits", label: "Visit done", value: data.totals.visits_done, onOpen: () => open("visits_done", "Visit done") },
                    { key: "won", label: "Won", value: data.totals.won, onOpen: () => open("won", "Won") },
                  ]}
                />
              </div>
            </Panel>
            <Speed data={data} />
          </div>
          <Panel title="New leads over time">
            <div className={cx("p-5", trend.isPlaceholderData && "opacity-60")}>
              {trend.data ? <TrendChart points={trend.data.points} bucket={trend.data.period.bucket} /> : <p className="text-sm text-muted">Loading…</p>}
            </div>
          </Panel>
          <Activity data={data} />
          <Breakdown search={search} open={open} />
          <Panel title="Why leads were lost">
            <div className="grid gap-6 p-5 md:grid-cols-2">
              {(["lost", "disqualified"] as const).map((kind) => (
                <div key={kind}>
                  <h3 className="mb-3 text-sm font-medium text-ink">{kind === "lost" ? "Lost" : "Disqualified"}</h3>
                  <RankedBars
                    empty={kind === "lost" ? "No lost leads." : "No disqualified leads."}
                    rows={data.reasons
                      .filter((r) => r.kind === kind)
                      .map((r) => ({
                        key: r.reason_id ?? "none",
                        label: r.label,
                        value: r.count,
                        onOpen: () => setDrill({ metric: kind, title: `${kind === "lost" ? "Lost" : "Disqualified"}: ${r.label}`, reason: r.reason_id }),
                      }))}
                  />
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}
      {!data && overview.isPending && ready && <p className="text-sm text-muted">Loading…</p>}
      {drill && <DrillDown target={drill} search={search} onClose={() => setDrill(null)} />}
    </>
  );
}

type Open = (metric: Metric, title: string, dimension?: Dimension, key?: string | null) => void;

function Headlines({ data, open }: { data: ReportOverview; open: Open }) {
  const t = data.totals;
  const p = data.previous;
  const help = Object.fromEntries(data.definitions.map((d) => [d.key, d.description]));
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
      <StatTile label="New leads" value={t.leads} previous={p.leads} help={help.leads} onOpen={() => open("leads", "New leads")} />
      <StatTile label="Contacted" value={t.contacted} previous={p.contacted} help={help.contacted} note={`${share(t.contacted, t.leads)} of new`} onOpen={() => open("contacted", "Contacted")} />
      <StatTile
        label="Qualified"
        value={t.qualified}
        previous={p.qualified}
        help={help.qualified}
        note={t.qualified_by_delay ? `${share(t.qualified, t.leads)} · +${t.qualified_by_delay} by delay` : `${share(t.qualified, t.leads)} of new`}
        onOpen={() => open("qualified", "Qualified")}
      />
      <StatTile label="Visits done" value={t.visits_done} previous={p.visits_done} help={help.visits_done} note={`${share(t.visits_done, t.leads)} of new`} onOpen={() => open("visits_done", "Visits done")} />
      <StatTile label="Won" value={t.won} previous={p.won} help={help.won} note={`${share(t.won, t.leads)} of new`} onOpen={() => open("won", "Won")} />
      <StatTile
        label="Lost or disqualified"
        value={t.lost_or_disqualified}
        previous={p.lost_or_disqualified}
        upIsGood={false}
        help={help.lost_or_disqualified}
        note={t.qualified_then_lost ? `${t.qualified_then_lost} had qualified first` : `${share(t.lost_or_disqualified, t.leads)} of new`}
        onOpen={() => open("lost_or_disqualified", "Lost or disqualified")}
      />
    </div>
  );
}

function Speed({ data }: { data: ReportOverview }) {
  const s = data.speed;
  return (
    <Panel title="Speed to lead">
      <div className="grid gap-4 p-5">
        <p className="text-[13px] text-muted">From the enquiry to the first call, for {formatCount(s.leads)} leads (imports left out).</p>
        <dl className="grid grid-cols-2 gap-3">
          {[
            ["Called within 5 minutes", s.called ? share(s.called_within_5_minutes, s.leads) : "—", `${formatCount(s.called_within_5_minutes)} of ${formatCount(s.leads)}`],
            ["Called at all", share(s.called, s.leads), `${formatCount(s.called)} of ${formatCount(s.leads)}`],
            ["Typical time to first call", formatDuration(s.median_first_call_seconds), "the median"],
            ["Typical time to first conversation", formatDuration(s.median_first_conversation_seconds), "the median"],
          ].map(([label, value, note]) => (
            <div key={label} className="rounded-lg bg-canvas px-4 py-3">
              <dt className="text-[13px] text-muted">{label}</dt>
              <dd className="text-xl font-semibold text-ink">{value}</dd>
              <dd className="text-[12px] text-muted">{note}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Panel>
  );
}

function Activity({ data }: { data: ReportOverview }) {
  const a = data.activity;
  const b = data.previous_activity;
  const items: [string, number, number, string?][] = [
    ["Calls made", a.calls, b.calls, `${formatCount(a.calls_connected)} got through`],
    ["Visits booked", a.visits_booked, b.visits_booked],
    ["Visits done", a.visits_done, b.visits_done],
    ["Leads qualified", a.qualified, b.qualified, "for the first time"],
    ["Won", a.won, b.won],
    ["Lost or disqualified", a.lost, b.lost],
    ["Repeat enquiries", a.repeat_enquiries, b.repeat_enquiries],
  ];
  return (
    <Panel title="What happened in this period">
      <p className="px-5 pt-4 text-[13px] text-muted">Everything done in these dates, whenever the lead arrived.</p>
      <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 lg:grid-cols-4">
        {items.map(([label, now, before, note]) => (
          <StatTile key={label} label={label} value={now} previous={before} upIsGood={label !== "Lost or disqualified"} note={note} />
        ))}
      </div>
    </Panel>
  );
}

const DIMENSIONS: { key: Dimension; label: string }[] = [
  { key: "source", label: "Source" },
  { key: "project", label: "Project" },
  { key: "owner", label: "Owner" },
  { key: "city", label: "City" },
];

function Breakdown({ search, open }: { search: ReportSearch; open: Open }) {
  const [dimension, setDimension] = useState<Dimension>("source");
  const query = { ...reportQuery(search), dimension };
  const breakdown = useQuery({
    queryKey: ["report-breakdown", query],
    queryFn: () => unwrap(api.GET("/api/v1/reports/breakdown", { params: { query } })),
    enabled: isReady(search),
    placeholderData: keepPreviousData,
  });
  const rows = breakdown.data?.dimension === dimension ? breakdown.data.rows : [];
  const top = Math.max(1, ...rows.map((r) => r.leads));
  const columns: [keyof ReportBreakdownRow & Metric, string][] = [
    ["contacted", "Contacted"],
    ["qualified", "Qualified"],
    ["qualified_by_delay", "By delay"],
    ["visits_done", "Visits done"],
    ["won", "Won"],
  ];
  const label = DIMENSIONS.find((d) => d.key === dimension)!.label;

  return (
    <Panel
      title="Breakdown"
      action={
        rows.length > 0 && (
          <Button
            size="sm"
            variant="ghost"
            icon={<Download className="size-4" />}
            onClick={() =>
              downloadCsv(`leads-by-${dimension}.csv`, [
                [label, "New leads", ...columns.map(([, l]) => l)],
                ...rows.map((r) => [r.label, r.leads, ...columns.map(([k]) => r[k])]),
              ])
            }
          >
            CSV
          </Button>
        )
      }
    >
      <nav aria-label="Break down by" className="flex gap-1 border-b border-line px-4 py-2">
        {DIMENSIONS.map((d) => (
          <button
            key={d.key}
            type="button"
            aria-pressed={dimension === d.key}
            onClick={() => setDimension(d.key)}
            className={cx("h-8 rounded-full px-3 text-[13px] font-medium", dimension === d.key ? "bg-primary text-on-primary" : "text-muted hover:bg-primary-soft hover:text-ink")}
          >
            {d.label}
          </button>
        ))}
      </nav>
      {breakdown.isPending ? (
        <p className="px-5 py-6 text-sm text-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted">No leads in this period.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-sm">
            <thead className="text-[13px] text-muted">
              <tr className="border-b border-line">
                <th className="px-5 py-2 text-left font-medium">{label}</th>
                <th className="px-3 py-2 text-left font-medium">New leads</th>
                {columns.map(([k, l]) => (
                  <th key={k} className="px-3 py-2 text-right font-medium">
                    {l}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map((r) => (
                <tr key={r.key ?? "none"} className="border-b border-line last:border-0">
                  <td className="max-w-56 truncate px-5 py-2.5 text-ink">{r.label}</td>
                  <td className="px-3 py-2.5">
                    <button type="button" onClick={() => open("leads", `${r.label}: new leads`, dimension, r.key)} className="flex w-full items-center gap-2 hover:text-primary">
                      <span className="w-10 text-right font-semibold text-ink">{formatCount(r.leads)}</span>
                      <span className="h-1.5 flex-1 rounded-full bg-chart-grid">
                        <span className="block h-full rounded-full bg-chart-strong" style={{ width: `${(r.leads / top) * 100}%` }} />
                      </span>
                    </button>
                  </td>
                  {columns.map(([k, l]) => (
                    <td key={k} className="px-3 py-2.5 text-right">
                      <button type="button" onClick={() => open(k, `${r.label}: ${l.toLowerCase()}`, dimension, r.key)} className="text-ink hover:text-primary hover:underline">
                        {formatCount(r[k])}
                        {k !== "qualified_by_delay" && r[k] > 0 && <span className="ml-1 text-[12px] text-muted">{share(r[k], r.leads)}</span>}
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
