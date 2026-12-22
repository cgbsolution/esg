"use client";

// WP10 — HR and headcount. Each site's monthly HR return (headcount by category and gender, the differently abled, age
// bands, joiners, leavers, hours worked, wages and training hours) arrives as a file from the template or through the HR
// API. A wrong line stops the whole import. Each figure then waits for approval by someone other than the importer, whole
// site-months at a time; a blocking finding is approved over only by the Sustainability Lead, with a reason. The year's
// BRSR workforce figures (Section A employees and workers, the differently abled, turnover; Principle 5 gross wages) are
// worked out from the returns: headcount from the latest month, leavers and wages over the year.

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, RefreshCw, Undo2, Upload } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { RequirePerm } from "@/components/esg/esg-provider";
import { ActionError, useAction } from "@/components/esg/core";
import { MIN_JUSTIFICATION } from "@/components/esg/review";
import { DataState, EmptyState, Spinner } from "@/components/esg/ui";
import { esgApi, esgDownload, esgUpload, useEsg } from "@/lib/esg/api";
import { fmtDateTime, fmtMonth, fmtNum } from "@/lib/esg/format";
import { fyToParam } from "@/lib/esg/period";

type Finding = { id?: string; rule: string; severity: string; plantId: string | null; month: string; message: string };
type Row = {
  plantId: string; site: string; month: string; status: "SUBMITTED" | "APPROVED" | "RETURNED"; counts: Record<string, number>; imports: string[];
  makers: string[]; makerNames: string[]; returnedComment: string | null; headcount: number | null; differentlyAbled: number | null; joined: number | null;
  left: number | null; hoursWorked: number | null; wages: number | null; trainingHours: number | null; findings: Finding[]; canDecide: boolean;
};
type Figure = { code: string; label: string; value: number | null; approvedValue: number | null; entries: number | null };
type Import = { id: string; kind: string; file: string | null; lines: number; filed: number; unchanged: number; by: string; byName: string; at: string | null };
type Year = {
  fy: string; months: string[]; rows: Row[]; families: { key: string; label: string; table: string | null }[]; annualEntered: string[];
  figures: Figure[]; findings: Finding[]; imports: Import[]; columns: { column: string; name: string; unit: string; required: boolean }[];
  canImport: boolean; canCheck: boolean; canOverride: boolean; lastEnded: string; openMonths: string[]; reasonCodes: { code: string; label: string }[];
};
type ImportResult = { importId: string; lines: number; filed: number; unchanged: number; siteMonths: { line: number; site: string; month: string; filed: number; unchanged: number }[]; findings: Finding[]; replayed?: boolean };

const STATUS: Record<string, string> = { SUBMITTED: "Waiting for approval", APPROVED: "Approved", RETURNED: "Returned" };
const TONE: Record<string, string> = {
  SUBMITTED: "border-blue-200 bg-blue-50 text-blue-800", APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-800", RETURNED: "border-amber-200 bg-amber-50 text-amber-900",
};
const RULE: Record<string, string> = {
  "DQ.HR_SPLIT": "Split does not add up", "DQ.HR_ROLL": "Headcount does not roll forward", "DQ.HR_HOURS": "Hours do not fit the headcount",
  "DQ.HR_SAFETY_HOURS": "Hours differ from the safety ledger", "DQ.HR_SITE_MISSING": "Site missing", "DQ.HR_TWO_SOURCES": "Two sources for the year",
};
const FORM_OF: Record<string, string> = { S_A18A: "A18A", S_A18B: "A18B", S_A20: "A20", WAGES_: "P5E3B" };
const fyOf = (ym: string) => { const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)); const s = m >= 4 ? y : y - 1; return `FY ${s}-${String((s + 1) % 100).padStart(2, "0")}`; };
const key = (r: { site: string; month: string }) => `${r.site}|${r.month}`;

export default function HrPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <Suspense>
        <Hr />
      </Suspense>
    </RequirePerm>
  );
}

