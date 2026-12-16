"use client";

// One mapping template (WS2B): map a source's columns to measure, site, period and
// unit, with the transformations; preview a sample file's first 50 rows with every
// problem; publish. A published version never changes: editing it starts the next.

import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Eye, Plus, Save, Send, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, Spinner } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { ConnBadge, say, useConnMessages, type CT, type MetaOut, type PreviewOut, type Spec, type TemplateOut, type VersionOut } from "@/components/esg/connectors";
import { esgApi, esgUpload, useEsg } from "@/lib/esg/api";
import { defineMessages, useMessages } from "@/lib/esg/messages";
import { fmtDateTime, fmtValue, groupIn } from "@/lib/esg/format";
import { cn } from "@/lib/utils";

const M = defineMessages({
  en: {
    editing: "Editing version {v}", editingNew: "Changes start version {v}; version {p} stays as published.", columns: "Columns",
    columnsDesc: "The source's column names, exactly as in the file's header row.", siteCol: "Site column", dateCol: "Date or month column",
    valueCol: "Value column", unitCol: "Unit column", metricCols: "Columns that say what a row is", metricColsHint: "Separate several with commas; their values are joined with \" / \".",
    measure: "Measure", metricBy: "Measure comes from", fixed: "One measure for every row", map: "A lookup of the source's values", meter: "The meter number",
    sourceValue: "Source value", portalMeasure: "Portal measure", notTracked: "Not tracked: skip the row", addRow: "Add a row",
    site: "Site", siteBy: "Find the site by", code: "Portal site code", name: "Site name", siteMap: "Codes to translate first",
    siteMapDesc: "ERP plant codes or HR location names, and the portal site each one is. Leave a site empty to skip its rows.", notReported: "Not reported: skip the row",
    siteMapOnly: "Only the translations below", datesUnits: "Dates and units", dateFormat: "Date format", fixedUnit: "Unit when there is no unit column", unitMap: "Units to translate",
    unitMapDesc: "A unit as the source writes it, and the portal unit it means. LTR, Litres, KL and kWh are understood without this.", portalUnit: "Portal unit",
    transform: "Transformations", sign: "Sign", as_is: "As it is", flip: "Flip (credits written as negatives)", scale: "Multiply by",
    aggregate: "Rows for the same site, measure and month", sum: "Add up", avg: "Average", last: "Take the latest", aggregateBy: "Different for some measures",
    filters: "Leave rows out", filtersDesc: "Rows are read only when every rule holds.", column: "Column", in: "is one of", not_in: "is not one of",
    values: "Values, separated by commas", save: "Save draft", saved: "Saved as version {v}.", previewFile: "Preview a sample file",
    previewDesc: "The first 50 rows as this mapping reads them, with every problem. Publishing needs a preview of the saved mapping with rows accepted.",
    publish: "Publish version {v}", published: "Version {v} published.", problems: "This mapping cannot be used yet", totals: "What would be filed",
    rowsOf: "{n} of {m} rows read", previewed: "Last preview: {file}, {at}", noPreview: "Not previewed since the last change.",
    history: "Versions", note: "Note", by: "By", previewCol: "Preview", readOnly: "Only administrators change templates.",
    unsaved: "Unsaved changes", aggregateHow: "How",
  },
});
type MT = ReturnType<typeof useMessages<keyof typeof M.en>>;

type Pair = { k: string; v: string };
type Form = {
  site: string; date: string; value: string; unit: string; metricCols: string;
  metricBy: string; metricFixed: string; metricMap: Pair[]; siteBy: string; siteMap: Pair[];
  dateFormat: string; unitFixed: string; unitMap: Pair[]; sign: string; scale: string; aggregate: string; aggregateBy: Pair[];
  filters: { column: string; op: string; values: string }[];
};

