"use client";

// F15 (assessor side) — read-only workspace for an external assessor:
// BRSR Core figures of a fully locked FY, one click to lineage, evidence
// opened in the browser (logged; downloaded only if the company allows it),
// queries on individual figures, and every value approved over an anomaly
// flag (with the reviewer's justification) and restatement.

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertOctagon, AlertTriangle, ArrowLeft, BadgeCheck, Download, Eye, FileText, Lock, MessageSquarePlus, Reply, Scale } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm } from "@/components/esg/esg-provider";
import { RestatedMark, type RestatedCell } from "@/components/esg/restated";
import { DataState, EmptyState, LineageValue, Section, Spinner } from "@/components/esg/ui";
import { EsgApiError, esgApi, esgDownload, useEsg } from "@/lib/esg/api";
import { fmtDate, fmtMonth, fmtValue } from "@/lib/esg/format";
import { type AssuranceQuery, type Engagement, QueryStatusBadge, Thread, engagementTypeLabel, queryCountText } from "../_assurance/shared";

type Figure = {
  resultCode: string; label: string; unit: string; resultId: string | null; value: number | null; computable: boolean; note: string | null; restated?: RestatedCell | null;
  openQueries: number; answeredQueries: number;
  assurance: string; assuranceLabel: string; assuranceWhy: string; evidence: { records: number; documented: number; documents: number };
  signoff?: { decision: "ACCEPTED" | "EXCEPTION"; note: string | null; value: number; by: string | null; at: string; current: boolean };
};
type Core = {
  engagement: { id: string; name: string; firmName: string; fy: string; assuranceLevel: string; assuranceLevelLabel?: string };
  companyName: string;
  fy: string;
  runId: string | null;
  attributes: { attribute: number; title: string; status: string; figures: Figure[] }[];
};
type Evidence = {
  id: string; originalName: string; mimeType: string; sizeBytes: number; viewable: boolean; periodMonth: string | null; siteName: string | null; metricName: string | null;
};
type Override = {
  recordId: string; current: boolean; periodMonth: string | null; siteName: string | null; metricName: string; value: number | null; unit: string;
  severity: "BLOCK" | "WARN"; reviewer: string | null; reviewedAt: string | null; reasonCode: string | null; reason: string | null; justification: string | null;
  flags: { ruleCode: string; severity: string; explanation: string }[];
};
type Restated = {
  id: string; periodMonth: string | null; siteName: string | null; metricName: string; newValue: number; newUnit: string; reason: string;
  status: string; decisionNote: string | null; decidedAt: string | null; requestedBy: string | null; approvedBy: string | null;
};

export default function AssessorPage() {
  return (
    <RequirePerm perm="ESG.ASSURE">
      <AssessorInner />
    </RequirePerm>
  );
}

