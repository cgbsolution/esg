"use client";

// F4 — deterministic calculation runs (inputs/outputs hashes, reproducibility
// check) and the result table per FY and site. Every figure opens its lineage.
// WS3: a factor, GWP or Scope 3 change to a year blocks final runs for it until
// a restatement is made. WP06: one person asks for it here, with the reason and the
// approver; the restatement run is made only when that second person approves.

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, History, PlayCircle, ShieldCheck, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RestatementBanner, usePending, type CalcRestatement, type RestatePreview } from "@/components/esg/scope3";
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
const KIND_LABEL: Record<string, string> = { FINAL: "Final", RESTATEMENT: "Restatement", PREVIEW: "Preview", DRAFT: "Draft", RECALC: "Recalculation, not reported" };
type Result = { id: string; code: string; label: string; group: string; fy: string; plantId: string | null; siteName: string | null; value: number | null; unit: string; computable: boolean; note: string | null; inputCount: number; sources?: string[] };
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
  const [asked, setAsked] = useState<CalcRestatement | null>(null);
  function restated(r: CalcRestatement) {
    setRestate(false); setAsked(r); act.setError(null); pending.reload();
  }
  const waiting = pending.data?.request ?? null;
  const older = pending.data?.method?.olderMonths ?? 0;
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
            {has("ESG.RESTATE_REQUEST") && <Button variant={blocked ? "default" : "outline"} onClick={() => setRestate(true)} disabled={!!act.busy || !!waiting} data-testid="calc-restate"
              title={waiting ? "A restatement is already waiting for a decision" : undefined}><History className="h-4 w-4" /> Ask for a restatement</Button>}
            <Button variant={blocked ? "outline" : "default"} onClick={runCalc} disabled={!!act.busy} data-testid="calc-run">{act.busy === "run" ? <Spinner /> : <PlayCircle className="h-4 w-4" />} {act.busy === "run" ? "Calculating…" : "Run calculation"}</Button>
          </div>
        ) : undefined} />
      <RestatementBanner pending={pending.data} showLink={false} />
      {!pending.data?.restatementRequired && waiting && (
        <Alert variant="info" data-testid="restatement-waiting"><History /><AlertDescription>
          A restatement waits for {waiting.approver ?? "its approver"} to decide: {waiting.title}. <Link className="font-medium underline" href={waiting.href}>Open the request</Link>
        </AlertDescription></Alert>
      )}
      {older > 0 && !waiting && (
        <Alert variant="info" data-testid="older-method"><History /><AlertDescription>
          {count(older, "locked month")} ({pending.data?.method?.olderFys.join(", ")}) {older === 1 ? "is" : "are"} still worked out with an older calculation method.
          They keep it, and their figures, until a restatement moves them to method {pending.data?.method?.current}: {pending.data?.method?.label}.
        </AlertDescription></Alert>
      )}
      <ActionError error={act.error} title={act.error?.status === 409 ? "A restatement comes first" : undefined} />
      {asked && (
        <Alert variant="success" data-testid="restate-asked"><CheckCircle2 /><AlertDescription>
          Restatement asked for. {asked.approver ?? "The approver"} decides; the restatement run is made when they approve. <Link className="font-medium underline" href={asked.href}>Open the request</Link>
        </AlertDescription></Alert>
      )}
      {ran && (
        <Alert variant="success" data-testid="calc-run-done">
          <CheckCircle2 />
          <AlertDescription>{ran.kind === "RESTATEMENT" ? "Restatement run finished" : "Calculation finished"}: {count(ran.records, "record")} in, {count(ran.results, "result")} out. Outputs hash {shortHash(ran.outputsHash)}{ran.resolved ? `. ${count(ran.resolved, "flagged figure")} restated.` : ""}</AlertDescription>
        </Alert>
      )}
      {restate && <RestateDialog older={older} onClose={() => setRestate(false)} onDone={restated} />}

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
                              <TableCell className="text-sm text-slate-700" title={i.code}>{i.label}
                                {i.sources && i.sources.length > 0 && <span className="block text-[11px] leading-snug text-slate-500" data-testid="calc-result-sources">Factors: {i.sources.join("; ")}</span>}</TableCell>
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

type Approver = { id: string; name: string; email: string };

