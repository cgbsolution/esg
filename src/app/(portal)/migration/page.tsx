"use client";

// F18 — legacy migration: upload a previous tool's export (CSV / XLSX) →
// map columns (saved templates) → validation report → import as
// sourceType=IMPORT → reconcile against the previously filed BRSR.

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, FileSpreadsheet, History, Upload } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, EmptyState, FySelect, LineageValue, Section, Spinner, StatusBadge } from "@/components/esg/ui";
import { EsgApiError, esgApi, esgUpload, useEsg } from "@/lib/esg/api";
import { count, fmtDateTime, fmtPct, fmtValue } from "@/lib/esg/format";
import { Field, Steps } from "../_assurance/shared";

type Batch = {
  id: string; fileName: string; sha256: string; status: "UPLOADED" | "VALIDATED" | "IMPORTED"; rowCount: number; validCount: number; errorCount: number;
  importedCount: number; columns: string[]; templateId: string | null;
  mapping: { fields?: Record<string, string>; metricMap?: Record<string, string>; unitMap?: Record<string, string>; summary?: Summary } | null;
  createdBy: string | null; createdAt: string; preview?: Record<string, string>[]; suggestedMapping?: Record<string, string | null>;
};
type Summary = { rows: number; valid: number; errors: number; byMetric: Record<string, number>; byError: Record<string, number>; fys: string[] };
type RowOut = { id: string; rowNo: number; status: string; errors: { field: string; code: string; message: string }[]; raw: Record<string, string> };
type ParamVal = { value: string; rows: number; units: string[]; suggestedMetric: string | null };
type Template = { id: string; name: string; mapping: Record<string, string>; metricMap: Record<string, string>; unitMap: Record<string, string> };
type MetricDef = { code: string; name: string; unit: string; allowedUnits: string[] };
type ImportRes = { imported: number; unchanged: number; refusedLocked: number; periodsCreated: string[]; fys: string[]; calc: { runId: string; outputsHash: string } | null };
type Recon = {
  fy: string | null; availableFys: string[]; tolerancePct: number;
  summary: { MATCH: number; MISMATCH: number; MISSING: number };
  rows: { resultCode: string; label: string; unit: string; filedValue: number; computedValue: number | null; resultId: string | null; deltaPct: number | null; status: string; note: string | null }[];
};

const STEPS = ["Upload", "Map columns", "Validate", "Import", "Reconcile"];
const TARGETS: { key: string; label: string; required: boolean; hint: string }[] = [
  { key: "site", label: "Site", required: true, hint: "Site code or name" },
  { key: "period", label: "Period", required: true, hint: "Month, e.g. Apr-2022" },
  { key: "metric", label: "Metric / parameter", required: true, hint: "Matched to portal metrics below" },
  { key: "value", label: "Value", required: true, hint: "Numeric quantity" },
  { key: "unit", label: "Unit", required: true, hint: "Converted explicitly to the metric's unit" },
  { key: "evidence", label: "Evidence file name", required: false, hint: "Kept as the record's source reference" },
];

export default function MigrationPage() {
  return (
    <RequirePerm perm="ESG.IMPORT">
      <MigrationInner />
    </RequirePerm>
  );
}

function stepFor(b: Batch | null): number {
  if (!b) return 0;
  if (b.status === "IMPORTED") return 4;
  if (b.status === "VALIDATED") return 2;
  return 1;
}

