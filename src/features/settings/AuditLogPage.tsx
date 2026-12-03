import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Moon, ShieldAlert } from "lucide-react";
import { useState } from "react";

import { api, unwrap, unwrapPage } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { AuditEntry } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Avatar } from "../../design-system/Avatar";
import { Button } from "../../design-system/Button";
import { cx } from "../../design-system/cx";
import { Alert, Chip, PageHeader, Panel } from "../../design-system/Panel";
import { can } from "../../lib/can";
import { describeDevice } from "../../lib/format";

const AREAS = [
  ["", "Everything"],
  ["leads", "Leads"],
  ["visits", "Visits"],
  ["members", "Members"],
  ["roles", "Roles"],
  ["teams", "Teams"],
  ["distribution", "Distribution"],
  ["integrations", "Lead sources"],
  ["imports", "Imports"],
  ["projects", "Projects"],
  ["workspace", "Workspace"],
  ["settings", "Settings"],
] as const;

const CONTROL = "h-10 rounded-lg border border-line bg-surface px-2.5 text-sm text-ink";

function when(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

function targetLink(entry: AuditEntry) {
  if (!entry.target_id) return null;
  const label = entry.target_label || entry.target_type;
  if (entry.target_type === "lead") {
    return (
      <Link to="/leads/$leadId" params={{ leadId: entry.target_id }} className="font-medium text-primary hover:underline">
        {label}
      </Link>
    );
  }
  if (entry.target_type === "lead_source") {
    return (
      <Link to="/settings/lead-sources/$sourceId" params={{ sourceId: entry.target_id }} className="font-medium text-primary hover:underline">
        Open the source
      </Link>
    );
  }
  return entry.target_label ? <span className="text-ink">{entry.target_label}</span> : null;
}

/** Who changed what, and when. Field names are shown; their values never are. */
export function AuditLogPage() {
  const { me } = useSession();
  const [area, setArea] = useState("");
  const [actor, setActor] = useState("");
  const [sensitive, setSensitive] = useState(false);
  const allowed = can(me, "workspace", "manage");
  const query = { ...(area ? { area } : {}), ...(actor ? { actor } : {}), ...(sensitive ? { sensitive: true } : {}) };
  const entries = useInfiniteQuery({
    queryKey: ["audit", query],
    queryFn: ({ pageParam }) => unwrapPage(api.GET("/api/v1/audit", { params: { query: { ...query, limit: 50, ...(pageParam ? { cursor: pageParam } : {}) } } })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
    enabled: allowed,
  });
  const people = useQuery({
    queryKey: ["members"],
    queryFn: () => unwrapPage(api.GET("/api/v1/members", { params: { query: { limit: 200 } } })),
    enabled: allowed,
  });

  if (!allowed) {
    return (
      <>
        <PageHeader title="Audit log" />
        <Alert tone="info">Only people who manage the workspace can see the audit log.</Alert>
      </>
    );
  }
  const rows = entries.data?.pages.flatMap((p) => p.data) ?? [];
  const undone = new Set(rows.filter((e) => e.action === "leads.bulk_undo").map((e) => (e.data as { job?: string } | null)?.job));

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every change made in this workspace: who, what and when. Names of the fields changed are kept; their values are not."
      />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <select aria-label="Area" className={CONTROL} value={area} onChange={(e) => setArea(e.target.value)}>
          {AREAS.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <select aria-label="Person" className={CONTROL} value={actor} onChange={(e) => setActor(e.target.value)}>
          <option value="">Everyone</option>
          {(people.data?.data ?? []).map((m) => (
            <option key={m.id} value={m.id}>
              {m.user.full_name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 px-2 text-sm text-ink">
          <input type="checkbox" className="size-4 accent-[var(--og-primary)]" checked={sensitive} onChange={(e) => setSensitive(e.target.checked)} />
          Exports, bulk changes, deletions and access changes only
        </label>
      </div>
      <Panel>
        {entries.isPending ? (
          <p className="px-5 py-6 text-sm text-muted">Loading…</p>
        ) : entries.error ? (
          <div className="p-5">
            <Alert>{errorMessage(entries.error)}</Alert>
          </div>
        ) : rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">Nothing here yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((entry) => (
              <Entry key={entry.id} entry={entry} undone={undone.has((entry.data as { job?: string } | null)?.job)} />
            ))}
          </ul>
        )}
        {entries.hasNextPage && (
          <div className="border-t border-line px-5 py-3">
            <Button size="sm" variant="ghost" busy={entries.isFetchingNextPage} onClick={() => entries.fetchNextPage()}>
              Show older
            </Button>
          </div>
        )}
      </Panel>
    </>
  );
}

function Entry({ entry, undone }: { entry: AuditEntry; undone: boolean }) {
  const queryClient = useQueryClient();
  const data = (entry.data ?? {}) as { job?: string; filters?: Record<string, string> };
  const undo = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/bulk-jobs/{job_id}/undo", { params: { path: { job_id: data.job! } } })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["audit"] });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
  });
  const filters = data.filters ? Object.entries(data.filters).filter(([k]) => k !== "limit") : [];

  return (
    <li className={cx("flex gap-3 px-5 py-3.5", entry.unusual && "bg-danger-soft/40")}>
      <Avatar name={entry.actor_name || "?"} size={32} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="font-medium text-ink">{entry.actor_name || "Someone"}</span>
          <span className="text-ink">{entry.summary}</span>
          {targetLink(entry)}
          {entry.unusual && (
            <Chip tone="danger">
              <Moon className="mr-1 size-3" /> Out of hours
            </Chip>
          )}
          {entry.sensitive && !entry.unusual && (
            <Chip>
              <ShieldAlert className="mr-1 size-3" /> Sensitive
            </Chip>
          )}
        </p>
        {entry.fields.length > 0 && <p className="mt-0.5 text-[13px] text-muted">Changed: {entry.fields.join(", ").replaceAll("_", " ")}</p>}
        {filters.length > 0 && <p className="mt-0.5 truncate text-[13px] text-muted">View: {filters.map(([k, v]) => `${k} = ${v}`).join(" · ")}</p>}
        <p className="mt-0.5 text-[12px] text-muted">
          <time dateTime={entry.created_at}>{when(entry.created_at)}</time>
          {entry.user_agent && ` · ${describeDevice(entry.user_agent, "web")}`}
          {entry.ip && ` · ${entry.ip}`}
        </p>
        {undo.error && <p className="mt-1 text-[13px] text-danger">{errorMessage(undo.error)}</p>}
        {undo.data && <p className="mt-1 text-[13px] text-ink">Undone: {undo.data.undo_counts.restored ?? 0} leads restored.</p>}
      </div>
      {entry.action === "leads.bulk" && data.job && !undo.data && !undone && (
        <Button size="sm" variant="secondary" busy={undo.isPending} onClick={() => window.confirm("Undo this bulk change? Leads someone has changed since are left alone.") && undo.mutate()}>
          Undo
        </Button>
      )}
    </li>
  );
}
