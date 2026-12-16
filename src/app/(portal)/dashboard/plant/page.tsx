"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, EmptyState, KpiCard, SeverityBadge, StatusBadge } from "@/components/esg/ui";
import { useEsg } from "@/lib/esg/api";
import { periodQuery, usePeriod } from "@/lib/esg/period";
import { CompareWith } from "@/components/shell/period-control";
import { fmtDate, fmtPct, fmtTick, fmtValue } from "@/lib/esg/format";
import { type Decomposition, EffectsTable, Waterfall } from "../board-paper";

type ResOut = { resultId: string | null; value: number | null; unit: string; computable: boolean; note: string | null } | null;
type Series = { code: string; label: string; unit: string; current: ResOut; prior: ResOut; yoyPct: number | null };
type Plant = {
  fy: string; priorFy: string; runId: string | null; site: { id: string; code: string; name: string; siteType: string; town: string; state: string };
  sites: { id: string; code: string; name: string }[]; series: Series[]; trend: Record<string, any>[];
  tasks: { id: string; month: string; monthLabel: string; metricCode: string; metricName: string; unit: string | null; status: string; dueDate: string; overdue: boolean; assignee: string | null; checker: string | null }[];
  taskCounts: Record<string, number>;
  issues: { id: string; ruleCode: string; severity: string; month: string | null; monthLabel: string | null; metricCode: string | null; message: string }[];
  capas: { id: string; refNo: string; title: string; ownerName: string; dueDate: string; status: string; sourceKind: string }[];
};

export default function PlantDashboardPage() {
  return (
    <RequirePerm perm={["ESG.EXEC", "ESG.READ"]}>
      <PlantDashboard />
    </RequirePerm>
  );
}

