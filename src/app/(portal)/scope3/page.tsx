"use client";

// Scope 3. With ff_scope3_v2 the line-item view (components/esg/scope3-v2);
// otherwise the eight-category view from the category totals.

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { Scope3V2 } from "@/components/esg/scope3-v2";
import { DataState, EmptyState, LineageValue } from "@/components/esg/ui";
import { useEsg } from "@/lib/esg/api";
import { usePeriod } from "@/lib/esg/period";
import { fmtInr, fmtTick, groupIn } from "@/lib/esg/format";

type Cat = { code: string; category: number; label: string; resultId: string | null; value: number | null; computable: boolean; method: string; methodText: string; dqScore: number | null; note: string | null };
type Override = { partnerId: string; code: string; name: string; category: string; scope3Category: number | null; spendInr: number; tco2e: number };
type Resp = { fy: string; runId: string | null; categories: Cat[]; total: { value: number | null; resultId: string; note: string | null; computable: boolean } | null; dqScale: string; supplierOverrides: Override[] };

const METHOD_LABEL: Record<string, string> = {
  "SPEND_BASED + SUPPLIER_SPECIFIC": "Spend-based + supplier-specific",
  ACTIVITY_BASED: "Activity-based",
  SPEND_BASED: "Spend-based",
  SUPPLIER_SPECIFIC: "Supplier-specific",
};

function DqBadge({ score }: { score: number | null }) {
  if (score === null || score === undefined) return <Badge className="border-slate-200 bg-slate-50 text-slate-500">No score</Badge>;
  const tone = score <= 2 ? "border-emerald-200 bg-emerald-50 text-emerald-800" : score <= 3 ? "border-sky-200 bg-sky-50 text-sky-800" : score <= 4 ? "border-amber-200 bg-amber-50 text-amber-900" : "border-rose-200 bg-rose-50 text-rose-800";
  const word = score <= 2 ? "good" : score <= 3 ? "fair" : score <= 4 ? "estimated" : "spend only";
  return <Badge className={tone} title="Data-quality score: 1 = best (primary / supplier data), 5 = spend-based estimate only">DQ {score} · {word}</Badge>;
}

const chartConfig: ChartConfig = { value: { label: "tCO2e", color: "#1f74a8" } };

export default function Scope3Page() {
  return (
    <RequirePerm perm="ESG.READ">
      <Scope3 />
    </RequirePerm>
  );
}

function Scope3() {
  const { flag } = useEsgMe();
  if (flag("ff_scope3_v2")) return <Scope3Lines />;
  return <Scope3Categories />;
}

function Scope3Lines() {
  const { fysState: fys } = usePeriod();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Scope 3 emissions"
        description="All 15 GHG Protocol categories, calculated line by line: spend-based, average-data, hybrid or supplier-specific, with the share of each method and a data-quality score. Figures come from calculation runs only."
        breadcrumbs={[{ label: "Scope 3" }]}
      />
      <DataState state={fys} rows={6} empty={(l) => l.length === 0}>{() => <Scope3V2 />}</DataState>
    </div>
  );
}