function Hr() {
  const sp = useSearchParams();
  const router = useRouter();
  const month = sp.get("month");
  const raw = sp.get("fy");
  const fy = raw ? (raw.startsWith("FY") ? raw : `FY ${raw}`) : month ? fyOf(month) : null;
  const st = useEsg<Year>(`/hr${fy ? `?fy=${encodeURIComponent(fy)}` : ""}`);
  const setFy = (v: string) => router.replace(`/hr?fy=${fyToParam(v)}`);
  return (
    <div className="space-y-5">
      <PageHeader
        title="HR and headcount"
        description="Each site's monthly HR return: headcount by category and gender, the differently abled, age bands, joiners and leavers, hours worked, wages and training hours. The year's BRSR workforce figures are worked out from the returns."
        breadcrumbs={[{ label: "HR and headcount" }]}
      />
      <DataState state={st} rows={8}>
        {(d) => {
          const start = Number(fyOf(d.lastEnded).slice(3, 7));
          const fys = [0, 1, 2, 3].map((k) => `FY ${start - k}-${String((start - k + 1) % 100).padStart(2, "0")}`);
          return (
            <div className="space-y-5" data-testid="hr-year" data-fy={d.fy}>
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1.5" data-testid="hr-fy">
                  <Label htmlFor="hr-fy">Year</Label>
                  <Select id="hr-fy" value={d.fy} onValueChange={setFy}>{fys.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}</Select>
                </div>
                <Sources d={d} />
              </div>
              <Figures d={d} />
              <Returns d={d} reload={st.reload} focus={month} />
              {d.canImport && <ImportCard d={d} reload={st.reload} />}
              <Imports d={d} />
            </div>
          );
        }}
      </DataState>
    </div>
  );
}

function Sources({ d }: { d: Year }) {
  if (d.families.length) {
    return (
      <p className="max-w-3xl text-sm text-slate-600" data-testid="hr-families">
        {d.fy} takes {d.families.map((f) => f.label.charAt(0).toLowerCase() + f.label.slice(1)).join("; ")} from the monthly returns. Those BRSR tables are read-only on the social forms for the year.
      </p>
    );
  }
  if (d.annualEntered.length) {
    return <p className="max-w-3xl text-sm text-slate-600" data-testid="hr-annual">{d.fy}&apos;s workforce figures were entered on the social forms for the year ({d.annualEntered.join(", ")}): an import may not carry them too.</p>;
  }
  return <p className="max-w-3xl text-sm text-slate-600">No HR return for {d.fy} yet. Until one arrives, the workforce figures are entered on the social forms for the year.</p>;
}