function MigrationInner() {
  const [batch, setBatch] = useState<Batch | null>(null);
  const [step, setStep] = useState(0);
  const [reconFy, setReconFy] = useState("");
  const batches = useEsg<Batch[]>("/migration/batches");

  const openBatch = async (id: string) => {
    const b = await esgApi<Batch>(`/migration/batches/${id}`);
    setBatch(b);
    setStep(stepFor(b));
    if (b.mapping?.summary?.fys?.length) setReconFy(b.mapping.summary.fys[0]);
  };
  const canSelect = (i: number) => i === 0 || i === 4 || (!!batch && (i === 1 ? batch.status !== "IMPORTED" : i === 2 ? !!batch.mapping?.fields && batch.status !== "IMPORTED" : i === 3 ? batch.status === "VALIDATED" : false));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Legacy import"
        description="Bring history from a previous ESG tool: upload its export, map the columns once (save it as a template), validate, import, then reconcile against what was filed."
        breadcrumbs={[{ label: "Legacy migration" }]}
      />
      <Card>
        <CardContent className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
          <Steps steps={STEPS} current={step} onSelect={setStep} canSelect={canSelect} />
          {batch && (
            <div className="flex items-center gap-2 text-xs text-slate-500" data-testid="current-batch">
              <FileSpreadsheet className="h-4 w-4" /> {batch.fileName} · {count(batch.rowCount, "row")} · <StatusBadge status={batch.status === "IMPORTED" ? "APPROVED" : batch.status === "VALIDATED" ? "SUBMITTED" : "OPEN"} label={batch.status.toLowerCase()} />
            </div>
          )}
        </CardContent>
      </Card>

      {step === 0 && (
        <UploadStep
          onUploaded={(b) => { setBatch(b); setStep(1); batches.reload(); }}
          onOpen={openBatch}
        />
      )}
      {step === 1 && batch && <MappingStep batch={batch} onSaved={(b) => { setBatch(b); setStep(2); batches.reload(); }} />}
      {step === 2 && batch && <ValidateStep batch={batch} onValidated={(b) => { setBatch(b); batches.reload(); }} onNext={() => setStep(3)} />}
      {step === 3 && batch && (
        <ImportStep batch={batch} onImported={(b, fy) => { setBatch(b); if (fy) setReconFy(fy); batches.reload(); }} onNext={() => setStep(4)} />
      )}
      {step === 4 && <ReconcileStep fy={reconFy} setFy={setReconFy} />}

      <Section title="Import batches" description="Every upload is kept with its file hash; the same file cannot be imported twice.">
        <DataState state={batches} rows={2}>
          {(rows) =>
            rows.length === 0 ? (
              <EmptyState title="No imports yet" icon={<History className="h-8 w-8" />} />
            ) : (
              <Table data-testid="batches-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>File</TableHead>
                    <TableHead>Uploaded</TableHead>
                    <TableHead className="text-right">Rows</TableHead>
                    <TableHead className="text-right">Valid</TableHead>
                    <TableHead className="text-right">Errors</TableHead>
                    <TableHead className="text-right">Imported</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="text-sm font-medium">{b.fileName}<div className="font-mono text-[10px] text-slate-400">{b.sha256.slice(0, 16)}…</div></TableCell>
                      <TableCell className="text-xs">{fmtDateTime(b.createdAt)}<div className="text-slate-500">{b.createdBy}</div></TableCell>
                      <TableCell className="text-right tabular-nums">{b.rowCount}</TableCell>
                      <TableCell className="text-right tabular-nums">{b.validCount}</TableCell>
                      <TableCell className="text-right tabular-nums">{b.errorCount}</TableCell>
                      <TableCell className="text-right tabular-nums">{b.importedCount}</TableCell>
                      <TableCell><Badge className="border-slate-200 bg-slate-50 text-slate-700">{b.status.toLowerCase()}</Badge></TableCell>
                      <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => openBatch(b.id)}>Open</Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )
          }
        </DataState>
      </Section>
    </div>
  );
}