const pairs = (m: Record<string, string | null> | undefined): Pair[] => Object.entries(m ?? {}).map(([k, v]) => ({ k, v: v ?? "" }));
const dict = (p: Pair[], blankIsNull = true) => Object.fromEntries(p.filter((x) => x.k.trim()).map((x) => [x.k.trim(), x.v ? x.v : blankIsNull ? null : ""]));

function toForm(s: Spec): Form {
  return {
    site: s.columns.site ?? "", date: s.columns.date ?? "", value: s.columns.value ?? "", unit: s.columns.unit ?? "", metricCols: s.columns.metric.join(", "),
    metricBy: s.metric.by, metricFixed: s.metric.fixed ?? "", metricMap: pairs(s.metric.map), siteBy: s.site.by, siteMap: pairs(s.site.map),
    dateFormat: s.date.format, unitFixed: s.unit.fixed ?? "", unitMap: pairs(s.unit.map), sign: s.sign, scale: String(s.scale ?? 1),
    aggregate: s.aggregate, aggregateBy: Object.entries(s.aggregateBy ?? {}).map(([k, v]) => ({ k, v })),
    filters: (s.filters ?? []).map((f) => ({ column: f.column, op: f.op ?? "in", values: (f.values ?? []).join(", ") })),
  };
}

function toSpec(f: Form): Spec {
  return {
    columns: { site: f.site.trim() || null, date: f.date.trim() || null, value: f.value.trim() || null, unit: f.unit.trim() || null,
      metric: f.metricCols.split(",").map((x) => x.trim()).filter(Boolean) },
    metric: { by: f.metricBy, fixed: f.metricFixed || null, map: dict(f.metricMap) },
    site: { by: f.siteBy, map: dict(f.siteMap) },
    unit: { fixed: f.unitFixed.trim() || null, map: dict(f.unitMap) },
    date: { format: f.dateFormat }, sign: f.sign, scale: Number(f.scale) || f.scale, aggregate: f.aggregate,
    aggregateBy: Object.fromEntries(f.aggregateBy.filter((x) => x.k && x.v).map((x) => [x.k, x.v])),
    filters: f.filters.filter((x) => x.column.trim()).map((x) => ({ column: x.column.trim(), op: x.op, values: x.values.split(",").map((v) => v.trim()).filter(Boolean) })),
  };
}

export default function TemplatePage() {
  return (
    <RequirePerm perm="ESG.IMPORT">
      <Template />
    </RequirePerm>
  );
}

function Template() {
  const t = useConnMessages();
  const m = useMessages(M);
  const { id } = useParams<{ id: string }>();
  const tpl = useEsg<TemplateOut>(`/connectors/templates/${id}`);
  const meta = useEsg<MetaOut>("/connectors/meta");
  // Kept here: saving can start a new version, which gives the editor a fresh form.
  const [preview, setPreview] = useState<PreviewOut | null>(null);
  const [note, setNote] = useState<string | null>(null);
  return (
    <div className="space-y-5">
      <DataState state={tpl}>
        {(d) => meta.data ? <Editor key={`${d.versions[0]?.id}-${d.versions[0]?.status}`} d={d} meta={meta.data} t={t} m={m} reload={tpl.reload}
          preview={preview} setPreview={setPreview} note={note} setNote={setNote} /> : <DataState state={meta}>{() => null}</DataState>}
      </DataState>
    </div>
  );
}

