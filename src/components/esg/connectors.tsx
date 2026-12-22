"use client";

// Connectors (WS2B): what the API sends, the words the screens use, and the run
// detail shared by the connector page. Administrators and data owners use these
// screens, so the strings are English only.

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, Download, FileSpreadsheet } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Spinner } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { esgDownload } from "@/lib/esg/api";
import { fmtDateTime, fmtValue, groupIn, shortHash } from "@/lib/esg/format";
import { defineMessages, useMessages } from "@/lib/esg/messages";
import { cn } from "@/lib/utils";

// ── types ───────────────────────────────────────────────────────────────────
export type Filed = {
  siteCode: string; metricCode: string; metricName: string; month: string; period: string; unit: string; value?: number; rows: number;
  newRows?: number; outcome: string; code?: string; message: string; taskId?: string; recordId?: string; flags?: string[];
};
export type RunOut = {
  id: string; trigger: string; status: string; attempt: number; templateVersion: number; sourceName: string | null; rawSha256: string | null;
  files: { name: string; sha256: string; rows?: number; bytes?: number }[]; rowsRead: number | null; rowsAccepted: number | null;
  rowsRejected: number | null; rowsDuplicate: number | null; rowsSkipped: number | null; rowsReplaced?: number; reasons: Record<string, number>; filed: Filed[];
  error: string | null; entries: Record<string, number>; triggeredBy: string | null; startedAt: string | null; finishedAt: string | null;
};
export type RunRow = {
  rowNo: number; status: string; raw: Record<string, unknown>; errors: { field: string | null; code: string; message: string }[];
  siteCode: string | null; metricCode: string | null; metricName: string | null; period: string | null; value: number | null; unit: string | null;
  sourceValue: number | null; sourceUnit: string | null; filed: boolean; recordId: string | null;
};
export type RunDetail = RunOut & { rows: RunRow[]; rowsShown: number; rowsVisible: number; canDownloadSource: boolean };
export type ConnectorOut = {
  id: string; name: string; kind: string; kindLabel: string; status: string;
  template: { id: string; name: string; family: string; publishedVersion: number | null } | null;
  schedule: string | null; scheduleText: string | null; nextRunAt: string | null; owner: { id: string; name: string | null } | null;
  failures: number; lastRun: RunOut | null; lastRunAt: string | null; lastRunStatus: string | null; hookPath: string | null;
  canManage: boolean; createdAt: string | null; config?: Record<string, string | number>; credentialsRef?: string | null;
  credentialEnv?: string | null; heldRows?: number; credentialsSet?: Record<string, boolean>; runs?: RunOut[];
};
export type Spec = {
  columns: { site: string | null; date: string | null; value: string | null; unit: string | null; metric: string[] };
  metric: { by: string; fixed: string | null; map: Record<string, string | null> };
  site: { by: string; map: Record<string, string | null> };
  unit: { fixed: string | null; map: Record<string, string | null> };
  date: { format: string };
  sign: string; scale: number | string; aggregate: string; aggregateBy: Record<string, string>;
  filters: { column: string; op: string; values: string[] }[];
};
export type PreviewSummary = { rows: number; of: number; accepted: number; rejected: number; skipped: number; reasons: Record<string, number> };
export type VersionOut = {
  id: string; version: number; status: string; note: string | null; createdBy: string | null; createdAt: string | null;
  publishedBy: string | null; publishedAt: string | null; problems: string[]; spec?: Spec;
  preview: { fileName: string; at: string; ok: boolean; problems: string[]; summary: PreviewSummary | null; specHash: string } | null;
};
export type TemplateOut = {
  id: string; name: string; family: string; libraryKey: string | null; description: string | null; publishedVersion: number | null;
  usedBy: string[]; versions: VersionOut[];
};
export type MetaOut = {
  kinds: { code: string; label: string; config: string[]; pull: boolean }[]; families: string[]; aggregates: string[]; dateFormats: string[];
  siteBy: string[]; metricBy: string[]; signs: string[]; filterOps: string[]; meterMetrics: Record<string, string>;
  metrics: { code: string; name: string; unit: string; frequency: string; siteScope: string; units: string[] }[];
  sites: { id: string; code: string; name: string }[]; canManage: boolean;
};
// health, the mapping queue and the unit table (WP11)
export type HealthItem = {
  id: string; name: string; kind: string; family: string; status: string; failures: number; lastRunAt: string | null; lastRunStatus: string | null;
  lastRun: Omit<RunOut, "filed" | "files"> | null;
  last30: { runs: number; rowsRead: number; rowsAccepted: number; rowsRejected: number; rowsDuplicate: number; rowsSkipped: number };
  openRejects: number; rejectsByReason: { code: string; rows: number; example: string | null; queue: boolean }[]; queue: number; silent: string | null;
  meterGaps: { id: string; month: string | null; meter: string | null; missing: number | null; message: string }[] | null;
};
export type HealthOut = { asOf: string; items: HealthItem[]; queue: number; canManage: boolean };
export type QueueItem = {
  connectorId: string; connector: string; field: "site" | "unit" | "metric"; code: string; value: string; reason: string | null; rows: number;
  months: string[]; firstRowId: string; toUnit?: string | null; units?: string[]; kinds?: string[];
};
export type QueueDecision = {
  id: string; connectorId: string; connector: string; field: string; code: string; value: string; mappedTo: string | null; note: string | null;
  templateVersion: number | null; rowsRead: number; rowsAccepted: number; rowsSkipped: number; rowsStillRejected: number; filed: Filed[];
  decidedBy: string | null; decidedAt: string;
};
export type QueueOut = { items: QueueItem[]; decisions: QueueDecision[]; canResolve: boolean };
export type ResolveOut = {
  decisionId: string; field: string; code: string; value: string; mappedTo: string | null; words: string; templateVersion: number; newVersion: boolean;
  rowsRead: number; rowsAccepted: number; rowsSkipped: number; rowsDuplicate: number; rowsStillRejected: number; filed: Filed[];
  stillRejected: { rowId: string; rowNo: number; errors: { code: string; message: string }[] }[];
};
export type UnitsOut = {
  dimensions: { dimension: string; key: string; base: string; units: { unit: string; factor: number }[] }[];
  aliases: Record<string, string>; ambiguous: Record<string, string>;
};

