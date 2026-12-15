"use client";

// F4 — deterministic calculation runs (inputs/outputs hashes, reproducibility
// check) and the result table per FY and site. Every figure opens its lineage.
// WS3: a factor, GWP or Scope 3 change to a year blocks final runs for it until
// a restatement run, with its reason, is made here.

import { useState } from "react";
import { CheckCircle2, History, PlayCircle, ShieldCheck, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RestatementBanner, usePending } from "@/components/esg/scope3";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, EmptyState, LineageValue, Spinner } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { esgApi, useEsg } from "@/lib/esg/api";
import { usePeriod } from "@/lib/esg/period";
import { count, fmtDateTime, groupIn, shortHash } from "@/lib/esg/format";

type Run = { id: string; kind: string; createdAt: string; createdBy: string | null; inputsHash: string; outputsHash: string; recordCount: number; resultCount: number; title: string | null; reason: string | null; engineVersion: number | null; fys: string[] | null };
const KIND_LABEL: Record<string, string> = { FINAL: "Final", RESTATEMENT: "Restatement", PREVIEW: "Preview", DRAFT: "Draft" };
type Result = { id: string; code: string; label: string; group: string; fy: string; plantId: string | null; siteName: string | null; value: number | null; unit: string; computable: boolean; note: string | null; inputCount: number };
type Verify = { runId: string; stored: { inputsHash: string; outputsHash: string }; recomputed: { inputsHash: string; outputsHash: string }; inputsMatch: boolean; outputsMatch: boolean; reproducible: boolean; note: string | null };

/** Per-category Scope 3 method shares and DQI are shown on the Scope 3 page; the totals stay here. */
const HIDDEN = /^S3_(SHARE_[A-Z]+|DQI)_C\d+$/;

const GROUPS: [string, string][] = [
  ["GHG", "GHG emissions"], ["ENERGY", "Energy"], ["WATER", "Water"], ["WASTE", "Waste"], ["SAFETY", "Safety"], ["SOCIAL", "Social"],
  ["GOV", "Governance"], ["ECON", "Economic denominators"], ["SCOPE3", "Scope 3"],
];

export default function CalculationsPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <Calculations />
    </RequirePerm>
  );
}

