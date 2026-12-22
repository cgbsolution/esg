"use client";

// Scope 3 by line item (WS3, ff_scope3_v2): all 15 categories with the
// relevance screen, method shares and data-quality score; hotspots and
// upgrade opportunities; line batches with maker-checker; the material-group
// mapping table; GWP set and end-of-life split. Figures come only from
// calculation runs (deterministic, hashed); nothing here is AI-generated.

import Link from "next/link";
import { useRef, useState } from "react";
import { ClipboardCopy, Download, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { DataState, LineageValue, Spinner, StatusBadge } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { DqiBadge, ImpactView, METHOD_COLOR, MethodBar, RestatementBanner, usePending, useS3M, type Impact, type Shares } from "@/components/esg/scope3";
import type { LibMeta } from "@/components/esg/factor-library";
import { esgApi, esgDownload, esgUpload, useEsg } from "@/lib/esg/api";
import { usePeriod } from "@/lib/esg/period";
import { fmtDate, fmtDateTime, fmtShare, groupIn, groupTrim } from "@/lib/esg/format";

export type Run = { id: string; kind: string; title: string; engineVersion: number; createdAt: string; inputsHash: string; outputsHash: string; byLine?: boolean };
export type Cat = {
  n: number; name: string; side: string; relevance: string; justification: string | null; resultId: string | null; tco2e: number | null;
  computable: boolean; note: string | null; dqi: number | null; dqiResultId: string | null; shares: Shares; lines: number;
};
type Overview = {
  fy: string; closed: boolean; run: Run | null; lineItems: boolean; categories: Cat[];
  total: { tco2e: number | null; resultId: string | null; note: string | null; dqi: number | null; dqiResultId: string | null; shares: Shares };
  screened: number; relevant: number; dqiScale: string; restatementPending: number; gwpSet: string;
  canScreen: boolean; canManage: boolean; canImport: boolean; canCheck: boolean; canSettings: boolean;
};

const REL_LABEL: Record<string, string> = { RELEVANT: "Relevant", NOT_RELEVANT: "Not relevant", UNDECIDED: "Not screened" };
const REL_TONE: Record<string, string> = {
  RELEVANT: "border-sky-200 bg-sky-50 text-sky-800", NOT_RELEVANT: "border-slate-200 bg-slate-50 text-slate-600", UNDECIDED: "border-amber-200 bg-amber-50 text-amber-900",
};

export function RelevanceBadge({ v }: { v: string }) {
  return <Badge className={REL_TONE[v] ?? REL_TONE.UNDECIDED}>{REL_LABEL[v] ?? v}</Badge>;
}

export function runLabel(run: Run | null): string {
  if (!run) return "No calculation run yet";
  return `${run.kind === "RESTATEMENT" ? "Restatement" : "Final"} run ${run.id.slice(0, 8)} · ${fmtDateTime(run.createdAt)}${run.byLine ? "" : " · category totals only"}`;
}

export function Scope3V2() {
  const { fy } = usePeriod();
  const ov = useEsg<Overview>(fy ? `/scope3/v2/overview?fy=${encodeURIComponent(fy)}` : null);
  const pending = usePending();
  const [tab, setTab] = useState("categories");
  return (
    <div className="space-y-5">
      <RestatementBanner pending={pending.data} />
      <DataState state={ov} rows={8}>
        {(d) => (
          <>
            <Kpis d={d} />
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="categories" data-testid="s3-tab-categories">Categories</TabsTrigger>
                <TabsTrigger value="hotspots" data-testid="s3-tab-hotspots">Hotspots</TabsTrigger>
                <TabsTrigger value="batches" data-testid="s3-tab-batches">Line batches</TabsTrigger>
                <TabsTrigger value="mappings" data-testid="s3-tab-mappings">Material mapping</TabsTrigger>
                <TabsTrigger value="settings" data-testid="s3-tab-settings">Settings</TabsTrigger>
              </TabsList>
              <TabsContent value="categories" className="space-y-5 pt-3">
                <Categories d={d} onChanged={ov.reload} />
                <Narrative fy={d.fy} key={`${d.fy}-${d.run?.id}-${d.screened}`} />
              </TabsContent>
              <TabsContent value="hotspots" className="pt-3">{tab === "hotspots" && <Hotspots fy={d.fy} />}</TabsContent>
              <TabsContent value="batches" className="pt-3">{tab === "batches" && <Batches fy={d.fy} canImport={d.canImport} />}</TabsContent>
              <TabsContent value="mappings" className="pt-3">{tab === "mappings" && <Mappings canManage={d.canManage} onChanged={pending.reload} />}</TabsContent>
              <TabsContent value="settings" className="pt-3">{tab === "settings" && <Settings onChanged={() => { pending.reload(); ov.reload(); }} />}</TabsContent>
            </Tabs>
          </>
        )}
      </DataState>
    </div>
  );
}

function Kpis({ d }: { d: Overview }) {
  const t = useS3M();
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="min-w-0">
        <CardHeader className="pb-2">
          <CardDescription className="text-xs font-medium">Scope 3 total · {d.fy}</CardDescription>
          <CardTitle className="text-2xl" data-testid="s3-total">
            {d.total.resultId ? <LineageValue resultId={d.total.resultId} value={d.total.tco2e} unit="tCO2e" computable={d.total.tco2e !== null} note={d.total.note} className="text-2xl" /> : "—"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-xs text-slate-600">
          <p data-testid="s3-run">{runLabel(d.run)}</p>
          <p>{d.screened} of 15 categories screened · {d.relevant} relevant · GWP set {d.gwpSet}</p>
        </CardContent>
      </Card>
      <Card className="min-w-0">
        <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Data quality</CardDescription>
          <CardTitle className="text-2xl tabular-nums" data-testid="s3-dqi" data-score={d.total.dqi ?? ""}>{d.total.dqi !== null ? groupIn(d.total.dqi, 2) : "—"}</CardTitle></CardHeader>
        <CardContent className="space-y-1 text-xs text-slate-600"><DqiBadge score={d.total.dqi} /><p>Emission-weighted. {d.dqiScale}</p></CardContent>
      </Card>
      <Card className="min-w-0">
        <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">{t("methodShare")}</CardDescription></CardHeader>
        <CardContent><MethodBar shares={d.total.shares} testId="s3-method-total" /></CardContent>
      </Card>
      {!d.lineItems && d.run && (
        <Alert variant="muted" className="lg:col-span-3"><AlertDescription>The latest run for {d.fy} was made before Scope 3 was calculated line by line, so method shares, data quality and hotspots are not available for it. A restatement run adds them.</AlertDescription></Alert>
      )}
    </div>
  );
}

function Categories({ d, onChanged }: { d: Overview; onChanged: () => void }) {
  const [edit, setEdit] = useState<Cat | null>(null);
  const max = Math.max(0, ...d.categories.map((c) => c.tco2e ?? 0));
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">The 15 GHG Protocol categories</CardTitle>
        <CardDescription>Relevance is screened per year and feeds the BRSR and CDP narrative. A category marked not relevant needs a reason.</CardDescription></CardHeader>
      <CardContent>
        <Table data-testid="s3-categories">
          <TableHeader><TableRow>
            <TableHead>Category</TableHead><TableHead>Relevance</TableHead><TableHead className="text-right">tCO2e</TableHead>
            <TableHead className="min-w-[180px]">Method share</TableHead><TableHead>DQI</TableHead><TableHead className="text-right">Lines</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {d.categories.map((c) => (
              <TableRow key={c.n} data-testid={`s3-cat-${c.n}`} data-relevance={c.relevance}>
                <TableCell className="min-w-[200px] text-sm">
                  <Link href={`/scope3/category/${c.n}?fy=${encodeURIComponent(d.fy)}`} className="font-medium text-primary-700 hover:underline">Cat {c.n}</Link> {c.name}
                  <div className="text-xs text-slate-500">{c.side === "UPSTREAM" ? "Upstream" : "Downstream"}</div>
                </TableCell>
                <TableCell className="text-sm">
                  <div className="flex items-center gap-1">
                    <RelevanceBadge v={c.relevance} />
                    {d.canScreen && <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Screen category ${c.n}`} onClick={() => setEdit(c)} data-testid={`s3-screen-${c.n}`}><Pencil className="h-3.5 w-3.5" /></Button>}
                  </div>
                  {c.justification && <p className="mt-1 max-w-xs text-xs text-slate-500">{c.justification}</p>}
                </TableCell>
                <TableCell className="text-right">
                  {c.resultId ? <LineageValue resultId={c.resultId} value={c.tco2e} computable={c.computable} note={c.note} className="tabular-nums text-sm" /> : <span className="text-sm text-slate-400">—</span>}
                  {/* a relevant category without a figure is a disclosed gap, with its reason on the row */}
                  {!c.computable && c.relevance === "RELEVANT" && c.note && <p className="ml-auto mt-1 max-w-[220px] text-xs text-amber-800" data-testid={`s3-gap-${c.n}`}>{c.note}</p>}
                  {c.tco2e !== null && max > 0 && <div className="ml-auto mt-1 h-1 rounded-full bg-[#1f74a8]" style={{ width: `${Math.max(2, (c.tco2e / max) * 100)}%`, maxWidth: 96 }} aria-hidden />}
                </TableCell>
                <TableCell>{c.tco2e ? <MethodBar shares={c.shares} compact testId={`s3-method-${c.n}`} /> : <span className="text-xs text-slate-400">—</span>}</TableCell>
                <TableCell><DqiBadge score={c.dqi} testId={`s3-dqi-${c.n}`} /></TableCell>
                <TableCell className="text-right tabular-nums text-sm">{groupIn(c.lines)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
      {edit && <RelevanceDialog fy={d.fy} cat={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); onChanged(); }} />}
    </Card>
  );
}

function RelevanceDialog({ fy, cat, onClose, onSaved }: { fy: string; cat: Cat; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState(cat.relevance);
  const [just, setJust] = useState(cat.justification ?? "");
  const act = useAction();
  const short = v === "NOT_RELEVANT" && just.trim().length < 10;
  async function save() {
    const r = await act.run("save", () => esgApi(`/scope3/v2/relevance/${encodeURIComponent(fy)}/${cat.n}`, { method: "PUT", json: { relevance: v, justification: just.trim() || null } }));
    if (r) onSaved();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="relevance-dialog">
        <DialogHeader><DialogTitle>Cat {cat.n} · {cat.name}</DialogTitle><DialogDescription>Screening for {fy}. Later years keep it until someone changes it.</DialogDescription></DialogHeader>
        <RadioGroup value={v} onValueChange={setV} className="space-y-1">
          {["RELEVANT", "NOT_RELEVANT", "UNDECIDED"].map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm"><RadioGroupItem value={k} data-testid={`rel-${k}`} /> {REL_LABEL[k]}</label>
          ))}
        </RadioGroup>
        <div className="space-y-1.5">
          <Label htmlFor="rel-just">Justification{v === "NOT_RELEVANT" ? " (required)" : ""}</Label>
          <Textarea id="rel-just" rows={3} value={just} onChange={(e) => setJust(e.target.value)} data-testid="rel-justification" />
          {short && <p className="text-xs text-amber-800">Say why, in at least 10 characters. It is printed in the BRSR and CDP narrative.</p>}
        </div>
        <ActionError error={act.error} />
        <DialogFooter className="gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!!act.busy || short} data-testid="rel-save">{act.busy ? <Spinner /> : null} Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Narrative({ fy }: { fy: string }) {
  const n = useEsg<{ paragraphs: string[]; text: string }>(`/scope3/v2/narrative?fy=${encodeURIComponent(fy)}`);
  const [copied, setCopied] = useState(false);
  return (
    <Card data-testid="s3-narrative">
      <CardHeader className="flex-row items-start justify-between gap-2 pb-2">
        <div><CardTitle className="text-base">Narrative for BRSR and CDP</CardTitle><CardDescription>Written from the run's figures and the relevance screen, not by AI.</CardDescription></div>
        {n.data && <Button variant="outline" size="sm" onClick={async () => { await navigator.clipboard.writeText(n.data!.text); setCopied(true); }}><ClipboardCopy className="h-4 w-4" /> {copied ? "Copied" : "Copy"}</Button>}
      </CardHeader>
      <CardContent><DataState state={n} rows={3}>{(d) => <div className="space-y-2 text-sm leading-relaxed text-slate-700">{d.paragraphs.map((p, i) => <p key={i}>{p}</p>)}</div>}</DataState></CardContent>
    </Card>
  );
}

// ── hotspots ────────────────────────────────────────────────────────────────
type HotRow = { name: string; partnerId?: string | null; tco2e: number; lines: number; sharePct: number | null; categories: number[]; methods: Record<string, number>; mainMethod: string | null };
type Upgrade = { category: number; supplierName: string | null; material: string; tco2e: number; lines: number; sharePct: number | null; advice: string };

function ShareCell({ pct }: { pct: number | null }) {
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="hidden h-1.5 w-20 rounded-full bg-slate-100 sm:block" aria-hidden><div className="h-1.5 rounded-full bg-[#1f74a8]" style={{ width: `${Math.min(100, pct ?? 0)}%` }} /></div>
      <span className="w-12 text-right tabular-nums">{fmtShare(pct, 1)}</span>
    </div>
  );
}

function HotTable({ rows, testId, first }: { rows: HotRow[]; testId: string; first: string }) {
  const t = useS3M();
  if (rows.length === 0) return <p className="py-4 text-sm text-slate-500">No line items in this run.</p>;
  return (
    <Table data-testid={testId}>
      <TableHeader><TableRow><TableHead>#</TableHead><TableHead>{first}</TableHead><TableHead className="text-right">tCO2e</TableHead><TableHead className="text-right">Share of Scope 3</TableHead><TableHead>Main method</TableHead><TableHead>Categories</TableHead></TableRow></TableHeader>
      <TableBody>
        {rows.map((r, i) => (
          <TableRow key={`${r.name}-${i}`}>
            <TableCell className="text-xs text-slate-500">{i + 1}</TableCell>
            <TableCell className="text-sm">{r.name}</TableCell>
            <TableCell className="text-right tabular-nums text-sm">{groupTrim(r.tco2e, 2)}</TableCell>
            <TableCell className="text-sm"><ShareCell pct={r.sharePct} /></TableCell>
            <TableCell className="whitespace-nowrap text-xs">{r.mainMethod ? <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: METHOD_COLOR[r.mainMethod as keyof typeof METHOD_COLOR] }} aria-hidden />{t(r.mainMethod as "SPEND")}</span> : "—"}</TableCell>
            <TableCell className="text-xs text-slate-600">{r.categories.map((c) => `Cat ${c}`).join(", ")}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Hotspots({ fy }: { fy: string }) {
  const h = useEsg<{ run: Run | null; total: number | null; suppliers: HotRow[]; materials: HotRow[]; upgrades: Upgrade[] }>(`/scope3/v2/hotspots?fy=${encodeURIComponent(fy)}`);
  return (
    <DataState state={h} rows={6}>
      {(d) => d.total === null ? (
        <Alert variant="muted"><AlertDescription>Hotspots need a run that calculated Scope 3 line by line. {runLabel(d.run)}.</AlertDescription></Alert>
      ) : (
        <div className="space-y-5">
          <Card data-testid="s3-upgrades">
            <CardHeader className="pb-2"><CardTitle className="text-base">Upgrade opportunities</CardTitle><CardDescription>The largest emissions still estimated from spend. Better data here moves the data-quality score most.</CardDescription></CardHeader>
            <CardContent>
              {d.upgrades.length === 0 ? <p className="text-sm text-slate-500">Nothing is left on spend-based factors.</p> : (
                <Table>
                  <TableHeader><TableRow><TableHead>Category</TableHead><TableHead>Supplier or material</TableHead><TableHead className="text-right">tCO2e</TableHead><TableHead className="text-right">Share</TableHead><TableHead className="min-w-[220px]">Next step</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.upgrades.map((u, i) => (
                      <TableRow key={i} data-testid="s3-upgrade-row">
                        <TableCell className="text-sm">Cat {u.category}</TableCell>
                        <TableCell className="text-sm">{u.supplierName ?? u.material}{u.supplierName && <div className="text-xs text-slate-500">{u.material}</div>}</TableCell>
                        <TableCell className="text-right tabular-nums text-sm">{groupTrim(u.tco2e, 2)}</TableCell>
                        <TableCell className="text-sm"><ShareCell pct={u.sharePct} /></TableCell>
                        <TableCell className="text-xs text-slate-700">{u.advice}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <Card className="min-w-0"><CardHeader className="pb-2"><CardTitle className="text-base">Top 20 suppliers</CardTitle><CardDescription>By Scope 3 contribution, {runLabel(d.run)}.</CardDescription></CardHeader>
              <CardContent><HotTable rows={d.suppliers} testId="s3-hot-suppliers" first="Supplier" /></CardContent></Card>
            <Card className="min-w-0"><CardHeader className="pb-2"><CardTitle className="text-base">Top 20 materials and activities</CardTitle><CardDescription>Material groups for purchases; activity for the rest.</CardDescription></CardHeader>
              <CardContent><HotTable rows={d.materials} testId="s3-hot-materials" first="Material or activity" /></CardContent></Card>
          </div>
        </div>
      )}
    </DataState>
  );
}

// ── line batches ────────────────────────────────────────────────────────────
export type Batch = { id: string; fy: string; name: string; sourceType: string; sourceRef: string | null; sha256: string; status: string; rowCount: number; rejectedCount: number; maker: string | null; makerId: string | null; checker: string | null; decidedAt: string | null; decisionNote: string | null; createdAt: string | null };
const SOURCE_LABEL: Record<string, string> = { manual: "File upload", connector: "Connector", supplier_portal: "Supplier portal", higg_import: "Higg import", legacy_import: "Legacy import" };

function Batches({ fy, canImport }: { fy: string; canImport: boolean }) {
  const list = useEsg<Batch[]>(`/scope3/v2/batches?fy=${encodeURIComponent(fy)}`);
  const act = useAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const [made, setMade] = useState<(Batch & { rejected: { row: number; reason: string }[] }) | null>(null);
  async function upload(file: File) {
    setMade(null);
    const r = await act.run("import", () => esgUpload<Batch & { rejected: { row: number; reason: string }[] }>("/scope3/v2/batches/import", file, { fy }));
    if (r) { setMade(r); list.reload(); }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-slate-600">Line items for {fy}: purchases from the ERP, freight in tonne-km, waste, travel, commuting survey results, sold products. Each batch is approved by someone other than the person who sent it before it is used.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => act.run("tpl", () => esgDownload("/scope3/v2/batches/template.csv", "scope3-lines-template.csv"))}><Download className="h-4 w-4" /> CSV template</Button>
          {canImport && <>
            <input ref={fileRef} type="file" accept=".csv,.xlsx" className="hidden" data-testid="s3-batch-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
            <Button onClick={() => fileRef.current?.click()} disabled={!!act.busy} data-testid="s3-batch-import">{act.busy === "import" ? <Spinner /> : <Upload className="h-4 w-4" />} Import lines</Button>
          </>}
        </div>
      </div>
      <ActionError error={act.error} />
      {made && (
        <Alert variant={made.rejectedCount ? "warning" : "success"} data-testid="s3-batch-made">
          <AlertDescription>{groupIn(made.rowCount)} lines sent for approval{made.rejectedCount ? `; ${groupIn(made.rejectedCount)} rows not taken` : ""}. <Link href={`/scope3/batches/${made.id}`} className="font-medium underline">Open the batch</Link>.</AlertDescription>
        </Alert>
      )}
      <Card>
        <CardContent className="pt-4">
          <DataState state={list} rows={4}>
            {(rows) => rows.length === 0 ? <p className="py-4 text-center text-sm text-slate-500">No batch for {fy} yet.</p> : (
              <Table data-testid="s3-batches">
                <TableHeader><TableRow><TableHead>Batch</TableHead><TableHead>Source</TableHead><TableHead className="text-right">Lines</TableHead><TableHead>Sent by</TableHead><TableHead>Decided</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                <TableBody>
                  {rows.map((b) => (
                    <TableRow key={b.id} data-testid="s3-batch-row" data-status={b.status}>
                      <TableCell className="text-sm"><Link href={`/scope3/batches/${b.id}`} className="font-medium text-primary-700 hover:underline">{b.name}</Link><div className="text-xs text-slate-500">{b.createdAt ? fmtDateTime(b.createdAt) : ""}</div></TableCell>
                      <TableCell className="text-xs">{SOURCE_LABEL[b.sourceType] ?? b.sourceType}</TableCell>
                      <TableCell className="text-right tabular-nums text-sm">{groupIn(b.rowCount)}{b.rejectedCount ? <div className="text-xs text-amber-800">{groupIn(b.rejectedCount)} not taken</div> : null}</TableCell>
                      <TableCell className="text-xs">{b.maker ?? "—"}</TableCell>
                      <TableCell className="text-xs">{b.checker ? `${b.checker} · ${fmtDate(b.decidedAt)}` : "—"}</TableCell>
                      <TableCell><StatusBadge status={b.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </DataState>
        </CardContent>
      </Card>
    </div>
  );
}

// ── mapping table ───────────────────────────────────────────────────────────
type Mapping = { id: string; category: number; categoryName: string; keyValue: string; activityType: string; activityLabel: string | null; unit: string; note: string | null; updatedBy: string | null; updatedAt: string | null };

function Mappings({ canManage, onChanged }: { canManage: boolean; onChanged: () => void }) {
  const list = useEsg<Mapping[]>("/scope3/v2/mappings");
  const meta = useEsg<LibMeta>(canManage ? "/factors/library/meta" : null);
  const act = useAction();
  const [edit, setEdit] = useState<Partial<Mapping> | null>(null);
  const [res, setRes] = useState<{ changed: number; flagged: number } | null>(null);
  async function save() {
    const e = edit!;
    const r = await act.run("save", () => esgApi<{ changed: number; flagged: number }>("/scope3/v2/mappings", { method: "PUT", json: { category: e.category, keyValue: e.keyValue, activityType: e.activityType, note: e.note || null } }));
    if (r) { setEdit(null); setRes(r); list.reload(); onChanged(); }
  }
  async function remove(m: Mapping) {
    const r = await act.run(`del-${m.id}`, () => esgApi<{ changed: number; flagged: number }>(`/scope3/v2/mappings/${m.id}`, { method: "DELETE" }));
    if (r) { setRes(r); list.reload(); onChanged(); }
  }
  const acts = (meta.data?.activities ?? []).filter((a) => a.scope === "S3" && (!edit?.category || a.categories.length === 0 || a.categories.includes(edit.category)));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-slate-600">Which activity, and so which factor, a purchase line uses when it carries a material group but no activity. Changing a mapping changes figures; closed years then wait for a restatement run.</p>
        {canManage && <Button onClick={() => setEdit({ category: 1, keyValue: "", activityType: "", note: "" })} data-testid="s3-map-new"><Plus className="h-4 w-4" /> Add mapping</Button>}
      </div>
      <ActionError error={act.error} />
      {res && <Alert variant={res.flagged ? "warning" : "success"} data-testid="s3-map-result"><AlertDescription>{res.changed ? `${res.changed} figures change.` : "No figure changes."}{res.flagged ? ` ${res.flagged} of them are in closed years and wait for a restatement run.` : ""}</AlertDescription></Alert>}
      <Card><CardContent className="pt-4">
        <DataState state={list} rows={5}>
          {(rows) => (
            <Table data-testid="s3-mappings">
              <TableHeader><TableRow><TableHead>Category</TableHead><TableHead>Material group</TableHead><TableHead>Activity</TableHead><TableHead>Note</TableHead><TableHead>Changed</TableHead>{canManage && <TableHead />}</TableRow></TableHeader>
              <TableBody>
                {rows.map((m) => (
                  <TableRow key={m.id} data-testid={`s3-map-${m.keyValue}`}>
                    <TableCell className="text-sm">Cat {m.category}</TableCell>
                    <TableCell className="text-sm font-medium">{m.keyValue}</TableCell>
                    <TableCell className="text-sm">{m.activityLabel ?? m.activityType} <span className="text-xs text-slate-500">({m.unit})</span></TableCell>
                    <TableCell className="max-w-xs text-xs text-slate-600">{m.note ?? "—"}</TableCell>
                    <TableCell className="text-xs text-slate-500">{m.updatedBy ?? "setup"}{m.updatedAt ? ` · ${fmtDate(m.updatedAt)}` : ""}</TableCell>
                    {canManage && <TableCell className="whitespace-nowrap text-right">
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Edit ${m.keyValue}`} onClick={() => setEdit(m)}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-rose-700" aria-label={`Delete ${m.keyValue}`} onClick={() => remove(m)} disabled={!!act.busy}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DataState>
      </CardContent></Card>
      {edit && (
        <Dialog open onOpenChange={(o) => !o && setEdit(null)}>
          <DialogContent data-testid="s3-map-dialog">
            <DialogHeader><DialogTitle>{edit.id ? `Mapping for ${edit.keyValue}` : "New mapping"}</DialogTitle><DialogDescription>The figures are worked out again when you save; closed years that change are flagged for restatement.</DialogDescription></DialogHeader>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5"><Label>Category</Label>
                <Select aria-label="Category" value={String(edit.category ?? 1)} onValueChange={(v) => setEdit({ ...edit, category: Number(v), activityType: "" })} disabled={!!edit.id}>
                  {(meta.data?.categories ?? []).map((c) => <SelectItem key={c.n} value={String(c.n)}>Cat {c.n} · {c.name}</SelectItem>)}
                </Select></div>
              <div className="min-w-0 space-y-1.5"><Label htmlFor="map-key">Material group</Label><Input id="map-key" value={edit.keyValue ?? ""} onChange={(e) => setEdit({ ...edit, keyValue: e.target.value })} disabled={!!edit.id} data-testid="s3-map-key" /></div>
              <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label>Activity</Label>
                <Select aria-label="Activity" value={edit.activityType ?? ""} onValueChange={(v) => setEdit({ ...edit, activityType: v })} data-testid="s3-map-activity">
                  <SelectItem value="" disabled>—</SelectItem>{acts.map((a) => <SelectItem key={a.code} value={a.code}>{a.label} ({a.unit})</SelectItem>)}
                </Select></div>
              <div className="min-w-0 space-y-1.5 sm:col-span-2"><Label htmlFor="map-note">Note</Label><Input id="map-note" value={edit.note ?? ""} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></div>
            </div>
            <ActionError error={act.error} />
            <DialogFooter className="gap-2"><Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
              <Button onClick={save} disabled={!!act.busy || !edit.keyValue?.trim() || !edit.activityType} data-testid="s3-map-save">{act.busy === "save" ? <Spinner /> : null} Save</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

// ── settings ────────────────────────────────────────────────────────────────
export type Refrigerant = { name: string; metric: string; parts: Record<string, number>; kyoto: boolean; gwp: Record<string, number | null>; missing: Record<string, string> };
export type SettingsResp = { gwpSet: string; gwpSets: { code: string; citation: string | null; gases: Record<string, number> }[]; eol: Record<string, number> | null; eolRoutes: string[]; canEdit: boolean; gwpNote: string; refrigerants?: Refrigerant[] };

/** Each refrigerant's GWP, worked out from the GWP of its gases and their shares by mass, for both reports. */
export function RefrigerantGwps({ d }: { d: SettingsResp }) {
  const rows = d.refrigerants ?? [];
  if (!rows.length) return null;
  const sets = d.gwpSets.map((g) => g.code);
  return (
    <Card className="min-w-0" data-testid="refrigerant-gwps">
      <CardHeader className="pb-2"><CardTitle className="text-base">Refrigerants</CardTitle>
        <CardDescription>kgCO2e per kg, worked out from the gases in each refrigerant and their shares by mass, never stored. Calculations use {d.gwpSet}. A gas without a value in the chosen report leaves the figure not computed, never zero. R-22 (HCFC-22) is reported beside Scope 1, not in it.</CardDescription></CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead>Refrigerant</TableHead><TableHead>Gases by mass</TableHead>{sets.map((c) => <TableHead key={c} className="text-right">{c}{c === d.gwpSet ? " (in use)" : ""}</TableHead>)}</TableRow></TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.name} data-testid="refrigerant-row" data-name={r.name}>
                <TableCell className="text-sm font-medium">{r.name}{!r.kyoto && <span className="block text-xs font-normal text-slate-500">outside the scopes</span>}</TableCell>
                <TableCell className="text-xs text-slate-600">{Object.entries(r.parts).map(([g, x]) => `${groupTrim(x * 100, 0)}% ${g}`).join(" + ")}</TableCell>
                {sets.map((c) => (
                  <TableCell key={c} className="text-right text-sm tabular-nums" data-testid={`refrigerant-${c}`}>
                    {r.gwp[c] != null ? groupTrim(r.gwp[c] as number, 2) : <span className="text-amber-800" title={r.missing[c]}>missing</span>}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="mt-2 text-xs text-slate-500">{d.gwpSets.map((g) => `${g.code}: ${g.citation}`).join(" · ")}</p>
      </CardContent>
    </Card>
  );
}
const EOL_LABEL: Record<string, string> = { landfill: "Landfill", incineration: "Incineration", recycling: "Recycling" };

function Settings({ onChanged }: { onChanged: () => void }) {
  const st = useEsg<SettingsResp>("/scope3/v2/settings");
  return <DataState state={st} rows={5}>{(d) => <SettingsForm d={d} onSaved={() => { st.reload(); onChanged(); }} />}</DataState>;
}

function SettingsForm({ d, onSaved }: { d: SettingsResp; onSaved: () => void }) {
  const [gwp, setGwp] = useState(d.gwpSet);
  const [eol, setEol] = useState<Record<string, string>>(() => Object.fromEntries(d.eolRoutes.map((k) => [k, d.eol?.[k] !== undefined ? String(d.eol[k]) : ""])));
  const [reason, setReason] = useState("");
  const [impact, setImpact] = useState<Impact | null>(null);
  const [res, setRes] = useState<{ changed: number; flagged: number } | null>(null);
  const act = useAction();
  const eolSet = Object.values(eol).some((v) => v.trim() !== "");
  const eolSum = Object.values(eol).reduce((a, v) => a + (Number(v) || 0), 0);
  const eolBad = eolSet && Math.abs(eolSum - 100) > 0.01;
  async function preview() {
    const r = await act.run("preview", () => esgApi<Impact>("/scope3/v2/settings/impact", { method: "POST", json: { gwpSet: gwp } }));
    if (r) setImpact(r);
  }
  async function save() {
    const body = { gwpSet: gwp, eol: eolSet ? Object.fromEntries(Object.entries(eol).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, Number(v)])) : null, reason: reason.trim() };
    const r = await act.run("save", () => esgApi<{ changed: number; flagged: number }>("/scope3/v2/settings", { method: "PUT", json: body }));
    if (r) { setRes(r); setReason(""); setImpact(null); onSaved(); }
  }
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card className="min-w-0" data-testid="s3-gwp">
        <CardHeader className="pb-2"><CardTitle className="text-base">GWP set</CardTitle><CardDescription>{d.gwpNote}</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          <RadioGroup value={gwp} onValueChange={(v) => { setGwp(v); setImpact(null); }} className="space-y-2">
            {d.gwpSets.map((g) => (
              <label key={g.code} className="flex items-start gap-2 text-sm"><RadioGroupItem value={g.code} className="mt-0.5" data-testid={`gwp-${g.code}`} disabled={!d.canEdit} />
                <span><span className="font-medium">{g.code}</span>{g.code === d.gwpSet ? " (in use)" : ""}<span className="block text-xs text-slate-500">CH4 {g.gases.CH4 ?? "—"} · N2O {g.gases.N2O ?? "—"} · R-410A {d.refrigerants?.find((r) => r.name === "R-410A")?.gwp[g.code] ?? "—"} · {g.citation}</span></span></label>
            ))}
          </RadioGroup>
          {gwp !== d.gwpSet && <Button variant="outline" onClick={preview} disabled={!!act.busy} data-testid="gwp-preview">{act.busy === "preview" ? <Spinner /> : null} Preview impact</Button>}
          {impact && <ImpactView impact={impact} testId="gwp-impact" />}
        </CardContent>
      </Card>
      <Card className="min-w-0" data-testid="s3-eol">
        <CardHeader className="pb-2"><CardTitle className="text-base">End of life of sold products (Cat 12)</CardTitle><CardDescription>How garments are assumed to be disposed of. Leave empty to use the waste factor for mixed textiles. The shares must add up to 100%.</CardDescription></CardHeader>
        <CardContent className="space-y-2">
          {d.eolRoutes.map((k) => (
            <div key={k} className="flex items-center gap-3"><Label htmlFor={`eol-${k}`} className="w-28">{EOL_LABEL[k] ?? k}</Label>
              <Input id={`eol-${k}`} type="number" min="0" max="100" step="any" className="w-28" value={eol[k]} onChange={(e) => setEol({ ...eol, [k]: e.target.value })} disabled={!d.canEdit} data-testid={`eol-${k}`} /><span className="text-sm text-slate-500">%</span></div>
          ))}
          {eolBad && <p className="text-xs text-amber-800">The shares add up to {groupTrim(eolSum, 2)}%.</p>}
        </CardContent>
      </Card>
      <div className="lg:col-span-2"><RefrigerantGwps d={d} /></div>
      {d.canEdit && (
        <Card className="min-w-0 lg:col-span-2">
          <CardContent className="space-y-3 pt-4">
            <div className="space-y-1.5"><Label htmlFor="s3-reason">Reason for the change</Label><Textarea id="s3-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="s3-settings-reason" />
              <p className="text-xs text-slate-500">Recorded in the audit log. Figures in every year that change then wait for a restatement, asked for on Calculations and approved by a second person.</p></div>
            <ActionError error={act.error} />
            {res && <Alert variant={res.flagged ? "warning" : "success"} data-testid="s3-settings-result"><AlertDescription>{res.changed ? `${res.changed} figures change; ${res.flagged} wait for a restatement.` : "Saved. No figure changes."}</AlertDescription></Alert>}
            <Button onClick={save} disabled={!!act.busy || reason.trim().length < 10 || eolBad} data-testid="s3-settings-save">{act.busy === "save" ? <Spinner /> : null} Save settings</Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

