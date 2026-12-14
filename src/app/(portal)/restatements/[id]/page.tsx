"use client";

// F5 — one restatement: request, decision, and the before/after diff per
// metric, per calculated result and per framework disclosure. Approve /
// Reject appear only for the named approver (the server enforces it too).

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, Spinner, StatusBadge } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { esgApi, useEsg } from "@/lib/esg/api";
import { actionLabel, fmtDateTime, fmtNum, fmtPct, fmtValue } from "@/lib/esg/format";
import type { Restatement } from "../../periods/page";

type Detail = Restatement & {
  oldRecord: { id: string; value: number; unit: string; normalisedValue: number; normalisedUnit: string; version: number; status: string; siteCode: string | null };
  newRecord: { id: string; value: number; unit: string; normalisedValue: number; version: number; status: string } | null;
  audit: { action: string; actor: string; at: string; hash: string }[];
};

export default function RestatementPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <RestatementView />
    </RequirePerm>
  );
}

function Delta({ before, after }: { before: number | null; after: number | null }) {
  if (before === null || after === null) return <span className="text-slate-400">—</span>;
  const pct = before ? ((after - before) * 100) / before : null;
  return <span className={after > before ? "text-rose-700" : after < before ? "text-emerald-700" : ""}>{fmtNum(after - before)}{pct !== null ? ` (${fmtPct(pct)})` : ""}</span>;
}

