"use client";

// F3 — one data-quality issue: message, linked records, 13-month trend and the
// resolve dialog (Correct / Justify / Accept). A correction creates a new
// ledger version in SUBMITTED, so a checker must approve it before it counts.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceDot, XAxis, YAxis } from "recharts";
import { ArrowLeft, CheckCircle2, FileX2, Wrench } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, SeverityBadge, SourceBadge, Spinner, StatusBadge } from "@/components/esg/ui";
import { ActionError, fmtBytes, useAction, type EvidenceItem } from "@/components/esg/core";
import { EntryHistory } from "@/components/esg/history";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDate, fmtDateTime, fmtNum, fmtTick, fmtValue, groupIn } from "@/lib/esg/format";
import type { Issue } from "../page";

type Rec = {
  id: string; siteCode: string | null; siteName: string | null; periodMonth: string; metricCode: string; metricName: string; value: number; unit: string;
  normalisedValue: number; normalisedUnit: string; conversionNote: string | null; sourceType: string; makerName: string | null; checkerName: string | null;
  status: string; version: number; evidenceIds: string[];
};
type Detail = {
  issue: Issue; records: Rec[]; recordsElsewhere?: number; trend: { month: string; label: string; value: number; status: string }[]; periodStatus: string | null;
  canCorrect: boolean; allowedUnits: string[]; canonicalUnit?: string | null; evidence?: EvidenceItem[];
};

export default function IssuePage() {
  return (
    <RequirePerm perm="ESG.READ">
      <IssueDetail />
    </RequirePerm>
  );
}

