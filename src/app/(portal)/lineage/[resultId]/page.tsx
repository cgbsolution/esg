"use client";

// F4 — lineage of one reported figure: result → formula → calculation run
// (hashes) → factor versions → every source record (with maker, checker and
// evidence). Works for internal users (ESG.READ) and assessors (ESG.ASSURE,
// locked periods only — the server returns 403 otherwise).

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, Download, Lock, Sigma } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { ErrorState, LoadingState, SourceBadge } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { esgDownload, useEsg } from "@/lib/esg/api";
import { fmtDate, fmtDateTime, fmtMonth, fmtValue, shortHash } from "@/lib/esg/format";

type Rec = {
  id: string; siteCode: string | null; siteName: string | null; periodMonth: string; metricCode: string; metricName: string; value: number; unit: string;
  normalisedValue: number; normalisedUnit: string; conversionNote: string | null; sourceType: string; makerName: string | null; checkerName: string | null;
  status: string; version: number; evidenceIds: string[]; aiAssisted: boolean;
};
type Lineage = {
  result: { id: string; code: string; label: string; fy: string; value: number | null; unit: string; computable: boolean; note: string | null; formula: string | null; siteName: string; month: string | null };
  run: { id: string; createdAt: string; inputsHash: string; outputsHash: string; kind: string };
  sources: Record<string, number>; records: Rec[]; recordCount: number;
  factors: { id: string; factorCode: string; value: number; unit: string; scope: string; citation: string | null; set: { id: string; code: string; version: number; name: string; effectiveFrom: string; effectiveTo: string | null } }[];
};

export default function LineagePage() {
  return (
    <RequirePerm perm={["ESG.READ", "ESG.ASSURE"]}>
      <LineageView />
    </RequirePerm>
  );
}

