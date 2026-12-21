"use client";

// F4 — lineage of one reported figure: result → formula → calculation run
// (hashes) → factor versions → every source record (with maker, checker and
// evidence). Works for internal users (ESG.READ) and assessors (ESG.ASSURE,
// locked periods only — the server returns 403 otherwise). For a Scope 3
// figure of a line-item run (WS3): the library factor versions selected and
// the line items, or for the total, what each category came to. For a safety
// figure from SafeOps360 (WS6): the incidents behind it, each a deep link.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, Download, Eye, Lock, Sigma } from "lucide-react";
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
import { fmtDate, fmtDateTime, fmtMonth, fmtValue, groupIn, shortHash } from "@/lib/esg/format";

type Rec = {
  id: string; siteCode: string | null; siteName: string | null; periodMonth: string; metricCode: string; metricName: string; value: number; unit: string;
  normalisedValue: number; normalisedUnit: string; conversionNote: string | null; sourceType: string; makerName: string | null; checkerName: string | null;
  status: string; version: number; evidenceIds: string[]; aiAssisted: boolean;
};
type Lineage = {
  result: { id: string; code: string; label: string; fy: string; value: number | null; unit: string; computable: boolean; note: string | null; formula: string | null; siteName: string; month: string | null };
  run: { id: string; createdAt: string; inputsHash: string; outputsHash: string; kind: string };
  sources: Record<string, number>; records: Rec[]; recordCount: number; hiddenRecords?: number;
  factors: { id: string; factorCode: string; value: number; unit: string; scope: string; citation: string | null; set: { id: string; code: string; version: number; name: string; effectiveFrom: string; effectiveTo: string | null } }[];
  libraryFactors?: { id: string; code: string; version: number; name: string; source: string; level: string; kind: string; co2ePerUnit: number | null; gases: Record<string, number>; facilityTco2e: number | null; sharePct: number | null; activityUnit: string; validFrom: string; validTo: string | null; citation: string; status: string }[];
  scope3Category?: { n: number; name: string };
  scope3LineCount?: number; scope3LinesHidden?: number;
  scope3Lines?: { id: string; lineKey: string; description: string | null; supplierName: string | null; materialGroup: string | null; activityLabel: string | null; quantity: number | null; unit: string | null; factorLabel: string | null; method: string; tco2e: number | null; dqi: number | null; note: string | null }[];
  scope3Categories?: { n: number; name: string; lines: number; tco2e: number; missing: number }[];
  incidents?: { ref: string; title: string | null; date: string | null; category: string | null; group: string | null; version: number | null; url: string;
    site: string | null; month: string; recordIds: string[]; metrics: string[] }[];
};

