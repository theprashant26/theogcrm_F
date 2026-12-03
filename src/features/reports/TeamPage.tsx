import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Download } from "lucide-react";
import { useMemo, useState } from "react";

import { api, unwrap } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { TeamPerformanceRow } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Avatar } from "../../design-system/Avatar";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { Alert, PageHeader, Panel } from "../../design-system/Panel";
import { can } from "../../lib/can";
import { describeIndex, downloadCsv, formatCount, formatDuration, isReady, periodRange, reportQuery, share, type ReportSearch } from "../../lib/reports";
import { DrillDown, type DrillTarget, type Metric } from "./DrillDown";
import { StatTile } from "./ReportCharts";
import { ReportFilters, ReportTabs } from "./ReportFilters";

type SortKey = "name" | "leads" | "contacted" | "qualified" | "index" | "qualified_by_delay" | "qualified_then_lost" | "closed_without_contact" | "visits_done" | "won" | "first_call" | "fast";

const COLUMNS: { key: SortKey; label: string; help: string; metric?: Metric }[] = [
  { key: "leads", label: "Leads", help: "Leads given to them that arrived in the period.", metric: "leads" },
  { key: "contacted", label: "Contacted", help: "A call got through, or the lead qualified or had a visit done.", metric: "contacted" },
  { key: "qualified", label: "Qualified", help: "Reached a qualified stage at any point, out of the leads they contacted.", metric: "qualified" },
  { key: "index", label: "Team comparison", help: "Qualified compared with the team average on the same projects. 1.00 is average, 1.20 is 20% above, 0.80 is 20% below." },
  { key: "qualified_by_delay", label: "Not worked in time", help: "Qualified by delay: nobody worked it within the window after it arrived.", metric: "qualified_by_delay" },
  { key: "qualified_then_lost", label: "Qualified, then lost", help: "Showed real interest, now lost. The weekly coaching list.", metric: "qualified_then_lost" },
  { key: "closed_without_contact", label: "Closed without contact", help: "Lost or disqualified without a call getting through.", metric: "closed_without_contact" },
  { key: "visits_done", label: "Visits done", help: "Leads with a visit marked done.", metric: "visits_done" },
  { key: "won", label: "Won", help: "Leads that reached a won stage.", metric: "won" },
  { key: "first_call", label: "First call", help: "Typical (median) time from the enquiry to their first call. Imports left out." },
  { key: "fast", label: "Within 5 min", help: "Share of their leads called within 5 minutes of the enquiry. Imports left out." },
];

function sortValue(row: TeamPerformanceRow, key: SortKey): number | string {
  switch (key) {
    case "name":
      return row.member?.name ?? "";
    case "index":
      return row.ranked && row.index !== null ? row.index : -1;
    case "first_call":
      return row.speed.median_first_call_seconds ?? Number.MAX_SAFE_INTEGER;
    case "fast":
      return row.speed.leads ? row.speed.called_within_5_minutes / row.speed.leads : -1;
    default:
      return row[key];
  }
}