function LineageView() {
  const { resultId } = useParams<{ resultId: string }>();
  const { me } = useEsgMe();
  const st = useEsg<Lineage>(`/calc/results/${resultId}/lineage`);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState("50");
  const act = useAction();
  const d = st.data;
  const per = Number(size);
  const pages = d ? Math.max(1, Math.ceil(d.records.length / per)) : 1;
  const rows = useMemo(() => (d ? d.records.slice(page * per, page * per + per) : []), [d, page, per]);
  const back = me.isAssessor ? "/assessor" : "/calculations";

  return (
    <div className="space-y-5">
      <PageHeader title={d ? `Lineage — ${d.result.label}` : "Lineage"} description={d ? `${d.result.siteName} · ${d.result.fy}${d.result.month ? ` · ${fmtMonth(d.result.month)}` : ""}` : undefined}
        breadcrumbs={[{ label: me.isAssessor ? "Assessor workspace" : "Calculations", href: back }, { label: "Lineage" }]} />
      {st.loading && !d ? <LoadingState rows={6} /> : st.error ? (
        st.error.status === 403 ? (
          <Alert variant="muted" size="lg" data-testid="lineage-locked-only">
            <Lock />
            <div>
              <AlertTitle>Available once the period is locked</AlertTitle>
              <AlertDescription className="mt-1">{st.error.message}. Assessors see figures from locked periods only.</AlertDescription>
              <Button asChild size="sm" variant="outline" className="mt-3"><Link href={back}><ArrowLeft className="h-3.5 w-3.5" /> Back</Link></Button>
            </div>
          </Alert>
        ) : <ErrorState error={st.error} onRetry={st.reload} />
      ) : d && (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-1">
              <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Result · {d.result.code}</CardDescription>
                <CardTitle className="text-3xl tabular-nums" data-testid="lineage-value">{fmtValue(d.result.value, d.result.unit, d.result.computable)}</CardTitle></CardHeader>
              <CardContent className="space-y-2 pt-0 text-sm">
                {d.result.note && <p className="text-slate-600" data-testid="lineage-note">{d.result.note}</p>}
                <div className="flex flex-wrap gap-1.5" data-testid="lineage-sources">
                  {Object.entries(d.sources).map(([s, n]) => <span key={s} className="flex items-center gap-1"><SourceBadge source={s} /><span className="text-xs text-slate-500">{n}</span></span>)}
                </div>
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Sigma className="h-4 w-4" /> Formula</CardTitle></CardHeader>
              <CardContent className="space-y-3 pt-0">
                <p className="rounded-md bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800" data-testid="lineage-formula">{d.result.formula ?? "—"}</p>
                <div className="grid gap-2 text-xs sm:grid-cols-3" data-testid="lineage-run">
                  <div><span className="block text-slate-500">Calculation run</span><span className="font-medium">{d.run.kind} · {fmtDateTime(d.run.createdAt)}</span></div>
                  <div><span className="block text-slate-500">Inputs hash</span><span className="font-mono" title={d.run.inputsHash}>{shortHash(d.run.inputsHash)}</span></div>
                  <div><span className="block text-slate-500">Outputs hash</span><span className="font-mono" title={d.run.outputsHash}>{shortHash(d.run.outputsHash)}</span></div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Emission factors used</CardTitle><CardDescription>Exact factor versions applied to the records below.</CardDescription></CardHeader>
            <CardContent className="overflow-x-auto">
              {d.factors.length === 0 ? <p className="text-sm text-slate-500">No emission factor is involved in this figure.</p> : (
                <Table data-testid="lineage-factors">
                  <TableHeader><TableRow><TableHead>Factor</TableHead><TableHead className="text-right">Value</TableHead><TableHead>Set · version</TableHead><TableHead>Effective</TableHead><TableHead>Citation</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.factors.map((f) => (
                      <TableRow key={f.id} data-testid="lineage-factor-row">
                        <TableCell className="font-mono text-xs">{f.factorCode}<div className="font-sans text-slate-500">{f.scope}</div></TableCell>
                        <TableCell className="text-right tabular-nums">{f.value} {f.unit}</TableCell>
                        <TableCell><Link href={`/factors?set=${f.set.id}`} className="text-primary-700 hover:underline" data-testid="lineage-factor-set">{f.set.code} v{f.set.version}</Link><div className="text-xs text-slate-500">{f.set.name}</div></TableCell>
                        <TableCell className="whitespace-nowrap text-xs">{fmtDate(f.set.effectiveFrom)} → {f.set.effectiveTo ? fmtDate(f.set.effectiveTo) : "open"}</TableCell>
                        <TableCell className="max-w-xs text-xs text-slate-600">{f.citation ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-col gap-2 space-y-0 pb-2 sm:flex-row sm:items-center sm:justify-between">
              <div><CardTitle className="text-base">Source records</CardTitle><CardDescription className="mt-1" data-testid="lineage-record-count">{d.recordCount.toLocaleString("en-IN")} approved ledger rows{d.records.length < d.recordCount ? ` (first ${d.records.length.toLocaleString("en-IN")} shown)` : ""}</CardDescription></div>
              <div className="flex items-center gap-2 text-sm">
                <Select aria-label="Rows per page" value={size} onValueChange={(v) => { setSize(v); setPage(0); }} className="w-28">
                  {["25", "50", "100", "250"].map((s) => <SelectItem key={s} value={s}>{s} / page</SelectItem>)}
                </Select>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <ActionError error={act.error} />
              {d.records.length === 0 ? <p className="text-sm text-slate-500">No records feed this figure.</p> : (
                <div className="overflow-x-auto">
                  <Table data-testid="lineage-records">
                    <TableHeader><TableRow><TableHead>Site</TableHead><TableHead>Month</TableHead><TableHead>Metric</TableHead><TableHead className="text-right">Value</TableHead><TableHead>Source</TableHead><TableHead>Maker → checker</TableHead><TableHead>Evidence</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {rows.map((r) => (
                        <TableRow key={r.id} data-testid="lineage-record-row">
                          <TableCell className="text-sm">{r.siteCode}</TableCell>
                          <TableCell className="whitespace-nowrap text-sm">{fmtMonth(r.periodMonth)}</TableCell>
                          <TableCell className="text-sm">{me.isAssessor ? r.metricName : <Link href={`/records/${r.id}`} className="text-primary-700 hover:underline" data-testid="lineage-record-link">{r.metricName}</Link>}
                            {r.version > 1 && <Badge className="ml-1 border-violet-200 bg-violet-50 text-violet-800">v{r.version}</Badge>}</TableCell>
                          <TableCell className="text-right tabular-nums text-sm">{fmtValue(r.value, r.unit)}{r.conversionNote && <div className="text-[11px] text-slate-500" data-testid="lineage-conversion">{r.conversionNote}</div>}</TableCell>
                          <TableCell><SourceBadge source={r.sourceType} /></TableCell>
                          <TableCell className="text-xs text-slate-600">{r.makerName ?? "—"} → {r.checkerName ?? "—"}</TableCell>
                          <TableCell>
                            {r.evidenceIds.length === 0 ? <span className="text-xs text-slate-400">—</span> : r.evidenceIds.map((e, i) => (
                              <Button key={e} variant="link" size="sm" className="h-auto p-0 pr-2 text-xs" data-testid="lineage-evidence"
                                onClick={() => act.run("dl", () => esgDownload(`/evidence/${e}/download`, `evidence-${r.siteCode}-${r.periodMonth.slice(0, 7)}-${i + 1}`))}>
                                <Download className="h-3 w-3" /> File {i + 1}
                              </Button>
                            ))}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              {pages > 1 && (
                <div className="flex items-center justify-between text-sm text-slate-600">
                  <span>Page {page + 1} of {pages}</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                    <Button size="sm" variant="outline" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} data-testid="lineage-next">Next</Button>
                  </div>
                </div>
              )}
              <p className="text-xs text-slate-500">Evidence downloads are logged with your name and IP address.</p>
            </CardContent>
          </Card>
          <Button asChild variant="ghost" size="sm"><Link href={back}><ArrowLeft className="h-4 w-4" /> Back</Link></Button>
        </>
      )}
    </div>
  );
}