// ── the BRSR figures ────────────────────────────────────────────────────────
function Figures({ d }: { d: Year }) {
  if (!d.families.length) return null;
  const form = (code: string) => Object.entries(FORM_OF).find(([p]) => code.startsWith(p))?.[1];
  return (
    <Card data-testid="hr-figures">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">BRSR figures from the returns</CardTitle>
        <CardDescription>As the forms work them out: headcount and the differently abled at the latest month of the year, site by site; leavers and wages over the year; turnover over the average of the year&apos;s start and end. &ldquo;Approved&rdquo; counts only what has been approved.</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead>Figure</TableHead><TableHead className="text-right">With what waits</TableHead><TableHead className="text-right">Approved</TableHead><TableHead>Form</TableHead></TableRow></TableHeader>
          <TableBody>
            {d.figures.map((f) => {
              const k = form(f.code), unit = f.code.endsWith("_INR") ? "INR" : f.label.endsWith("(%)") ? "%" : null;
              return (
                <TableRow key={f.code} data-testid="hr-figure" data-code={f.code} data-value={f.value ?? ""} data-approved={f.approvedValue ?? ""}>
                  <TableCell className="text-sm">{f.label}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtNum(f.value, unit)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtNum(f.approvedValue, unit)}</TableCell>
                  <TableCell className="text-sm">{k && <Link href={`/social/${k}?fy=${fyToParam(d.fy)}`} className="text-primary-700 hover:underline">{k}</Link>}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// ── the returns: approve or return ──────────────────────────────────────────
function Returns({ d, reload, focus }: { d: Year; reload: () => void; focus: string | null }) {
  const act = useAction();
  const { toast } = useToast();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<"approve" | "return" | null>(null);
  const [comment, setComment] = useState("");
  const [needReason, setNeedReason] = useState(false);
  const [reasonCode, setReasonCode] = useState("");
  const [justification, setJustification] = useState("");
  const [site, setSite] = useState("");
  const rows = useMemo(() => d.rows.filter((r) => (!site || r.site === site) && (!focus || r.month === focus || !!site)), [d.rows, site, focus]);
  const decidable = rows.filter((r) => r.canDecide);
  const chosen = d.rows.filter((r) => sel.has(key(r)));
  const blockers = chosen.flatMap((r) => r.findings).filter((f) => f.severity === "BLOCKER");
  useEffect(() => setSel(new Set()), [d.fy, d.rows]);
  useEffect(() => {
    const det = act.error?.detail as { code?: string } | undefined;
    if (act.error?.status === 422 && det?.code === "JUSTIFICATION_REQUIRED") setNeedReason(true);
  }, [act.error]);
  function close() { setDialog(null); setComment(""); setNeedReason(false); setReasonCode(""); setJustification(""); }
  async function decide(action: "approve" | "return") {
    const body = { siteMonths: chosen.map((r) => ({ site: r.site, month: r.month })), comment: comment || null, ...(action === "approve" && needReason ? { reasonCode, justification } : {}) };
    const r = await act.run(action, () => esgApi<{ approved?: number; returned?: number; siteMonths: number; overridden?: number }>(`/hr/${action}`, { method: "POST", json: body }));
    if (r) {
      toast({ title: action === "approve" ? `${r.siteMonths} site-month${r.siteMonths === 1 ? "" : "s"} approved` : `${r.siteMonths} site-month${r.siteMonths === 1 ? "" : "s"} returned to the importer`,
        description: r.overridden ? `${r.overridden} blocking finding${r.overridden === 1 ? "" : "s"} justified.` : undefined, variant: "success" });
      close();
      reload();
    }
  }
  async function recheck() {
    const r = await act.run("checks", () => esgApi<{ found?: number }>("/hr/checks", { method: "POST", json: { fy: d.fy } }));
    if (r) { toast({ title: "Checks run again", variant: "success" }); reload(); }
  }
  const sites = [...new Set(d.rows.map((r) => r.site))].sort();
  return (
    <Card data-testid="hr-returns">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Monthly returns</CardTitle>
        <CardDescription>One line per site and month. Someone other than the person who imported a return approves it, or returns it with a comment. A blocking finding (a split that does not add up) is approved over only by the Sustainability Lead, with a reason.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5" data-testid="hr-site"><Label htmlFor="hr-site">Site</Label>
            <Select id="hr-site" value={site} onValueChange={setSite}><SelectItem value="">All sites</SelectItem>{sites.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</Select></div>
          {focus && !site && <p className="text-sm text-slate-600">Showing {fmtMonth(focus)}. <Link href={`/hr?fy=${fyToParam(d.fy)}`} className="text-primary-700 hover:underline">Show the whole year</Link></p>}
          <div className="ml-auto flex flex-wrap gap-2">
            {d.canCheck && <Button variant="ghost" size="sm" onClick={recheck} disabled={!!act.busy} data-testid="hr-recheck">{act.busy === "checks" ? <Spinner /> : <RefreshCw className="h-4 w-4" />} Run the checks again</Button>}
            {d.canCheck && <>
              <Button variant="outline" size="sm" disabled={!chosen.length} onClick={() => setDialog("return")} data-testid="hr-return"><Undo2 className="h-4 w-4" /> Return</Button>
              <Button size="sm" disabled={!chosen.length} onClick={() => setDialog("approve")} data-testid="hr-approve"><CheckCircle2 className="h-4 w-4" /> Approve{chosen.length ? ` (${chosen.length})` : ""}</Button>
            </>}
          </div>
        </div>
        {!rows.length ? <EmptyState title="No return for this year yet" description="Download the template, fill in a line for each site and month, and import it; or send the same lines through the HR API." /> : (
          <div className="overflow-x-auto">
            <Table data-testid="hr-table">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8">
                    {d.canCheck && decidable.length > 0 && <Checkbox aria-label="Choose every return waiting for approval" checked={decidable.every((r) => sel.has(key(r)))}
                      onCheckedChange={(v) => setSel(v === true ? new Set(decidable.map(key)) : new Set())} data-testid="hr-select-all" />}
                  </TableHead>
                  <TableHead>Month</TableHead><TableHead>Site</TableHead><TableHead className="text-right">Headcount</TableHead><TableHead className="text-right">Joined</TableHead>
                  <TableHead className="text-right">Left</TableHead><TableHead className="text-right">Differently abled</TableHead><TableHead className="text-right">Hours worked</TableHead>
                  <TableHead className="text-right">Wages</TableHead><TableHead>Status</TableHead><TableHead>Findings</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={key(r)} data-testid="hr-row" data-site={r.site} data-month={r.month} data-status={r.status} data-headcount={r.headcount ?? ""}
                    data-findings={r.findings.map((f) => f.rule).join(" ")}>
                    <TableCell>{r.canDecide && <Checkbox aria-label={`Choose ${r.site} ${fmtMonth(r.month)}`} checked={sel.has(key(r))}
                      onCheckedChange={(v) => { const n = new Set(sel); if (v === true) n.add(key(r)); else n.delete(key(r)); setSel(n); }} data-testid="hr-select" />}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm">{fmtMonth(r.month)}</TableCell>
                    <TableCell className="text-sm font-medium">{r.site}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtNum(r.headcount)}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtNum(r.joined)}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtNum(r.left)}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtNum(r.differentlyAbled)}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtNum(r.hoursWorked, "h")}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtNum(r.wages, "INR")}</TableCell>
                    <TableCell className="text-sm">
                      <Badge className={TONE[r.status]}>{STATUS[r.status]}</Badge>
                      {r.status === "SUBMITTED" && r.makerNames.length > 0 && <span className="block text-xs text-slate-500">imported by {r.makerNames.join(", ")}</span>}
                      {r.returnedComment && <span className="block text-xs text-amber-900">{r.returnedComment}</span>}
                    </TableCell>
                    <TableCell className="max-w-md text-xs">
                      {r.findings.map((f, i) => (
                        <span key={f.id ?? i} className="block" data-testid="hr-finding" data-rule={f.rule} data-severity={f.severity}>
                          <Badge className={f.severity === "BLOCKER" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-900"}>{RULE[f.rule] ?? f.rule}</Badge>{" "}
                          <span className="text-slate-700">{f.message}</span>
                        </span>
                      ))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {d.findings.some((f) => f.plantId === null) && (
          <Alert variant="warning" data-testid="hr-year-findings"><AlertTriangle /><AlertTitle>For the whole year</AlertTitle>
            <AlertDescription>{d.findings.filter((f) => f.plantId === null).map((f, i) => <span key={f.id ?? i} className="block">{f.message}</span>)}</AlertDescription></Alert>
        )}
        {!dialog && <ActionError error={act.error} title="That did not work" />}
        <p className="text-xs text-slate-500">Every finding is also on <Link href="/quality" className="text-primary-700 hover:underline">Data quality</Link>, where an open blocking finding holds the month&apos;s close.</p>
      </CardContent>
      <Dialog open={dialog !== null} onOpenChange={(v) => { if (!v) close(); }}>
        <DialogContent data-testid={`hr-${dialog}-dialog`}>
          <DialogHeader>
            <DialogTitle>{dialog === "approve" ? "Approve the returns" : "Return to the importer"}</DialogTitle>
            <DialogDescription>
              {chosen.length} site-month{chosen.length === 1 ? "" : "s"}: {chosen.slice(0, 6).map((r) => `${r.site} ${fmtMonth(r.month)}`).join(", ")}{chosen.length > 6 ? "…" : ""}.
              {dialog === "return" ? " Say what to correct; the importer files the return again." : ""}
            </DialogDescription>
          </DialogHeader>
          {dialog === "approve" && blockers.length > 0 && !needReason && (
            <Alert variant="warning"><AlertTriangle /><AlertDescription>{blockers.length} blocking finding{blockers.length === 1 ? "" : "s"}: {d.canOverride ? "you will be asked for a reason." : "only the Sustainability Lead approves over it."}</AlertDescription></Alert>
          )}
          {needReason && (
            <div className="space-y-3" data-testid="hr-approve-reason">
              <Alert variant="warning"><AlertTriangle /><AlertDescription>{blockers.map((b) => b.message).join(" ")}</AlertDescription></Alert>
              <div className="space-y-1.5">
                <Label htmlFor="hr-reason-code">Reason</Label>
                <Select id="hr-reason-code" value={reasonCode} onValueChange={setReasonCode} placeholder="Choose a reason" data-testid="hr-reason-code">
                  {d.reasonCodes.map((r) => <SelectItem key={r.code} value={r.code}>{r.label}</SelectItem>)}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hr-justification">Why the figures are right</Label>
                <Textarea id="hr-justification" rows={3} value={justification} onChange={(e) => setJustification(e.target.value)} data-testid="hr-justification" />
                <p className="text-xs text-slate-500">{justification.trim().length} / {MIN_JUSTIFICATION} characters at least</p>
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="hr-comment">{dialog === "return" ? "What to correct" : "Comment (optional)"}</Label>
            <Textarea id="hr-comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} data-testid="hr-comment" />
          </div>
          {act.error && !(needReason && act.error.status === 422) && <ActionError error={act.error} title={dialog === "approve" ? "Not approved" : "Not returned"} />}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={close}>Cancel</Button>
            {dialog === "approve" ? (
              <Button onClick={() => decide("approve")} data-testid="hr-approve-confirm"
                disabled={!!act.busy || (needReason && (!reasonCode || justification.trim().length < MIN_JUSTIFICATION))}>
                {act.busy === "approve" ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Approve
              </Button>
            ) : (
              <Button onClick={() => decide("return")} disabled={!!act.busy || comment.trim().length < 5} data-testid="hr-return-confirm">
                {act.busy === "return" ? <Spinner /> : <Undo2 className="h-4 w-4" />} Return
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

// ── the import ──────────────────────────────────────────────────────────────
function ImportCard({ d, reload }: { d: Year; reload: () => void }) {
  const act = useAction();
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [res, setRes] = useState<ImportResult | null>(null);
  const [month, setMonth] = useState(d.lastEnded);
  const [showCols, setShowCols] = useState(false);
  async function upload() {
    if (!file) return;
    setRes(null);
    const r = await act.run("up", () => esgUpload<ImportResult>("/hr/import", file));
    if (r) {
      setRes(r);
      toast({ title: r.filed ? `${r.filed} figures sent for approval` : "Nothing new to file", description: `${r.lines} line${r.lines === 1 ? "" : "s"} read; ${r.unchanged} unchanged.`, variant: "success" });
      reload();
    }
  }
  const problems: string[] = (act.error?.detail as { problems?: string[] } | undefined)?.problems ?? [];
  return (
    <Card data-testid="hr-import">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Import returns</CardTitle>
        <CardDescription>A CSV or Excel file from the template: one line per site and month, after the month ends. Every line is checked first; if one is wrong nothing is filed and every line to correct is listed. An HR system can send the same lines as JSON to the HR API (<span className="font-mono text-xs">POST /api/esg/hr/returns</span>, with an <span className="font-mono text-xs">Idempotency-Key</span> header).</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5"><Label htmlFor="hr-tpl-month">Template month</Label>
            <Input id="hr-tpl-month" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="w-40" data-testid="hr-template-month" /></div>
          <Button variant="outline" size="sm" onClick={() => esgDownload(`/hr/template.csv?month=${month}`, `hr-return-${month}.csv`)} data-testid="hr-template-csv"><Download className="h-4 w-4" /> Template (CSV)</Button>
          <Button variant="outline" size="sm" onClick={() => esgDownload(`/hr/template.xlsx?month=${month}`, `hr-return-${month}.xlsx`)} data-testid="hr-template-xlsx"><Download className="h-4 w-4" /> Template (Excel)</Button>
          <Button variant="ghost" size="sm" onClick={() => setShowCols(!showCols)} aria-expanded={showCols}>{showCols ? "Hide the columns" : "Show the columns"}</Button>
        </div>
        {showCols && (
          <div className="overflow-x-auto rounded-md border border-slate-200" data-testid="hr-columns">
            <Table>
              <TableHeader><TableRow><TableHead>Column</TableHead><TableHead>What it is</TableHead><TableHead>Unit</TableHead><TableHead>Required</TableHead></TableRow></TableHeader>
              <TableBody>
                {d.columns.map((c) => <TableRow key={c.column}><TableCell className="font-mono text-xs">{c.column}</TableCell><TableCell className="text-sm">{c.name}</TableCell><TableCell className="text-sm">{c.unit}</TableCell><TableCell className="text-sm">{c.required ? "Yes" : "No"}</TableCell></TableRow>)}
              </TableBody>
            </Table>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="max-w-xs" aria-label="HR return file"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="hr-file" />
          <Button size="sm" onClick={upload} disabled={!file || !!act.busy} data-testid="hr-upload">{act.busy ? <Spinner /> : <Upload className="h-4 w-4" />} Import</Button>
        </div>
        <ActionError error={act.error} title="Nothing was filed" />
        {problems.length > 0 && <ul className="list-disc pl-5 text-sm text-rose-800" data-testid="hr-problems">{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        {res && (
          <div className="space-y-1 text-sm" data-testid="hr-import-result" data-filed={res.filed} data-findings={res.findings.length}>
            <p>{res.siteMonths.length} site-month{res.siteMonths.length === 1 ? "" : "s"}: {res.filed} figures sent for approval, {res.unchanged} unchanged.</p>
            {res.findings.length > 0 && <p className="text-amber-900">{res.findings.length} finding{res.findings.length === 1 ? "" : "s"} to look at before approval: see the returns above.</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Imports({ d }: { d: Year }) {
  if (!d.imports.length) return null;
  return (
    <Card data-testid="hr-imports">
      <CardHeader className="pb-3"><CardTitle className="text-base">Imports</CardTitle><CardDescription>The latest imports of the company, from a file or the HR API; each keeps the file it read as evidence.</CardDescription></CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead>When</TableHead><TableHead>From</TableHead><TableHead className="text-right">Lines</TableHead><TableHead className="text-right">Filed</TableHead><TableHead className="text-right">Unchanged</TableHead><TableHead>By</TableHead></TableRow></TableHeader>
          <TableBody>
            {d.imports.map((b) => (
              <TableRow key={b.id} data-testid="hr-import-row" data-kind={b.kind}>
                <TableCell className="whitespace-nowrap text-sm text-slate-600">{fmtDateTime(b.at)}</TableCell>
                <TableCell className="text-sm">{b.kind === "API" ? "HR API" : b.file ?? "File"}</TableCell>
                <TableCell className="text-right tabular-nums">{b.lines}</TableCell>
                <TableCell className="text-right tabular-nums">{b.filed}</TableCell>
                <TableCell className="text-right tabular-nums">{b.unchanged}</TableCell>
                <TableCell className="text-sm">{b.byName}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