function Scope3Categories() {
  const { fy, fysState: fys } = usePeriod();
  const data = useEsg<Resp>(fy ? `/scope3?fy=${encodeURIComponent(fy)}` : null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scope 3 emissions"
        description="The upstream and downstream categories calculated, each with its calculation method, a data-quality score and the method disclosure text. Supplier-specific totals from the supplier portal replace spend-based estimates."
        breadcrumbs={[{ label: "Scope 3" }]}
      />
      <DataState state={fys} rows={6} empty={(l) => l.length === 0}>
        {() => (
          <DataState state={data} rows={8}>
            {(d) => {
              if (!d.categories.length) return <EmptyState title="No calculation yet" description="Run a calculation to see Scope 3 by category." />;
              const chart = d.categories.map((c) => ({ name: `Cat ${c.category}`, value: c.computable && c.value !== null ? Math.round(c.value) : 0 }));
              return (
                <div className="space-y-6">
                  <div className="grid gap-4 lg:grid-cols-3">
                    <Card>
                      <CardHeader className="pb-2">
                        <CardDescription className="text-xs font-medium">Scope 3 total · {d.fy}</CardDescription>
                        <CardTitle className="text-2xl" data-testid="s3-total">
                          {d.total ? <LineageValue resultId={d.total.resultId} value={d.total.value} unit="tCO2e" computable={d.total.computable} note={d.total.note} className="text-2xl" /> : "—"}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-1 pt-0 text-xs text-slate-500">
                        <p>{d.total?.note}</p>
                        <p>Calculation run <span className="font-mono">{d.runId?.slice(0, 10) ?? "—"}</span></p>
                        <p>{d.dqScale}</p>
                      </CardContent>
                    </Card>
                    <Card className="lg:col-span-2">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm">Scope 3 by category (tCO2e)</CardTitle>
                        <CardDescription>Categories that cannot be computed yet show as zero here and are marked in the table.</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <ChartContainer config={chartConfig} className="h-[220px] w-full" data-testid="s3-chart">
                          <BarChart data={chart} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                            <CartesianGrid vertical={false} />
                            <XAxis dataKey="name" tickLine={false} axisLine={false} />
                            <YAxis tickLine={false} axisLine={false} width={70} tickFormatter={fmtTick} />
                            <ChartTooltip cursor={{ fill: "rgba(124,58,237,0.06)" }} content={<ChartTooltipContent />} />
                            <Bar dataKey="value" fill="var(--color-value)" radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false} />
                          </BarChart>
                        </ChartContainer>
                      </CardContent>
                    </Card>
                  </div>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Categories, methods and data quality</CardTitle>
                      <CardDescription>Every value opens its lineage — the activity records or spend lines and the factor versions behind it.</CardDescription>
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                      <Table data-testid="s3-table">
                        <TableHeader>
                          <TableRow>
                            <TableHead className="min-w-[220px]">Category</TableHead>
                            <TableHead className="text-right">Emissions</TableHead>
                            <TableHead>Method</TableHead>
                            <TableHead>DQ score</TableHead>
                            <TableHead className="min-w-[320px]">Method disclosure</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {d.categories.map((c) => (
                            <TableRow key={c.code} data-testid={`s3-row-${c.category}`}>
                              <TableCell className="font-medium">{c.label.replace(/^Scope 3 — /, "")}</TableCell>
                              <TableCell className="whitespace-nowrap text-right">
                                <LineageValue resultId={c.resultId} value={c.value} unit="tCO2e" computable={c.computable} note={c.note} />
                              </TableCell>
                              <TableCell><Badge className="border-slate-200 bg-white text-slate-700" data-testid="s3-method">{METHOD_LABEL[c.method] ?? c.method}</Badge></TableCell>
                              <TableCell><DqBadge score={c.dqScore} /></TableCell>
                              <TableCell className="text-xs leading-relaxed text-slate-600">
                                {c.methodText}
                                {!c.computable && c.note && <span className="mt-1 block italic text-slate-500">{c.note}</span>}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                        <TableFooter>
                          <TableRow>
                            <TableCell className="font-semibold">Total of categories covered</TableCell>
                            <TableCell className="whitespace-nowrap text-right font-semibold">
                              {d.total ? <LineageValue resultId={d.total.resultId} value={d.total.value} unit="tCO2e" computable={d.total.computable} note={d.total.note} /> : "—"}
                            </TableCell>
                            <TableCell colSpan={3} className="text-xs text-slate-500">{d.total?.note}</TableCell>
                          </TableRow>
                        </TableFooter>
                      </Table>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Supplier-specific overrides</CardTitle>
                      <CardDescription>Totals reported by suppliers through the portal for {d.fy}. They replace the spend-based estimate for that supplier&apos;s share of Category 1.</CardDescription>
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                      {d.supplierOverrides.length === 0 ? (
                        <EmptyState title="No supplier-reported totals for this year" description="Category 1 uses spend-based factors only." />
                      ) : (
                        <Table data-testid="s3-overrides">
                          <TableHeader>
                            <TableRow>
                              <TableHead>Partner</TableHead>
                              <TableHead>Partner category</TableHead>
                              <TableHead>Scope 3 category</TableHead>
                              <TableHead className="text-right">Spend</TableHead>
                              <TableHead className="text-right">Reported emissions</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {d.supplierOverrides.map((o) => (
                              <TableRow key={o.partnerId}>
                                <TableCell><span className="font-medium">{o.name}</span> <span className="text-xs text-slate-400">{o.code}</span></TableCell>
                                <TableCell className="text-sm">{o.category.replace(/_/g, " ").toLowerCase().replace(/^\w/, (x) => x.toUpperCase())}</TableCell>
                                <TableCell className="text-sm">{o.scope3Category ? `Cat ${o.scope3Category} — Purchased goods & services` : "—"}</TableCell>
                                <TableCell className="whitespace-nowrap text-right tabular-nums">{fmtInr(o.spendInr)}</TableCell>
                                <TableCell className="whitespace-nowrap text-right tabular-nums">{groupIn(o.tco2e, 1)} tCO2e</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      )}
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