function RestateDialog({ older, onClose, onDone }: { older: number; onClose: () => void; onDone: (r: CalcRestatement) => void }) {
  const [title, setTitle] = useState("");
  const [reason, setReason] = useState("");
  const [approver, setApprover] = useState("");
  const [move, setMove] = useState(older > 0);
  const approvers = useEsg<Approver[]>("/restatements/approvers");
  const [preview, setPreview] = useState<RestatePreview | null>(null);
  const act = useAction();
  useEffect(() => {
    setPreview(null);
    act.run("preview", () => esgApi<RestatePreview>(`/calc/restatements/preview${move ? "?methodTo=2" : ""}`)).then((p) => p && setPreview(p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [move]);
  async function go() {
    const r = await act.run("restate", () => esgApi<CalcRestatement>("/calc/restatements", { method: "POST", json: {
      reason: reason.trim(), approverId: approver, methodTo: move ? 2 : null, ...(title.trim().length >= 3 ? { title: title.trim() } : {}) } }));
    if (r) onDone(r);
  }
  const rows = preview?.diff ?? [];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl" data-testid="restate-dialog">
        <DialogHeader>
          <DialogTitle>Ask for a restatement</DialogTitle>
          <DialogDescription>
            A restatement needs two people. You give the reason and choose who approves it; every year is recalculated in a restatement run
            only when they approve. Earlier runs are kept, so both can be verified.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {older > 0 && (
            <label className="flex items-start gap-2 text-sm" data-testid="restate-move">
              <input type="checkbox" className="mt-1" checked={move} onChange={(e) => setMove(e.target.checked)} />
              <span>Also move {count(older, "locked month")} to the current calculation method{preview?.method ? `: ${preview.method.label}` : ""}.</span>
            </label>
          )}
          <div className="rounded-md border border-slate-200" data-testid="restate-preview">
            <p className="border-b border-slate-200 px-3 py-2 text-sm font-medium">
              {!preview ? "Working out what would change…" : rows.length ? `${count(rows.length, "figure")} would change${preview.causeText.length ? `, for ${preview.causeText.join(" and ")}` : ""}.` : "No reported figure would change."}
            </p>
            {rows.length > 0 && (
              <div className="max-h-56 overflow-y-auto">
                <Table>
                  <TableHeader><TableRow><TableHead>Year</TableHead><TableHead>Figure</TableHead><TableHead className="text-right">Reported</TableHead><TableHead className="text-right">Restated</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {rows.slice(0, 40).map((d) => (
                      <TableRow key={`${d.fy}-${d.resultCode}`} data-testid="restate-diff-row" data-code={d.resultCode}>
                        <TableCell className="whitespace-nowrap text-xs">{d.fy}</TableCell>
                        <TableCell className="text-xs" title={d.resultCode}>{d.label}</TableCell>
                        <TableCell className="text-right text-xs tabular-nums">{d.before == null ? "not computed" : groupIn(d.before)}</TableCell>
                        <TableCell className="text-right text-xs tabular-nums">{d.after == null ? "not computed" : groupIn(d.after)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {rows.length > 40 && <p className="px-3 py-2 text-xs text-slate-500">{count(rows.length - 40, "more figure")} change.</p>}
              </div>
            )}
          </div>
          <div className="space-y-1.5"><Label htmlFor="rs-title">Title (optional)</Label><Input id="rs-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Supplier-specific factors for Cat 1" data-testid="restate-title" /></div>
          <div className="space-y-1.5"><Label htmlFor="rs-reason">Reason</Label><Textarea id="rs-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="restate-reason" />
            <p className="text-xs text-slate-500">Required, at least 10 characters. It is kept with the run, printed with every restated figure and shown to assurers.</p></div>
          <div className="space-y-1.5"><Label htmlFor="rs-approver">Approved by</Label>
            <Select id="rs-approver" aria-label="Approved by" value={approver} onValueChange={setApprover} data-testid="restate-approver">
              <SelectItem value="">Choose who approves</SelectItem>
              {(approvers.data ?? []).map((u) => <SelectItem key={u.id} value={u.id}>{u.name} · {u.email}</SelectItem>)}
            </Select>
            <p className="text-xs text-slate-500">Someone other than you who may approve restatements.</p></div>
        </div>
        <ActionError error={act.error} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={go} disabled={!!act.busy || reason.trim().length < 10 || !approver || !preview} data-testid="restate-confirm">{act.busy === "restate" ? <Spinner /> : <History className="h-4 w-4" />} Ask for approval</Button>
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
