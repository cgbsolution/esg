"use client";

import { use, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, XAxis, YAxis } from "recharts";
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, EmptyState, LineageValue, Section, Spinner } from "@/components/esg/ui";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDate, fmtNum, fmtTick, fmtValue } from "@/lib/esg/format";
import { BASIS_LABEL, type ObjectiveSummary, ProgressLine, StatusBadge } from "@/components/esg/missions";
import { ObjectiveDialog } from "../objective-dialog";

type Benefit = {
  benefitId: string;
  projectNo: string | null;
  projectTitle: string | null;
  siteName: string | null;
  siteCode: string | null;
  unit: string | null;
  status: string;
  claimed: number | null;
  recordedRealised: number | null;
  validated: number | null;
  countsTowardProgress: boolean;
  validationNote: string | null;
  rejectionReason: string | null;
  validatedBy: string | null;
  validatedAt: string | null;
  recordedBy: string | null;
  validationBlockers: string[];
};

type ObjectiveOut = ObjectiveSummary & {
  mission: { id: string; code: string; name: string; pillar: string } | null;
  asOfFy: string | null;
  method: string;
  glidePath: { fy: string; target: number; actual: number | null; actualResultId: string | null; ytdActual: number | null; partial: boolean }[];
  benefits: Benefit[];
  rejected: Benefit[];
  hiddenOutOfScope: number;
  canValidate: boolean;
  canEdit: boolean;
  completeFys: string[];
};

const chartConfig = {
  target: { label: "Target glide path", color: "#778882" },
  actual: { label: "Actual (calculated)", color: "#1f74a8" },
} satisfies ChartConfig;

const B_TONE: Record<string, string> = {
  VALIDATED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  PENDING_VALIDATION: "border-amber-200 bg-amber-50 text-amber-900",
  REJECTED: "border-rose-200 bg-rose-50 text-rose-800",
  LAPSED: "border-slate-200 bg-slate-100 text-slate-500",
};
const B_LABEL: Record<string, string> = { VALIDATED: "Validated", PENDING_VALIDATION: "Pending validation", REJECTED: "Rejected", LAPSED: "Lapsed" };

function BenefitStatus({ status }: { status: string }) {
  return <Badge className={B_TONE[status] ?? B_TONE.LAPSED} data-testid="benefit-status" data-status={status}>{B_LABEL[status] ?? status}</Badge>;
}

export default function ObjectivePage({ params }: { params: Promise<{ objectiveId: string }> }) {
  const { objectiveId } = use(params);
  return (
    <RequirePerm perm="ESG.READ">
      <ObjectiveInner id={objectiveId} />
    </RequirePerm>
  );
}

