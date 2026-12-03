import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect } from "react";

import { api, unwrapPage } from "../../api/client";
import { errorMessage } from "../../api/errors";
import { StageBadge } from "../../design-system/Badges";
import { Button } from "../../design-system/Button";
import { timeAgo } from "../../lib/format";
import { leadNumber } from "../../lib/leads";
import { reportQuery, type ReportSearch } from "../../lib/reports";

export type Metric =
  | "leads"
  | "contacted"
  | "qualified"
  | "qualified_by_delay"
  | "qualified_total"
  | "visits_done"
  | "won"
  | "lost"
  | "disqualified"
  | "lost_or_disqualified"
  | "qualified_then_lost"
  | "closed_without_contact"
  | "not_worked"
  | "open";
export type Dimension = "source" | "project" | "owner" | "city";
export type DrillTarget = {
  metric: Metric;
  title: string;
  dimension?: Dimension;
  key?: string | null;
  reason?: string | null;
  extra?: Partial<ReportSearch>;
};

/** The exact leads behind a number, as the viewer is allowed to see them. */
export function DrillDown({ target, search, onClose }: { target: DrillTarget; search: ReportSearch; onClose: () => void }) {
  const query = {
    ...reportQuery({ ...search, ...target.extra }),
    metric: target.metric,
    ...(target.dimension ? { dimension: target.dimension, key: target.key ?? "none" } : {}),
    ...(target.reason !== undefined ? { reason: target.reason ?? "none" } : {}),
  };
  const leads = useInfiniteQuery({
    queryKey: ["report-leads", query],
    queryFn: ({ pageParam }) =>
      unwrapPage(api.GET("/api/v1/reports/leads", { params: { query: { ...query, limit: 30, ...(pageParam ? { cursor: pageParam } : {}) } } })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
  });
  const rows = leads.data?.pages.flatMap((p) => p.data) ?? [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/30" onClick={onClose} />
      <aside role="dialog" aria-label={target.title} className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-surface shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold text-ink">{target.title}</h2>
            <p className="text-[13px] text-muted">The leads behind this number that you can open.</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-primary-soft">
            <X className="size-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {leads.isPending ? (
            <p className="px-5 py-6 text-sm text-muted">Loading…</p>
          ) : leads.error ? (
            <p className="px-5 py-6 text-sm text-danger">{errorMessage(leads.error)}</p>
          ) : rows.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted">No leads you can open.</p>
          ) : (
            <ul className="divide-y divide-line">
              {rows.map((lead) => (
                <li key={lead.id}>
                  <Link to="/leads/$leadId" params={{ leadId: lead.id }} className="block px-5 py-3 hover:bg-primary-soft/40">
                    <span className="flex items-center justify-between gap-3">
                      <span className="truncate font-medium text-ink">{lead.name || leadNumber(lead.number)}</span>
                      <StageBadge name={lead.stage.name} category={lead.stage.category} />
                    </span>
                    <span className="mt-0.5 block truncate text-[13px] text-muted">
                      {[lead.project?.name, lead.owner?.name ?? "Unassigned", `arrived ${timeAgo(lead.received_at)}`].filter(Boolean).join(" · ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {leads.hasNextPage && (
            <div className="border-t border-line px-5 py-3">
              <Button size="sm" variant="ghost" busy={leads.isFetchingNextPage} onClick={() => leads.fetchNextPage()}>
                Show more
              </Button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