function Calculations() {
  const { me, has } = useEsgMe();
  const { fy: activeFy } = usePeriod();
  const [plant, setPlant] = useState("");
  const runs = useEsg<Run[]>("/calc/runs");
  const results = useEsg<{ run: Run | null; items: Result[] }>(activeFy ? `/calc/results?fy=${encodeURIComponent(activeFy)}${plant ? `&plantId=${plant}` : ""}` : null);
  const act = useAction();
  const [ran, setRan] = useState<any>(null);
  const [verified, setVerified] = useState<Record<string, Verify>>({});
  const pending = usePending();
  const [restate, setRestate] = useState(false);
  const blocked = !!pending.data?.restatementRequired;

  async function runCalc() {
    setRan(null);
    const r = await act.run("run", () => esgApi<any>("/calc/run", { method: "POST", json: {} }));
    if (r) { setRan(r); runs.reload(); results.reload(); }
    else pending.reload();
  }
  function restated(r: any) {
    setRestate(false); setRan(r); act.setError(null); runs.reload(); results.reload(); pending.reload();
  }
  async function verify(id: string) {
    const r = await act.run(`verify-${id}`, () => esgApi<Verify>(`/calc/runs/${id}/verify`, { method: "POST" }));
    if (r) setVerified((v) => ({ ...v, [id]: r }));
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Calculations" description="Deterministic engine: the same approved records and factor versions always give the same figures — proven by the inputs and outputs hashes."
        breadcrumbs={[{ label: "Calculations & lineage" }]}
        action={has("ESG.CALC") ? (
          <div className="flex flex-wrap gap-2">
            <Button variant={blocked ? "default" : "outline"} onClick={() => setRestate(true)} disabled={!!act.busy} data-testid="calc-restate"><History className="h-4 w-4" /> Restatement run</Button>
            <Button variant={blocked ? "outline" : "default"} onClick={runCalc} disabled={!!act.busy} data-testid="calc-run">{act.busy === "run" ? <Spinner /> : <PlayCircle className="h-4 w-4" />} {act.busy === "run" ? "Calculating…" : "Run calculation"}</Button>
          </div>
        ) : undefined} />
      <RestatementBanner pending={pending.data} showLink={false} />
      <ActionError error={act.error} title={act.error?.status === 409 ? "A restatement run comes first" : undefined} />
      {ran && (
        <Alert variant="success" data-testid="calc-run-done">
          <CheckCircle2 />
          <AlertDescription>{ran.kind === "RESTATEMENT" ? "Restatement run finished" : "Calculation finished"}: {count(ran.records, "record")} in, {count(ran.results, "result")} out. Outputs hash {shortHash(ran.outputsHash)}{ran.resolved ? `. ${count(ran.resolved, "flagged figure")} restated.` : ""}</AlertDescription>
        </Alert>
      )}
      {restate && <RestateDialog fys={pending.data?.fys ?? []} onClose={() => setRestate(false)} onDone={restated} />}

      <Section2 title="Calculation runs" desc="Latest first. Verify re-runs the engine on the same inputs without saving and compares both hashes.">
        <DataState state={runs} rows={3} empty={(r) => r.length === 0}>
          {(rs) => (
            <div className="overflow-x-auto">
              <Table data-testid="calc-runs">
                <TableHeader><TableRow><TableHead>Run</TableHead><TableHead>Kind</TableHead><TableHead className="text-right">Records → results</TableHead><TableHead>Inputs hash</TableHead><TableHead>Outputs hash</TableHead><TableHead>Reproducibility</TableHead></TableRow></TableHeader>
                <TableBody>
                  {rs.slice(0, 10).map((r) => {
                    const v = verified[r.id];
                    return (
                      <TableRow key={r.id} data-testid="calc-run-row" data-run-id={r.id}>
                        <TableCell className="text-sm" data-testid="calc-run-title">
                          <div className="font-medium">{r.title ?? `${KIND_LABEL[r.kind] ?? r.kind} run`}</div>
                          {r.reason && <div className="text-xs text-slate-700">Reason: {r.reason}</div>}
                          <div className="text-xs text-slate-500">{fmtDateTime(r.createdAt)} · {r.createdBy ?? "—"}{r.engineVersion ? ` · engine v${r.engineVersion}` : ""}</div>
                        </TableCell>
                        <TableCell><Badge className={r.kind === "RESTATEMENT" ? "border-violet-200 bg-violet-50 text-violet-800" : "border-slate-200 bg-slate-50 text-slate-700"} data-testid="calc-run-kind">{KIND_LABEL[r.kind] ?? r.kind}</Badge></TableCell>
                        <TableCell className="text-right tabular-nums text-sm">{groupIn(r.recordCount)} → {groupIn(r.resultCount)}</TableCell>
                        <TableCell className="font-mono text-xs" title={r.inputsHash}>{shortHash(r.inputsHash)}</TableCell>
                        <TableCell className="font-mono text-xs" title={r.outputsHash}>{shortHash(r.outputsHash)}</TableCell>
                        <TableCell>
                          {v ? (
                            <div className="space-y-0.5 text-xs" data-testid="verify-result" data-reproducible={v.reproducible ? "true" : "false"}>
                              {v.reproducible ? (
                                <span className="flex items-center gap-1 font-semibold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Hashes match — reproducible</span>
                              ) : (
                                <span className="flex items-center gap-1 font-semibold text-amber-800"><XCircle className="h-3.5 w-3.5" /> {v.inputsMatch ? "Outputs differ" : "Inputs changed since this run"}</span>
                              )}
                              <span className="block font-mono text-slate-500">recomputed {shortHash(v.recomputed.outputsHash)}</span>
                            </div>
                          ) : (
                            <Button size="sm" variant="outline" onClick={() => verify(r.id)} disabled={!!act.busy} data-testid="verify-btn">
                              {act.busy === `verify-${r.id}` ? <Spinner /> : <ShieldCheck className="h-3.5 w-3.5" />} Verify reproducibility
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </DataState>
      </Section2>

      <Card>
        <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="text-base">Results · {activeFy || "—"}</CardTitle>
            <CardDescription className="mt-1">From the latest final run{results.data?.run ? ` (${fmtDateTime(results.data.run.createdAt)})` : ""}. Click any figure for its records and factor versions.</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Select aria-label="Site" value={plant} onValueChange={setPlant} className="w-56" data-testid="calc-site">
              <SelectItem value="">Entity total (all sites)</SelectItem>
              {me.sites.map((s) => <SelectItem key={s.id} value={s.id}>{s.code} · {s.name}</SelectItem>)}
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <DataState state={results} rows={8}>
            {(d) => !d.run || d.items.length === 0 ? <EmptyState title="No results yet" description="Run a calculation to produce results." /> : (
              <div className="grid gap-x-10 gap-y-4 lg:grid-cols-2" data-testid="calc-results">
                {GROUPS.map(([g, label]) => {
                  const items = d.items.filter((i) => i.group === g && !HIDDEN.test(i.code));
                  if (!items.length) return null;
                  return (
                    <div key={g} className="px-1 pb-2" data-testid={`calc-group-${g}`}>
                      <p className="border-b-[1.5px] border-slate-900 pb-1.5 pt-2 text-[15px] font-bold text-slate-900">{label}</p>
                      <Table>
                        <TableBody>
                          {items.map((i) => (
                            <TableRow key={i.id} data-testid={`calc-result-${i.code}`}>
                              <TableCell className="text-sm text-slate-700">{i.label}<div className="font-mono text-[10px] text-slate-400">{i.code}</div></TableCell>
                              <TableCell className="text-right"><LineageValue resultId={i.id} value={i.value} unit={i.unit} computable={i.computable} note={i.note} /></TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  );
                })}
              </div>
            )}
          </DataState>
        </CardContent>
      </Card>
    </div>
  );
}

function RestateDialog({ fys, onClose, onDone }: { fys: string[]; onClose: () => void; onDone: (r: any) => void }) {
  const [title, setTitle] = useState("");
  const [reason, setReason] = useState("");
  const act = useAction();
  async function go() {
    const r = await act.run("restate", () => esgApi<any>("/calc/run", { method: "POST", json: { kind: "RESTATEMENT", reason: reason.trim(), ...(title.trim().length >= 3 ? { title: title.trim() } : {}) } }));
    if (r) onDone(r);
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="restate-dialog">
        <DialogHeader>
          <DialogTitle>Restatement run</DialogTitle>
          <DialogDescription>
            Recalculates every year with the current approved data and factors and keeps the earlier runs, so both can be verified.
            {fys.length ? ` It restates ${fys.join(", ")}, which wait on a factor, GWP or Scope 3 change.` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="rs-title">Title (optional)</Label><Input id="rs-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Supplier-specific factors for Cat 1" data-testid="restate-title" /></div>
          <div className="space-y-1.5"><Label htmlFor="rs-reason">Reason</Label><Textarea id="rs-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="restate-reason" />
            <p className="text-xs text-slate-500">Required, at least 10 characters. It is kept with the run and shown to assurers.</p></div>
        </div>
        <ActionError error={act.error} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={go} disabled={!!act.busy || reason.trim().length < 10} data-testid="restate-confirm">{act.busy ? <Spinner /> : <History className="h-4 w-4" />} {act.busy ? "Calculating…" : "Run restatement"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Section2({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">{title}</CardTitle><CardDescription>{desc}</CardDescription></CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