function IssueDetail() {
  const { id } = useParams<{ id: string }>();
  const { has } = useEsgMe();
  const st = useEsg<Detail>(`/dq/issues/${id}`);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<{ type: string; status: string } | null>(null);
  const d = st.data;

  return (
    <div className="space-y-5">
      <PageHeader title={d ? `${d.issue.ruleTitle}` : "Data-quality issue"} description={d ? `${d.issue.ruleCode} · ${d.issue.siteName ?? "Entity"} · ${d.issue.periodLabel ?? "—"}` : undefined}
        breadcrumbs={[{ label: "Data quality", href: "/quality" }, { label: d?.issue.ruleCode ?? "Issue" }]}
        action={d && d.issue.status === "OPEN" && has("ESG.CLOSE") && !done ? (
          <Button onClick={() => setOpen(true)} data-testid="resolve-btn"><Wrench className="h-4 w-4" /> Resolve</Button>
        ) : undefined} />
      <DataState state={st} rows={6}>
        {(d) => (
          <>
            {done && (
              <Alert variant="success" size="lg" data-testid="resolve-done">
                <CheckCircle2 />
                <div>
                  <AlertTitle>Issue {done.status.toLowerCase()}</AlertTitle>
                  <AlertDescription className="mt-1 space-y-2">
                    {done.type === "CORRECTED" ? (
                      <p>The corrected value is a new ledger version in <strong>Submitted</strong>. It counts only after a plant checker approves it —{" "}
                        <Link href="/review" className="font-medium underline">open the review queue</Link>.</p>
                    ) : <p>The reason is recorded on the issue and in the audit trail.</p>}
                    <p><Link href={`/close?month=${(d.issue.periodMonth ?? "").slice(0, 7)}`} className="font-medium underline" data-testid="back-to-close">Back to close readiness</Link></p>
                  </AlertDescription>
                </div>
              </Alert>
            )}
            <Card>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center gap-2"><SeverityBadge severity={d.issue.severity} /><StatusBadge status={done?.status ?? d.issue.status} /></div>
                <CardTitle className="mt-2 text-base leading-snug" data-testid="issue-message">{d.issue.message}</CardTitle>
                {d.issue.resolution && <CardDescription>{d.issue.resolutionType}: {d.issue.resolution} — {d.issue.resolvedBy}, {fmtDateTime(d.issue.resolvedAt)}</CardDescription>}
              </CardHeader>
              {d.issue.detail && d.issue.detail.ratio !== undefined && (
                <CardContent className="text-sm text-slate-600">Value {fmtNum(d.issue.detail.value)} vs trailing median {fmtNum(d.issue.detail.trailingMedian)} (ratio {d.issue.detail.ratio}).</CardContent>
              )}
            </Card>

            <div className="grid gap-5 lg:grid-cols-5">
              <Card className="lg:col-span-3">
                <CardHeader className="pb-2"><CardTitle className="text-base">Linked records</CardTitle><CardDescription>The ledger rows this rule points at.{d.recordsElsewhere ? ` ${groupIn(d.recordsElsewhere)} more belong to sites you do not cover.` : ""}</CardDescription></CardHeader>
                <CardContent className="overflow-x-auto">
                  {d.records.length === 0 ? <p className="py-4 text-sm text-slate-500">No record — the value is missing. Use “Correct” to enter it.</p> : (
                    <Table data-testid="issue-records">
                      <TableHeader><TableRow><TableHead>Record</TableHead><TableHead>Month</TableHead><TableHead className="text-right">Value</TableHead><TableHead>Source</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {d.records.map((r) => (
                          <TableRow key={r.id}>
                            <TableCell><Link href={`/records/${r.id}`} className="font-medium text-primary-700 hover:underline">{r.metricName}</Link><div className="text-xs text-slate-500">{r.siteCode} · v{r.version}</div></TableCell>
                            <TableCell className="whitespace-nowrap text-sm">{fmtDate(r.periodMonth).slice(3)}</TableCell>
                            <TableCell className="text-right tabular-nums">{fmtValue(r.value, r.unit)}{r.conversionNote && <div className="text-xs text-slate-500">{r.conversionNote}</div>}</TableCell>
                            <TableCell><SourceBadge source={r.sourceType} /></TableCell>
                            <TableCell><StatusBadge status={r.status} /></TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                  {d.evidence && d.evidence.length > 0 && (
                    <div className="mt-4 space-y-1.5">
                      <p className="text-sm font-medium text-slate-800">Files with this hash</p>
                      {d.evidence.map((e) => (
                        <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded border bg-slate-50 px-3 py-2 text-sm" data-testid="dup-evidence">
                          <span className="truncate">{e.name} <span className="text-xs text-slate-500">· {fmtBytes(e.sizeBytes)} · {fmtDateTime(e.capturedAt)}</span></span>
                          {e.duplicateOfId ? <span className="text-xs font-medium text-amber-800">Duplicate copy</span> : <span className="text-xs text-slate-500">First upload</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
              <Card className="lg:col-span-2">
                <CardHeader className="pb-2"><CardTitle className="text-base">13-month trend</CardTitle><CardDescription>{d.issue.metricName ?? "—"} · {d.issue.siteCode ?? ""}</CardDescription></CardHeader>
                <CardContent>
                  {d.trend.length < 2 ? <p className="py-6 text-center text-sm text-slate-500">Not enough history for a trend.</p> : (
                    <ChartContainer config={{ value: { label: d.issue.metricName ?? "Value", color: "#1f74a8" } }} className="h-56 w-full" data-testid="issue-trend">
                      <LineChart data={d.trend} margin={{ left: 4, right: 8, top: 8 }}>
                        <CartesianGrid vertical={false} />
                        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={10} interval="preserveStartEnd" />
                        <YAxis tickLine={false} axisLine={false} fontSize={10} width={56} tickFormatter={fmtTick} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Line dataKey="value" stroke="var(--color-value)" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
                        {d.trend.filter((p) => p.month === d.issue.periodMonth).map((p) => (
                          <ReferenceDot key={p.month} x={p.label} y={p.value} r={5} fill="#c8493a" stroke="white" />
                        ))}
                      </LineChart>
                    </ChartContainer>
                  )}
                </CardContent>
              </Card>
            </div>
            <Button asChild variant="ghost" size="sm"><Link href="/quality"><ArrowLeft className="h-4 w-4" /> All issues</Link></Button>
            <ResolveDialog open={open} onOpenChange={setOpen} d={d} onDone={(type, status) => { setDone({ type, status }); setOpen(false); }} />
            <EntryHistory key={d.issue.status} kind="issue" id={id} />
          </>
        )}
      </DataState>
    </div>
  );
}

function ResolveDialog({ open, onOpenChange, d, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; d: Detail; onDone: (type: string, status: string) => void }) {
  const isDup = d.issue.ruleCode === "DQ.DUPLICATE_EVIDENCE";
  const dupId = useMemo(() => {
    const ev = d.evidence ?? [];
    const flagged = ev.find((e) => e.duplicateOfId);
    if (flagged) return flagged.id;
    const ids: string[] = d.issue.detail?.evidenceIds ?? [];
    return ids[ids.length - 1] ?? "";
  }, [d]);
  const canCorrect = d.canCorrect || (d.issue.ruleCode === "DQ.COMPLETENESS" && d.periodStatus !== "LOCKED" && d.periodStatus !== "RESTATED");
  const [type, setType] = useState<"CORRECTED" | "JUSTIFIED" | "ACCEPTED">(canCorrect ? "CORRECTED" : "JUSTIFIED");
  const target = d.records.find((r) => r.metricCode === d.issue.metricCode) ?? d.records[0];
  const [recordId, setRecordId] = useState(target?.id ?? "");
  const [value, setValue] = useState("");
  // default to the metric's canonical unit (e.g. kL for water) — never the first conversion option
  const [unit, setUnit] = useState(target?.unit ?? d.canonicalUnit ?? d.allowedUnits[0] ?? "");
  const [note, setNote] = useState("");
  const { has } = useEsgMe();
  const blocks = d.issue.severity === "BLOCKER", locked = blocks && type !== "CORRECTED" && !has("ESG.FLAG_OVERRIDE");
  const min = blocks && type !== "CORRECTED" ? 20 : 3;
  const [err, setErr] = useState<string | null>(null);
  const act = useAction();
  const selRec = d.records.find((r) => r.id === recordId);
  // a cross-metric issue (diesel vs DG hours) can correct either record; each keeps its own unit family
  const units = selRec && selRec.metricCode !== d.issue.metricCode ? [selRec.unit] : d.allowedUnits;
  useEffect(() => {
    if (open) { setErr(null); act.setError(null); }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    setErr(null);
    if (note.trim().length < min) return setErr(type === "CORRECTED" ? "Add a short note on what was wrong." : `Give the reason in at least ${min} characters.`);
    const body: any = { resolutionType: type, note: note.trim() };
    if (type === "CORRECTED") {
      if (isDup) {
        if (!dupId) return setErr("No duplicate file found on this issue.");
        body.unlinkEvidenceId = dupId;
      } else {
        const v = Number(value);
        if (value.trim() === "" || Number.isNaN(v)) return setErr("Enter the corrected value.");
        body.value = v;
        body.unit = unit;
        if (recordId) body.recordId = recordId;
        else if (d.issue.plantId) body.plantId = d.issue.plantId;
      }
    }
    const r = await act.run("resolve", () => esgApi<any>(`/dq/issues/${d.issue.id}/resolve`, { method: "POST", json: body }));
    if (r) onDone(type, r.status);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl" data-testid="resolve-dialog">
        <DialogHeader>
          <DialogTitle>Resolve this issue</DialogTitle>
          <DialogDescription>{d.issue.message}</DialogDescription>
        </DialogHeader>
        <RadioGroup value={type} onValueChange={(v) => setType(v as any)} className="gap-3">
          {canCorrect && (
            <Label className="flex cursor-pointer items-start gap-3 rounded-md border p-3 has-[[data-state=checked]]:border-primary-600">
              <RadioGroupItem value="CORRECTED" data-testid="resolve-type-corrected" className="mt-0.5" />
              <span><span className="block text-sm font-medium">{isDup ? "Correct — detach the duplicate file" : "Correct the value"}</span>
                <span className="block text-xs font-normal text-slate-500">{isDup ? "Removes the second copy of the bill from the submission it was wrongly attached to." : "Creates a new ledger version; a checker must approve it."}</span></span>
            </Label>
          )}
          <Label className="flex cursor-pointer items-start gap-3 rounded-md border p-3 has-[[data-state=checked]]:border-primary-600">
            <RadioGroupItem value="JUSTIFIED" data-testid="resolve-type-justified" className="mt-0.5" />
            <span><span className="block text-sm font-medium">Justify</span><span className="block text-xs font-normal text-slate-500">The value is right — explain why (e.g. a plant shutdown).</span></span>
          </Label>
          <Label className="flex cursor-pointer items-start gap-3 rounded-md border p-3 has-[[data-state=checked]]:border-primary-600">
            <RadioGroupItem value="ACCEPTED" data-testid="resolve-type-accepted" className="mt-0.5" />
            <span><span className="block text-sm font-medium">Accept with reason</span><span className="block text-xs font-normal text-slate-500">Known limitation, accepted for this period.</span></span>
          </Label>
        </RadioGroup>

        {type === "CORRECTED" && !isDup && (
          <div className="space-y-3 rounded-md border bg-slate-50 p-3">
            {d.records.length > 1 && (
              <div className="space-y-1.5">
                <Label>Record to correct</Label>
                <Select aria-label="Record to correct" value={recordId} onValueChange={(v) => { setRecordId(v); setUnit(d.records.find((r) => r.id === v)?.unit ?? unit); }}>
                  {d.records.map((r) => <SelectItem key={r.id} value={r.id}>{r.metricName} · {fmtValue(r.value, r.unit)}</SelectItem>)}
                </Select>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="fix-value">Corrected value</Label>
                <Input id="fix-value" type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} data-testid="resolve-value" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fix-unit">Unit</Label>
                <Select id="fix-unit" aria-label="Unit" value={unit} onValueChange={setUnit} data-testid="resolve-unit">
                  {units.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                </Select>
              </div>
            </div>
            {selRec && <p className="text-xs text-slate-500">Currently {fmtValue(selRec.value, selRec.unit)}. A different unit is converted and the conversion is logged.</p>}
          </div>
        )}
        {type === "CORRECTED" && isDup && (
          <Alert variant="warning"><FileX2 /><AlertDescription>The duplicate copy ({(d.evidence ?? []).find((e) => e.id === dupId)?.name ?? dupId.slice(0, 8)}) will be detached and kept in the audit trail.</AlertDescription></Alert>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="resolve-note">{type === "CORRECTED" ? "Note" : "Reason"}</Label>
          <Textarea id="resolve-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} data-testid="resolve-note" />
        </div>
        {err && <p className="text-sm text-rose-700" data-testid="resolve-error">{err}</p>}
        {locked && <Alert variant="warning" data-testid="lead-only"><AlertDescription>This issue blocks the month. Only the Sustainability Lead can close it without a correction, giving the reason.</AlertDescription></Alert>}
        <ActionError error={act.error} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={!!act.busy || locked} data-testid="resolve-confirm">{act.busy ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Resolve</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
