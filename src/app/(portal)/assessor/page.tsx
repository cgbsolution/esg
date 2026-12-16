"use client";

// F15 (assessor side) — read-only workspace for an external assessor:
// BRSR Core figures of a fully locked FY, one click to lineage, evidence
// downloads (logged), queries on individual figures, and every value approved
// over an anomaly flag (with the reviewer's justification) and restatement.

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertOctagon, AlertTriangle, Download, Eye, FileText, Lock, MessageSquarePlus, Reply, Scale } from "lucide-react";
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
import { DataState, EmptyState, LineageValue, Section, Spinner } from "@/components/esg/ui";
import { EsgApiError, esgApi, esgDownload, useEsg } from "@/lib/esg/api";
import { fmtDate, fmtMonth, fmtValue } from "@/lib/esg/format";
import { type AssuranceQuery, type Engagement, QueryStatusBadge, Thread } from "../_assurance/shared";

type Figure = { resultCode: string; label: string; unit: string; resultId: string | null; value: number | null; computable: boolean; note: string | null; recalculated: boolean; openQueries: number };
type Core = {
  engagement: { id: string; name: string; firmName: string; fy: string; assuranceLevel: string };
  companyName: string;
  fy: string;
  runId: string | null;
  attributes: { attribute: number; title: string; status: string; figures: Figure[] }[];
};
type Evidence = { id: string; originalName: string; sizeBytes: number; periodMonth: string | null; siteName: string | null; metricName: string | null };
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
          <AlertTitle>Read-only assessor access</AlertTitle>
          <AlertDescription className="mt-1">
            You can view figures, lineage and evidence of fully locked financial years only. Nothing here can be changed, and every evidence download is logged.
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
                  <div><span className="text-slate-500">Level</span><div className="font-semibold">{eng.assuranceLevel === "REASONABLE" ? "Reasonable assurance" : "Limited assurance"}</div></div>
                  <div><span className="text-slate-500">Financial year</span><div className="font-semibold">{eng.fy}</div></div>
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
                              {f.recalculated && <Badge className="border-violet-200 bg-violet-50 text-violet-800">Recalculated</Badge>}
                              {f.openQueries > 0 && <Badge className="border-amber-200 bg-amber-50 text-amber-900">{f.openQueries} open {f.openQueries === 1 ? "query" : "queries"}</Badge>}
                            </div>
                          </TableCell>
                          <TableCell className="text-right"><LineageValue resultId={f.resultId} value={f.value} unit={f.unit} computable={f.computable} note={f.note} /></TableCell>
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
      <RaiseQueryDialog engagement={engagement} figure={askFor} onClose={() => setAskFor(null)} onDone={core.reload} />
    </>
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

function EvidenceDialog({ engagementId, figure, onClose }: { engagementId: string; figure: Figure | null; onClose: () => void }) {
  const ev = useEsg<{ recordCount: number; evidence: Evidence[] }>(figure?.resultId ? `/assessor/evidence?engagementId=${engagementId}&resultId=${figure.resultId}` : null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const download = async (e: Evidence) => {
    setErr(null);
    setBusy(e.id);
    try {
      await esgDownload(`/evidence/${e.id}/download`, e.originalName);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Dialog open={!!figure} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Evidence · {figure?.label}</DialogTitle>
          <DialogDescription>Source documents attached to the records behind this figure. Downloads are logged against your name.</DialogDescription>
        </DialogHeader>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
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
                    <TableHead className="text-right">Download</TableHead>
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
                        <Button size="sm" variant="outline" onClick={() => download(e)} disabled={busy === e.id} data-testid="evidence-download">
                          {busy === e.id ? <Spinner /> : <Download className="h-3.5 w-3.5" />} Download
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )
          }
        </DataState>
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

function RaiseQueryDialog({ engagement, figure, onClose, onDone }: { engagement: Engagement; figure: Figure | null; onClose: () => void; onDone: () => void }) {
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
      onDone();
      window.dispatchEvent(new Event("esg-assessor-queries"));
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
      reload();
    } catch (e) {
      setErr((e as EsgApiError).message);
    }
  };
  return (
    <Section title="Queries" description="Your questions on this engagement and the company's answers.">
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