export type PreviewOut = {
  ok: boolean; problems: string[]; columns: string[]; fileName: string; summary: PreviewSummary | null;
  rows: (RunRow & { note: string | null; month: string | null; date: string | null; conversionNote: string | null })[];
  groups: { siteCode: string; metricCode: string; metricName: string; month: string; period: string; rows: number; value: number; unit: string; aggregate: string }[];
};

// ── words ───────────────────────────────────────────────────────────────────
export const CONN_M = defineMessages({
  en: {
    title: "Connectors", desc: "ERP, HR and meter data that arrives on its own. Every row is checked; what passes lands in the review queue as a submitted entry, never as an approved value.",
    templates: "Mapping templates", templatesDesc: "How a source's columns become the portal's measures, sites and months. Each run uses the template version that was published when it started.",
    newConnector: "New connector", newTemplate: "New template", name: "Name", kind: "Kind", template: "Mapping template", status: "Status", schedule: "Schedule",
    lastRun: "Last run", owner: "Owner", none: "No connectors yet.", noTemplates: "No templates yet.", family: "Family", published: "Published", usedBy: "Used by",
    notPublished: "Not published", onUpload: "When a file is uploaded", onPush: "When the gateway pushes", nextRun: "Next {at}", never: "Not run yet",
    runNow: "Run now", upload: "Upload a file", blank: "Blank workbook", sample: "Sample file", pause: "Pause", switchOn: "Switch on",
    runs: "Runs", noRuns: "No runs yet.", started: "Started", trigger: "Trigger", source: "Source", read: "Read", accepted: "Accepted", rejected: "Rejected",
    duplicates: "Duplicates", skipped: "Skipped", entries: "Entries", attempts: "Attempt {n}", run: "Run", runStarted: "Run started {at}",
    downloadRejected: "Download rejected rows (CSV)", downloadSource: "Download the file as received", why: "Why rows were rejected",
    filed: "What was filed", noneFiled: "Nothing new to file.", site: "Site", measure: "Measure", period: "Period", value: "Value", outcome: "Outcome",
    rows: "Rows", all: "All", raw: "As received", errors: "Problems", showing: "Showing {n} of {m} rows.", openInReview: "Open in review",
    failed: "The last run failed", held: "{n} rows are held until their month ends; they are filed the night after.", settle: "File ended months now",
    settings: "Settings", save: "Save", saved: "Saved.", credentials: "Credentials", credentialsDesc: "Credentials live in the server's secret store, never in the portal. Whoever runs the portal stores each of these under this connector's credentials reference:",
    credRef: "Credentials reference", credRefHint: "A short name such as ERP_SFTP. Whoever runs the portal stores this connector's secrets under it.", isSet: "Set", notSet: "Not set",
    scheduleHint: "Five fields, India time: minute hour day month weekday. 30 6 * * * runs daily at 06:30.", webhook: "Webhook",
    webhookDesc: "The gateway posts readings to the ESG API server (not the portal's address), signed with the connector's secret.",
    webhookUrl: "Address", webhookHeaders: "Headers", webhookBody: "Body", webhookSecret: "The signing secret is stored on the server under the credentials reference {ref}.",
    config: "Source", host: "Host", port: "Port", path: "Folder", pattern: "File pattern", url: "URL", format: "Format", rowsPath: "Rows at (JSON path)",
    entity: "Entity", filter: "$filter", select: "$select", create: "Create", cancel: "Cancel", from: "From", fromLibrary: "Pre-built template",
    custom: "Start empty", library: "Pre-built", created: "Created.", description: "Description",
    SCHEDULE: "Scheduled", MANUAL: "Run now", UPLOAD: "Upload", WEBHOOK: "Webhook", SETTLE: "Held rows filed",
    RUNNING: "Running", DONE: "Done", PARTIAL: "Done, some rows rejected", FAILED: "Failed", ACTIVE: "On", PAUSED: "Paused", DRAFT: "Draft",
    PUBLISHED: "Published", RETIRED: "Retired", ACCEPTED: "Accepted", REJECTED: "Rejected", DUPLICATE: "Duplicate", SKIPPED: "Skipped",
    submitted: "Submitted for review", updated: "Sent again, total changed", unchanged: "No change", held_: "Held until the month ends",
    rejected_: "Rejected", returned: "Returned; total unchanged",
    BAD_UNIT: "Unit not convertible or ambiguous", UNKNOWN_SITE: "Site not recognised", UNKNOWN_METER: "Meter not registered", BAD_DATE: "Date not readable",
    FUTURE_DATE: "Date in the future", PERIOD_CLOSED: "Period locked", NOT_NUMERIC: "Not a number", NEGATIVE: "Negative value",
    UNMAPPED_METRIC: "Not mapped to a measure", NO_CORPORATE_SITE: "No corporate office site", ALREADY_APPROVED: "Already approved",
    ENTERED_BY_PERSON: "Entered by a person",
    SUPERSEDED: "Replaced by a corrected line", REREAD: "Read again from the mapping queue", SOURCE_EMPTIED: "Source rows corrected away",
    HR_RETURNS: "Covered by the monthly HR returns", replaced: "Replaced",
    // health and the mapping queue (WP11)
    health: "Health and mapping queue", healthDesc: "Whether each feed is arriving, what became of its rows, and the values waiting for a person to map.",
    healthTitle: "Feed health", queueTitle: "Mapping queue", queueDesc: "Rows a mapping can answer: a plant code the portal does not know, an ambiguous unit, a measure nobody mapped. Answer a value once: a new template version is published with the answer and the waiting rows are read again. Nothing is fetched twice.",
    queueEmpty: "Nothing is waiting to be mapped.", queueCount: "{n} waiting", resolve: "Answer", resolveTitle: "Answer '{value}' for {connector}",
    fieldSite: "Site", fieldUnit: "Unit", fieldMetric: "Measure", mapSite: "Map to site", notOurs: "Not one of ours (skip these rows)", notTracked: "Not tracked (skip these rows)",
    meterKind: "What the meter measures", inUnit: "The rows are in", note: "Note (optional)", answerSaved: "{words}. {read} row(s) read again: {acc} accepted, {skip} skipped, {rej} still rejected.",
    newVersion: "Template version {v} published.", meterRegistered: "Meter registered under Site meters.", stillRejectedFor: "Still rejected:",
    waitingRows: "Rows", months: "Months", reason: "Reason", decisions: "Answered", noDecisions: "Nothing answered yet.", answer: "Answer", by: "By",
    lastRunCol: "Last run", in30: "Last 30 days", openRejects: "Open rejects", rejectsByReason: "Rejects by reason", noRejects: "No open rejects.",
    inQueue: "{n} in the mapping queue", silent: "Quiet feed", meterGaps: "Meter gaps", noGaps: "No gaps in the readings.",
    readingsMissing: "{n} readings missing", units: "Unit conversions", unitsDesc: "How the portal converts the units a source writes. A unit not listed, or an ambiguous one such as a bare 'GAL', is rejected and waits in the mapping queue: it is never guessed.",
    dimension: "Measure type", baseUnit: "Base unit", factor: "1 unit =", ambiguousUnits: "Ambiguous: never converted without a person", runsN: "{n} runs",
    kindELECTRICITY: "Electricity", kindOPEN_ACCESS: "Open access power", kindWATER: "Water", kindGAS: "Gas",
  },
});
export type CT = ReturnType<typeof useMessages<keyof typeof CONN_M.en>>;
export const useConnMessages = () => useMessages(CONN_M);

