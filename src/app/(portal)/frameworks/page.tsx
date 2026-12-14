"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Info } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, FySelect } from "@/components/esg/ui";
import { useEsg } from "@/lib/esg/api";

type Fw = { framework: string; label: string; fy: string; total: number; full: number; partial: number; notCovered: number };
type Resp = { fy: string; runId: string | null; frameworks: Fw[] };
type Fy = { fy: string; complete: boolean };

export default function FrameworksPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <Frameworks />
    </RequirePerm>
  );
}

function pct(n: number, t: number) {
  return t ? Math.round((n * 100) / t) : 0;
}

function CoverageBar({ full, partial, notCovered, testId }: { full: number; partial: number; notCovered: number; testId?: string }) {
  const t = full + partial + notCovered;
  return (
    <div className="space-y-1" data-testid={testId}>
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-white" role="img"
        aria-label={`${full} fully covered, ${partial} partly covered, ${notCovered} not covered`}>
        <div className="bg-emerald-500" style={{ width: `${(full * 100) / (t || 1)}%` }} />
        <div className="bg-amber-400" style={{ width: `${(partial * 100) / (t || 1)}%` }} />
        <div className="bg-slate-300" style={{ width: `${(notCovered * 100) / (t || 1)}%` }} />
      </div>
    </div>
  );
}

function Frameworks() {
  const fys = useEsg<Fy[]>("/fys");
  const defaultFy = useMemo(() => {
    const l = fys.data ?? [];
    return [...l].reverse().find((f) => f.complete)?.fy ?? l[l.length - 1]?.fy ?? "";
  }, [fys.data]);
  const [fySel, setFy] = useState("");
  const fy = fySel || defaultFy;
  const data = useEsg<Resp>(fy ? `/frameworks?fy=${encodeURIComponent(fy)}` : null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Frameworks"
        description="BRSR, BRSR Core, GRI, SASB, IFRS S2 / TCFD, CDP and ESRS E1 — all mapped onto one metric store. Coverage shows how much of each framework the data already answers."
        breadcrumbs={[{ label: "Framework views" }]}
        action={(fys.data?.length ?? 0) > 0 ? <FySelect value={fy} options={(fys.data ?? []).map((f) => f.fy)} onChange={setFy} /> : undefined}
      />
      <DataState state={fys} rows={6} empty={(l) => l.length === 0}>
        {() => (
          <DataState state={data} rows={6} empty={(d) => d.frameworks.length === 0}>
            {(d) => {
              const tot = d.frameworks.reduce((a, f) => ({ full: a.full + f.full, partial: a.partial + f.partial, notCovered: a.notCovered + f.notCovered, total: a.total + f.total }),
                { full: 0, partial: 0, notCovered: 0, total: 0 });
              return (
                <div className="space-y-6">
                  <Alert variant="info" size="lg" data-testid="same-run-explainer">
                    <Info />
                    <div>
                      <AlertTitle>One calculation, every framework</AlertTitle>
                      <AlertDescription className="mt-1">
                        Every framework view reads the same calculated results — calculation run{" "}
                        <span className="font-semibold tabular-nums" data-testid="run-id">{d.runId ?? "none yet"}</span> for {d.fy}. A figure corrected once
                        (a resubmitted bill, a restatement, a new factor version) changes in every framework after the next calculation.
                      </AlertDescription>
                    </div>
                  </Alert>

                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {d.frameworks.map((f) => (
                      <Link key={f.framework} href={`/frameworks/${f.framework}`} className="group" data-testid={`fw-card-${f.framework}`}>
                        <Card className="h-full transition-colors group-hover:border-primary-300">
                          <CardHeader className="pb-3">
                            <CardTitle className="flex items-center justify-between gap-2 text-sm">
                              {f.label}
                              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary-700" />
                            </CardTitle>
                            <CardDescription>{f.total} disclosures · {pct(f.full + f.partial, f.total)}% answered from data</CardDescription>
                          </CardHeader>
                          <CardContent className="space-y-3">
                            <CoverageBar full={f.full} partial={f.partial} notCovered={f.notCovered} />
                            <div className="grid grid-cols-3 gap-2 text-center">
                              <div className="rounded-md bg-emerald-50 py-2">
                                <div className="text-lg font-semibold text-emerald-800" data-testid={`fw-full-${f.framework}`}>{f.full}</div>
                                <div className="text-[11px] text-emerald-700">Fully</div>
                              </div>
                              <div className="rounded-md bg-amber-50 py-2">
                                <div className="text-lg font-semibold text-amber-800" data-testid={`fw-partial-${f.framework}`}>{f.partial}</div>
                                <div className="text-[11px] text-amber-700">Partly</div>
                              </div>
                              <div className="rounded-md bg-slate-50 py-2">
                                <div className="text-lg font-semibold text-slate-700" data-testid={`fw-not-${f.framework}`}>{f.notCovered}</div>
                                <div className="text-[11px] text-slate-500">Not covered</div>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      </Link>
                    ))}
                  </div>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Coverage report — {d.fy}</CardTitle>
                      <CardDescription>Fully covered: every mapped figure is computed (or the narrative approved). Partly: some of it is. Not covered: nothing yet.</CardDescription>
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                      <Table data-testid="coverage-table">
                        <TableHeader>
                          <TableRow>
                            <TableHead>Framework</TableHead>
                            <TableHead className="text-right">Disclosures</TableHead>
                            <TableHead className="text-right">Fully covered</TableHead>
                            <TableHead className="text-right">Partly covered</TableHead>
                            <TableHead className="text-right">Not covered</TableHead>
                            <TableHead className="min-w-[160px]">Coverage</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {d.frameworks.map((f) => (
                            <TableRow key={f.framework}>
                              <TableCell><Link href={`/frameworks/${f.framework}`} className="font-medium text-primary-700 hover:underline">{f.label}</Link></TableCell>
                              <TableCell className="text-right tabular-nums">{f.total}</TableCell>
                              <TableCell className="text-right tabular-nums">{f.full} <span className="text-xs text-slate-400">({pct(f.full, f.total)}%)</span></TableCell>
                              <TableCell className="text-right tabular-nums">{f.partial} <span className="text-xs text-slate-400">({pct(f.partial, f.total)}%)</span></TableCell>
                              <TableCell className="text-right tabular-nums">{f.notCovered} <span className="text-xs text-slate-400">({pct(f.notCovered, f.total)}%)</span></TableCell>
                              <TableCell><CoverageBar full={f.full} partial={f.partial} notCovered={f.notCovered} /></TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                        <TableFooter>
                          <TableRow>
                            <TableCell className="font-semibold">All frameworks</TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">{tot.total}</TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">{tot.full}</TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">{tot.partial}</TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">{tot.notCovered}</TableCell>
                            <TableCell><CoverageBar full={tot.full} partial={tot.partial} notCovered={tot.notCovered} /></TableCell>
                          </TableRow>
                        </TableFooter>
                      </Table>
                      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-600">
                        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Fully covered</span>
                        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Partly covered</span>
                        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> Not covered</span>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              );
            }}
          </DataState>
        )}
      </DataState>
    </div>
  );
}
