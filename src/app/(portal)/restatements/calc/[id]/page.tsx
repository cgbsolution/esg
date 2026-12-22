"use client";

// WP06 — one calculation restatement: figures restated because a factor set, a GWP set, Scope 3 data for a closed year or
// the calculation method changed, not a ledger value. One person asked for it and named the approver; only that approver
// can approve or reject it (the server enforces both). Approving makes the restatement run, moves locked months to the
// current method when asked, and marks the locked months whose figures moved as restated.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, Undo2, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, Spinner, StatusBadge } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { type CalcRestatement, type Diff } from "@/components/esg/scope3";
import { esgApi, useEsg } from "@/lib/esg/api";
import { count, fmtDateTime, fmtMonth, fmtNum, groupIn, shortHash } from "@/lib/esg/format";

type Detail = CalcRestatement & { canDecide: boolean; canWithdraw: boolean; audit: { action: string; actor: string; at: string; hash: string }[] };

const ACTION: Record<string, string> = {
  CALC_RESTATEMENT_REQUEST: "Asked for", CALC_RESTATEMENT_APPROVE: "Approved and run", CALC_RESTATEMENT_REJECT: "Rejected",
  CALC_RESTATEMENT_WITHDRAW: "Withdrawn",
};

export default function CalcRestatementPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <View />
    </RequirePerm>
  );
}

function pair(before: number | null, after: number | null): [string, string] {
  if (before === null || after === null) return [before === null ? "not computed" : fmtNum(before), after === null ? "not computed" : fmtNum(after)];
  const dec = (s: string) => (s.match(/\.(\d+)/)?.[1].length ?? 0);
  const d = Math.max(dec(fmtNum(before)), dec(fmtNum(after)), 2);
  return [groupIn(before, d), groupIn(after, d)];
}