export function TeamPage() {
  const { me } = useSession();
  const search = useSearch({ from: "/app/reports/team" }) as ReportSearch;
  const [minSample, setMinSample] = useState(30);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "index", desc: true });
  const [drill, setDrill] = useState<DrillTarget | null>(null);
  const query = { ...reportQuery({ ...search, owner: undefined }), min_sample: minSample };
  const team = useQuery({
    queryKey: ["report-team", query],
    queryFn: () => unwrap(api.GET("/api/v1/reports/team", { params: { query } })),
    enabled: isReady(search) && can(me, "reports", "view"),
    placeholderData: keepPreviousData,
  });

  const rows = useMemo(() => {
    const list = [...(team.data?.rows ?? [])];
    list.sort((a, b) => {
      if (a.ranked !== b.ranked) return a.ranked ? -1 : 1; // too few leads to judge: always last
      const x = sortValue(a, sort.key);
      const y = sortValue(b, sort.key);
      const cmp = typeof x === "string" ? x.localeCompare(String(y)) : x - (y as number);
      return sort.desc ? -cmp : cmp;
    });
    return list;
  }, [team.data, sort]);

  if (!can(me, "reports", "view")) {
    return (
      <>
        <PageHeader title="Reports" />
        <Alert tone="info">Your role doesn't include reports.</Alert>
      </>
    );
  }
  const data = team.data;
  const totals = data?.totals;
  const ranked = rows.filter((r) => r.ranked).length;
  const people = rows.filter((r) => r.member).length;
  const openFor = (row: TeamPerformanceRow, metric: Metric, label: string) =>
    setDrill({ metric, title: `${row.member?.name ?? "Unassigned"}: ${label.toLowerCase()}`, dimension: "owner", key: row.member?.id ?? null });

  function download() {
    downloadCsv("team-performance.csv", [
      ["Member", ...COLUMNS.map((c) => c.label)],
      ...rows.map((r) => [
        r.member?.name ?? "Unassigned",
        r.leads,
        r.contacted,
        r.qualified,
        r.ranked && r.index !== null ? r.index.toFixed(2) : "Not ranked",
        r.qualified_by_delay,
        r.qualified_then_lost,
        r.closed_without_contact,
        r.visits_done,
        r.won,
        formatDuration(r.speed.median_first_call_seconds),
        share(r.speed.called_within_5_minutes, r.speed.leads),
      ]),
    ]);
  }

  return (
    <>
      <PageHeader
        title="Reports"
        description={
          data
            ? `${periodRange(data.period)}. Ranked on qualification, counting every lead that ever qualified, among the leads that arrived in this period.`
            : "How each person turns leads into interest."
        }
      />
      <ReportTabs search={search} />
      <ReportFilters search={search} people={false} />
      {!isReady(search) && <Alert tone="info">Choose both dates.</Alert>}
      {team.error && <Alert>{errorMessage(team.error)}</Alert>}
      {data && totals && (
        <div className={cx("grid gap-6 transition-opacity [&>*]:min-w-0", team.isPlaceholderData && "opacity-60")}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Leads" value={totals.leads} />
            <StatTile label="Qualified" value={totals.qualified} note={`${totals.qualified} of ${totals.contacted} contacted`} />
            <StatTile label="Not worked in time" value={totals.qualified_by_delay} note="qualified by delay" />
            <StatTile label="People ranked" value={`${ranked} / ${people}`} note={`with ${minSample}+ leads`} />
          </div>

          <Panel
            title="Ranking"
            action={
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-[13px] text-muted">
                  Rank from
                  <select
                    value={minSample}
                    onChange={(e) => setMinSample(Number(e.target.value))}
                    className="h-8 rounded-lg border border-line bg-surface px-2 text-[13px] text-ink"
                  >
                    {[10, 20, 30, 50, 100].map((n) => (
                      <option key={n} value={n}>
                        {n} leads
                      </option>
                    ))}
                  </select>
                </label>
                {rows.length > 0 && (
                  <Button size="sm" variant="ghost" icon={<Download className="size-4" />} onClick={download}>
                    CSV
                  </Button>
                )}
              </div>
            }
          >
            {rows.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-muted">No leads in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[64rem] text-sm">
                  <thead className="text-[13px] text-muted">
                    <tr className="border-b border-line">
                      <Header label="Member" sortKey="name" sort={sort} setSort={setSort} className="sticky left-0 bg-surface pl-5 text-left" />
                      {COLUMNS.map((c) => (
                        <Header key={c.key} label={c.label} help={c.help} sortKey={c.key} sort={sort} setSort={setSort} className="text-right" />
                      ))}
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {rows.map((r) => {
                      const idx = describeIndex(r.index, r.ranked);
                      const count = (metric: Metric, value: number, label: string) => (
                        <button type="button" onClick={() => openFor(r, metric, label)} className="text-ink hover:text-primary hover:underline">
                          {formatCount(value)}
                        </button>
                      );
                      return (
                        <tr key={r.member?.id ?? "none"} className={cx("border-b border-line last:border-0", !r.ranked && "text-muted")}>
                          <td className="sticky left-0 bg-surface py-2.5 pr-3 pl-5">
                            <span className="flex items-center gap-2.5">
                              <Avatar name={r.member?.name ?? "?"} size={28} />
                              <span className="truncate font-medium text-ink">{r.member?.name ?? "Unassigned"}</span>
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">{count("leads", r.leads, "Leads")}</td>
                          <td className="px-3 py-2.5 text-right">
                            {count("contacted", r.contacted, "Contacted")}
                            <span className="ml-1 text-[12px] text-muted">{share(r.contacted, r.leads)}</span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {count("qualified", r.qualified, "Qualified")}
                            <span className="ml-1 text-[12px] text-muted">of {formatCount(r.contacted)}</span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <span
                              className={cx(
                                "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[13px] font-medium",
                                idx.tone === "up" && "bg-success/15 text-success",
                                idx.tone === "down" && "bg-danger-soft text-danger",
                                idx.tone === "flat" && "bg-canvas text-ink",
                                idx.tone === "none" && "text-muted",
                              )}
                            >
                              {idx.tone === "up" && <ArrowUp className="size-3" aria-label="above average" />}
                              {idx.tone === "down" && <ArrowDown className="size-3" aria-label="below average" />}
                              {idx.label}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">{count("qualified_by_delay", r.qualified_by_delay, "Not worked in time")}</td>
                          <td className="px-3 py-2.5 text-right">{count("qualified_then_lost", r.qualified_then_lost, "Qualified, then lost")}</td>
                          <td className="px-3 py-2.5 text-right">{count("closed_without_contact", r.closed_without_contact, "Closed without contact")}</td>
                          <td className="px-3 py-2.5 text-right">{count("visits_done", r.visits_done, "Visits done")}</td>
                          <td className="px-3 py-2.5 text-right">{count("won", r.won, "Won")}</td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap text-ink">{formatDuration(r.speed.median_first_call_seconds)}</td>
                          <td className="px-3 py-2.5 pr-5 text-right text-ink">{r.speed.leads ? share(r.speed.called_within_5_minutes, r.speed.leads) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="tabular-nums">
                    <tr className="border-t border-line bg-canvas font-medium text-ink">
                      <td className="sticky left-0 bg-canvas py-2.5 pl-5">Team</td>
                      <td className="px-3 py-2.5 text-right">{formatCount(totals.leads)}</td>
                      <td className="px-3 py-2.5 text-right">{formatCount(totals.contacted)}</td>
                      <td className="px-3 py-2.5 text-right">{formatCount(totals.qualified)}</td>
                      <td className="px-3 py-2.5 text-right text-muted">1.00</td>
                      <td className="px-3 py-2.5 text-right">{formatCount(totals.qualified_by_delay)}</td>
                      <td className="px-3 py-2.5 text-right">{formatCount(totals.qualified_then_lost)}</td>
                      <td className="px-3 py-2.5 text-right">{formatCount(totals.closed_without_contact)}</td>
                      <td className="px-3 py-2.5 text-right">{formatCount(totals.visits_done)}</td>
                      <td className="px-3 py-2.5 text-right">{formatCount(totals.won)}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">{formatDuration(data.speed.median_first_call_seconds)}</td>
                      <td className="px-3 py-2.5 pr-5 text-right">{data.speed.leads ? share(data.speed.called_within_5_minutes, data.speed.leads) : "—"}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            <p className="border-t border-line px-5 py-3 text-[13px] text-muted">
              People with fewer than {minSample} leads are listed but not ranked: too few to judge fairly. Team comparison sets each person
              against everyone in the workspace on the same projects, so someone selling a harder project isn't marked down for it.
            </p>
          </Panel>
        </div>
      )}
      {drill && <DrillDown target={drill} search={{ ...search, owner: undefined }} onClose={() => setDrill(null)} />}
    </>
  );
}

function Header({
  label,
  help,
  sortKey,
  sort,
  setSort,
  className,
}: {
  label: string;
  help?: string;
  sortKey: SortKey;
  sort: { key: SortKey; desc: boolean };
  setSort: (s: { key: SortKey; desc: boolean }) => void;
  className?: string;
}) {
  const active = sort.key === sortKey;
  return (
    <th className={cx("px-3 py-2 font-medium whitespace-nowrap", className)} aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined}>
      <button
        type="button"
        title={help}
        onClick={() => setSort({ key: sortKey, desc: active ? !sort.desc : sortKey !== "name" && sortKey !== "first_call" })}
        className={cx("inline-flex items-center gap-1 hover:text-ink", active && "text-ink", help && "underline decoration-dotted underline-offset-4")}
      >
        {label}
        {active && (sort.desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
      </button>
    </th>
  );
}
