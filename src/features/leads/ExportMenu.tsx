import { useMutation } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "../../api/client";
import { ApiError, errorMessage } from "../../api/errors";
import { Button } from "../../design-system/Button";
import type { LeadQuery } from "../../lib/leadViews";
import { StepUpDialog } from "./StepUpDialog";

type Format = "xlsx" | "csv";

async function download(format: Format, query: LeadQuery, ids: string[] | null) {
  const { data, error, response } = await api.POST("/api/v1/leads/export", {
    params: { query: ids ? {} : query },
    body: { format, ...(ids ? { ids } : {}) },
    parseAs: "blob",
  });
  if (error !== undefined || !response.ok || !data) throw ApiError.from(response.status, error);
  const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? `leads.${format}`;
  const url = URL.createObjectURL(data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Exports the current view, or the selected leads. Asks for a fresh code when the server wants one. */
export function ExportMenu({ query, ids }: { query: LeadQuery; ids: string[] | null }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState<Format | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const run = useMutation({
    mutationFn: (format: Format) => download(format, query, ids),
    onError: (error, format) => error instanceof ApiError && error.code === "step_up_required" && setConfirming(format),
  });

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const confirmed = useCallback(() => {
    const format = confirming;
    setConfirming(null);
    if (format) run.mutate(format);
  }, [confirming, run]);

  return (
    <div ref={box} className="relative">
      <Button variant="secondary" icon={<Download className="size-4" />} busy={run.isPending} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        Export{ids ? ` ${ids.length}` : ""}
      </Button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-1 w-52 overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-lg">
          {(
            [
              ["xlsx", "Excel (.xlsx)"],
              ["csv", "CSV"],
            ] as [Format, string][]
          ).map(([format, label]) => (
            <button
              key={format}
              type="button"
              role="menuitem"
              className="block w-full px-3 py-2 text-left text-sm text-ink hover:bg-primary-soft"
              onClick={() => {
                setOpen(false);
                run.mutate(format);
              }}
            >
              {label}
            </button>
          ))}
          <p className="border-t border-line px-3 py-2 text-[12px] text-muted">{ids ? "The selected leads." : "Everything in this view, up to 20,000 leads."}</p>
        </div>
      )}
      {run.error && !(run.error instanceof ApiError && run.error.code === "step_up_required") && (
        <p className="absolute right-0 mt-1 w-64 rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger shadow">{errorMessage(run.error)}</p>
      )}
      {confirming && <StepUpDialog onDone={confirmed} onCancel={() => setConfirming(null)} />}
    </div>
  );
}