const has = (k: string): k is keyof typeof CONN_M.en => k in CONN_M.en;
/** A code in words, or the code itself when there is no wording for it. */
export const say = (t: CT, code: string | null | undefined, suffix = "") => (code ? (has(code + suffix) ? t((code + suffix) as keyof typeof CONN_M.en) : code) : "—");

const TONE: Record<string, string> = {
  RUNNING: "border-blue-200 bg-blue-50 text-blue-800", DONE: "border-emerald-200 bg-emerald-50 text-emerald-800",
  PARTIAL: "border-amber-200 bg-amber-50 text-amber-900", FAILED: "border-rose-200 bg-rose-50 text-rose-800",
  ACTIVE: "border-emerald-200 bg-emerald-50 text-emerald-800", PAUSED: "border-amber-200 bg-amber-50 text-amber-900",
  DRAFT: "border-slate-200 bg-slate-50 text-slate-700", PUBLISHED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  RETIRED: "border-slate-200 bg-slate-100 text-slate-500", ACCEPTED: "border-teal-200 bg-teal-50 text-teal-800",
  REJECTED: "border-rose-200 bg-rose-50 text-rose-800", DUPLICATE: "border-slate-200 bg-slate-100 text-slate-600", SKIPPED: "border-slate-200 bg-slate-100 text-slate-600",
  SUPERSEDED: "border-slate-200 bg-slate-100 text-slate-600",
  submitted: "border-blue-200 bg-blue-50 text-blue-800", updated: "border-blue-200 bg-blue-50 text-blue-800", unchanged: "border-slate-200 bg-slate-50 text-slate-700",
  held: "border-slate-200 bg-slate-50 text-slate-700", rejected: "border-rose-200 bg-rose-50 text-rose-800", returned: "border-amber-200 bg-amber-50 text-amber-900",
};