function ObjectiveInner({ id }: { id: string }) {
  const st = useEsg<ObjectiveOut>(`/missions/objectives/${id}`);
  const [validating, setValidating] = useState<Benefit | null>(null);
  const [editing, setEditing] = useState(false);
  const title = st.data ? `${st.data.code} · ${st.data.name}` : "Objective";
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={st.data?.mission ? `Mission ${st.data.mission.code} — ${st.data.mission.name}` : undefined}
        breadcrumbs={[{ label: "Missions and reductions", href: "/missions" }, { label: st.data?.code ?? "Objective" }]}
        action={st.data ? (
          <div className="flex items-center gap-2">
            <StatusBadge status={st.data.status} rule={st.data.statusRule} />
            {st.data.canEdit && st.data.metricCode && (
              <Button variant="outline" size="sm" onClick={() => setEditing(true)} data-testid="edit-objective">Change</Button>
            )}
          </div>
        ) : undefined}
      />
      {st.data?.canEdit && (
        <ObjectiveDialog open={editing} onOpenChange={setEditing} completeFys={st.data.completeFys} onSaved={st.reload}
                         initial={{ id: st.data.id, name: st.data.name, metricCode: st.data.metricCode, baselineYear: st.data.baselineYear,
                                    targetYear: st.data.targetYear, targetValue: st.data.targetValue, ownerName: st.data.ownerName, unit: st.data.unit }} />
      )}
      <DataState state={st} rows={6}>
        {(d) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tile label={`Baseline · ${d.baselineYear}`}>{fmtValue(d.baselineValue, d.unit)}</Tile>
              <Tile label={`Target · ${d.targetYear}`}>{fmtValue(d.targetValue, d.unit)}</Tile>
              <Tile label={d.latestActual ? `Latest actual · ${d.latestActual.fy}` : "Latest actual"}>
                {d.latestActual ? <LineageValue resultId={d.latestActual.resultId} value={d.latestActual.value} unit={d.latestActual.unit} className="text-xl" /> : <span className="text-base text-slate-500">{d.metricCode ? "Not calculated" : "No tracked metric"}</span>}
              </Tile>
              <Card>
                <CardHeader className="pb-3">
                  <CardDescription className="text-xs font-medium">Progress · {BASIS_LABEL[d.progressBasis]}</CardDescription>
                  <div className="pt-1" data-testid="objective-progress" data-value={d.progressPct ?? ""}>
                    <ProgressLine value={d.progressPct} expected={d.expectedPct} rag={d.rag} />
                  </div>
                </CardHeader>
              </Card>
            </div>
            {d.note && (
              <Alert variant="muted" size="lg"><Info /><AlertDescription>{d.note}</AlertDescription></Alert>
            )}

            <Section title="Glide path vs actual" description={`Straight-line path from the ${d.baselineYear} baseline to the ${d.targetYear} target, against FY totals from the latest final calculation.`}>
              <GlideChart d={d} />
            </Section>

            {d.benefitCount > 0 || d.benefits.length > 0 ? (
              <>
                <BenefitTotals d={d} />
                <Section title="Linked projects" description="Savings claimed by improvement projects. A second person signs each one off; whoever recorded a saving can never validate it.">
                  <BenefitsTable d={d} onValidate={setValidating} />
                </Section>
                <Section title="Rejected claims" description="Claims that failed independent validation. They are visible for audit but never count toward progress.">
                  {d.rejected.length === 0 ? (
                    <EmptyState title="No rejected claims" />
                  ) : (
                    <div className="space-y-3" data-testid="rejected-list">
                      {d.rejected.map((b) => (
                        <Alert key={b.benefitId} variant="destructive" size="lg" data-testid="rejected-claim">
                          <XCircle />
                          <div>
                            <AlertTitle>{b.projectNo} · {b.projectTitle} <span className="font-normal">({b.siteCode ?? b.siteName})</span></AlertTitle>
                            <AlertDescription className="mt-1">
                              <p data-testid="rejection-reason">{b.rejectionReason ?? "No reason recorded."}</p>
                              <p className="mt-1 text-xs opacity-80">Claimed {fmtValue(b.claimed, b.unit)} · rejected by {b.validatedBy ?? "—"} on {fmtDate(b.validatedAt)}</p>
                            </AlertDescription>
                          </div>
                        </Alert>
                      ))}
                    </div>
                  )}
                </Section>
              </>
            ) : (
              <Section title="Linked projects">
                <EmptyState title="No project benefits are linked to this objective" description="Progress is measured from the calculated metric instead." />
              </Section>
            )}
            <ValidateDialog benefit={validating} onClose={() => setValidating(null)} onDone={() => { setValidating(null); st.reload(); }} />
          </>
        )}
      </DataState>
    </div>
  );
}

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardDescription className="text-xs font-medium">{label}</CardDescription>
        <CardTitle className="text-xl tabular-nums">{children}</CardTitle>
      </CardHeader>
    </Card>
  );
}

