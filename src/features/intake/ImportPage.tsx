import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, Download, FileSpreadsheet, Upload } from "lucide-react";
import { useState, type DragEvent } from "react";

import { api, unwrap, unwrapPage } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { ImportCheck, ImportJob, ImportUpdate, Source } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Button } from "../../design-system/Button";
import { buttonClass } from "../../design-system/buttonStyles";
import { cx } from "../../design-system/cx";
import { Field } from "../../design-system/Field";
import { Select } from "../../design-system/Inputs";
import { Alert, Chip, PageHeader, Panel } from "../../design-system/Panel";
import { can } from "../../lib/can";
import { formatPhone, timeAgo } from "../../lib/format";
import { IMPORT_STATUS, importSummary } from "../../lib/intake";
import { SOURCE_LABEL } from "../../lib/leads";
import { useLeadOptions } from "../leads/useLeadOptions";

const TEMPLATE = "Name,Phone,Email,Project,City,Budget,Notes,Campaign,Enquiry date\nNeha Kapoor,+91 98765 43210,neha@example.com,Skyline Towers,Pune,80L - 1Cr,Wants a 3 BHK,Diwali offer,01/12/2026\n";

export function ImportPage() {
  const { me } = useSession();
  const { job } = useSearch({ from: "/app/leads/import" }) as { job?: string };
  const navigate = useNavigate();
  const open = (id?: string) => navigate({ to: "/leads/import", search: id ? { job: id } : {} });

  const header = (
    <>
      <Link to="/leads" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Leads
      </Link>
      <PageHeader
        title="Import leads"
        description="Bring in leads from a CSV or Excel sheet. You match the columns and see exactly what will happen before anything is saved."
      />
    </>
  );
  if (!can(me, "leads", "import")) {
    return (
      <>
        {header}
        <Alert tone="info">Your role doesn't include importing leads.</Alert>
      </>
    );
  }
  return (
    <>
      {header}
      {job ? (
        <ImportJobView key={job} jobId={job} onStartOver={() => open()} />
      ) : (
        <div className="grid gap-6">
          <UploadPanel onUploaded={(j) => open(j.id)} />
          <PastImports onOpen={open} />
        </div>
      )}
    </>
  );
}