function UploadStep({ onUploaded, onOpen }: { onUploaded: (b: Batch) => void; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<EsgApiError | null>(null);
  const go = async () => {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      onUploaded(await esgUpload<Batch>("/migration/batches", file));
    } catch (e) {
      setErr(e as EsgApiError);
    } finally {
      setBusy(false);
    }
  };
  const dup = err?.status === 409 ? (err.detail as { batch?: Batch })?.batch : undefined;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Upload className="h-4 w-4 text-primary-700" /> 1 · Upload the export</CardTitle>
        <CardDescription>CSV or Excel (.xlsx) with one row per site, month and parameter. The first row must hold the column names.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input ref={ref} type="file" accept=".csv,.xlsx,.xlsm,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="legacy-file" className="sm:max-w-md" />
          <Button onClick={go} disabled={!file || busy} data-testid="legacy-upload">{busy && <Spinner />} Upload</Button>
        </div>
        {err && (
          <Alert variant={dup ? "warning" : "destructive"} data-testid="upload-error">
            <AlertDescription>
              {err.message}
              {dup && (
                <Button size="sm" variant="outline" className="ml-3" onClick={() => onOpen(dup.id)} data-testid="open-earlier">Open earlier batch</Button>
              )}
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}

function MappingStep({ batch, onSaved }: { batch: Batch; onSaved: (b: Batch) => void }) {
  const templates = useEsg<Template[]>("/migration/templates");
  const metrics = useEsg<MetricDef[]>("/metrics");
  const [fields, setFields] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    const src = batch.mapping?.fields ?? batch.suggestedMapping ?? {};
    TARGETS.forEach((t) => { init[t.key] = (src as Record<string, string | null>)[t.key] ?? ""; });
    return init;
  });
  const [metricMap, setMetricMap] = useState<Record<string, string>>(batch.mapping?.metricMap ?? {});
  const [params, setParams] = useState<ParamVal[] | null>(null);
  const [paramErr, setParamErr] = useState<string | null>(null);
  const [tplName, setTplName] = useState("");
  const [tplPick, setTplPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const metricCol = fields.metric;
  useEffect(() => {
    if (!metricCol) {
      setParams(null);
      return;
    }
    setParamErr(null);
    esgApi<ParamVal[]>(`/migration/batches/${batch.id}/values?column=${encodeURIComponent(metricCol)}`)
      .then((p) => {
        setParams(p);
        setMetricMap((m) => {
          const next = { ...m };
          p.forEach((x) => { if (!next[x.value] && x.suggestedMetric) next[x.value] = x.suggestedMetric; });
          return next;
        });
      })
      .catch((e) => setParamErr((e as Error).message));
  }, [batch.id, metricCol]);

  const applyTemplate = (id: string) => {
    setTplPick(id);
    const t = templates.data?.find((x) => x.id === id);
    if (!t) return;
    setFields((f) => {
      const n = { ...f };
      TARGETS.forEach((tg) => { if (t.mapping[tg.key] && batch.columns.includes(t.mapping[tg.key])) n[tg.key] = t.mapping[tg.key]; });
      return n;
    });
    setMetricMap((m) => ({ ...m, ...t.metricMap }));
    setTplName(t.name);
  };

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const mapping: Record<string, string | null> = {};
      TARGETS.forEach((t) => { mapping[t.key] = fields[t.key] || null; });
      const usedParams = new Set((params ?? []).map((p) => p.value));
      const mm = Object.fromEntries(Object.entries(metricMap).filter(([k, v]) => v && (usedParams.size === 0 || usedParams.has(k))));
      const b = await esgApi<Batch>(`/migration/batches/${batch.id}/mapping`, { method: "POST", json: { mapping, metricMap: mm, templateName: tplName.trim() || undefined } });
      onSaved(b);
    } catch (e) {
      setErr((e as EsgApiError).message);
    } finally {
      setBusy(false);
    }
  };
  const missing = TARGETS.filter((t) => t.required && !fields[t.key]);
  const metricOptions = metrics.data ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-base">2 · Map columns</CardTitle>
          <CardDescription className="mt-1">Say which column holds what, and which of our metrics each parameter is.</CardDescription>
        </div>
        {(templates.data?.length ?? 0) > 0 && (
          <div className="w-full sm:w-72">
            <Select value={tplPick} onValueChange={applyTemplate} aria-label="Load template" data-testid="template-load">
              <SelectItem value="" disabled>Load a saved template…</SelectItem>
              {(templates.data ?? []).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
            </Select>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TARGETS.map((t) => (
            <Field key={t.key} label={`${t.label}${t.required ? "" : " (optional)"}`} hint={t.hint}>
              <Select value={fields[t.key]} onValueChange={(v) => setFields((f) => ({ ...f, [t.key]: v }))} aria-label={t.label} data-testid={`map-${t.key}`}>
                <SelectItem value="">— not mapped —</SelectItem>
                {batch.columns.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </Select>
            </Field>
          ))}
        </div>

        {batch.preview && batch.preview.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-500">First rows of the file</p>
            <Table>
              <TableHeader>
                <TableRow>{batch.columns.map((c) => <TableHead key={c} className="whitespace-nowrap">{c}</TableHead>)}</TableRow>
              </TableHeader>
              <TableBody>
                {batch.preview.slice(0, 5).map((r, i) => (
                  <TableRow key={i}>{batch.columns.map((c) => <TableCell key={c} className="whitespace-nowrap text-xs">{r[c]}</TableCell>)}</TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <div>
          <p className="mb-2 text-sm font-semibold text-slate-800">Parameter → portal metric</p>
          {!metricCol ? (
            <p className="text-sm text-slate-500">Map the metric / parameter column first.</p>
          ) : paramErr ? (
            <Alert variant="destructive"><AlertDescription>{paramErr}</AlertDescription></Alert>
          ) : !params ? (
            <Spinner />
          ) : (
            <Table data-testid="param-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Parameter in file</TableHead>
                  <TableHead className="text-right">Rows</TableHead>
                  <TableHead>Units in file</TableHead>
                  <TableHead>Portal metric</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {params.map((p) => {
                  const md = metricOptions.find((m) => m.code === metricMap[p.value]);
                  return (
                    <TableRow key={p.value} data-testid="param-row" data-param={p.value}>
                      <TableCell className="text-sm font-medium">{p.value || "(blank)"}</TableCell>
                      <TableCell className="text-right tabular-nums">{p.rows}</TableCell>
                      <TableCell className="text-xs">{p.units.join(", ")}{md && <div className="text-slate-500">→ {md.unit}</div>}</TableCell>
                      <TableCell className="min-w-[260px]">
                        <Select value={metricMap[p.value] ?? ""} onValueChange={(v) => setMetricMap((m) => ({ ...m, [p.value]: v }))} aria-label={`Metric for ${p.value}`} data-testid="param-metric">
                          <SelectItem value="">— skip (rows will error) —</SelectItem>
                          {metricOptions.map((m) => <SelectItem key={m.code} value={m.code}>{m.name} ({m.unit})</SelectItem>)}
                        </Select>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-end">
          <Field label="Save mapping as template (optional)" hint="Reuse it for the next export from the same tool.">
            <Input value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="e.g. Previous cloud tool — monthly export" className="sm:w-80" data-testid="template-name" />
          </Field>
          <Button onClick={save} disabled={busy || missing.length > 0} data-testid="mapping-save">
            {busy ? <Spinner /> : <ArrowRight className="h-4 w-4" />} Save mapping &amp; continue
          </Button>
          {missing.length > 0 && <span className="text-xs text-amber-800">Map: {missing.map((m) => m.label).join(", ")}</span>}
        </div>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
      </CardContent>
    </Card>
  );
}

function ValidateStep({ batch, onValidated, onNext }: { batch: Batch; onValidated: (b: Batch) => void; onNext: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(batch.status === "VALIDATED" ? batch.mapping?.summary ?? null : null);
  const [errRows, setErrRows] = useState<RowOut[] | null>(null);
  useEffect(() => {
    if (batch.status === "VALIDATED" && errRows === null) {
      esgApi<{ rows: RowOut[] }>(`/migration/batches/${batch.id}/rows?status=ERROR&limit=200`).then((r) => setErrRows(r.rows)).catch(() => setErrRows([]));
    }
  }, [batch.id, batch.status, errRows]);
  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await esgApi<{ batch: Batch; summary: Summary; errorRows: RowOut[] }>(`/migration/batches/${batch.id}/validate`, { method: "POST" });
      setSummary(r.summary);
      setErrRows(r.errorRows);
      onValidated({ ...batch, ...r.batch, mapping: { ...(batch.mapping ?? {}), summary: r.summary } });
    } catch (e) {
      setErr((e as EsgApiError).message);
    } finally {
      setBusy(false);
    }
  };
  const f = batch.mapping?.fields ?? {};
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-base">3 · Validation report</CardTitle>
          <CardDescription className="mt-1">Each row is checked: the site exists, the period is a month, the parameter is mapped, the unit converts, the value is a number, and the month is not locked.</CardDescription>
        </div>
        <Button onClick={run} disabled={busy} data-testid="validate-run">{busy && <Spinner />} {summary ? "Re-run validation" : "Run validation"}</Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        {!summary ? (
          <EmptyState title="Not validated yet" description="Run the validation to see which rows can be imported." />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3" data-testid="validation-summary">
              <SummaryTile label="Rows in file" value={summary.rows} testId="val-rows" />
              <SummaryTile label="Valid" value={summary.valid} tone="good" testId="val-valid" />
              <SummaryTile label="With errors" value={summary.errors} tone={summary.errors ? "bad" : undefined} testId="val-errors" />
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {Object.entries(summary.byMetric).map(([k, v]) => <Badge key={k} className="border-slate-200 bg-slate-50 text-slate-700">{k}: {v}</Badge>)}
              {Object.entries(summary.byError).map(([k, v]) => <Badge key={k} className="border-rose-200 bg-rose-50 text-rose-800">{k.replace(/_/g, " ").toLowerCase()}: {v}</Badge>)}
              {summary.fys.length > 0 && <Badge className="border-indigo-200 bg-indigo-50 text-indigo-800">{summary.fys.join(", ")}</Badge>}
            </div>
            {errRows && errRows.length > 0 && (
              <Table data-testid="error-rows">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-14">Line</TableHead>
                    <TableHead>Site</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead>Parameter</TableHead>
                    <TableHead className="text-right">Value</TableHead>
                    <TableHead>Errors</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {errRows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="tabular-nums">{r.rowNo + 1}</TableCell>
                      <TableCell className="text-xs">{r.raw[f.site ?? ""]}</TableCell>
                      <TableCell className="text-xs">{r.raw[f.period ?? ""]}</TableCell>
                      <TableCell className="text-xs">{r.raw[f.metric ?? ""]}</TableCell>
                      <TableCell className="text-right text-xs">{r.raw[f.value ?? ""]} {r.raw[f.unit ?? ""]}</TableCell>
                      <TableCell className="text-xs text-rose-800">{r.errors.map((e) => e.message).join("; ")}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <div className="flex justify-end">
              <Button onClick={onNext} disabled={summary.valid === 0} data-testid="to-import"><ArrowRight className="h-4 w-4" /> Continue to import</Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function SummaryTile({ label, value, tone, testId }: { label: string; value: number; tone?: "good" | "bad"; testId: string }) {
  return (
    <Card>
      <CardContent className="py-4">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className={`text-2xl font-semibold tabular-nums ${tone === "good" ? "text-emerald-700" : tone === "bad" ? "text-rose-700" : "text-slate-900"}`} data-testid={testId}>{value.toLocaleString("en-IN")}</p>
      </CardContent>
    </Card>
  );
}

function ImportStep({ batch, onImported, onNext }: { batch: Batch; onImported: (b: Batch, fy?: string) => void; onNext: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<ImportRes | null>(null);
  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await esgApi<ImportRes & { batch: Batch }>(`/migration/batches/${batch.id}/import`, { method: "POST" });
      setRes(r);
      onImported({ ...batch, ...r.batch }, r.fys[0]);
    } catch (e) {
      setErr((e as EsgApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">4 · Import</CardTitle>
        <CardDescription>Valid rows become ledger records with source IMPORT (approved, carrying the evidence file name). Missing months are created as open periods; locked months are refused. The calculation then re-runs.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!res && (
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={go} disabled={busy || batch.status !== "VALIDATED"} data-testid="import-run">
              {busy ? <Spinner /> : <Upload className="h-4 w-4" />} Import {batch.validCount.toLocaleString("en-IN")} valid rows
            </Button>
            {busy && <span className="text-sm text-slate-500">Importing and recalculating…</span>}
          </div>
        )}
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        {res && (
          <Alert variant="success" size="lg" data-testid="import-result">
            <CheckCircle2 />
            <div>
              <AlertTitle>Import complete</AlertTitle>
              <AlertDescription className="mt-1 space-y-1">
                <p><span data-testid="imported-count" className="font-semibold">{res.imported}</span> records created, {res.unchanged} unchanged, {res.refusedLocked} refused (locked period).</p>
                {res.periodsCreated.length > 0 && <p>{res.periodsCreated.length} reporting months created as open periods ({res.fys.join(", ")}).</p>}
                {res.calc && <p>Calculation re-run · outputs hash <span className="font-mono">{res.calc.outputsHash.slice(0, 12)}…</span></p>}
              </AlertDescription>
            </div>
          </Alert>
        )}
        {res && <div className="flex justify-end"><Button onClick={onNext} data-testid="to-reconcile"><ArrowRight className="h-4 w-4" /> Reconcile with filed report</Button></div>}
      </CardContent>
    </Card>
  );
}

const RECON_TONE: Record<string, string> = {
  MATCH: "border-emerald-200 bg-emerald-50 text-emerald-800",
  MISMATCH: "border-rose-200 bg-rose-50 text-rose-800",
  MISSING: "border-slate-200 bg-slate-100 text-slate-600",
};

function ReconcileStep({ fy, setFy }: { fy: string; setFy: (f: string) => void }) {
  const st = useEsg<Recon>(`/migration/reconciliation${fy ? `?fy=${encodeURIComponent(fy)}` : ""}`);
  const active = fy || st.data?.fy || "";
  const opts = useMemo(() => st.data?.availableFys ?? [], [st.data]);
  return (
    <Section
      title="5 · Reconciliation with the previously filed BRSR"
      description={`Filed figures against the portal's recalculated totals. Within ±${st.data?.tolerancePct ?? 0.5}% counts as a match.`}
      action={opts.length > 0 ? <FySelect value={active} options={opts} onChange={setFy} id="recon-fy" /> : undefined}
    >
      <DataState state={st} rows={4}>
        {(d) =>
          d.rows.length === 0 ? (
            <EmptyState title="No previously filed figures for this FY" />
          ) : (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <SummaryTile label="Match" value={d.summary.MATCH} tone="good" testId="recon-match" />
                <SummaryTile label="Mismatch" value={d.summary.MISMATCH} tone={d.summary.MISMATCH ? "bad" : undefined} testId="recon-mismatch" />
                <SummaryTile label="Missing / not recomputable" value={d.summary.MISSING} testId="recon-missing" />
              </div>
              <Table data-testid="recon-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Figure</TableHead>
                    <TableHead className="text-right">Previously filed</TableHead>
                    <TableHead className="text-right">Recalculated</TableHead>
                    <TableHead className="text-right">Δ %</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.rows.map((r) => (
                    <TableRow key={r.resultCode} data-testid="recon-row" data-status={r.status} data-code={r.resultCode}>
                      <TableCell className="text-sm">{r.label}{r.note && <div className="text-xs text-slate-500">{r.note}</div>}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtValue(r.filedValue, r.unit)}</TableCell>
                      <TableCell className="text-right">
                        {r.computedValue === null ? <span className="text-sm text-slate-400">—</span> : <LineageValue resultId={r.resultId} value={r.computedValue} unit={r.unit} />}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{r.deltaPct === null ? "—" : fmtPct(r.deltaPct, 2)}</TableCell>
                      <TableCell><Badge className={RECON_TONE[r.status]} data-testid="recon-status">{r.status === "MATCH" ? "Match" : r.status === "MISMATCH" ? "Mismatch" : "Missing"}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        }
      </DataState>
    </Section>
  );
}