function PlantDashboard() {
  const { me, flag } = useEsgMe();
  const { fy, compare, fysState: fys } = usePeriod();
  const [plantId, setPlantId] = useState("");
  const q = fy ? `/dashboard/plant?${periodQuery({ fy, month: null }, { compare, plantId })}` : null;
  const data = useEsg<Plant>(q);
  const sites = data.data?.sites ?? me.sites.map((s) => ({ id: s.id, code: s.code, name: s.name }));
  const current = plantId || data.data?.site.id || "";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Site dashboard"
        description="Your site's footprint for the year, the monthly trend and what is still open — limited to the sites in your ESG scope."
        breadcrumbs={[{ label: "Plant dashboard" }]}
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            {sites.length > 0 && (
              <Select id="site" aria-label="Site" value={current} onValueChange={setPlantId} className="w-full sm:w-72">
                {sites.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </Select>
            )}
            <CompareWith />
          </div>
        }
      />
      <DataState state={fys} rows={6} empty={(l) => l.length === 0}>
        {() => (
          <DataState state={data} rows={8}>
            {(d) => (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600" data-testid="site-heading">
                  <span className="font-semibold text-slate-900">{d.site.name}</span>
                  <Badge className="border-slate-200 bg-white font-mono text-slate-600">{d.site.code}</Badge>
                  <span>{d.site.town}, {d.site.state}</span>
                  <span className="text-xs text-slate-400">· {d.sites.length} site{d.sites.length === 1 ? "" : "s"} in your scope</span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5" data-testid="plant-kpis">
                  {d.series.map((s) => (
                    <div key={s.code} data-testid={`plant-kpi-${s.code}`}>
                      <KpiCard label={`${s.label} · ${d.fy}`} value={s.current?.value} unit={s.unit} resultId={s.current?.resultId} computable={s.current?.computable ?? false}
                        note={s.current?.note} tone={s.yoyPct === null || s.yoyPct === 0 ? "neutral" : s.yoyPct < 0 ? "good" : "bad"}
                        sub={s.yoyPct === null ? <>No comparable {d.priorFy} figure</> : <>YoY {fmtPct(s.yoyPct)} vs {d.priorFy} ({fmtValue(s.prior?.value, s.unit)})</>} />
                    </div>
                  ))}
                </div>

                {flag("ff_board_v2") && <SiteWhy plantId={d.site.id} fy={d.fy} compare={compare} />}

                <section>
                  <h2 className="mb-3 text-sm font-semibold text-slate-500">Monthly trend · {d.fy}</h2>
                  {d.trend.length === 0 ? (
                    <EmptyState title="No monthly results for this year" description="Monthly figures appear after the calculation includes this site's approved data." />
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="plant-trend">
                      {d.series.map((s) => <TrendCard key={s.code} s={s} trend={d.trend} />)}
                    </div>
                  )}
                </section>

                <div className="grid gap-4 xl:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Open data tasks</CardTitle>
                      <CardDescription>
                        {d.taskCounts.OPEN ?? 0} to enter · {d.taskCounts.RETURNED ?? 0} returned · {d.taskCounts.SUBMITTED ?? 0} awaiting the checker — months not yet locked.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                      {d.tasks.length === 0 ? (
                        <EmptyState title="Nothing open" description="Every task for the open months is approved." />
                      ) : (
                        <Table data-testid="plant-tasks">
                          <TableHeader>
                            <TableRow>
                              <TableHead>Month</TableHead>
                              <TableHead>Data item</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Due</TableHead>
                              <TableHead>Owner</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {d.tasks.slice(0, 25).map((t) => (
                              <TableRow key={t.id}>
                                <TableCell className="whitespace-nowrap">{t.monthLabel}</TableCell>
                                <TableCell>{t.metricName}{t.unit ? <span className="text-xs text-slate-400"> ({t.unit})</span> : null}</TableCell>
                                <TableCell><StatusBadge status={t.status} /></TableCell>
                                <TableCell className={`whitespace-nowrap ${t.overdue ? "font-medium text-rose-700" : ""}`}>{fmtDate(t.dueDate)}{t.overdue ? " · overdue" : ""}</TableCell>
                                <TableCell className="text-sm">{t.assignee ?? "—"}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      )}
                      {d.tasks.length > 25 && <p className="mt-2 text-xs text-slate-500">Showing 25 of {d.tasks.length}.</p>}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Open issues</CardTitle>
                      <CardDescription>Data-quality issues and corrective actions for this site.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 overflow-x-auto">
                      {d.issues.length === 0 && d.capas.length === 0 ? (
                        <EmptyState title="No open issues" />
                      ) : (
                        <>
                          {d.issues.length > 0 && (
                            <Table data-testid="plant-issues">
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Severity</TableHead>
                                  <TableHead>Month</TableHead>
                                  <TableHead>Issue</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {d.issues.map((i) => (
                                  <TableRow key={i.id}>
                                    <TableCell><SeverityBadge severity={i.severity} /></TableCell>
                                    <TableCell className="whitespace-nowrap">{i.monthLabel ?? "—"}</TableCell>
                                    <TableCell className="text-sm"><span className="font-mono text-xs text-slate-400">{i.ruleCode}</span> {i.message}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          )}
                          {d.capas.length > 0 && (
                            <Table data-testid="plant-capas">
                              <TableHeader>
                                <TableRow>
                                  <TableHead>CAPA</TableHead>
                                  <TableHead>Action</TableHead>
                                  <TableHead>Owner</TableHead>
                                  <TableHead>Due</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {d.capas.map((c) => (
                                  <TableRow key={c.id}>
                                    <TableCell className="whitespace-nowrap font-mono text-xs">{c.refNo}</TableCell>
                                    <TableCell className="text-sm">{c.title}</TableCell>
                                    <TableCell className="text-sm">{c.ownerName}</TableCell>
                                    <TableCell className="whitespace-nowrap">{fmtDate(c.dueDate)}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          )}
                        </>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}
          </DataState>
        )}
      </DataState>
    </div>
  );
}

function TrendCard({ s, trend }: { s: Series; trend: Record<string, any>[] }) {
  const config: ChartConfig = { [s.code]: { label: s.unit, color: "#1f74a8" } };
  const empty = trend.every((r) => !r[s.code]);
  return (
    <Card data-testid={`trend-${s.code}`}>
      <CardHeader className="pb-1">
        <CardTitle className="text-sm">{s.label}</CardTitle>
        <CardDescription className="text-xs">Monthly, {s.unit}</CardDescription>
      </CardHeader>
      <CardContent>
        {empty ? <p className="flex h-[170px] items-center text-sm text-slate-500">Nothing recorded at this site for the year.</p> : (
        <ChartContainer config={config} className="h-[170px] w-full">
          <BarChart data={trend} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} interval={1} />
            <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={fmtTick} />
            <ChartTooltip cursor={{ fill: "rgba(20,32,28,0.05)" }} content={<ChartTooltipContent />} />
            <Bar dataKey={s.code} fill={`var(--color-${s.code})`} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

// WS5: the board paper's split for this site: how much of the change came from
// producing more or less, and how much from producing more or less efficiently.
type SiteSplit = {
  fy: string; compareFy: string; site: { code: string; name: string }; production: { before: number | null; after: number | null; changePct: number | null };
  series: { key: string; label: string; unit: string; before: number | null; after: number | null; changePct: number | null; runs: Record<string, string | null>;
    decomposition: (Decomposition & { effects: Decomposition["effects"] }) | null; reason: string | null }[];
};

function SiteWhy({ plantId, fy, compare }: { plantId: string; fy: string; compare: string | null }) {
  const st = useEsg<SiteSplit>(`/board/site?${periodQuery({ fy, month: null }, { compare, plantId })}`);
  const [key, setKey] = useState("GHG_S12");
  return (
    <Card data-testid="site-why">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0 pb-2">
        <div>
          <CardTitle className="text-sm">Why it moved at this site</CardTitle>
          <CardDescription className="mt-1">The change split into what production did and what intensity per piece did (LMDI), as on the board paper.</CardDescription>
        </div>
        {st.data && (
          <Select value={key} onValueChange={setKey} aria-label="Figure to explain" className="w-full sm:w-64">
            {st.data.series.map((s) => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}
          </Select>
        )}
      </CardHeader>
      <CardContent>
        <DataState state={st} rows={4}>
          {(d) => {
            const s = d.series.find((x) => x.key === key) ?? d.series[0];
            const dec = s.decomposition;
            if (!dec) return <p className="text-sm text-slate-500" data-testid="site-why-none">{s.reason}</p>;
            const full: Decomposition = { ...dec, kpi: s.key, label: s.label, unit: s.unit, basis: "PRODUCTION", level: "SITE", available: true,
              fy: d.fy, compareFy: d.compareFy, runs: s.runs };
            return (
              <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <Waterfall d={full} height={220} />
                <div className="space-y-2">
                  <EffectsTable d={full} />
                  <p className="text-xs text-slate-500">Production {fmtPct(d.production.changePct)} ({fmtValue(d.production.before, "pcs")} to {fmtValue(d.production.after, "pcs")}).</p>
                </div>
              </div>
            );
          }}
        </DataState>
      </CardContent>
    </Card>
  );
}