function UploadPanel({ onUploaded }: { onUploaded: (job: ImportJob) => void }) {
  const queryClient = useQueryClient();
  const [dragging, setDragging] = useState(false);
  const upload = useMutation({
    mutationFn: (file: File) =>
      unwrap(
        api.POST("/api/v1/imports", {
          body: { file } as unknown as { file: string },
          bodySerializer: () => {
            const form = new FormData();
            form.append("file", file);
            return form;
          },
        }),
      ),
    onSuccess: (job) => {
      queryClient.invalidateQueries({ queryKey: ["imports"] });
      onUploaded(job);
    },
  });

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) upload.mutate(file);
  }

  return (
    <Panel>
      <div className="grid gap-4 p-5">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
          className={cx(
            "grid cursor-pointer place-items-center gap-2 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
            dragging ? "border-primary bg-primary-soft" : "border-line hover:border-primary/50 hover:bg-primary-soft/40",
          )}
        >
          {upload.isPending ? (
            <span className="size-6 animate-spin rounded-full border-2 border-primary border-r-transparent" />
          ) : (
            <Upload className="size-6 text-primary" />
          )}
          <span className="font-medium text-ink">{upload.isPending ? "Reading the file…" : "Choose a file or drop it here"}</span>
          <span className="text-sm text-muted">CSV or Excel (.xlsx), up to 10,000 rows and 5 MB. The first row should be the column names.</span>
          <input
            type="file"
            accept=".csv,.xlsx,.xlsm,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            disabled={upload.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) upload.mutate(file);
              e.target.value = "";
            }}
          />
        </label>
        {upload.error && <Alert>{errorMessage(upload.error)}</Alert>}
        <a
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`}
          download="og-crm-import-template.csv"
          className="inline-flex items-center gap-1.5 justify-self-start text-sm font-medium text-primary hover:underline"
        >
          <Download className="size-4" /> Download a template
        </a>
      </div>
    </Panel>
  );
}

function PastImports({ onOpen }: { onOpen: (id: string) => void }) {
  const imports = useQuery({
    queryKey: ["imports"],
    queryFn: () => unwrapPage(api.GET("/api/v1/imports", { params: { query: { limit: 20 } } })),
  });
  const rows = imports.data?.data ?? [];
  if (imports.isPending || rows.length === 0) return null;
  return (
    <Panel title="Earlier imports">
      <ul className="divide-y divide-line">
        {rows.map((job) => (
          <li key={job.id}>
            <button type="button" onClick={() => onOpen(job.id)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-primary-soft/40">
              <FileSpreadsheet className="size-5 shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium text-ink">{job.file_name}</span>
                  <Chip tone={job.status === "done" ? "success" : job.status === "failed" ? "danger" : "neutral"}>{IMPORT_STATUS[job.status]}</Chip>
                </span>
                <span className="mt-0.5 block text-[13px] text-muted">
                  {job.row_count.toLocaleString()} rows
                  {importSummary(job) && ` · ${importSummary(job)}`} · {job.created_by?.name ?? "Someone"}, {timeAgo(job.created_at)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function ImportJobView({ jobId, onStartOver }: { jobId: string; onStartOver: () => void }) {
  const job = useQuery({
    queryKey: ["import", jobId],
    queryFn: () => unwrap(api.GET("/api/v1/imports/{job_id}", { params: { path: { job_id: jobId } } })),
    refetchInterval: (query) => (query.state.data?.status === "running" ? 2000 : false),
  });
  if (job.isPending) return <p className="text-sm text-muted">Loading…</p>;
  if (job.error) return <Alert>{errorMessage(job.error)}</Alert>;
  return job.data.status === "uploaded" ? <ImportSetup job={job.data} /> : <ImportResult job={job.data} onStartOver={onStartOver} />;
}

type Who = "rules" | "person" | "nobody";

function ImportSetup({ job }: { job: ImportJob }) {
  const { me } = useSession();
  const queryClient = useQueryClient();
  const { projects, assignees } = useLeadOptions();
  const crmFields = useQuery({ queryKey: ["intake-fields"], queryFn: () => unwrap(api.GET("/api/v1/intake/fields")), staleTime: Infinity });
  const canAssign = can(me, "leads", "assign");

  const [mapping, setMapping] = useState<Record<string, string>>(job.mapping);
  const [projectId, setProjectId] = useState(job.project?.id ?? "");
  const [leadSource, setLeadSource] = useState<Source>(job.lead_source);
  const [detail, setDetail] = useState(job.source_detail);
  const [who, setWho] = useState<Who>(job.owner ? "person" : job.auto_assign ? "rules" : "nobody");
  const [ownerId, setOwnerId] = useState(job.owner?.id ?? "");
  const [check, setCheck] = useState<ImportCheck | null>(null);

  const changed = <T,>(setter: (v: T) => void) => (value: T) => {
    setter(value);
    setCheck(null); // a check is only good for the settings it ran with
  };
  const fieldFor = (header: string) => Object.entries(mapping).find(([, h]) => h === header)?.[0] ?? "";
  const assignTo = changed((value: { header: string; field: string }) =>
    setMapping((m) => {
      const next = Object.fromEntries(Object.entries(m).map(([f, h]) => [f, h === value.header || f === value.field ? "" : h]));
      if (value.field) next[value.field] = value.header;
      return next;
    }),
  );

  const body = (): ImportUpdate => {
    const fields = crmFields.data?.fields.map((f) => f.key) ?? Object.keys(mapping);
    return {
      mapping: Object.fromEntries(fields.map((f) => [f, mapping[f] ?? ""])),
      project_id: projectId || null,
      lead_source: leadSource,
      source_detail: detail,
      auto_assign: who === "rules",
      owner_id: who === "person" && ownerId ? ownerId : null,
    };
  };
  const save = () => unwrap(api.PATCH("/api/v1/imports/{job_id}", { params: { path: { job_id: job.id } }, body: body() }));
  const runCheck = useMutation({
    mutationFn: async () => {
      await save();
      return unwrap(api.POST("/api/v1/imports/{job_id}/check", { params: { path: { job_id: job.id } } }));
    },
    onSuccess: setCheck,
  });
  const run = useMutation({
    mutationFn: async () => {
      await save();
      return unwrap(api.POST("/api/v1/imports/{job_id}/run", { params: { path: { job_id: job.id } } }));
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(["import", job.id], saved);
      queryClient.invalidateQueries({ queryKey: ["imports"] });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
  });
  const fields = (crmFields.data?.fields ?? []).filter((f) => f.key !== "owner_email" || canAssign);
  const hasContact = Boolean(mapping.phone || mapping.email);

  return (
    <div className="grid gap-6">
      <Panel title={`Match the columns of ${job.file_name}`}>
        <div className="@container grid gap-4 p-5">
          <p className="text-sm text-muted">
            {job.row_count.toLocaleString()} rows. Columns you don't match are still kept on each lead as extra details.
          </p>
          <ul className="grid gap-3">
            {job.headers.map((header, i) => {
              const samples = job.sample.map((row) => row[i]).filter(Boolean);
              return (
                <li key={header} className="grid gap-2 rounded-lg border border-line px-4 py-3 @xl:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] @xl:items-center">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{header}</p>
                    <p className="truncate text-[13px] text-muted">{samples.length ? samples.join(" · ") : "Empty in the first rows"}</p>
                  </div>
                  <select
                    aria-label={`Save “${header}” as`}
                    value={fieldFor(header)}
                    onChange={(e) => assignTo({ header, field: e.target.value })}
                    className="h-10 w-full min-w-0 rounded-lg border border-line bg-surface px-2.5 text-sm text-ink focus:border-primary focus:outline-2 focus:outline-primary/25"
                  >
                    <option value="">Keep as an extra detail</option>
                    {fields.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </li>
              );
            })}
          </ul>
          {!hasContact && <Alert>Match a column to Phone or Email. Every lead needs one of them.</Alert>}
        </div>
      </Panel>

      <Panel title="For every lead in this file">
        <div className="@container grid gap-5 p-5">
          <div className="grid gap-4 @xl:grid-cols-3">
            <Select label="Project" value={projectId} onChange={(e) => changed(setProjectId)(e.target.value)}>
              <option value="">{mapping.project ? "From the Project column" : "No project"}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {mapping.project ? `${p.name}, when the row has none` : p.name}
                </option>
              ))}
            </Select>
            <Select label="Source" value={leadSource} onChange={(e) => changed(setLeadSource)(e.target.value as Source)}>
              {(Object.keys(SOURCE_LABEL) as Source[]).map((key) => (
                <option key={key} value={key}>
                  {SOURCE_LABEL[key]}
                </option>
              ))}
            </Select>
            <Field label="Campaign" placeholder="e.g. Expo 2026 walk-ins" value={detail} onChange={(e) => changed(setDetail)(e.target.value)} />
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium text-ink">Who gets them</legend>
            {(
              [
                ["rules", "The distribution rules decide"],
                ...(canAssign ? [["person", "One person"] as const] : []),
                ["nobody", "Nobody yet: leave them unassigned"],
              ] as [Who, string][]
            ).map(([value, label]) => (
              <label key={value} className="flex items-center gap-2 text-sm text-ink">
                <input type="radio" name="who" className="size-4 accent-[var(--og-primary)]" checked={who === value} onChange={() => changed(setWho)(value)} />
                {label}
              </label>
            ))}
            {who === "person" && (
              <Select aria-label="Person" value={ownerId} onChange={(e) => changed(setOwnerId)(e.target.value)} className="max-w-xs">
                <option value="">Choose…</option>
                {assignees.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            )}
            {mapping.owner_email && <p className="text-[13px] text-muted">Rows with an owner's email go to that person instead.</p>}
          </fieldset>
        </div>
      </Panel>

      {(runCheck.error || run.error) && <Alert>{errorMessage(runCheck.error ?? run.error)}</Alert>}
      {check && <CheckResult check={check} />}

      <div className="flex flex-wrap gap-2">
        <Button variant={check ? "secondary" : "primary"} busy={runCheck.isPending} disabled={!hasContact || (who === "person" && !ownerId)} onClick={() => runCheck.mutate()}>
          {check ? "Check again" : "Check the file"}
        </Button>
        {check && (
          <Button busy={run.isPending} disabled={check.counts.ready === 0} onClick={() => run.mutate()}>
            Import {check.counts.ready.toLocaleString()} {check.counts.ready === 1 ? "lead" : "leads"}
          </Button>
        )}
      </div>
    </div>
  );
}

function CheckResult({ check }: { check: ImportCheck }) {
  const c = check.counts;
  const tiles: [string, number, string?][] = [
    ["Ready", c.ready],
    ["Can't be imported", c.problems],
    ["Repeated in the file", c.repeats_in_file, "Saved once, as repeat enquiries"],
    ["Already in the CRM", c.existing_contacts, "Added to their existing contact"],
  ];
  return (
    <Panel title="What will happen">
      <div className="@container grid gap-5 p-5">
        <dl className="grid grid-cols-2 gap-3 @xl:grid-cols-4">
          {tiles.map(([label, value, hint]) => (
            <div key={label} className="rounded-lg border border-line bg-canvas px-4 py-3">
              <dt className="text-[13px] text-muted">{label}</dt>
              <dd className={cx("text-2xl font-semibold tabular-nums", label === "Can't be imported" && value > 0 ? "text-danger" : "text-ink")}>
                {value.toLocaleString()}
              </dd>
              {hint && value > 0 && <p className="text-[12px] text-muted">{hint}</p>}
            </div>
          ))}
        </dl>
        {check.unknown_projects.length > 0 && (
          <Alert tone="info">
            No project matches {check.unknown_projects.map((p) => `“${p}”`).join(", ")}. Those rows use the default project above, if any. To match them
            next time, add the names as old names on the right project.
          </Alert>
        )}
        {check.unknown_owners.length > 0 && (
          <Alert tone="info">No member who works leads has the email {check.unknown_owners.join(", ")}. Those rows follow the choice above.</Alert>
        )}
        {check.problems.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-medium text-ink">Rows that will be skipped</p>
            <ul className="max-h-56 overflow-auto rounded-lg border border-line text-sm">
              {check.problems.map((p) => (
                <li key={p.row} className="flex gap-3 border-b border-line px-3 py-1.5 last:border-0">
                  <span className="w-14 shrink-0 text-muted tabular-nums">Row {p.row}</span>
                  <span className="text-ink">{p.message}</span>
                </li>
              ))}
            </ul>
            {c.problems > check.problems.length && <p className="mt-1 text-[13px] text-muted">and {c.problems - check.problems.length} more.</p>}
          </div>
        )}
        {check.preview.length > 0 && (
          <div className="overflow-x-auto">
            <p className="mb-2 text-sm font-medium text-ink">The first leads, as they'll be saved</p>
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-[13px] text-muted">
                <tr>
                  {["Row", "Name", "Phone", "Email", "Project", "City"].map((h) => (
                    <th key={h} className="border-b border-line px-2 py-1.5 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {check.preview.map((r) => (
                  <tr key={r.row} className="border-b border-line last:border-0">
                    <td className="px-2 py-1.5 text-muted tabular-nums">{r.row}</td>
                    <td className="px-2 py-1.5 text-ink">{r.name || "—"}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-ink">{r.phone ? formatPhone(r.phone) : "—"}</td>
                    <td className="px-2 py-1.5 text-ink">{r.email || "—"}</td>
                    <td className="px-2 py-1.5 text-ink">{r.project || "—"}</td>
                    <td className="px-2 py-1.5 text-ink">{r.city || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Panel>
  );
}

function ImportResult({ job, onStartOver }: { job: ImportJob; onStartOver: () => void }) {
  const queryClient = useQueryClient();
  const undo = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/imports/{job_id}/undo", { params: { path: { job_id: job.id } } })),
    onSuccess: (saved) => {
      queryClient.setQueryData(["import", job.id], saved);
      queryClient.invalidateQueries({ queryKey: ["imports"] });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
  });
  const created = job.counts.created ?? 0;

  return (
    <Panel title={job.file_name}>
      <div className="grid gap-5 p-5">
        {job.status === "running" ? (
          <p className="flex items-center gap-3 text-sm text-ink">
            <span className="size-5 animate-spin rounded-full border-2 border-primary border-r-transparent" />
            Importing {job.row_count.toLocaleString()} rows. You can leave this page: it carries on.
          </p>
        ) : (
          <div>
            <p className="text-lg font-semibold text-ink">{IMPORT_STATUS[job.status]}</p>
            <p className="text-sm text-muted">{importSummary(job) || "Nothing was imported."}</p>
          </div>
        )}
        {job.errors.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-medium text-ink">Rows that weren't imported</p>
            <ul className="max-h-56 overflow-auto rounded-lg border border-line text-sm">
              {job.errors.map((e) => (
                <li key={`${e.row}-${e.message}`} className="flex gap-3 border-b border-line px-3 py-1.5 last:border-0">
                  <span className="w-14 shrink-0 text-muted tabular-nums">{e.row ? `Row ${e.row}` : "—"}</span>
                  <span className="text-ink">{e.message}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {undo.error && <Alert>{errorMessage(undo.error)}</Alert>}
        <div className="flex flex-wrap gap-2">
          {job.status !== "running" && (
            <Link to="/leads" className={buttonClass("primary")}>
              Open leads
            </Link>
          )}
          {job.status === "done" && created > 0 && (
            <Button
              variant="danger"
              busy={undo.isPending}
              onClick={() => {
                if (window.confirm(`Remove the ${created} leads this import created? Leads someone has already worked on are kept.`)) undo.mutate();
              }}
            >
              Undo import
            </Button>
          )}
          <Button variant="ghost" onClick={onStartOver}>
            Import another file
          </Button>
        </div>
      </div>
    </Panel>
  );
}
