"use client";

// One batch of Scope 3 line items: provenance, every line with any unit
// conversion, rows not taken, and the checker's approve or return.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, Undo2, UserX } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, Spinner, StatusBadge } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { ImpactView, type DiffRow } from "@/components/esg/scope3";
import type { Batch } from "@/components/esg/scope3-v2";
import { EntryHistory } from "@/components/esg/history";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDateTime, groupIn, groupTrim } from "@/lib/esg/format";

type Detail = Batch & {
  rejected: { row: number; reason: string }[]; canDecide: boolean;
  lines: { id: string; rowNo: number; category: number; description: string | null; supplierName: string | null; materialGroup: string | null; activityType: string | null; activityLabel: string | null; quantity: number; unit: string; siteCode: string | null; region: string | null; methodHint: string | null; completeness: number | null; converted: string | null }[];
};

export default function BatchPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <BatchDetail />
    </RequirePerm>
  );
}

function BatchDetail() {
  const { id } = useParams<{ id: string }>();
  const st = useEsg<Detail>(`/scope3/v2/batches/${id}`);
  const act = useAction();
  const [note, setNote] = useState("");
  const [done, setDone] = useState<{ approved: boolean; changed?: number; flagged?: number; diff?: DiffRow[] } | null>(null);

  async function decide(k: "approve" | "return") {
    const r = await act.run(k, () => esgApi<Batch & { changed?: number; flagged?: number; diff?: DiffRow[] }>(`/scope3/v2/batches/${id}/${k}`, { method: "POST", json: { note: note.trim() || null } }));
    if (r) { setDone({ approved: k === "approve", changed: r.changed, flagged: r.flagged, diff: r.diff }); setNote(""); st.reload(); }
  }

  return (
    <DataState state={st} rows={8}>
      {(b) => (
        <div className="space-y-5">
          <PageHeader title={<span data-testid="batch-title">{b.name}</span>} description={`Scope 3 lines for ${b.fy} · ${groupIn(b.rowCount)} lines`}
            breadcrumbs={[{ label: "Scope 3", href: `/scope3?fy=${encodeURIComponent(b.fy)}` }, { label: b.name }]} action={<StatusBadge status={b.status} />} />
          <Card>
            <CardContent className="pt-4">
              <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[auto_1fr]">
                <dt className="text-slate-500">Source</dt><dd>{b.sourceType}{b.sourceRef ? ` · ${b.sourceRef}` : ""}</dd>
                <dt className="text-slate-500">File fingerprint</dt><dd className="break-all font-mono text-xs">{b.sha256}</dd>
                <dt className="text-slate-500">Sent by</dt><dd>{b.maker ?? "—"}{b.createdAt ? ` · ${fmtDateTime(b.createdAt)}` : ""}</dd>
                <dt className="text-slate-500">Decided by</dt><dd>{b.checker ? `${b.checker} · ${fmtDateTime(b.decidedAt)}` : "—"}{b.decisionNote ? ` · “${b.decisionNote}”` : ""}</dd>
              </dl>
            </CardContent>
          </Card>
          {done && (
            <Alert variant={done.flagged ? "warning" : "success"} data-testid="batch-done">
              <CheckCircle2 />
              <div className="space-y-2"><AlertTitle>{done.approved ? "Approved. The lines are used from the next calculation run." : "Returned to the sender."}</AlertTitle>
                {done.approved && <AlertDescription>{done.changed ? `${done.changed} figures change.` : "No figure changes."}{done.flagged ? <> {done.flagged} of them are in a closed year and wait for a restatement run. <Link href="/calculations" className="font-medium underline" data-testid="go-restate">Run the restatement</Link>.</> : ""}</AlertDescription>}
                {done.diff && done.diff.length > 0 && <ImpactView impact={{ fys: [b.fy], diff: done.diff, changed: done.diff.length, summary: "" }} limit={8} testId="batch-diff" />}
              </div>
            </Alert>
          )}
          {b.status === "SUBMITTED" && (
            b.canDecide ? (
              <Card data-testid="batch-decide">
                <CardHeader className="pb-2"><CardTitle className="text-base">Check and decide</CardTitle><CardDescription>Approving makes these lines calculation inputs. A note is required to return the batch.</CardDescription></CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1.5"><Label htmlFor="b-note">Note</Label><Textarea id="b-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} data-testid="batch-note" /></div>
                  <ActionError error={act.error} />
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => decide("approve")} disabled={!!act.busy} data-testid="batch-approve">{act.busy === "approve" ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Approve</Button>
                    <Button variant="outline" onClick={() => decide("return")} disabled={!!act.busy || !note.trim()} data-testid="batch-return">{act.busy === "return" ? <Spinner /> : <Undo2 className="h-4 w-4" />} Return</Button>
                  </div>
                </CardContent>
              </Card>
            ) : <Alert variant="muted" data-testid="batch-waiting"><UserX /><AlertDescription>Waiting for a checker. The person who sent a batch cannot approve it.</AlertDescription></Alert>
          )}
          {b.rejected.length > 0 && (
            <Card data-testid="batch-rejected">
              <CardHeader className="pb-2"><CardTitle className="text-base">Rows not taken</CardTitle></CardHeader>
              <CardContent><Table><TableHeader><TableRow><TableHead>Row</TableHead><TableHead>Reason</TableHead></TableRow></TableHeader>
                <TableBody>{b.rejected.map((r) => <TableRow key={r.row}><TableCell className="text-sm">{r.row}</TableCell><TableCell className="text-sm">{r.reason}</TableCell></TableRow>)}</TableBody></Table></CardContent>
            </Card>
          )}
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Lines</CardTitle></CardHeader>
            <CardContent>
              <Table data-testid="batch-lines">
                <TableHeader><TableRow><TableHead>Row</TableHead><TableHead>Cat</TableHead><TableHead className="min-w-[220px]">Line</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead>Site · region</TableHead><TableHead>Hint</TableHead></TableRow></TableHeader>
                <TableBody>
                  {b.lines.map((x) => (
                    <TableRow key={x.id}>
                      <TableCell className="text-xs text-slate-500">{x.rowNo}</TableCell>
                      <TableCell className="text-sm">{x.category}</TableCell>
                      <TableCell className="text-sm">{x.supplierName ?? x.description ?? "—"}<div className="text-xs text-slate-500">{[x.materialGroup, x.activityLabel ?? x.activityType, x.supplierName ? x.description : null].filter(Boolean).join(" · ")}</div></TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums text-sm">{groupTrim(x.quantity, 3)} {x.unit}{x.converted && <div className="text-xs text-slate-500">{x.converted}</div>}</TableCell>
                      <TableCell className="text-xs">{[x.siteCode, x.region].filter(Boolean).join(" · ") || "—"}</TableCell>
                      <TableCell className="text-xs">{x.methodHint ?? "—"}{x.completeness ? ` · DQ ${x.completeness}` : ""}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <EntryHistory key={b.status} kind="EsgScope3Batch" id={b.id} />
        </div>
      )}
    </DataState>
  );
}