function View() {
  const { id } = useParams<{ id: string }>();
  const st = useEsg<Detail>(`/calc/restatements/${id}`);
  const act = useAction();
  const [dlg, setDlg] = useState<"approve" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const d = st.data;

  async function decide() {
    if (!dlg) return;
    const r = await act.run(dlg, () => esgApi(`/calc/restatements/${id}/${dlg}`, { method: "POST", json: { note: note.trim() || null } }));
    if (r) { setDlg(null); st.reload(); }
  }
  async function withdraw() {
    const r = await act.run("withdraw", () => esgApi(`/calc/restatements/${id}/withdraw`, { method: "POST" }));
    if (r) st.reload();
  }
  const rows: Diff[] = d ? (d.diff?.diff ?? d.preview?.diff ?? []) : [];

  return (
    <div className="space-y-5">
      <PageHeader title={d ? `Restatement — ${d.title}` : "Restatement"}
        description={d ? `Calculated figures · asked for by ${d.requestedBy ?? "—"} on ${fmtDateTime(d.createdAt)}` : undefined}
        breadcrumbs={[{ label: "Periods and restatements", href: "/periods" }, { label: "Calculation restatement" }]}
        action={d?.canDecide ? (
          <div className="flex gap-2">
            <Button variant="success" onClick={() => { setNote(""); setDlg("approve"); }} data-testid="crs-approve"><CheckCircle2 className="h-4 w-4" /> Approve</Button>
            <Button variant="outline" onClick={() => { setNote(""); setDlg("reject"); }} data-testid="crs-reject"><XCircle className="h-4 w-4" /> Reject</Button>
          </div>
        ) : d?.canWithdraw ? (
          <Button variant="outline" onClick={withdraw} disabled={!!act.busy} data-testid="crs-withdraw"><Undo2 className="h-4 w-4" /> Withdraw</Button>
        ) : undefined} />
      <ActionError error={act.error} />
      <DataState state={st} rows={6}>
        {(d) => (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Status</CardDescription>
                  <CardTitle><span data-testid="crs-status"><StatusBadge status={d.status} /></span></CardTitle></CardHeader>
                <CardContent className="space-y-1 pt-0 text-sm text-slate-600">
                  <p>Asked for by <strong data-testid="crs-requested-by">{d.requestedBy}</strong>; approver <strong data-testid="crs-approver">{d.approver}</strong>.</p>
                  {d.decidedAt && <p>Decided {fmtDateTime(d.decidedAt)}{d.decisionNote ? `: “${d.decisionNote}”` : ""}</p>}
                  {d.runId && <p>Restatement run <Link className="font-mono text-primary-700 hover:underline" href="/calculations">{shortHash(d.runId)}</Link></p>}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">What it restates</CardDescription>
                  <CardTitle className="text-base" data-testid="crs-years">{d.fys.length ? d.fys.join(", ") : "—"}</CardTitle></CardHeader>
                <CardContent className="space-y-1 pt-0 text-sm text-slate-600">
                  {d.preview?.causeText.length ? <p>Because of {d.preview.causeText.join(" and ")}.</p> : null}
                  {d.methodTo && <p data-testid="crs-method">Moves {count(d.preview?.olderMethodMonths.length ?? 0, "locked month")} to calculation method {d.methodTo}: {d.preview?.method.label}.</p>}
                  {d.diff && <p data-testid="crs-restated-months">{d.diff.restatedMonths.length ? `Restated months: ${d.diff.restatedMonths.map((m) => fmtMonth(`${m}-01`)).join(", ")}.` : "No locked month's own figures moved."}</p>}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Reason</CardDescription></CardHeader>
                <CardContent className="pt-0 text-sm text-slate-700" data-testid="crs-reason">{d.reason}</CardContent>
              </Card>
            </div>
            {d.status === "REQUESTED" && !d.canDecide && (
              <Alert variant="info"><AlertDescription>
                Waiting for {d.approver}. Only the named approver can approve or reject it{d.canWithdraw ? "; you asked for it, so you cannot approve it yourself" : ""}.
              </AlertDescription></Alert>
            )}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{d.diff ? "Figures restated" : "Figures it would restate"}</CardTitle>
                <CardDescription>{d.diff ? "Company totals by financial year: as reported before, and as restated by the run." : "As worked out when it was asked for; the approval works it out again."}</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {rows.length === 0 ? <p className="text-sm text-slate-500">No reported figure changes.</p> : (
                  <Table data-testid="crs-diff">
                    <TableHeader><TableRow><TableHead>Figure</TableHead><TableHead>FY</TableHead><TableHead className="text-right">Reported</TableHead><TableHead className="text-right">Restated</TableHead><TableHead className="text-right">Change</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {rows.map((r) => {
                        const [b, a] = pair(r.before, r.after);
                        return (
                          <TableRow key={`${r.fy}-${r.resultCode}`} data-testid="crs-diff-row" data-code={r.resultCode} data-fy={r.fy}>
                            <TableCell className="text-sm" title={r.resultCode}>{r.label}</TableCell>
                            <TableCell className="whitespace-nowrap text-sm">{r.fy}</TableCell>
                            <TableCell className="text-right text-sm tabular-nums">{b} {r.before !== null ? r.unit : ""}</TableCell>
                            <TableCell className="text-right text-sm tabular-nums">{a} {r.after !== null ? r.unit : ""}</TableCell>
                            <TableCell className="text-right text-sm tabular-nums">{r.deltaPct !== null ? `${r.deltaPct > 0 ? "+" : ""}${r.deltaPct}%` : "—"}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Audit trail</CardTitle></CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm" data-testid="crs-audit">
                  {d.audit.map((a) => <li key={a.hash}>{fmtDateTime(a.at)} · <strong>{ACTION[a.action] ?? a.action}</strong> by {a.actor} <span className="font-mono text-xs text-slate-400">{a.hash}</span></li>)}
                </ul>
              </CardContent>
            </Card>
            <Button asChild variant="ghost" size="sm"><Link href="/periods"><ArrowLeft className="h-4 w-4" /> Periods and restatements</Link></Button>
          </>
        )}
      </DataState>
      <Dialog open={!!dlg} onOpenChange={(o) => !o && setDlg(null)}>
        <DialogContent data-testid="crs-decision-dialog">
          <DialogHeader>
            <DialogTitle>{dlg === "approve" ? "Approve the restatement" : "Reject the restatement"}</DialogTitle>
            <DialogDescription>{dlg === "approve"
              ? "Every financial year is recalculated in a restatement run. Earlier runs are kept; each figure that moves is marked restated with its reported value."
              : "Nothing changes. Say why, in at least 10 characters: the person who asked sees your note."}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5"><Label htmlFor="crs-note">{dlg === "approve" ? "Note (optional)" : "Why it is rejected"}</Label><Textarea id="crs-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} data-testid="crs-note" /></div>
          <ActionError error={act.error} />
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant={dlg === "approve" ? "success" : "destructive"} onClick={decide} disabled={!!act.busy || (dlg === "reject" && note.trim().length < 10)} data-testid="crs-decision-confirm">
              {act.busy ? <Spinner /> : null} {dlg === "approve" ? (act.busy ? "Approving and recalculating…" : "Approve") : "Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