export function ConnBadge({ code, t, outcome = false }: { code: string; t: CT; outcome?: boolean }) {
  const label = outcome ? say(t, code, code === "held" || code === "rejected" ? "_" : "") : say(t, code);
  return <Badge className={TONE[code] ?? TONE.DRAFT} data-status={code}>{label}</Badge>;
}

/** When a connector runs, in words. */
export function whenText(c: ConnectorOut, t: CT): string {
  if (c.kind === "webhook_push") return t("onPush");
  if (c.kind === "excel_template") return t("onUpload");
  return c.scheduleText ?? "—";
}

export const n0 = (v: number | null | undefined) => (v === null || v === undefined ? "—" : groupIn(v));

/** Read 8 · accepted 5 · rejected 2 … in one line. */
export function RunCounts({ r, t }: { r: Pick<RunOut, "rowsRead" | "rowsAccepted" | "rowsRejected" | "rowsDuplicate" | "rowsSkipped">; t: CT }) {
  const parts: [string, number | null, string?][] = [
    [t("read"), r.rowsRead], [t("accepted"), r.rowsAccepted], [t("rejected"), r.rowsRejected, "text-rose-700"],
    [t("duplicates"), r.rowsDuplicate], [t("skipped"), r.rowsSkipped],
  ];
  return (
    <span className="text-sm text-slate-600">
      {parts.filter(([, v], i) => i < 3 || (v ?? 0) > 0).map(([l, v, tone], i) => (
        <span key={l}>{i > 0 && " · "}{l} <span className={cn("tabular-nums font-medium text-slate-800", (v ?? 0) > 0 && tone)}>{n0(v)}</span></span>
      ))}
    </span>
  );
}