function RestatementView() {
  const { id } = useParams<{ id: string }>();
  const { me } = useEsgMe();
  const st = useEsg<Detail>(`/restatements/${id}`);
  const act = useAction();
  const [dlg, setDlg] = useState<"approve" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const d = st.data;
  const isApprover = !!d && d.approverId === me.user.id && d.status === "REQUESTED";

  async function decide() {
    if (!dlg) return;
    const r = await act.run(dlg, () => esgApi(`/restatements/${id}/${dlg}`, { method: "POST", json: { note: note.trim() || null } }));
    if (r) { setDlg(null); st.reload(); }
  }

  return (
    <div className="space-y-5">
      <PageHeader title={d ? `Restatement — ${d.metricName} · ${d.periodLabel}` : "Restatement"} description={d ? `${d.siteName ?? ""} · requested by ${d.requestedBy} on ${fmtDateTime(d.createdAt)}` : undefined}
        breadcrumbs={[{ label: "Periods and restatements", href: "/periods" }, { label: "Restatement" }]}
        action={isApprover ? (
          <div className="flex gap-2">
            <Button variant="success" onClick={() => { setNote(""); setDlg("approve"); }} data-testid="rs-approve"><CheckCircle2 className="h-4 w-4" /> Approve</Button>
            <Button variant="outline" onClick={() => { setNote(""); setDlg("reject"); }} data-testid="rs-reject"><XCircle className="h-4 w-4" /> Reject</Button>
          </div>
        ) : undefined} />
      <DataState state={st} rows={6}>
        {(d) => (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Status</CardDescription>
                  <CardTitle><span data-testid="rs-status"><StatusBadge status={d.status} /></span></CardTitle></CardHeader>
                <CardContent className="pt-0 text-sm text-slate-600">Approver: <strong>{d.approver}</strong>{d.decidedAt && <> · decided {fmtDateTime(d.decidedAt)}</>}{d.decisionNote && <p className="mt-1">“{d.decisionNote}”</p>}</CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Before → after</CardDescription>
                  <CardTitle className="text-xl tabular-nums" data-testid="rs-before-after">{fmtValue(d.oldRecord.value, d.oldRecord.unit)} → {fmtNum(d.newValue)} {d.newUnit}</CardTitle></CardHeader>
                <CardContent className="space-y-1 pt-0 text-sm">
                  <Link className="block text-primary-700 hover:underline" href={`/records/${d.oldRecord.id}`} data-testid="rs-old-record">Old record v{d.oldRecord.version} · <StatusBadge status={d.oldRecord.status} /></Link>
                  {d.newRecord && <Link className="block text-primary-700 hover:underline" href={`/records/${d.newRecord.id}`} data-testid="rs-new-record">New record v{d.newRecord.version} · <StatusBadge status={d.newRecord.status} /></Link>}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Reason</CardDescription></CardHeader>
                <CardContent className="pt-0 text-sm text-slate-700" data-testid="rs-reason-text">{d.reason}</CardContent>
              </Card>
            </div>
            {d.status === "REQUESTED" && !isApprover && (
              <Alert variant="info"><AlertDescription>Waiting for {d.approver}. Only the named approver can approve or reject this request{d.requestedById === me.user.id ? " — you requested it, so you cannot approve it yourself" : ""}.</AlertDescription></Alert>
            )}
            {!d.diff ? (
              <Card><CardContent className="py-8 text-center text-sm text-slate-500">The before/after diff for results and disclosures is produced when the restatement is approved.</CardContent></Card>
            ) : (
              <>
                <DiffCard title="Metric" testid="diff-metric" head={["Metric", "Before", "After", "Change"]}
                  rows={(d.diff.metric ?? []).map((m: any) => [m.label, `${fmtNum(m.before)} ${m.unit}`, `${fmtNum(m.after)} ${m.unit}`, <Delta key="d" before={m.before} after={m.after} />])} />
                <DiffCard title="Calculated results" desc="Entity-level financial-year totals that changed." testid="diff-results" head={["Result", "FY", "Before", "After", "Change"]}
                  rows={(d.diff.results ?? []).map((r: any) => [r.label, r.fy, `${fmtNum(r.before)} ${r.unit}`, `${fmtNum(r.after)} ${r.unit}`, <Delta key="d" before={r.before} after={r.after} />])} />
                <DiffCard title="Disclosures" desc="Framework disclosures that use a changed result — flagged “recalculated”." testid="diff-disclosures" head={["Framework", "Disclosure", "Result", "Before", "After"]}
                  rows={(d.diff.disclosures ?? []).map((x: any) => [x.framework, `${x.code} ${x.title}`, x.resultCode, fmtNum(x.before), fmtNum(x.after)])} />
              </>
            )}
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Audit trail</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto">
                <Table data-testid="rs-audit">
                  <TableHeader><TableRow><TableHead>When</TableHead><TableHead>Action</TableHead><TableHead>By</TableHead><TableHead>Hash</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.audit.map((a, i) => <TableRow key={i} data-testid="rs-audit-row"><TableCell className="whitespace-nowrap text-sm">{fmtDateTime(a.at)}</TableCell><TableCell className="text-sm">{actionLabel(a.action)}</TableCell><TableCell className="text-sm">{a.actor}</TableCell><TableCell className="font-mono text-xs">{a.hash}</TableCell></TableRow>)}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Button asChild variant="ghost" size="sm"><Link href="/periods"><ArrowLeft className="h-4 w-4" /> Periods and restatements</Link></Button>
          </>
        )}
      </DataState>
      <Dialog open={!!dlg} onOpenChange={(o) => !o && setDlg(null)}>
        <DialogContent data-testid="rs-decision-dialog">
          <DialogHeader>
            <DialogTitle>{dlg === "approve" ? "Approve restatement" : "Reject restatement"}</DialogTitle>
            <DialogDescription>{dlg === "approve" ? "A new record version is created, the old one is superseded, every financial year is recalculated and affected disclosures are flagged." : "Nothing changes; the requester sees your note."}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5"><Label htmlFor="rs-note">Note (optional)</Label><Textarea id="rs-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></div>
          <ActionError error={act.error} />
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant={dlg === "approve" ? "success" : "destructive"} onClick={decide} disabled={!!act.busy} data-testid="rs-decision-confirm">
              {act.busy ? <Spinner /> : null} {dlg === "approve" ? (act.busy ? "Approving and recalculating…" : "Approve") : "Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DiffCard({ title, desc, head, rows, testid }: { title: string; desc?: string; head: string[]; rows: React.ReactNode[][]; testid: string }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">{title}</CardTitle>{desc && <CardDescription>{desc}</CardDescription>}</CardHeader>
      <CardContent className="overflow-x-auto">
        {rows.length === 0 ? <p className="text-sm text-slate-500">No change.</p> : (
          <Table data-testid={testid}>
            <TableHeader><TableRow>{head.map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{rows.map((r, i) => <TableRow key={i}>{r.map((c, j) => <TableCell key={j} className={j > 0 ? "tabular-nums text-sm" : "text-sm"}>{c}</TableCell>)}</TableRow>)}</TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
