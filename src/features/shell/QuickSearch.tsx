import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Building2, CornerDownLeft, FileText, Search, Target } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { api, unwrapPage } from "../../api/client";
import type { Me } from "../../api/types";
import { useSession } from "../../app/session-context";
import { cx } from "../../design-system/cx";
import { can } from "../../lib/can";
import { formatPhone } from "../../lib/format";
import { leadNumber } from "../../lib/leads";
import { useLeadOptions } from "../leads/useLeadOptions";

type Item = { key: string; group: string; label: string; hint?: string; icon: ReactNode; to: string };

function pages(me: Me | undefined): { label: string; to: string; show: boolean }[] {
  return [
    { label: "My day", to: "/", show: true },
    { label: "Leads", to: "/leads", show: can(me, "leads", "view") },
    { label: "Tasks", to: "/tasks", show: can(me, "tasks", "view") },
    { label: "Visits", to: "/visits", show: can(me, "leads", "view") },
    { label: "Reports", to: "/reports", show: can(me, "reports", "view") },
    { label: "Team performance", to: "/reports/team", show: can(me, "reports", "view") },
    { label: "Projects", to: "/projects", show: can(me, "projects", "view") },
    { label: "Import leads", to: "/leads/import", show: can(me, "leads", "import") },
    { label: "Members", to: "/settings/members", show: can(me, "members", "view") },
    { label: "Distribution", to: "/settings/distribution", show: can(me, "assignment", "configure") },
    { label: "Lead sources", to: "/settings/lead-sources", show: can(me, "integrations", "manage") },
    { label: "My availability", to: "/settings/availability", show: can(me, "leads", "edit") },
    { label: "Notifications", to: "/settings/notifications", show: true },
    { label: "Workspace settings", to: "/settings/workspace", show: true },
    { label: "Audit log", to: "/settings/audit", show: can(me, "workspace", "manage") },
    { label: "Security", to: "/settings/security", show: true },
  ].filter((p) => p.show);
}

/** Ctrl+K (or /) from anywhere: jump to a lead, a project or a page. */
export function QuickSearch() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName));
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search"
        className="flex h-10 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm text-muted hover:border-primary/40 hover:text-ink sm:w-56"
      >
        <Search className="size-4" />
        <span className="hidden flex-1 text-left sm:inline">Search</span>
        <kbd className="hidden rounded border border-line px-1.5 text-[11px] sm:inline">Ctrl K</kbd>
      </button>
      {open && <SearchDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function SearchDialog({ onClose }: { onClose: () => void }) {
  const { me } = useSession();
  const router = useRouter();
  const { projects } = useLeadOptions();
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handle = setTimeout(() => setTerm(text.trim()), 200);
    return () => clearTimeout(handle);
  }, [text]);
  useEffect(() => input.current?.focus(), []);

  const leads = useQuery({
    queryKey: ["quick-search", term],
    queryFn: () => unwrapPage(api.GET("/api/v1/leads", { params: { query: { q: term, limit: 6 } } })),
    enabled: term.length >= 2 && can(me, "leads", "view"),
    staleTime: 30_000,
  });

  const items: Item[] = useMemo(() => {
    const needle = text.trim().toLowerCase();
    const found: Item[] = [];
    for (const lead of leads.data?.data ?? []) {
      found.push({
        key: `lead-${lead.id}`,
        group: "Leads",
        label: lead.name || leadNumber(lead.number),
        hint: [leadNumber(lead.number), formatPhone(lead.phone) || lead.email, lead.project?.name].filter(Boolean).join(" · "),
        icon: <Target className="size-4" />,
        to: `/leads/${lead.id}`,
      });
    }
    if (needle) {
      for (const project of projects.filter((p) => p.name.toLowerCase().includes(needle) || p.code?.toLowerCase().includes(needle)).slice(0, 4)) {
        found.push({ key: `project-${project.id}`, group: "Projects", label: project.name, hint: project.city || undefined, icon: <Building2 className="size-4" />, to: `/leads?project=${project.id}&view=open` });
      }
    }
    for (const page of pages(me).filter((p) => !needle || p.label.toLowerCase().includes(needle)).slice(0, needle ? 5 : 8)) {
      found.push({ key: `page-${page.to}`, group: "Go to", label: page.label, icon: <FileText className="size-4" />, to: page.to });
    }
    return found;
  }, [leads.data, projects, me, text]);

  const safeActive = Math.min(active, Math.max(0, items.length - 1));
  function go(item: Item | undefined) {
    if (!item) return;
    onClose();
    router.history.push(item.to);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div role="dialog" aria-label="Search" className="relative w-full max-w-lg overflow-hidden rounded-xl bg-surface shadow-2xl">
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Search className="size-4 text-muted" />
          <input
            ref={input}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((i) => Math.min(i + 1, items.length - 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              }
              if (e.key === "Enter") go(items[safeActive]);
            }}
            placeholder="A name, phone number, L-number, project or page"
            aria-label="Search for"
            className="h-12 min-w-0 flex-1 bg-transparent text-[15px] text-ink placeholder:text-muted focus:outline-none"
          />
        </div>
        <ul className="max-h-[60vh] overflow-y-auto py-1" role="listbox" aria-label="Results">
          {term.length >= 2 && leads.isFetching && !leads.data && <li className="px-4 py-2 text-[13px] text-muted">Searching leads…</li>}
          {items.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">Nothing found.</li>}
          {items.map((item, i) => (
            <li key={item.key} role="option" aria-selected={i === safeActive}>
              {(i === 0 || items[i - 1].group !== item.group) && <p className="px-4 pt-2 pb-1 text-[12px] font-medium text-muted">{item.group}</p>}
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => go(item)}
                className={cx("flex w-full items-center gap-3 px-4 py-2 text-left", i === safeActive && "bg-primary-soft")}
              >
                <span className="text-muted">{item.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink">{item.label}</span>
                  {item.hint && <span className="block truncate text-[12px] text-muted">{item.hint}</span>}
                </span>
                {i === safeActive && <CornerDownLeft className="size-3.5 text-muted" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