function Editor({ d, meta, t, m, reload, preview, setPreview, note, setNote }: {
  d: TemplateOut; meta: MetaOut; t: CT; m: MT; reload: () => void;
  preview: PreviewOut | null; setPreview: (p: PreviewOut | null) => void; note: string | null; setNote: (n: string | null) => void;
}) {
  const { has } = useEsgMe();
  const admin = has("ESG.ADMIN");
  const latest = d.versions[0];
  const base = latest?.spec;
  const [form, setForm] = useState<Form>(() => toForm(base as Spec));
  const [dirty, setDirty] = useState(false);
  const act = useAction();
  const file = useRef<HTMLInputElement>(null);
  const set = (p: Partial<Form>) => { setForm((f) => ({ ...f, ...p })); setDirty(true); };
  useEffect(() => { if (dirty) setNote(null); }, [dirty, setNote]);
  const metrics = meta.metrics;
  const isDraft = latest?.status === "DRAFT";
  const nextV = isDraft ? latest.version : (latest?.version ?? 0) + 1;
  const pv = latest?.preview;
  const canPublish = admin && isDraft && !dirty && !!pv?.ok && (pv.summary?.accepted ?? 0) > 0;
  const cols = preview?.columns ?? [];

  async function save(): Promise<VersionOut | undefined> {
    const v = await act.run("save", () => esgApi<VersionOut>(`/connectors/templates/${d.id}/versions`, { method: "POST", json: { spec: toSpec(form) } }));
    if (v) { setDirty(false); setNote(m("saved", { v: v.version })); }
    return v;
  }
  async function runPreview(f: File) {
    let vid = latest?.id;
    if (dirty && admin) { const v = await save(); if (!v) return; vid = v.id; }
    const out = await act.run("preview", () => esgUpload<PreviewOut>(`/connectors/templates/${d.id}/versions/${vid}/preview`, f));
    if (out) { setPreview(out); reload(); }
  }
  async function publish() {
    if (await act.run("publish", () => esgApi(`/connectors/templates/${d.id}/versions/${latest.id}/publish`, { method: "POST" }))) { setNote(m("published", { v: latest.version })); reload(); }
  }
  async function saveAndReload() { if (await save()) reload(); }

  return (
    <>
      <PageHeader title={d.name} description={d.description ?? undefined}
        breadcrumbs={[{ label: t("title"), href: "/connectors" }, { label: t("templates"), href: "/connectors/templates" }, { label: d.name }]}
        action={<>
          {latest && <ConnBadge code={latest.status} t={t} />}
          {admin && <Button variant="outline" onClick={saveAndReload} disabled={!dirty || !!act.busy} data-testid="save-template">{act.busy === "save" ? <Spinner /> : <Save className="h-4 w-4" />} {m("save")}</Button>}
          {admin && <Button onClick={publish} disabled={!canPublish || !!act.busy} data-testid="publish-template">{act.busy === "publish" ? <Spinner /> : <Send className="h-4 w-4" />} {m("publish", { v: nextV })}</Button>}
        </>} />
      <p className="-mt-4 text-sm text-slate-600" data-testid="editing-note">
        {!admin ? m("readOnly") : isDraft ? m("editing", { v: latest.version }) : m("editingNew", { v: nextV, p: latest?.version ?? 0 })}
        {dirty && <span className="ml-2 font-medium text-amber-800">{m("unsaved")}</span>}
        {note && !dirty && <span className="ml-2 font-medium text-emerald-700" role="status">{note}</span>}
      </p>
      <ActionError error={act.error} />
      {(latest?.problems.length ?? 0) > 0 && !dirty && (
        <Alert variant="destructive" data-testid="spec-problems"><AlertTriangle /><div><AlertTitle>{m("problems")}</AlertTitle>
          <AlertDescription><ul className="list-disc pl-4">{latest.problems.map((p) => <li key={p}>{p}</li>)}</ul></AlertDescription></div></Alert>
      )}
      <datalist id="source-columns">{cols.map((c) => <option key={c} value={c} />)}</datalist>
      <fieldset disabled={!admin} className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-2">
        <Section title={m("columns")} desc={m("columnsDesc")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="c-site" label={m("siteCol")}><Input id="c-site" list="source-columns" value={form.site} onChange={(e) => set({ site: e.target.value })} data-testid="col-site" /></Field>
            <Field id="c-date" label={m("dateCol")}><Input id="c-date" list="source-columns" value={form.date} onChange={(e) => set({ date: e.target.value })} data-testid="col-date" /></Field>
            <Field id="c-value" label={m("valueCol")}><Input id="c-value" list="source-columns" value={form.value} onChange={(e) => set({ value: e.target.value })} data-testid="col-value" /></Field>
            <Field id="c-unit" label={m("unitCol")}><Input id="c-unit" list="source-columns" value={form.unit} onChange={(e) => set({ unit: e.target.value })} data-testid="col-unit" /></Field>
          </div>
          <Field id="c-metric" label={m("metricCols")} hint={m("metricColsHint")}><Input id="c-metric" value={form.metricCols} onChange={(e) => set({ metricCols: e.target.value })} data-testid="col-metric" /></Field>
        </Section>

        <Section title={m("measure")}>
          <Field id="mb" label={m("metricBy")}>
            <Select id="mb" value={form.metricBy} onValueChange={(v) => set({ metricBy: v })}>
              {meta.metricBy.map((b) => <SelectItem key={b} value={b}>{m(b as "fixed" | "map" | "meter")}</SelectItem>)}
            </Select>
          </Field>
          {form.metricBy === "fixed" && (
            <Field id="mf" label={t("measure")}>
              <MeasurePicker id="mf" value={form.metricFixed} onChange={(v) => set({ metricFixed: v })} metrics={metrics} empty="—" emptyDisabled />
            </Field>
          )}
          {form.metricBy === "map" && (
            <Pairs rows={form.metricMap} onChange={(metricMap) => set({ metricMap })} keyLabel={m("sourceValue")} valueLabel={m("portalMeasure")} addLabel={m("addRow")} testid="metric-map"
              value={(v, on) => (
                <MeasurePicker label={m("portalMeasure")} value={v} onChange={on} metrics={metrics} empty={m("notTracked")} />
              )} />
          )}
          {form.metricBy === "meter" && (
            <ul className="text-sm text-slate-600">{Object.entries(meta.meterMetrics).map(([k, v]) => <li key={k}>{k} → {metrics.find((x) => x.code === v)?.name ?? v}</li>)}</ul>
          )}
        </Section>

        <Section title={m("site")} desc={m("siteMapDesc")}>
          <Field id="sb" label={m("siteBy")}>
            <Select id="sb" value={form.siteBy} onValueChange={(v) => set({ siteBy: v })}>
              {meta.siteBy.map((b) => <SelectItem key={b} value={b}>{m(b === "map" ? "siteMapOnly" : (b as "code" | "name" | "meter"))}</SelectItem>)}
            </Select>
          </Field>
          <Pairs rows={form.siteMap} onChange={(siteMap) => set({ siteMap })} keyLabel={m("sourceValue")} valueLabel={m("site")} addLabel={m("addRow")} testid="site-map"
            value={(v, on) => (
              <Select aria-label={m("site")} value={v} onValueChange={on}>
                <SelectItem value="">{m("notReported")}</SelectItem>
                {meta.sites.map((s) => <SelectItem key={s.code} value={s.code}>{s.code} · {s.name}</SelectItem>)}
              </Select>
            )} />
        </Section>

        <Section title={m("datesUnits")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="df" label={m("dateFormat")}>
              <Select id="df" value={form.dateFormat} onValueChange={(v) => set({ dateFormat: v })}>{meta.dateFormats.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}</Select>
            </Field>
            <Field id="uf" label={m("fixedUnit")}><Input id="uf" value={form.unitFixed} onChange={(e) => set({ unitFixed: e.target.value })} /></Field>
          </div>
          <p className="text-xs text-slate-500">{m("unitMapDesc")}</p>
          <Pairs rows={form.unitMap} onChange={(unitMap) => set({ unitMap })} keyLabel={m("sourceValue")} valueLabel={m("portalUnit")} addLabel={m("addRow")} testid="unit-map"
            value={(v, on) => <Input aria-label={m("portalUnit")} value={v} onChange={(e) => on(e.target.value)} />} />
        </Section>

        <Section title={m("transform")}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field id="sg" label={m("sign")}>
              <Select id="sg" value={form.sign} onValueChange={(v) => set({ sign: v })}>{meta.signs.map((s) => <SelectItem key={s} value={s}>{m(s as "as_is" | "flip")}</SelectItem>)}</Select>
            </Field>
            <Field id="sc" label={m("scale")}><Input id="sc" inputMode="decimal" value={form.scale} onChange={(e) => set({ scale: e.target.value })} /></Field>
            <Field id="ag" label={m("aggregate")}>
              <Select id="ag" value={form.aggregate} onValueChange={(v) => set({ aggregate: v })} data-testid="aggregate">{meta.aggregates.map((a) => <SelectItem key={a} value={a}>{m(a as "sum" | "avg" | "last")}</SelectItem>)}</Select>
            </Field>
          </div>
          <p className="text-sm font-medium text-slate-800">{m("aggregateBy")}</p>
          <Pairs rows={form.aggregateBy} onChange={(aggregateBy) => set({ aggregateBy })} keyLabel={t("measure")} valueLabel={m("aggregateHow")} addLabel={m("addRow")} testid="aggregate-by"
            keyEditor={(k, on) => (
              <MeasurePicker label={t("measure")} value={k} onChange={on} metrics={metrics} empty="—" emptyDisabled noUnit />
            )}
            value={(v, on) => (
              <Select aria-label={m("aggregateHow")} value={v} onValueChange={on}>{meta.aggregates.map((a) => <SelectItem key={a} value={a}>{m(a as "sum" | "avg" | "last")}</SelectItem>)}</Select>
            )} />
        </Section>

        <Section title={m("filters")} desc={m("filtersDesc")}>
          <div className="space-y-2" data-testid="filters">
            {form.filters.map((f, i) => (
              <div key={i} className="grid grid-cols-[1fr_9rem_1.5fr_auto] items-center gap-2">
                <Input aria-label={m("column")} list="source-columns" value={f.column} onChange={(e) => set({ filters: form.filters.map((x, j) => j === i ? { ...x, column: e.target.value } : x) })} />
                <Select aria-label={m("column")} value={f.op} onValueChange={(v) => set({ filters: form.filters.map((x, j) => j === i ? { ...x, op: v } : x) })}>
                  {meta.filterOps.map((o) => <SelectItem key={o} value={o}>{m(o as "in" | "not_in")}</SelectItem>)}
                </Select>
                <Input aria-label={m("values")} value={f.values} onChange={(e) => set({ filters: form.filters.map((x, j) => j === i ? { ...x, values: e.target.value } : x) })} />
                <Button variant="ghost" size="sm" aria-label="Remove" onClick={() => set({ filters: form.filters.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={() => set({ filters: [...form.filters, { column: "", op: "in", values: "" }] })}><Plus className="h-4 w-4" /> {m("addRow")}</Button>
          </div>
        </Section>
      </fieldset>

      <Card data-testid="preview">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0 pb-2">
          <div><CardTitle className="text-base">{m("previewFile")}</CardTitle><CardDescription className="mt-1">{m("previewDesc")}</CardDescription></div>
          <div>
            <input ref={file} type="file" accept=".csv,.xlsx,.xls,.json" className="sr-only" data-testid="preview-input"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) runPreview(f); e.target.value = ""; }} />
            <Button variant="outline" onClick={() => file.current?.click()} disabled={!!act.busy} data-testid="preview-button">{act.busy === "preview" ? <Spinner /> : <Eye className="h-4 w-4" />} {m("previewFile")}</Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-slate-500">{pv && !dirty ? m("previewed", { file: pv.fileName, at: fmtDateTime(pv.at) }) : m("noPreview")}</p>
          {preview && <PreviewView p={preview} t={t} m={m} />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{m("history")}</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table data-testid="versions">
            <TableHeader><TableRow>
              <TableHead>v</TableHead><TableHead>{t("status")}</TableHead><TableHead>{m("note")}</TableHead><TableHead>{m("by")}</TableHead>
              <TableHead>{t("published")}</TableHead><TableHead>{m("previewCol")}</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {d.versions.map((v) => (
                <TableRow key={v.id} data-testid={`version-${v.version}`} data-status={v.status}>
                  <TableCell className="tabular-nums">{v.version}</TableCell><TableCell><ConnBadge code={v.status} t={t} /></TableCell>
                  <TableCell className="max-w-xs text-sm">{v.note ?? "—"}</TableCell>
                  <TableCell className="text-sm">{v.createdBy ?? "—"}<span className="block text-xs text-slate-500">{fmtDateTime(v.createdAt)}</span></TableCell>
                  <TableCell className="text-sm">{v.publishedAt ? <>{v.publishedBy}<span className="block text-xs text-slate-500">{fmtDateTime(v.publishedAt)}</span></> : "—"}</TableCell>
                  <TableCell className="text-sm">{v.preview?.summary ? `${groupIn(v.preview.summary.accepted)} / ${groupIn(v.preview.summary.rows)} ${t("accepted").toLowerCase()}` : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}

function Section({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">{title}</CardTitle>{desc && <CardDescription>{desc}</CardDescription>}</CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

// The HRMS template maps some 140 measures, each picked from close to 300. A closed
// picker lists only its own measure, so the page does not build every list up front.
function MeasurePicker({ id, label, value, onChange, metrics, empty, emptyDisabled, noUnit }: {
  id?: string; label?: string; value: string; onChange: (v: string) => void; metrics: MetaOut["metrics"];
  empty: string; emptyDisabled?: boolean; noUnit?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const shown = open ? metrics : metrics.filter((x) => x.code === value);
  return (
    <Select id={id} aria-label={label} value={value} onValueChange={onChange} onOpenChange={setOpen}>
      <SelectItem value="" disabled={emptyDisabled}>{empty}</SelectItem>
      {shown.map((x) => <SelectItem key={x.code} value={x.code}>{noUnit ? x.name : `${x.name} (${x.unit})`}</SelectItem>)}
    </Select>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label>{children}{hint && <p className="text-xs text-slate-500">{hint}</p>}</div>;
}

function Pairs({ rows, onChange, keyLabel, valueLabel, addLabel, value, keyEditor, testid }: {
  rows: Pair[]; onChange: (p: Pair[]) => void; keyLabel: string; valueLabel: string; addLabel: string; testid: string;
  value: (v: string, on: (v: string) => void) => ReactNode; keyEditor?: (k: string, on: (k: string) => void) => ReactNode;
}) {
  const put = (i: number, p: Partial<Pair>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <div className="space-y-2" data-testid={testid}>
      {rows.length > 0 && <div className="grid grid-cols-[1fr_1.4fr_auto] gap-2 text-xs font-medium text-slate-500"><span>{keyLabel}</span><span>{valueLabel}</span><span className="w-9" /></div>}
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_1.4fr_auto] items-center gap-2">
          {keyEditor ? keyEditor(r.k, (k) => put(i, { k })) : <Input aria-label={keyLabel} value={r.k} onChange={(e) => put(i, { k: e.target.value })} />}
          {value(r.v, (v) => put(i, { v }))}
          <Button variant="ghost" size="sm" aria-label="Remove" onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => onChange([...rows, { k: "", v: "" }])}><Plus className="h-4 w-4" /> {addLabel}</Button>
    </div>
  );
}

function PreviewView({ p, t, m }: { p: PreviewOut; t: CT; m: MT }) {
  const s = p.summary;
  const reasons = useMemo(() => Object.entries(s?.reasons ?? {}).sort((a, b) => b[1] - a[1]), [s]);
  if (!p.ok) {
    return (
      <Alert variant="destructive" data-testid="preview-problems"><AlertTriangle /><div><AlertTitle>{m("problems")}</AlertTitle>
        <AlertDescription><ul className="list-disc pl-4">{p.problems.map((x) => <li key={x}>{x}</li>)}</ul></AlertDescription></div></Alert>
    );
  }
  return (
    <div className="space-y-4" data-testid="preview-result">
      {s && (
        <p className="text-sm text-slate-700" data-testid="preview-summary">
          <span className="font-mono">{p.fileName}</span> · {m("rowsOf", { n: groupIn(s.rows), m: groupIn(s.of) })} · {t("accepted")} <b className="tabular-nums">{groupIn(s.accepted)}</b> · {t("rejected")}{" "}
          <b className={cn("tabular-nums", s.rejected > 0 && "text-rose-700")}>{groupIn(s.rejected)}</b> · {t("skipped")} <b className="tabular-nums">{groupIn(s.skipped)}</b>
          {reasons.length > 0 && <span className="block text-xs text-slate-600">{reasons.map(([c, n]) => `${groupIn(n)} × ${say(t, c)}`).join(" · ")}</span>}
        </p>
      )}
      {p.groups.length > 0 && (
        <div className="overflow-x-auto">
          <p className="mb-1 text-sm font-semibold text-slate-800">{m("totals")}</p>
          <Table data-testid="preview-groups">
            <TableHeader><TableRow><TableHead>{t("site")}</TableHead><TableHead>{t("measure")}</TableHead><TableHead>{t("period")}</TableHead><TableHead className="text-right">{t("rows")}</TableHead><TableHead className="text-right">{t("value")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {p.groups.map((g) => (
                <TableRow key={`${g.siteCode}${g.metricCode}${g.month}`}>
                  <TableCell>{g.siteCode}</TableCell><TableCell>{g.metricName}</TableCell><TableCell className="whitespace-nowrap">{g.period}</TableCell>
                  <TableCell className="text-right tabular-nums">{groupIn(g.rows)}</TableCell><TableCell className="whitespace-nowrap text-right tabular-nums">{fmtValue(g.value, g.unit, true, g.metricCode)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="overflow-x-auto">
        <Table data-testid="preview-rows">
          <TableHeader><TableRow><TableHead className="w-12 text-right">#</TableHead><TableHead>{t("status")}</TableHead><TableHead>{t("site")}</TableHead><TableHead>{t("measure")}</TableHead><TableHead className="text-right">{t("value")}</TableHead><TableHead>{t("raw")}</TableHead></TableRow></TableHeader>
          <TableBody>
            {p.rows.map((r) => (
              <TableRow key={r.rowNo} data-testid={`preview-row-${r.rowNo}`} data-status={r.status}>
                <TableCell className="text-right tabular-nums text-slate-500">{r.rowNo}</TableCell>
                <TableCell><ConnBadge code={r.status} t={t} />
                  {r.errors.map((e, i) => <span key={i} className="mt-0.5 block max-w-xs text-xs text-rose-800">{e.message}</span>)}
                  {r.note && <span className="mt-0.5 block max-w-xs text-xs text-slate-600">{r.note}</span>}</TableCell>
                <TableCell>{r.siteCode ?? "—"}</TableCell>
                <TableCell>{r.metricName ?? "—"}{r.period && <span className="block text-xs text-slate-500">{r.period}</span>}</TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">{r.value !== null ? fmtValue(r.value, r.unit, true, r.metricCode) : "—"}
                  {r.conversionNote && <span className="block text-xs text-slate-500">{r.conversionNote}</span>}</TableCell>
                <TableCell className="max-w-sm font-mono text-xs text-slate-600">{Object.entries(r.raw).map(([k, v]) => `${k}: ${v ?? ""}`).join(" · ")}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
