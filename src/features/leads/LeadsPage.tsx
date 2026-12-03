import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Bookmark, BookmarkPlus, Plus, Search, SlidersHorizontal, Upload, Users } from "lucide-react";
import { useEffect, useState } from "react";

import { api, unwrap, unwrapPage } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { Lead } from "../../api/types";
import { useSession } from "../../app/session-context";
import { DelayBadge, StageBadge, ToneText } from "../../design-system/Badges";
import { Button } from "../../design-system/Button";
import { buttonClass } from "../../design-system/buttonStyles";
import { cx } from "../../design-system/cx";
import { Select } from "../../design-system/Inputs";
import { Alert, PageHeader, Panel } from "../../design-system/Panel";
import { can } from "../../lib/can";
import { formatPhone, timeAgo } from "../../lib/format";
import { followUpLabel, leadNumber } from "../../lib/leads";
import { buildQuery, extraCount, hasChanges, sameFilters, searchFromFilters, type LeadSearch } from "../../lib/leadFilters";
import { LEAD_VIEWS, visibleViews, type LeadQuery } from "../../lib/leadViews";
import { FilterPanel, SaveViewDialog, SavedViewBar } from "./LeadFilters";
import { BulkBar, type Selection } from "./BulkActions";
import { ExportMenu } from "./ExportMenu";
import { NewLeadForm } from "./NewLeadForm";
import { useLeadOptions } from "./useLeadOptions";


