"use client";

// F5 — one restatement: request, decision, and the before/after diff per
// metric, per calculated result and per framework disclosure. Approve /
// Reject appear only for the named approver (the server enforces it too).
// A request filed by SafeOps360 (WS6) names no approver: anyone who may approve
// restatements decides it, other than the requester, and the figures filed with
// it for the same site and month are decided together.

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
import { actionLabel, fmtDate, fmtDateTime, fmtMonth, fmtNum, fmtPct, fmtValue, groupIn } from "@/lib/esg/format";
import { approverText, type Restatement } from "@/lib/esg/restatements";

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

/** Before and after with the same decimals, so 116.79 → 116.80 does not read as 116.79 → 116.8. */
function pair(before: number | null, after: number | null, unit?: string | null): [string, string] {
  const a = fmtNum(before, unit), b = fmtNum(after, unit);
  if (before === null || after === null || unit === "INR") return [a, b];
  const dec = (s: string) => (s.match(/\.(\d+)/)?.[1].length ?? 0);
  const d = Math.max(dec(a), dec(b));
  return [groupIn(before, d), groupIn(after, d)];
}

function Delta({ before, after }: { before: number | null; after: number | null }) {
  if (before === null || after === null) return <span className="text-slate-400">—</span>;
  const pct = before ? ((after - before) * 100) / before : null;
  return <span className={after > before ? "text-rose-700" : after < before ? "text-emerald-700" : ""}>{fmtNum(after - before)}{pct !== null ? ` (${fmtPct(pct)})` : ""}</span>;
}

function RestatementView() {
  const { id } = useParams<{ id: string }>();
  const { me, has } = useEsgMe();
  const st = useEsg<Detail>(`/restatements/${id}`);
  const all = useEsg<Restatement[]>(st.data?.groupKey ? "/restatements" : null);
  const group = (all.data ?? []).filter((r) => st.data?.groupKey && r.groupKey === st.data.groupKey);
  const act = useAction();
  const [dlg, setDlg] = useState<"approve" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const d = st.data;
  const isApprover = !!d && d.status === "REQUESTED" && d.requestedById !== me.user.id &&
    (d.anyApprover ? has("ESG.RESTATE_APPROVE") : d.approverId === me.user.id);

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
                <CardContent className="pt-0 text-sm text-slate-600">Approver: <strong data-testid="rs-approver">{approverText(d)}</strong>{d.decidedAt && <> · decided {fmtDateTime(d.decidedAt)}</>}{d.decisionNote && <p className="mt-1">“{d.decisionNote}”</p>}</CardContent>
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
              <Alert variant="info"><AlertDescription>
                {d.anyApprover
                  ? "Waiting for a person who may approve restatements to decide it."
                  : <>Waiting for {d.approver}. Only the named approver can approve or reject this request{d.requestedById === me.user.id ? " — you requested it, so you cannot approve it yourself" : ""}.</>}
              </AlertDescription></Alert>
            )}
            {d.sourceDetail && <FromSafeOps360 d={d} group={group} />}
            {!d.diff ? (
              <Card><CardContent className="py-8 text-center text-sm text-slate-500">The before/after diff for results and disclosures is produced when the restatement is approved.</CardContent></Card>
            ) : (
              <>
                <DiffCard title="Metric" testid="diff-metric" head={["Metric", "Before", "After", "Change"]}
                  rows={(d.diff.metric ?? []).map((m: any) => { const [b, a] = pair(m.before, m.after, m.unit); return [m.label, `${b} ${m.unit}`, `${a} ${m.unit}`, <Delta key="d" before={m.before} after={m.after} />]; })} />
                <DiffCard title="Calculated results" desc="Entity-level financial-year totals that changed." testid="diff-results" head={["Result", "FY", "Before", "After", "Change"]}
                  rows={(d.diff.results ?? []).map((r: any) => { const [b, a] = pair(r.before, r.after, r.unit); return [r.label, r.fy, `${b} ${r.unit}`, `${a} ${r.unit}`, <Delta key="d" before={r.before} after={r.after} />]; })} />
                <DiffCard title="Disclosures" desc="Framework disclosures that use a changed result — flagged “recalculated”." testid="diff-disclosures" head={["Framework", "Disclosure", "Result", "Before", "After"]}
                  rows={(d.diff.disclosures ?? []).map((x: any) => [String(x.framework).replace(/_/g, " "), `${x.code} ${x.title}`, x.resultCode, ...pair(x.before, x.after)])} />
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

function FromSafeOps360({ d, group }: { d: Detail; group: Restatement[] }) {
  const s = d.sourceDetail!;
  const others = group.filter((g) => g.id !== d.id);
  return (
    <Card data-testid="rs-safeops360">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">From SafeOps360</CardTitle>
        <CardDescription>
          {s.site} · {fmtMonth(`${s.month}-01`)} changed in SafeOps360 after the month was locked.{" "}
          {s.approvedInSafeOps360 ? `SafeOps360 approved the month on ${fmtDateTime(s.approvedAt)}.` : "SafeOps360 has not approved the month again yet."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {others.length > 0 && (
          <p data-testid="rs-group">
            Filed with {others.length} other figure{others.length > 1 ? "s" : ""} for the same site and month ({others.map((g) => g.metricName ?? g.metricCode).join(", ")}).
            {d.status === "REQUESTED" ? " Approving or rejecting this request decides them together." : ""}
          </p>
        )}
        {s.incidents.length === 0 ? <p className="text-slate-500">No incident is behind this figure (hours worked or a count that went to zero).</p> : (
          <Table data-testid="rs-incidents">
            <TableHeader><TableRow><TableHead>Incident</TableHead><TableHead>Date</TableHead><TableHead>Category</TableHead><TableHead>Title</TableHead><TableHead>Version</TableHead></TableRow></TableHeader>
            <TableBody>
              {s.incidents.map((i) => (
                <TableRow key={i.ref}>
                  <TableCell><Link className="font-mono text-xs text-primary-700 hover:underline" href={i.url.startsWith("/") ? i.url : `/safeops360/incidents/${encodeURIComponent(i.ref)}`}>{i.ref}</Link></TableCell>
                  <TableCell className="whitespace-nowrap">{fmtDate(i.date)}</TableCell><TableCell>{i.category}</TableCell><TableCell>{i.title}</TableCell><TableCell>v{i.version}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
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