function GlideChart({ d }: { d: ObjectiveOut }) {
  const data = d.glidePath.map((g) => ({ fy: g.fy.replace("FY ", ""), target: g.target, actual: g.actual }));
  const hasActual = d.glidePath.some((g) => g.actual !== null);
  return (
    <div data-testid="glide-chart">
      <ChartContainer config={chartConfig} className="h-72 w-full">
        <LineChart data={data} margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="fy" tickLine={false} axisLine={false} />
          <YAxis tickLine={false} axisLine={false} width={72} domain={[(min: number) => Math.max(0, Math.floor(min * 0.9)), "auto"]} tickFormatter={fmtTick} label={{ value: d.unit, angle: -90, position: "insideLeft", fill: "#586a64", fontSize: 11 }} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Legend content={<ChartLegendContent />} />
          <Line dataKey="target" type="linear" stroke="var(--color-target)" strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
          <Line dataKey="actual" type="linear" stroke="var(--color-actual)" strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "#fff" }} connectNulls isAnimationActive={false} />
        </LineChart>
      </ChartContainer>
      {!hasActual && <p className="mt-2 text-xs text-slate-500">No calculated actuals for this objective — the target path is shown on its own.</p>}
      <Table className="mt-4" data-testid="glide-table">
        <TableHeader>
          <TableRow>
            <TableHead>Financial year</TableHead>
            <TableHead className="text-right">Target ({d.unit})</TableHead>
            <TableHead className="text-right">Actual ({d.unit})</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {d.glidePath.map((g) => (
            <TableRow key={g.fy}>
              <TableCell>{g.fy}{g.partial ? " (year to date)" : ""}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtNum(g.target)}</TableCell>
              <TableCell className="text-right tabular-nums">
                {g.actual !== null ? <LineageValue resultId={g.actualResultId} value={g.actual} unit={d.unit} /> : g.partial && g.ytdActual !== null ? <span className="text-slate-500">{fmtValue(g.ytdActual, d.unit)} YTD — not compared</span> : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function BenefitTotals({ d }: { d: ObjectiveOut }) {
  const u = d.benefitUnit ?? "";
  return (
    <Card data-testid="benefit-totals">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Claimed vs validated benefit</CardTitle>
        <CardDescription>Only validated benefit counts toward progress. Pending and rejected claims are shown but excluded.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-4">
        <Figure label="Claimed (all lines)" value={fmtValue(d.claimedTotal, u)} testId="claimed-total" raw={d.claimedTotal} />
        <Figure label="Validated — counts" value={fmtValue(d.validatedTotal, u)} testId="validated-total" raw={d.validatedTotal} tone="text-emerald-700" icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />} />
        <Figure label="Pending validation — excluded" value={fmtValue(d.pendingTotal, u)} testId="pending-total" raw={d.pendingTotal} tone="text-amber-700" />
        <Figure label={`Rejected (${d.rejectedCount}) — excluded`} value={fmtValue(d.rejectedClaimedTotal, u)} testId="rejected-total" raw={d.rejectedClaimedTotal} tone="text-rose-700" />
        <p className="text-xs text-slate-500 sm:col-span-4">
          {d.validatedInObjectiveUnit !== null
            ? <>Validated {fmtValue(d.validatedTotal, u)} = {fmtValue(d.validatedInObjectiveUnit, d.unit)} against a required change of {fmtValue(Math.abs(d.targetValue - d.baselineValue), d.unit)}. Conversion: {d.conversionNote}.</>
            : <>Validated benefit in {u} cannot be converted to {d.unit}; it is reported but progress uses the calculated actual.</>}
        </p>
      </CardContent>
    </Card>
  );
}

function Figure({ label, value, tone, testId, raw, icon }: { label: string; value: string; tone?: string; testId: string; raw: number; icon?: React.ReactNode }) {
  return (
    <div>
      <p className="flex items-center gap-1 text-xs font-medium text-slate-500">{icon}{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${tone ?? "text-slate-900"}`} data-testid={testId} data-value={raw}>{value}</p>
    </div>
  );
}

function BenefitsTable({ d, onValidate }: { d: ObjectiveOut; onValidate: (b: Benefit) => void }) {
  if (d.benefits.length === 0) return <EmptyState title="No benefit lines at sites in your scope" />;
  return (
    <>
      <div className="overflow-x-auto">
        <Table data-testid="benefits-table">
          <TableHeader>
            <TableRow>
              <TableHead>Project</TableHead>
              <TableHead>Site</TableHead>
              <TableHead className="text-right">Claimed</TableHead>
              <TableHead className="text-right">Validated</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Sign-off</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {d.benefits.map((b) => (
              <TableRow key={b.benefitId} data-testid="benefit-row" data-status={b.status} data-benefit-id={b.benefitId}>
                <TableCell>
                  <p className="font-medium">{b.projectNo}</p>
                  <p className="text-xs text-slate-500">{b.projectTitle}</p>
                </TableCell>
                <TableCell className="text-sm">{b.siteCode ?? "—"}<p className="text-xs text-slate-500">{b.siteName}</p></TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">{fmtValue(b.claimed, b.unit)}</TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {b.validated !== null ? <span className="font-semibold text-emerald-700">{fmtValue(b.validated, b.unit)}</span> : <span className="text-slate-400">—</span>}
                </TableCell>
                <TableCell><BenefitStatus status={b.status} /></TableCell>
                <TableCell className="max-w-xs text-xs text-slate-600">
                  {b.status === "PENDING_VALIDATION" ? (
                    <>Recorded by {b.recordedBy ?? "—"}{b.recordedRealised !== null ? ` · realised ${fmtValue(b.recordedRealised, b.unit)} awaiting sign-off` : ""}</>
                  ) : (
                    <>{b.validatedBy ?? "—"} · {fmtDate(b.validatedAt)}{b.validationNote ? <p className="mt-0.5 text-slate-500">{b.validationNote}</p> : null}</>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {b.status === "PENDING_VALIDATION" && d.canValidate ? (
                    <Button size="sm" variant="outline" onClick={() => onValidate(b)} data-testid="validate-btn" title={b.validationBlockers.join(" ") || undefined}>
                      Validate
                    </Button>
                  ) : b.status === "PENDING_VALIDATION" ? (
                    <span className="text-xs text-slate-400">Needs a validator</span>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {d.hiddenOutOfScope > 0 && <p className="mt-2 text-xs text-slate-500">{d.hiddenOutOfScope} benefit {d.hiddenOutOfScope === 1 ? "line" : "lines"} at sites outside your scope {d.hiddenOutOfScope === 1 ? "is" : "are"} counted in the totals but not listed.</p>}
    </>
  );
}

const signOff = (benefitId: string, body: { accept: boolean; realizedValue: number | null; note: string }) =>
  esgApi(`/benefits/${encodeURIComponent(benefitId)}/validate`, { method: "POST", json: body });

function ValidateDialog({ benefit, onClose, onDone }: { benefit: Benefit | null; onClose: () => void; onDone: () => void }) {
  const [decision, setDecision] = useState<"accept" | "reject">("accept");
  const [value, setValue] = useState<string>("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ message: string; status?: number } | null>(null);
  const [lastId, setLastId] = useState<string | null>(null);
  if (benefit && benefit.benefitId !== lastId) {
    setLastId(benefit.benefitId);
    setDecision("accept");
    setValue(String(benefit.recordedRealised ?? benefit.claimed ?? ""));
    setNote("");
    setErr(null);
  }
  const submit = async () => {
    if (!benefit) return;
    setBusy(true);
    setErr(null);
    try {
      const v = value.trim() === "" ? null : Number(value);
      if (decision === "accept" && (v === null || Number.isNaN(v) || v < 0)) throw new Error("Enter the realised value you are signing off.");
      if (decision === "reject" && !note.trim()) throw new Error("Say why the benefit was not accepted.");
      await signOff(benefit.benefitId, { accept: decision === "accept", realizedValue: decision === "accept" ? v : null, note: note.trim() });
      onDone();
    } catch (e: any) {
      setErr({ message: e?.message ?? String(e), status: e?.status });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={!!benefit} onOpenChange={(o) => { if (!o) { setLastId(null); onClose(); } }}>
      <DialogContent data-testid="validate-dialog">
        <DialogHeader>
          <DialogTitle>Validate benefit</DialogTitle>
          <DialogDescription>
            {benefit?.projectNo} · {benefit?.projectTitle} — claimed {fmtValue(benefit?.claimed, benefit?.unit)}. You cannot sign off a saving you recorded yourself, and a decision is final.
          </DialogDescription>
        </DialogHeader>
        {benefit && benefit.validationBlockers.length > 0 && (
          <Alert variant="warning" size="lg"><AlertTriangle /><AlertDescription>{benefit.validationBlockers.join(" ")}</AlertDescription></Alert>
        )}
        <div className="space-y-4">
          <RadioGroup value={decision} onValueChange={(v) => setDecision(v as "accept" | "reject")} className="flex gap-6">
            <div className="flex items-center gap-2"><RadioGroupItem value="accept" id="dec-accept" /><Label htmlFor="dec-accept">Accept</Label></div>
            <div className="flex items-center gap-2"><RadioGroupItem value="reject" id="dec-reject" /><Label htmlFor="dec-reject">Reject</Label></div>
          </RadioGroup>
          {decision === "accept" && (
            <div className="space-y-1.5">
              <Label htmlFor="realised">Realised value ({benefit?.unit})</Label>
              <Input id="realised" type="number" min={0} step="any" value={value} onChange={(e) => setValue(e.target.value)} data-testid="validate-value" />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="vnote">{decision === "reject" ? "Reason for rejection (required)" : "Validation note"}</Label>
            <Textarea id="vnote" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={decision === "reject" ? "e.g. meter data does not show the claimed reduction" : "e.g. checked against sub-meter readings"} data-testid="validate-note" />
          </div>
          {err && (
            <Alert variant="destructive" size="lg" data-testid="validate-error">
              <ShieldAlert />
              <div>
                <AlertTitle>{err.status === 403 ? "You cannot validate this benefit" : "Could not validate"}</AlertTitle>
                <AlertDescription className="mt-1">{err.message}</AlertDescription>
              </div>
            </Alert>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => { setLastId(null); onClose(); }} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy} data-testid="validate-submit" variant={decision === "reject" ? "destructive" : "default"}>
            {busy && <Spinner />} {decision === "accept" ? "Validate benefit" : "Reject claim"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