export function LeadsPage() {
  const { me } = useSession();
  const search = useSearch({ from: "/app/leads" }) as LeadSearch;
  const navigate = useNavigate({ from: "/leads" });
  const views = visibleViews(me);
  const view = views.find((v) => v === search.view) ?? views[0];
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState(search.q ?? "");
  const { projects, stages } = useLeadOptions();

  // Push the search box into the URL after a short pause, so views can be shared and Back works.
  useEffect(() => {
    const handle = setTimeout(() => {
      const q = text.trim() || undefined;
      if (q !== search.q) navigate({ search: (prev) => ({ ...prev, q }), replace: true });
    }, 300);
    return () => clearTimeout(handle);
  }, [text, search.q, navigate]);

  const savedViews = useQuery({ queryKey: ["saved-views"], queryFn: () => unwrap(api.GET("/api/v1/saved-views")), staleTime: 60_000 });
  const current = savedViews.data?.find((v) => v.id === search.saved) ?? null;
  // A saved view's filters live in the address like any others, so the filter panel shows them.
  const base: LeadQuery = current ? {} : LEAD_VIEWS[view].query;
  const query: LeadQuery = buildQuery(base, search);
  const viewChanged = current ? !sameFilters(query, current.filters) : hasChanges(search);
  useEffect(() => {
    // Opened from an old link, or after "Clear filters": back to the view as it was saved.
    if (current && !hasChanges(search)) navigate({ search: { saved: current.id, ...searchFromFilters(current.filters) }, replace: true });
  }, [current, search, navigate]);
  const [showFilters, setShowFilters] = useState(false);
  const [saving, setSaving] = useState(false);
  const extras = extraCount(search);
  const leads = useInfiniteQuery({
    queryKey: ["leads", query],
    queryFn: ({ pageParam }) =>
      unwrapPage(api.GET("/api/v1/leads", { params: { query: { ...query, limit: 50, ...(pageParam ? { cursor: pageParam } : {}) } } })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
  });
  const rows = leads.data?.pages.flatMap((p) => p.data) ?? [];

  // Selection: chosen ids, or every lead the view matches. A new view starts with nothing chosen.
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const queryKey = JSON.stringify(query);
  const [selectionFor, setSelectionFor] = useState(queryKey);
  if (selectionFor !== queryKey) {
    setSelectionFor(queryKey);
    setChosen(new Set());
    setAllMatching(false);
  }
  const canBulk = can(me, "leads", "assign") || can(me, "leads", "edit") || can(me, "leads", "delete");
  const clear = () => {
    setChosen(new Set());
    setAllMatching(false);
  };
  const toggle = (id: string) =>
    setChosen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const pageChosen = rows.length > 0 && rows.every((r) => chosen.has(r.id));
  const togglePage = () => setChosen(pageChosen ? new Set() : new Set(rows.map((r) => r.id)));
  const selection: Selection | null = allMatching
    ? { ids: null, label: "Every lead in this view" }
    : chosen.size > 0
      ? { ids: [...chosen].slice(0, 1000), label: `${chosen.size} selected` }
      : null;
  const select = canBulk ? { chosen, toggle, pageChosen, togglePage, allMatching } : undefined;

  return (
    <>
      <PageHeader
        title="Leads"
        description="Every enquiry you can see, newest first."
        action={
          !adding && (
            <div className="flex gap-2">
              {can(me, "leads", "export") && <ExportMenu query={query} ids={selection?.ids ?? null} />}
              {can(me, "leads", "import") && (
                <Link to="/leads/import" className={buttonClass("secondary")}>
                  <Upload className="size-4" /> Import
                </Link>
              )}
              {can(me, "leads", "create") && (
                <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
                  New lead
                </Button>
              )}
            </div>
          )
        }
      />
      {adding && (
        <NewLeadForm
          onCancel={() => setAdding(false)}
          onCreated={(lead) => {
            // A re-enquiry opens the existing lead, whose timeline shows "Enquired again".
            setAdding(false);
            navigate({ to: "/leads/$leadId", params: { leadId: lead.id } });
          }}
        />
      )}

      <nav aria-label="Lead views" className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-1">
        {views.map((v) => (
          <Link
            key={v}
            to="/leads"
            search={(prev) => (current ? { view: v } : { ...prev, view: v, saved: undefined })}
            className={cx(
              "inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-sm font-medium transition-colors",
              !current && v === view ? "bg-primary text-on-primary" : "text-muted hover:bg-surface hover:text-ink",
            )}
          >
            {LEAD_VIEWS[v].label}
          </Link>
        ))}
        {(savedViews.data ?? []).map((v) => (
          <Link
            key={v.id}
            to="/leads"
            search={{ saved: v.id, ...searchFromFilters(v.filters) }}
            title={v.shared && !v.mine ? `Shared by ${v.owner.name}` : undefined}
            className={cx(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors",
              current?.id === v.id ? "bg-primary text-on-primary" : "text-muted hover:bg-surface hover:text-ink",
            )}
          >
            {v.shared ? <Users className="size-3.5" aria-label="Shared" /> : <Bookmark className="size-3.5" aria-label="Saved" />}
            {v.name}
          </Link>
        ))}
      </nav>

      {current && <SavedViewBar view={current} />}
      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
        <label className="relative">
          <span className="sr-only">Search leads</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Name, phone, email or L-number"
            className="h-11 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-base text-ink placeholder:text-muted focus:border-primary focus:outline-2 focus:outline-offset-0 focus:outline-primary/25 sm:text-[15px]"
          />
        </label>
        <Select
          aria-label="Project"
          value={search.project ?? ""}
          onChange={(e) => navigate({ search: (prev) => ({ ...prev, project: e.target.value || undefined }) })}
        >
          <option value="">All projects</option>
          <option value="none">No project</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Stage"
          value={search.stage ?? ""}
          onChange={(e) => navigate({ search: (prev) => ({ ...prev, stage: e.target.value || undefined }) })}
        >
          <option value="">All stages</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <div className="flex gap-2">
          <Button variant={showFilters || extras ? "secondary" : "ghost"} icon={<SlidersHorizontal className="size-4" />} onClick={() => setShowFilters((f) => !f)} aria-expanded={showFilters || extras > 0} className="h-11">
            Filters{extras ? ` · ${extras}` : ""}
          </Button>
          {viewChanged && (
            <Button variant="secondary" icon={<BookmarkPlus className="size-4" />} onClick={() => setSaving(true)} className="h-11">
              Save view
            </Button>
          )}
        </div>
      </div>
      {(showFilters || extras > 0) && <FilterPanel search={search} />}
      {saving && <SaveViewDialog query={query} current={current} onClose={() => setSaving(false)} />}

      <Panel>
        {leads.isPending ? (
          <p className="px-5 py-6 text-sm text-muted">Loading…</p>
        ) : leads.error ? (
          <div className="p-5">
            <Alert>{errorMessage(leads.error)}</Alert>
          </div>
        ) : rows.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="font-medium text-ink">No leads here</p>
            <p className="mt-1 text-sm text-muted">
              {hasChanges(search) ? "Try clearing the search or filters." : "New enquiries will show up here as they arrive."}
            </p>
          </div>
        ) : (
          <>
            {select && (pageChosen || allMatching) && (
              <div className="flex flex-wrap items-center justify-center gap-2 border-b border-line bg-primary-soft/50 px-4 py-2 text-[13px] text-ink">
                {allMatching ? (
                  <>
                    Every lead in this view is selected.
                    <button type="button" className="font-medium text-primary hover:underline" onClick={clear}>
                      Clear selection
                    </button>
                  </>
                ) : (
                  <>
                    All {rows.length} shown are selected.
                    {leads.hasNextPage && (
                      <button type="button" className="font-medium text-primary hover:underline" onClick={() => setAllMatching(true)}>
                        Select every lead in this view
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
            <LeadTable rows={rows} select={select} />
            <LeadCards rows={rows} select={select} />
            {leads.hasNextPage && (
              <div className="border-t border-line p-3 text-center">
                <Button variant="ghost" busy={leads.isFetchingNextPage} onClick={() => leads.fetchNextPage()}>
                  Show more
                </Button>
              </div>
            )}
          </>
        )}
      </Panel>
      {selection && <BulkBar selection={selection} query={query} onClear={clear} />}
      {selection && <div className="h-16" aria-hidden="true" />}
    </>
  );
}

type Select = { chosen: Set<string>; toggle: (id: string) => void; pageChosen: boolean; togglePage: () => void; allMatching: boolean } | undefined;

function Check({ checked, label, onChange }: { checked: boolean; label: string; onChange: () => void }) {
  return <input type="checkbox" aria-label={label} className="size-4 cursor-pointer accent-[var(--og-primary)]" checked={checked} onChange={onChange} />;
}

function LeadTable({ rows, select }: { rows: Lead[]; select: Select }) {
  return (
    <table className="hidden w-full text-left text-sm md:table">
      <thead>
        <tr className="border-b border-line text-[13px] text-muted">
          {select && (
            <th className="w-10 py-3 pl-5">
              <Check checked={select.pageChosen || select.allMatching} label="Select all shown" onChange={select.togglePage} />
            </th>
          )}
          <th className={cx("py-3 pr-5 font-medium", select ? "pl-3" : "pl-5")}>Lead</th>
          <th className="px-3 py-3 font-medium">Project</th>
          <th className="px-3 py-3 font-medium">Stage</th>
          <th className="px-3 py-3 font-medium">Owner</th>
          <th className="px-3 py-3 font-medium">Follow-up</th>
          <th className="px-5 py-3 text-right font-medium">Received</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {rows.map((lead) => {
          const followUp = followUpLabel(lead.next_follow_up_at);
          return (
            <tr key={lead.id} className={cx("group hover:bg-canvas", select?.chosen.has(lead.id) && "bg-primary-soft/40")}>
              {select && (
                <td className="py-3 pl-5">
                  <Check checked={select.allMatching || select.chosen.has(lead.id)} label={`Select ${lead.name || leadNumber(lead.number)}`} onChange={() => select.toggle(lead.id)} />
                </td>
              )}
              <td className={cx("py-3 pr-5", select ? "pl-3" : "pl-5")}>
                <Link to="/leads/$leadId" params={{ leadId: lead.id }} className="block">
                  <span className="font-medium text-ink group-hover:text-primary">{lead.name || "No name"}</span>
                  <span className="block text-[13px] text-muted tabular-nums">
                    {leadNumber(lead.number)} · {formatPhone(lead.phone) || lead.email || "No contact"}
                  </span>
                </Link>
              </td>
              <td className="px-3 py-3 text-ink">{lead.project?.name ?? <span className="text-muted">—</span>}</td>
              <td className="px-3 py-3">
                <div className="flex flex-wrap gap-1.5">
                  <StageBadge name={lead.stage.name} category={lead.stage.category} />
                  {lead.qualified_by_delay_at && <DelayBadge />}
                </div>
              </td>
              <td className="px-3 py-3 text-ink">{lead.owner?.name ?? <span className="text-muted">Unassigned</span>}</td>
              <td className="px-3 py-3">
                <ToneText tone={followUp.tone}>{followUp.text}</ToneText>
              </td>
              <td className="px-5 py-3 text-right whitespace-nowrap text-muted">{timeAgo(lead.received_at)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function LeadCards({ rows, select }: { rows: Lead[]; select: Select }) {
  return (
    <ul className="divide-y divide-line md:hidden">
      {rows.map((lead) => {
        const followUp = followUpLabel(lead.next_follow_up_at);
        return (
          <li key={lead.id} className={cx("flex items-start", select?.chosen.has(lead.id) && "bg-primary-soft/40")}>
            {select && (
              <span className="py-4 pl-4">
                <Check checked={select.allMatching || select.chosen.has(lead.id)} label={`Select ${lead.name || leadNumber(lead.number)}`} onChange={() => select.toggle(lead.id)} />
              </span>
            )}
            <Link to="/leads/$leadId" params={{ leadId: lead.id }} className="block min-w-0 flex-1 px-4 py-3.5 active:bg-canvas">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{lead.name || "No name"}</p>
                  <p className="truncate text-[13px] text-muted">
                    {leadNumber(lead.number)} · {lead.project?.name ?? "No project"}
                  </p>
                </div>
                <StageBadge name={lead.stage.name} category={lead.stage.category} />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <ToneText tone={followUp.tone}>{followUp.text}</ToneText>
                <span className="text-muted">{lead.owner?.name ?? "Unassigned"}</span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