function AssessorInner() {
  const engs = useEsg<(Engagement & { companyName: string })[]>("/assessor/engagements");
  const [eid, setEid] = useState("");
  useEffect(() => {
    if (!eid && engs.data?.length) setEid((engs.data.find((e) => e.fyLocked) ?? engs.data[0]).id);
  }, [engs.data, eid]);
  const eng = engs.data?.find((e) => e.id === eid);
  const reloadEngs = engs.reload;
  useEffect(() => {
    // the query counts on the engagement follow a query raised or replied to here
    const h = () => reloadEngs();
    window.addEventListener("esg-assessor-queries", h);
    return () => window.removeEventListener("esg-assessor-queries", h);
  }, [reloadEngs]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assessor workspace"
        description="Locked BRSR Core figures with their lineage and evidence. Raise a query on any figure; the company answers here."
        breadcrumbs={[{ label: "Assessor workspace" }]}
        action={
          engs.data && engs.data.length > 1 ? (
            <Select value={eid} onValueChange={setEid} className="w-72" aria-label="Engagement" data-testid="engagement-select">
              {engs.data.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
            </Select>
          ) : undefined
        }
      />
      <Alert variant="info" size="lg" data-testid="readonly-banner">
        <Lock />
        <div>
          <AlertTitle>Read-only. Every file you open is logged.</AlertTitle>
          <AlertDescription className="mt-1">
            You see the figures, lineage and evidence of fully locked financial years. Nothing here can be changed. Each file you open is recorded against your name.
          </AlertDescription>
        </div>
      </Alert>
      <DataState state={engs} rows={3}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState title="No engagement names you yet" description="The company's sustainability team adds you to an assurance engagement. Ask your contact there." icon={<Scale className="h-8 w-8" />} />
          ) : !eng ? null : (
            <>
              <Card>
                <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-2 py-4 text-sm">
                  <div><span className="text-slate-500">Engagement</span><div className="font-semibold" data-testid="engagement-name">{eng.name}</div></div>
                  <div><span className="text-slate-500">Company</span><div className="font-semibold">{eng.companyName}</div></div>
                  <div><span className="text-slate-500">Firm</span><div className="font-semibold">{eng.firmName}</div></div>
                  <div><span className="text-slate-500">Type</span><div className="font-semibold" data-testid="engagement-type">{eng.assuranceLevelLabel ?? engagementTypeLabel(eng.assuranceLevel)}</div></div>
                  <div><span className="text-slate-500">Financial year</span><div className="font-semibold">{eng.fy}</div></div>
                  <div>
                    <span className="text-slate-500">Queries</span>
                    <div className="font-semibold" data-testid="engagement-query-counts" title="Open: waiting for the company. Answered: waiting for you.">
                      {queryCountText(eng.queryCounts.OPEN, eng.queryCounts.ANSWERED)}
                    </div>
                  </div>
                </CardContent>
              </Card>
              {eng.fyLocked ? (
                <>
                  <CoreFigures engagement={eng} />
                  <Overrides engagement={eng} />
                </>
              ) : (
                <EmptyState
                  title={`${eng.fy} is not locked yet`}
                  description="Assessors see a financial year only after all 12 months are locked by the company. Figures, lineage and evidence will appear here then."
                  icon={<Lock className="h-8 w-8" />}
                />
              )}
              <MyQueries engagementId={eng.id} />
            </>
          )
        }
      </DataState>
    </div>
  );
}