// ── one run ─────────────────────────────────────────────────────────────────
const ROW_FILTERS = ["", "REJECTED", "ACCEPTED", "DUPLICATE", "SKIPPED", "SUPERSEDED"] as const;

export function RunView({ cid, run, name, t }: { cid: string; run: RunDetail; name: string; t: CT }) {
  const [filter, setFilter] = useState<(typeof ROW_FILTERS)[number]>(run.rowsRejected ? "REJECTED" : "");
  const act = useAction();
  const rows = run.rows.filter((r) => !filter || r.status === filter);
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const reasons = Object.entries(run.reasons ?? {}).sort((a, b) => b[1] - a[1]);
  return (
    <div className="space-y-5" data-testid="run-detail" data-run={run.id} data-status={run.status}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <ConnBadge code={run.status} t={t} />
        <span className="text-sm text-slate-600">{say(t, run.trigger)} · {t("runStarted", { at: fmtDateTime(run.startedAt) })}{run.triggeredBy ? ` · ${run.triggeredBy}` : ""}</span>
        <span className="text-sm text-slate-500">{t("template")} v{run.templateVersion}{run.attempt > 1 ? ` · ${t("attempts", { n: run.attempt })}` : ""}</span>
      </div>
      {run.sourceName && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
          <FileSpreadsheet className="h-4 w-4 text-slate-500" aria-hidden /> <span className="font-mono">{run.sourceName}</span>
          {run.rawSha256 && <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600" title={run.rawSha256}>sha256 {shortHash(run.rawSha256)}</code>}
        </p>
      )}
      {run.status === "FAILED" && run.error && (
        <Alert variant="destructive" data-testid="run-error"><AlertTriangle /><div><AlertTitle>{t("failed")}</AlertTitle><AlertDescription>{run.error}</AlertDescription></div></Alert>
      )}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5" data-testid="run-counts">
        {([["read", run.rowsRead], ["accepted", run.rowsAccepted], ["rejected", run.rowsRejected], ["duplicates", run.rowsDuplicate], ["skipped", run.rowsSkipped],
          ...(run.rowsReplaced ? [["replaced", run.rowsReplaced] as const] : [])] as const).map(([k, v]) => (
          <div key={k} className="border-t-2 border-slate-900 pt-1.5">
            <dt className="text-[13px] text-slate-600">{t(k)}</dt>
            <dd className={cn("text-2xl font-bold tabular-nums", k === "rejected" && (v ?? 0) > 0 && "text-rose-700")} data-testid={`count-${k}`}>{n0(v)}</dd>
          </div>
        ))}
      </dl>
      {(reasons.length > 0 || run.canDownloadSource) && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          {reasons.length > 0 && (
            <div>
              <p className="text-sm font-semibold text-slate-800">{t("why")}</p>
              <ul className="mt-1 space-y-0.5 text-sm text-slate-700" data-testid="run-reasons">
                {reasons.map(([code, n]) => <li key={code}><span className="tabular-nums font-medium">{groupIn(n)}</span> × {say(t, code)}</li>)}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {(run.rowsRejected ?? 0) > 0 && (
              <Button variant="outline" size="sm" disabled={!!act.busy} data-testid="download-rejected"
                onClick={() => act.run("rej", () => esgDownload(`/connectors/${cid}/runs/${run.id}/rejected.csv`, `${slug}-rejected.csv`))}>
                {act.busy === "rej" ? <Spinner /> : <Download className="h-4 w-4" />} {t("downloadRejected")}
              </Button>
            )}
            {run.canDownloadSource && (
              <Button variant="ghost" size="sm" disabled={!!act.busy}
                onClick={() => act.run("src", () => esgDownload(`/connectors/${cid}/runs/${run.id}/source`, run.files[0]?.name ?? "source"))}>
                <Download className="h-4 w-4" /> {t("downloadSource")}
              </Button>
            )}
          </div>
        </div>
      )}
      <ActionError error={act.error} />

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-800">{t("filed")}</h3>
        {!run.filed.length ? <p className="text-sm text-slate-500">{t("noneFiled")}</p> : (
          <div className="overflow-x-auto">
            <Table data-testid="run-filed">
              <TableHeader><TableRow>
                <TableHead>{t("site")}</TableHead><TableHead>{t("measure")}</TableHead><TableHead>{t("period")}</TableHead>
                <TableHead className="text-right">{t("value")}</TableHead><TableHead>{t("outcome")}</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {run.filed.map((f, i) => (
                  <TableRow key={i} data-testid={`filed-${f.siteCode}-${f.metricCode}`} data-outcome={f.outcome}>
                    <TableCell>{f.siteCode}</TableCell><TableCell>{f.metricName}</TableCell><TableCell className="whitespace-nowrap">{f.period}</TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">{f.value !== undefined && f.value !== null ? fmtValue(f.value, f.unit, true, f.metricCode) : "—"}</TableCell>
                    <TableCell>
                      <ConnBadge code={f.outcome} t={t} outcome />
                      {f.outcome !== "submitted" && f.message && <span className="mt-0.5 block max-w-md text-xs text-slate-600">{f.message}</span>}
                      {f.taskId && (f.outcome === "submitted" || f.outcome === "updated") && <Link href={`/review/${f.taskId}`} className="mt-0.5 block text-xs font-medium text-primary-700 hover:underline">{t("openInReview")}</Link>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-800">{t("rows")}</h3>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("rows")}>
            {ROW_FILTERS.map((f) => (
              <button key={f || "all"} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} data-testid={`rows-${f || "all"}`}
                className={cn("rounded-full border px-2.5 py-0.5 text-xs", filter === f ? "border-primary-700 bg-primary-700 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-500")}>
                {f ? say(t, f) : t("all")}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <Table data-testid="run-rows">
            <TableHeader><TableRow>
              <TableHead className="w-12 text-right">#</TableHead><TableHead>{t("status")}</TableHead><TableHead>{t("site")}</TableHead>
              <TableHead>{t("measure")}</TableHead><TableHead className="text-right">{t("value")}</TableHead><TableHead>{t("raw")}</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.rowNo} data-testid={`row-${r.rowNo}`} data-status={r.status}>
                  <TableCell className="text-right tabular-nums text-slate-500">{r.rowNo}</TableCell>
                  <TableCell>
                    <ConnBadge code={r.status} t={t} />
                    {r.errors.map((e, i) => <span key={i} className={cn("mt-0.5 block max-w-xs text-xs", r.status === "REJECTED" ? "text-rose-800" : "text-slate-600")}>{e.message}</span>)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{r.siteCode ?? "—"}</TableCell>
                  <TableCell>{r.metricName ?? "—"}{r.period && <span className="block text-xs text-slate-500">{r.period}</span>}</TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {r.value !== null ? fmtValue(r.value, r.unit, true, r.metricCode) : "—"}
                    {r.sourceUnit && r.unit && r.sourceUnit !== r.unit && r.sourceValue !== null && <span className="block text-xs text-slate-500">{fmtValue(r.sourceValue, r.sourceUnit)}</span>}
                  </TableCell>
                  <TableCell className="max-w-sm font-mono text-xs text-slate-600">{Object.entries(r.raw).map(([k, v]) => `${k}: ${v ?? ""}`).join(" · ")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {run.rowsVisible > run.rowsShown && <p className="text-xs text-slate-500">{t("showing", { n: groupIn(run.rowsShown), m: groupIn(run.rowsVisible) })}</p>}
      </section>
    </div>
  );
}