const METHOD_LABEL: Record<string, string> = { SUPPLIER_SPECIFIC: "Supplier-specific", HYBRID: "Hybrid", AVERAGE_DATA: "Average-data", SPEND: "Spend-based" };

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
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="min-w-0 lg:col-span-1">
              <CardHeader className="pb-2"><CardDescription className="text-xs font-medium" title={d.result.code}>Result · {d.result.label}</CardDescription>
                <CardTitle className="text-3xl tabular-nums" data-testid="lineage-value">{fmtValue(d.result.value, d.result.unit, d.result.computable)}</CardTitle></CardHeader>
              <CardContent className="space-y-2 pt-0 text-sm">
                {d.result.note && <p className="text-slate-600" data-testid="lineage-note">{d.result.note}</p>}
                <div className="flex flex-wrap gap-1.5" data-testid="lineage-sources">
                  {Object.entries(d.sources).map(([s, n]) => <span key={s} className="flex items-center gap-1"><SourceBadge source={s} /><span className="text-xs text-slate-500">{n}</span></span>)}
                </div>
              </CardContent>
            </Card>
            <Card className="min-w-0 lg:col-span-2">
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
              {d.factors.length === 0 ? <p className="text-sm text-slate-500">{d.libraryFactors?.length ? "No factor from a Scope 1 and 2 factor set; the library factors are listed below." : "No emission factor is involved in this figure."}</p> : (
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

          {!!d.libraryFactors?.length && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Library factors selected</CardTitle><CardDescription>The factor versions the engine chose for the line items, by precedence: supplier-specific, site, national, default. Pinned in this run.</CardDescription></CardHeader>
              <CardContent className="overflow-x-auto">
                <Table data-testid="lineage-library-factors">
                  <TableHeader><TableRow><TableHead>Factor</TableHead><TableHead className="text-right">Value</TableHead><TableHead>Valid</TableHead><TableHead>Citation</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.libraryFactors.map((f) => (
                      <TableRow key={f.id} data-testid="lineage-library-row">
                        <TableCell className="text-sm"><Link href={`/factors/library/${f.id}`} className="font-mono text-xs text-primary-700 hover:underline">{f.code} v{f.version}</Link><div className="text-xs text-slate-500">{f.name}</div></TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums text-sm">{f.kind === "ALLOCATION" ? `${groupIn(f.sharePct ?? 0, 2)}% of ${groupIn(f.facilityTco2e ?? 0, 1)} t` : f.co2ePerUnit !== null ? `${f.co2ePerUnit} kg/${f.activityUnit}` : `by gas, per ${f.activityUnit}`}</TableCell>
                        <TableCell className="whitespace-nowrap text-xs">{fmtDate(f.validFrom)} → {f.validTo ? fmtDate(f.validTo) : "open"}</TableCell>
                        <TableCell className="max-w-xs text-xs text-slate-600">{f.citation}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {d.scope3Lines && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Scope 3 line items · Cat {d.scope3Category?.n} {d.scope3Category?.name}</CardTitle>
                <CardDescription data-testid="lineage-s3-count">{groupIn(d.scope3LineCount ?? 0)} line items in this run{(d.scope3LineCount ?? 0) > d.scope3Lines.length && d.scope3Lines.length ? ` (largest ${groupIn(d.scope3Lines.length)} shown)` : ""}.</CardDescription></CardHeader>
              <CardContent className="overflow-x-auto">
                {!!d.scope3LinesHidden && <p className="text-sm text-slate-600" data-testid="lineage-s3-hidden">Supplier names and purchases are shown to procurement and to people who cover the whole company.</p>}
                {d.scope3Lines.length > 0 && <Table data-testid="lineage-s3-lines">
                  <TableHeader><TableRow><TableHead>Line</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead>Factor</TableHead><TableHead>Method</TableHead><TableHead className="text-right">tCO2e</TableHead><TableHead className="text-right">DQI</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.scope3Lines.slice(0, 100).map((x) => (
                      <TableRow key={x.id}>
                        <TableCell className="text-sm">{x.supplierName ?? x.description ?? x.lineKey}<div className="text-xs text-slate-500">{[x.materialGroup, x.activityLabel].filter(Boolean).join(" · ")}</div></TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums text-sm">{x.quantity !== null ? `${groupIn(x.quantity, 2)} ${x.unit ?? ""}` : "—"}</TableCell>
                        <TableCell className="max-w-xs text-xs text-slate-700">{x.factorLabel ?? x.note ?? "—"}</TableCell>
                        <TableCell className="text-xs">{METHOD_LABEL[x.method] ?? x.method}</TableCell>
                        <TableCell className="text-right tabular-nums text-sm">{x.tco2e !== null ? groupIn(x.tco2e, 3) : "—"}</TableCell>
                        <TableCell className="text-right tabular-nums text-xs">{x.dqi !== null ? groupIn(x.dqi, 1) : "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>}
                {d.scope3Lines.length > 100 && <p className="mt-2 text-xs text-slate-500">The 100 largest lines are shown here; the Scope 3 category page lists them all.</p>}
              </CardContent>
            </Card>
          )}

          {d.scope3Categories && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Scope 3 by category</CardTitle><CardDescription>{groupIn(d.scope3LineCount ?? 0)} line items in this run.</CardDescription></CardHeader>
              <CardContent className="overflow-x-auto">
                <Table data-testid="lineage-s3-categories">
                  <TableHeader><TableRow><TableHead>Category</TableHead><TableHead className="text-right">Lines</TableHead><TableHead className="text-right">tCO2e</TableHead><TableHead className="text-right">Lines without a factor</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.scope3Categories.map((c) => (
                      <TableRow key={c.n}><TableCell className="text-sm">Cat {c.n} {c.name}</TableCell><TableCell className="text-right tabular-nums text-sm">{groupIn(c.lines)}</TableCell>
                        <TableCell className="text-right tabular-nums text-sm">{groupIn(c.tco2e, 3)}</TableCell><TableCell className="text-right tabular-nums text-sm">{c.missing ? groupIn(c.missing) : "—"}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {!!d.incidents?.length && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Incidents in SafeOps360</CardTitle>
                <CardDescription>The incidents behind the safety counts in this figure, as SafeOps360 reported them. Each opens the incident, read from SafeOps360 now.</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table data-testid="lineage-incidents">
                  <TableHeader><TableRow><TableHead>Incident</TableHead><TableHead>Site · month</TableHead><TableHead>Category</TableHead><TableHead>Title</TableHead><TableHead>Counted in</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.incidents.slice(0, 200).map((i) => (
                      <TableRow key={i.ref} data-testid="lineage-incident" data-ref={i.ref}>
                        <TableCell><Link href={i.url.startsWith("/") ? i.url : `/safeops360/incidents/${encodeURIComponent(i.ref)}`} className="font-mono text-xs text-primary-700 hover:underline">{i.ref}</Link><div className="text-xs text-slate-500">{fmtDate(i.date)} · v{i.version}</div></TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{i.site} · {fmtMonth(i.month)}</TableCell>
                        <TableCell className="text-sm">{i.category}{i.group ? ` · ${i.group === "EMP" ? "employee" : "worker"}` : ""}</TableCell>
                        <TableCell className="text-sm">{i.title}</TableCell>
                        <TableCell className="text-xs text-slate-600">{i.metrics.join(", ")}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {d.incidents.length > 200 && <p className="mt-2 text-xs text-slate-500">First 200 of {groupIn(d.incidents.length)} incidents shown.</p>}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="flex flex-col gap-2 space-y-0 pb-2 sm:flex-row sm:items-center sm:justify-between">
              <div><CardTitle className="text-base">Source records</CardTitle><CardDescription className="mt-1" data-testid="lineage-record-count">{groupIn(d.recordCount)} approved ledger rows{d.records.length < d.recordCount ? ` (first ${groupIn(d.records.length)} shown)` : ""}{d.hiddenRecords ? `. ${groupIn(d.hiddenRecords)} more belong to sites you do not cover.` : ""}</CardDescription></div>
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
                            {r.evidenceIds.length === 0 ? <span className="text-xs text-slate-400">—</span> : r.evidenceIds.map((e, i) => me.isAssessor ? (
                              // assessors open the file in the browser (logged); downloading is off unless the company allows it
                              <a key={e} href={`/api/esg/evidence/${e}/view`} target="_blank" rel="noopener noreferrer" data-testid="lineage-evidence"
                                className="inline-flex items-center gap-1 pr-2 text-xs text-primary-700 underline-offset-2 hover:underline">
                                <Eye className="h-3 w-3" /> File {i + 1}
                              </a>
                            ) : (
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