function CoreFigures({ engagement }: { engagement: Engagement }) {
  const core = useEsg<Core>(`/assessor/core?engagementId=${engagement.id}`);
  const [evFor, setEvFor] = useState<Figure | null>(null);
  const [askFor, setAskFor] = useState<Figure | null>(null);
  const [signFor, setSignFor] = useState<Figure | null>(null);
  const reloadCore = core.reload;
  useEffect(() => {
    const h = () => reloadCore();
    window.addEventListener("esg-assessor-queries", h);
    return () => window.removeEventListener("esg-assessor-queries", h);
  }, [reloadCore]);
  return (
    <>
      <DataState state={core} rows={6}>
        {(d) => (
          <div className="grid gap-4 xl:grid-cols-2" data-testid="core-figures">
            {d.attributes.map((a) => (
              <Card key={a.attribute}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Attribute {a.attribute} · {a.title}</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Figure</TableHead>
                        <TableHead className="text-right">{d.fy}</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {a.figures.map((f) => (
                        <TableRow key={f.resultCode} data-testid="core-figure" data-code={f.resultCode}>
                          <TableCell className="text-sm">
                            {f.label}
                            <div className="mt-0.5 flex flex-wrap gap-1">
                              {f.openQueries > 0 && <Badge className="border-amber-200 bg-amber-50 text-amber-900" data-testid="figure-open-queries" title="Waiting for the company">{f.openQueries} open</Badge>}
                              {f.answeredQueries > 0 && <Badge className="border-blue-200 bg-blue-50 text-blue-800" data-testid="figure-answered-queries" title="Answered, waiting for you">{f.answeredQueries} answered</Badge>}
                              <Badge className={f.assurance === "ASSURED" || f.assurance === "ASSESSED" ? "border-emerald-300 bg-emerald-50 text-emerald-900" : f.assurance === "EXCEPTION" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-slate-200 bg-slate-50 text-slate-700"}
                                     title={f.assuranceWhy} data-testid="figure-assurance" data-assurance={f.assurance}>{f.assuranceLabel}</Badge>
                              {f.evidence.records > 0 && <span className="text-xs text-slate-500" title={f.assuranceWhy}>{f.evidence.documented}/{f.evidence.records} documented</span>}
                            </div>
                          </TableCell>
                          <TableCell className="text-right"><LineageValue resultId={f.resultId} value={f.value} unit={f.unit} computable={f.computable} note={f.note} /><RestatedMark cell={f.restated} /></TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              {f.resultId && f.computable && (
                                <Button size="sm" variant="ghost" onClick={() => setEvFor(f)} data-testid="evidence-btn" title="Evidence">
                                  <FileText className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Evidence</span>
                                </Button>
                              )}
                              <Button size="sm" variant="outline" onClick={() => setAskFor(f)} data-testid="raise-query-btn">
                                <MessageSquarePlus className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Raise query</span>
                              </Button>
                              {f.computable && f.resultId && (
                                <Button size="sm" variant="outline" onClick={() => setSignFor(f)} data-testid="signoff-btn" title="Sign off this figure">
                                  <BadgeCheck className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Sign off</span>
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </DataState>
      <EvidenceDialog engagementId={engagement.id} figure={evFor} onClose={() => setEvFor(null)} />
      <RaiseQueryDialog engagement={engagement} figure={askFor} onClose={() => setAskFor(null)} />
      <SignoffDialog engagement={engagement} figure={signFor} onClose={() => setSignFor(null)} onDone={reloadCore} />
    </>
  );
}

/** Sign off one Core figure at the value it has now; a finding makes it an exception, with the note saying what. */
function SignoffDialog({ engagement, figure, onClose, onDone }: { engagement: Engagement; figure: Figure | null; onClose: () => void; onDone: () => void }) {
  const [decision, setDecision] = useState<"ACCEPTED" | "EXCEPTION">("ACCEPTED");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setDecision(figure?.signoff?.decision ?? "ACCEPTED"); setNote(figure?.signoff?.note ?? ""); setErr(null); }, [figure]);
  async function save() {
    if (!figure) return;
    setBusy(true);
    setErr(null);
    try {
      await esgApi("/assessor/core/signoff", { method: "POST", json: { engagementId: engagement.id, resultCode: figure.resultCode, decision, note: note.trim() || null } });
      onDone();
      onClose();
    } catch (e) {
      setErr(e instanceof EsgApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={!!figure} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg" data-testid="signoff-dialog">
        <DialogHeader>
          <DialogTitle>Sign off {figure?.label}</DialogTitle>
          <DialogDescription>
            At {figure ? fmtValue(figure.value, figure.unit) : ""}. If the figure is restated later, the sign-off no longer applies and the
            report says so until it is signed off again.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Select value={decision} onValueChange={(v) => setDecision(v as "ACCEPTED" | "EXCEPTION")} aria-label="Decision">
            <SelectItem value="ACCEPTED">Accepted</SelectItem>
            <SelectItem value="EXCEPTION">Accepted with a finding (exception)</SelectItem>
          </Select>
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" data-testid="signoff-note"
                    placeholder={decision === "EXCEPTION" ? "What the finding is (required)" : "What was checked (optional)"} />
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy || (decision === "EXCEPTION" && !note.trim())} data-testid="signoff-save">
            {busy ? <Spinner /> : <BadgeCheck className="h-4 w-4" />} Sign off
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Overrides({ engagement }: { engagement: Engagement }) {
  const st = useEsg<{ fy: string; overrides: Override[]; restatements: Restated[] }>(`/assessor/overrides?engagementId=${engagement.id}`);
  return (
    <Section title="Overrides and restatements"
      description={`Values approved in ${engagement.fy} although a check flagged them, with the reviewer's reason, and every restatement decided for the year.`}>
      <DataState state={st} rows={4}>
        {(d) => (
          <div className="space-y-6">
            {d.overrides.length === 0 ? (
              <p className="text-sm text-slate-600">No value in {d.fy} was approved over a flag.</p>
            ) : (
              <Table data-testid="override-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Site · month</TableHead>
                    <TableHead>Value</TableHead>
                    <TableHead>Flag</TableHead>
                    <TableHead>Reviewer&apos;s reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.overrides.map((o) => (
                    <TableRow key={o.recordId} data-testid="override-row" data-severity={o.severity}>
                      <TableCell className="text-sm">{o.siteName}<div className="text-xs text-slate-500">{fmtMonth(o.periodMonth)}</div></TableCell>
                      <TableCell className="text-sm">
                        {o.metricName}
                        <div className="tabular-nums"><Link href={`/records/${o.recordId}`} className="text-primary-700 underline underline-offset-2">{fmtValue(o.value, o.unit)}</Link>
                          {!o.current && <span className="ml-1 text-xs text-slate-500">(since restated)</span>}</div>
                      </TableCell>
                      <TableCell className="max-w-xs text-sm">
                        {o.severity === "BLOCK"
                          ? <Badge className="border-rose-200 bg-rose-50 text-rose-800"><AlertOctagon className="h-3 w-3" /> Blocker</Badge>
                          : <Badge className="border-amber-200 bg-amber-50 text-amber-900"><AlertTriangle className="h-3 w-3" /> Warning</Badge>}
                        <div className="mt-1 text-xs text-slate-600">{o.flags.map((f) => f.explanation).join(" ")}</div>
                      </TableCell>
                      <TableCell className="max-w-sm text-sm">
                        {o.reason ?? (o.severity === "WARN" ? "Warning accepted on approval" : "—")}
                        {o.justification && <div className="mt-0.5 text-slate-700" data-testid="override-justification">“{o.justification}”</div>}
                        <div className="text-xs text-slate-500">{o.reviewer ?? "—"}{o.reviewedAt ? `, ${fmtDate(o.reviewedAt)}` : ""}</div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {d.restatements.length === 0 ? (
              <p className="text-sm text-slate-600">No restatement was decided for {d.fy}.</p>
            ) : (
              <Table data-testid="assessor-restatements">
                <TableHeader>
                  <TableRow>
                    <TableHead>Site · month</TableHead>
                    <TableHead>Restated value</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Decision</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.restatements.map((r) => (
                    <TableRow key={r.id} data-testid="assessor-restatement-row">
                      <TableCell className="text-sm">{r.siteName}<div className="text-xs text-slate-500">{fmtMonth(r.periodMonth)}</div></TableCell>
                      <TableCell className="text-sm">{r.metricName}<div className="tabular-nums">{fmtValue(r.newValue, r.newUnit)}</div></TableCell>
                      <TableCell className="max-w-sm text-sm">{r.reason}<div className="text-xs text-slate-500">Requested by {r.requestedBy ?? "—"}</div></TableCell>
                      <TableCell className="text-sm">
                        {r.status === "APPROVED" ? "Approved" : "Rejected"}{r.approvedBy ? ` by ${r.approvedBy}` : ""}
                        <div className="text-xs text-slate-500">{fmtDate(r.decidedAt)}{r.decisionNote ? ` · ${r.decisionNote}` : ""}</div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        )}
      </DataState>
    </Section>
  );
}

/** A file opened for reading in the browser, through the logged view route. */
async function evidenceForViewing(e: Evidence): Promise<Blob> {
  const res = await fetch(`/api/esg/evidence/${e.id}/view`, { cache: "no-store" });
  if (!res.ok) {
    let message = "This file could not be opened.";
    try {
      const b = await res.json();
      if (typeof b?.detail === "string") message = b.detail;
    } catch {
      /* not JSON */
    }
    throw new EsgApiError(res.status, message);
  }
  return new Blob([await res.blob()], { type: e.mimeType });
}

type Shown = { ev: Evidence; url: string | null; text: string | null };

function EvidenceDialog({ engagementId, figure, onClose }: { engagementId: string; figure: Figure | null; onClose: () => void }) {
  const ev = useEsg<{ recordCount: number; evidence: Evidence[]; canDownload: boolean }>(figure?.resultId ? `/assessor/evidence?engagementId=${engagementId}&resultId=${figure.resultId}` : null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const canDownload = !!ev.data?.canDownload;
  useEffect(() => () => { if (shown?.url) URL.revokeObjectURL(shown.url); }, [shown]);
  useEffect(() => { if (!figure) { setShown(null); setErr(null); } }, [figure]);
  const run = async (e: Evidence, fn: () => Promise<void>) => {
    setErr(null);
    setBusy(e.id);
    try {
      await fn();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const view = (e: Evidence) => run(e, async () => {
    const blob = await evidenceForViewing(e);
    setShown(e.mimeType.startsWith("text/") ? { ev: e, url: null, text: await blob.text() } : { ev: e, url: URL.createObjectURL(blob), text: null });
  });
  const download = (e: Evidence) => run(e, () => esgDownload(`/evidence/${e.id}/download`, e.originalName));
  return (
    <Dialog open={!!figure} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={`max-h-[90vh] overflow-y-auto ${shown ? "sm:max-w-4xl" : "sm:max-w-2xl"}`}>
        <DialogHeader>
          <DialogTitle>Evidence · {figure?.label}</DialogTitle>
          <DialogDescription>
            Source documents attached to the records behind this figure.{" "}
            {canDownload ? "Every file you open or download is logged against your name." : "Files open here and cannot be downloaded. Every file you open is logged against your name."}
          </DialogDescription>
        </DialogHeader>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        {shown ? (
          <div className="space-y-3" data-testid="evidence-viewer">
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="ghost" onClick={() => setShown(null)} data-testid="evidence-back"><ArrowLeft className="h-3.5 w-3.5" /> All files</Button>
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{shown.ev.originalName}</span>
              {canDownload && (
                <Button size="sm" variant="outline" onClick={() => download(shown.ev)} disabled={busy === shown.ev.id} data-testid="evidence-download">
                  {busy === shown.ev.id ? <Spinner /> : <Download className="h-3.5 w-3.5" />} Download
                </Button>
              )}
            </div>
            <div className="overflow-hidden rounded-md border bg-slate-50">
              {shown.text !== null ? (
                <pre className="max-h-[520px] overflow-auto whitespace-pre p-3 text-xs text-slate-800" data-testid="evidence-text">{shown.text}</pre>
              ) : shown.ev.mimeType === "application/pdf" ? (
                <iframe src={`${shown.url}#toolbar=0&navpanes=0`} title={shown.ev.originalName} className="h-[520px] w-full" data-testid="evidence-pdf" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shown.url ?? ""} alt={shown.ev.originalName} className="mx-auto max-h-[520px] object-contain" data-testid="evidence-img" />
              )}
            </div>
          </div>
        ) : (
        <DataState state={ev} rows={3}>
          {(d) =>
            d.evidence.length === 0 ? (
              <EmptyState title="No documents attached" description={`This figure comes from ${d.recordCount} meter / module records without uploaded documents. Open the lineage to inspect each record.`} />
            ) : (
              <Table data-testid="evidence-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Document</TableHead>
                    <TableHead>Site · month</TableHead>
                    <TableHead className="text-right">Open</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.evidence.map((e) => (
                    <TableRow key={e.id} data-testid="evidence-row">
                      <TableCell className="text-sm">
                        {e.originalName}
                        <div className="text-xs text-slate-500">{e.metricName} · {(e.sizeBytes / 1024).toFixed(1)} KB</div>
                      </TableCell>
                      <TableCell className="text-sm">{e.siteName}<div className="text-xs text-slate-500">{fmtMonth(e.periodMonth)}</div></TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {e.viewable ? (
                            <Button size="sm" variant="outline" onClick={() => view(e)} disabled={busy === e.id} data-testid="evidence-view">
                              {busy === e.id ? <Spinner /> : <Eye className="h-3.5 w-3.5" />} View
                            </Button>
                          ) : !d.canDownload && <span className="text-xs text-slate-500">This file type cannot be shown here</span>}
                          {d.canDownload && (
                            <Button size="sm" variant="ghost" onClick={() => download(e)} disabled={busy === e.id} data-testid="evidence-download" title="Download">
                              <Download className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Download</span>
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )
          }
        </DataState>
        )}
        {figure?.resultId && (
          <DialogFooter>
            <Button variant="outline" asChild>
              <Link href={`/lineage/${figure.resultId}`}><Eye className="h-4 w-4" /> Open lineage</Link>
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

function RaiseQueryDialog({ engagement, figure, onClose, onDone }: { engagement: Engagement; figure: Figure | null; onClose: () => void; onDone?: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async () => {
    if (!figure) return;
    setBusy(true);
    setErr(null);
    try {
      await esgApi("/assessor/queries", { method: "POST", json: { engagementId: engagement.id, resultCode: figure.resultCode, question: text.trim() } });
      setText("");
      onClose();
      onDone?.();
      window.dispatchEvent(new Event("esg-assessor-queries")); // the query list, the figure badges and the counts reload
    } catch (e) {
      setErr((e as EsgApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={!!figure} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Raise a query</DialogTitle>
          <DialogDescription>{figure?.label} · {engagement.fy}</DialogDescription>
        </DialogHeader>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} placeholder="What do you need explained or evidenced?" data-testid="query-text" />
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={busy || text.trim().length < 5} data-testid="query-submit">{busy && <Spinner />} Raise query</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MyQueries({ engagementId }: { engagementId: string }) {
  const qs = useEsg<AssuranceQuery[]>(`/assessor/queries?engagementId=${engagementId}`);
  const [replyTo, setReplyTo] = useState<AssuranceQuery | null>(null);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const { reload } = qs;
  useEffect(() => {
    const h = () => reload();
    window.addEventListener("esg-assessor-queries", h);
    return () => window.removeEventListener("esg-assessor-queries", h);
  }, [reload]);
  const send = async () => {
    if (!replyTo) return;
    setErr(null);
    try {
      await esgApi(`/assessor/queries/${replyTo.id}/reply`, { method: "POST", json: { text: text.trim() } });
      setReplyTo(null);
      setText("");
      window.dispatchEvent(new Event("esg-assessor-queries")); // a reply reopens the query: list, badges and counts reload
    } catch (e) {
      setErr((e as EsgApiError).message);
    }
  };
  return (
    <Section title="Queries" description="Your questions on this engagement and the company's answers. Open: waiting for the company. Answered: waiting for you.">
      <DataState state={qs} rows={2}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState title="No queries raised" description="Use “Raise query” on any figure above." />
          ) : (
            <div className="space-y-3">
              {rows.map((q) => (
                <Card key={q.id} data-testid="my-query" data-status={q.status}>
                  <CardHeader className="flex flex-col gap-2 space-y-0 pb-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <CardTitle className="text-sm">{q.label} <span className="font-normal text-slate-500">· {q.fy}</span></CardTitle>
                      <p className="mt-1 text-xs text-slate-500">Raised {fmtDate(q.createdAt)} by {q.raisedBy}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <QueryStatusBadge status={q.status} />
                      {q.status !== "CLOSED" && (
                        <Button size="sm" variant="outline" onClick={() => setReplyTo(q)}><Reply className="h-3.5 w-3.5" /> Reply</Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0"><Thread entries={q.thread} /></CardContent>
                </Card>
              ))}
            </div>
          )
        }
      </DataState>
      <Dialog open={!!replyTo} onOpenChange={(o) => !o && setReplyTo(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Reply</DialogTitle>
            <DialogDescription>{replyTo?.label} · {replyTo?.fy}</DialogDescription>
          </DialogHeader>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} />
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setReplyTo(null)}>Cancel</Button>
            <Button onClick={send} disabled={!text.trim()}>Send reply</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}
