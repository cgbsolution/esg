"use client";

import { useState } from "react";
import { Area, CartesianGrid, ComposedChart, Legend, Line, ReferenceDot, ReferenceLine, XAxis, YAxis } from "recharts";
import { Info, Pencil, Target } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegendContent, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { RequirePerm } from "@/components/esg/esg-provider";
import { StatusBadge, type TargetStatus } from "@/components/esg/missions";
import { DataState, EmptyState, LineageValue, SampleBadge, Section, Spinner } from "@/components/esg/ui";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtInrCompact, fmtNum, fmtTick } from "@/lib/esg/format";
import { cn } from "@/lib/utils";

type HazardCell = { exposure: number; vulnerability: number; risk: number; band: Band; note: string | null };
type Band = "LOW" | "MEDIUM" | "HIGH" | "SEVERE";
type RiskOut = {
  scenario: string; scenarios: string[]; horizon: string | null; hazards: { code: string; label: string }[];
  sites: { plantId: string; code: string; name: string; state: string; town: string; siteType: string; hazards: Record<string, HazardCell>; totalRisk: number; maxRisk: number; topHazard: string | null; band: Band; rank: number }[];
  bandCounts: Record<Band, number>; method: string;
};
type Lever = { id: string; code: string; name: string; startYear: number; fullYear: number; annualAbatementTco2e: number; capexInr: number | null; abatementNearTerm: number };
type Row = { year: number; actual: number | null; bau: number; pathway: number; target: number; gap: number; abatement: number; levers: Record<string, number>; projected: boolean };
type TargetOut = {
  target: { id: string; code: string; name: string; scopeCoverage: string; baseYear: string; baseValue: number; baseResultId: string | null; nearTermYear: string; nearTermReductionPct: number; netZeroYear: number; unit: string };
  levers: Lever[];
  actuals: { fy: string; year: number; value: number; unit: string; resultId: string }[];
  fyOptions: string[];
  method: string;
  rows: Row[];
  bauCagrPct: number;
  lastActualYear: number | null;
  nearTerm: { year: number; target: number; pathway: number | null; gap: number | null; onTrack: boolean; pathwayReductionPct: number | null };
  netZero: { year: number; target: number; pathway: number | null; gap: number | null; onTrack: boolean };
  /** The near-term target's status from the latest calculated figure against the trajectory (not from the levers). */
  status: { status: TargetStatus; statusLabel: string; statusRule: string; progressPct: number | null; expectedPct: number | null };
};

const BAND_TONE: Record<Band, string> = {
  LOW: "bg-rose-50 text-rose-900",
  MEDIUM: "bg-rose-200 text-rose-950",
  HIGH: "bg-rose-400 text-white",
  SEVERE: "bg-rose-700 text-white",
};
const BAND_LABEL: Record<Band, string> = { LOW: "Low (< 6)", MEDIUM: "Medium (6–9.9)", HIGH: "High (10–14.9)", SEVERE: "Severe (≥ 15)" };
// Lever wedges never reuse a line colour, so a hue means one thing on the chart.
const LEVER_COLORS = ["#1f74a8", "#b98a00", "#a8447a", "#5b8f1f"];

export default function ClimatePage() {
  return (
    <RequirePerm perm="ESG.STRATEGY">
      <ClimateInner />
    </RequirePerm>
  );
}

function ClimateInner() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Climate and net zero"
        description="Site-level physical hazard scoring and the Scope 1 + 2 decarbonisation pathway against the near-term and net-zero targets."
        breadcrumbs={[{ label: "Climate risk & net zero" }]}
      />
      <Tabs defaultValue="pathway">
        <TabsList>
          <TabsTrigger value="pathway" data-testid="tab-pathway">Target & pathway</TabsTrigger>
          <TabsTrigger value="risk" data-testid="tab-risk">Physical risk</TabsTrigger>
        </TabsList>
        <TabsContent value="pathway" className="mt-4 space-y-6"><PathwayView /></TabsContent>
        <TabsContent value="risk" className="mt-4 space-y-6"><RiskView /></TabsContent>
      </Tabs>
    </div>
  );
}

// ── physical risk ───────────────────────────────────────────────────────────
function RiskView() {
  const [scenario, setScenario] = useState("");
  const st = useEsg<RiskOut>(`/climate/risk${scenario ? `?scenario=${encodeURIComponent(scenario)}` : ""}`);
  return (
    <DataState state={st} rows={8}>
      {(d) => (
        <Section
          title={`Hazard heat table — ${d.scenario}${d.horizon ? `, ${d.horizon} horizon` : ""}`}
          description={d.method}
          action={
            <div className="flex items-center gap-2">
              <SampleBadge />
              <Select id="scenario" aria-label="Climate scenario" value={d.scenario} onValueChange={setScenario} className="w-36">
                {d.scenarios.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </Select>
            </div>
          }
        >
          {d.sites.length === 0 ? <EmptyState title="No hazard scores for your sites" /> : (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-600" data-testid="band-legend">
                {(Object.keys(BAND_LABEL) as Band[]).map((b) => (
                  <span key={b} className="flex items-center gap-1.5"><span className={cn("h-3 w-5 rounded-sm", BAND_TONE[b])} />{BAND_LABEL[b]} · {d.bandCounts[b]}</span>
                ))}
              </div>
              <div className="overflow-x-auto">
                <Table data-testid="hazard-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">Rank</TableHead>
                      <TableHead>Site</TableHead>
                      {d.hazards.map((h) => <TableHead key={h.code} className="text-center">{h.label}</TableHead>)}
                      <TableHead className="text-right">Total risk</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.sites.map((s) => (
                      <TableRow key={s.plantId} data-testid="hazard-row" data-code={s.code}>
                        <TableCell className="tabular-nums text-slate-500">{s.rank}</TableCell>
                        <TableCell>
                          <p className="font-medium">{s.code}</p>
                          <p className="text-xs text-slate-500">{s.town}, {s.state}</p>
                        </TableCell>
                        {d.hazards.map((h) => {
                          const c = s.hazards[h.code];
                          return (
                            <TableCell key={h.code} className="p-1 text-center">
                              {c ? (
                                <div className={cn("rounded-md px-2 py-1.5", BAND_TONE[c.band])} title={`Exposure ${c.exposure} × vulnerability ${c.vulnerability} = ${c.risk}`} data-testid="hazard-cell" data-band={c.band}>
                                  <p className="text-sm font-semibold tabular-nums">{c.risk.toFixed(1)}</p>
                                  <p className="text-[10px] opacity-80">{c.exposure} × {c.vulnerability}</p>
                                </div>
                              ) : <span className="text-slate-400">—</span>}
                            </TableCell>
                          );
                        })}
                        <TableCell className="text-right font-semibold tabular-nums">{s.totalRisk.toFixed(1)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <p className="mt-2 text-xs text-slate-500">Cells show risk with exposure × vulnerability underneath. Static fictional hazard dataset — not a real climate model.</p>
            </>
          )}
        </Section>
      )}
    </DataState>
  );
}

// ── target & pathway ────────────────────────────────────────────────────────
function PathwayView() {
  const st = useEsg<TargetOut>("/climate/target");
  const [editTarget, setEditTarget] = useState(false);
  const [editLever, setEditLever] = useState<Lever | null>(null);
  return (
    <DataState state={st} rows={8}>
      {(d) => (
        <>
          <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
            <TargetCard d={d} onEdit={() => setEditTarget(true)} />
            <div className="grid gap-4 sm:grid-cols-3">
              <Kpi label={`Near-term target ${d.nearTerm.year}`} value={`${fmtNum(d.nearTerm.target)} tCO2e`} sub={`−${d.target.nearTermReductionPct}% vs ${d.target.baseYear}`} testId="kpi-near-target" />
              <Kpi label={`Pathway in ${d.nearTerm.year}`} value={d.nearTerm.pathway === null ? "—" : `${fmtNum(d.nearTerm.pathway)} tCO2e`} sub={d.nearTerm.pathwayReductionPct === null ? undefined : `${d.nearTerm.pathwayReductionPct > 0 ? "−" : "+"}${Math.abs(d.nearTerm.pathwayReductionPct)}% vs base with levers`} testId="kpi-pathway" />
              <Kpi
                label={`Gap to target ${d.nearTerm.year}`}
                value={d.nearTerm.gap === null ? "—" : `${d.nearTerm.gap > 0 ? "+" : ""}${fmtNum(d.nearTerm.gap)} tCO2e`}
                sub={d.nearTerm.onTrack ? "On track" : "Shortfall — more abatement needed"}
                tone={d.nearTerm.onTrack ? "text-emerald-700" : "text-rose-700"}
                testId="kpi-gap"
                raw={d.nearTerm.gap}
              />
            </div>
          </div>

          <Section title="Decarbonisation pathway" description={`Scope 1 + 2 (location-based), ${d.rows[0]?.year}–${d.rows[d.rows.length - 1]?.year}. Shaded wedges are lever abatement between business-as-usual and the pathway.`}>
            <PathwayChart d={d} />
          </Section>

          <Section title="Decarbonisation levers" description="Each lever ramps linearly from its start year to its full annual abatement. Edits are audited and re-draw the pathway.">
            {d.levers.length === 0 ? <EmptyState title="No levers defined" /> : (
              <div className="overflow-x-auto">
                <Table data-testid="levers-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Lever</TableHead>
                      <TableHead className="text-right">Start</TableHead>
                      <TableHead className="text-right">Full effect</TableHead>
                      <TableHead className="text-right">Annual abatement</TableHead>
                      <TableHead className="text-right">In {d.nearTerm.year}</TableHead>
                      <TableHead className="text-right">Capex</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.levers.map((l, i) => (
                      <TableRow key={l.id} data-testid="lever-row" data-code={l.code}>
                        <TableCell><span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: LEVER_COLORS[i % LEVER_COLORS.length] }} />{l.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{l.startYear}</TableCell>
                        <TableCell className="text-right tabular-nums">{l.fullYear}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtNum(l.annualAbatementTco2e)} tCO2e/yr</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtNum(l.abatementNearTerm)} tCO2e</TableCell>
                        <TableCell className="text-right">{l.capexInr ? fmtInrCompact(l.capexInr) : "—"}</TableCell>
                        <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => setEditLever(l)} data-testid="edit-lever"><Pencil className="h-3.5 w-3.5" /> Edit</Button></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Section>

          <Section title="Gap to target by year" description="Gap = pathway − target. Positive values are a shortfall the current levers do not close.">
            <GapTable d={d} />
          </Section>

          <Alert variant="info" size="lg"><Info /><AlertDescription><span className="font-semibold">Method: </span>{d.method}</AlertDescription></Alert>

          <TargetDialog open={editTarget} d={d} onClose={() => setEditTarget(false)} onDone={() => { setEditTarget(false); st.reload(); }} />
          <LeverDialog lever={editLever} onClose={() => setEditLever(null)} onDone={() => { setEditLever(null); st.reload(); }} />
        </>
      )}
    </DataState>
  );
}

function Kpi({ label, value, sub, tone, testId, raw }: { label: string; value: string; sub?: string; tone?: string; testId: string; raw?: number | null }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardDescription className="text-xs font-medium">{label}</CardDescription>
        <CardTitle className={cn("text-xl tabular-nums", tone)} data-testid={testId} data-value={raw ?? ""}>{value}</CardTitle>
        {sub && <p className={cn("text-xs", tone ?? "text-slate-500")}>{sub}</p>}
      </CardHeader>
    </Card>
  );
}

function TargetCard({ d, onEdit }: { d: TargetOut; onEdit: () => void }) {
  const t = d.target;
  return (
    <Card data-testid="target-card">
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base"><Target className="h-4 w-4 text-primary-700" /> {t.name}</CardTitle>
          <CardDescription className="mt-1">{t.scopeCoverage.replace("S1+S2", "Scope 1 + 2")} · absolute</CardDescription>
        </div>
        <Button size="sm" variant="outline" onClick={onEdit} data-testid="edit-target"><Pencil className="h-3.5 w-3.5" /> Edit</Button>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-3 text-sm">
        <div><p className="text-xs text-slate-500">Base year</p><p className="font-medium">{t.baseYear}</p></div>
        <div><p className="text-xs text-slate-500">Base emissions</p><LineageValue resultId={t.baseResultId} value={t.baseValue} unit={t.unit} /></div>
        <div><p className="text-xs text-slate-500">Near-term target</p><p className="font-medium" data-testid="near-term-pct">−{t.nearTermReductionPct}% by {t.nearTermYear}</p></div>
        <div><p className="text-xs text-slate-500">Net zero</p><p className="font-medium" data-testid="net-zero-year">{t.netZeroYear}</p></div>
        <div className="col-span-2"><p className="text-xs text-slate-500">BAU growth (historical CAGR)</p><p className="font-medium">{d.bauCagrPct}% a year</p></div>
        <div className="col-span-2 flex items-center gap-2" data-testid="target-status-row">
          <p className="text-xs text-slate-500">Status of the near-term target</p>
          <StatusBadge status={d.status.status} rule={d.status.statusRule} />
        </div>
      </CardContent>
    </Card>
  );
}

const chartConfig: ChartConfig = {
  actual: { label: "Actual", color: "#14201c" },
  bau: { label: "Business as usual", color: "#d9742f" },
  pathway: { label: "Pathway with levers", color: "#067a52" },
  target: { label: "Target trajectory", color: "#778882" },
};

function PathwayTooltip({ active, payload, label, levers }: { active?: boolean; payload?: any[]; label?: number; levers: Lever[] }) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload as Row;
  return (
    <div className="min-w-[13rem] rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] shadow-pop">
      <p className="mb-1 font-semibold text-slate-700">{label}</p>
      {r.actual !== null && <TipRow color="#14201c" k="Actual" v={r.actual} />}
      <TipRow color="#d9742f" k="BAU" v={r.bau} />
      {r.projected && levers.map((l, i) => (r.levers[l.code] ? <TipRow key={l.code} color={LEVER_COLORS[i % LEVER_COLORS.length]} k={`− ${l.code.toLowerCase()}`} v={r.levers[l.code]} /> : null))}
      <TipRow color="#067a52" k="Pathway" v={r.pathway} />
      <TipRow color="#778882" k="Target" v={r.target} />
      <p className={cn("mt-1 font-semibold", r.gap > 0 ? "text-rose-700" : "text-emerald-700")}>Gap {r.gap > 0 ? "+" : ""}{fmtNum(r.gap)} tCO2e</p>
    </div>
  );
}
function TipRow({ color, k, v }: { color: string; k: string; v: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      <span className="text-slate-500">{k}</span>
      <span className="ml-auto font-semibold tabular-nums text-slate-800">{fmtNum(v)}</span>
    </div>
  );
}

function PathwayChart({ d }: { d: TargetOut }) {
  const cfg: ChartConfig = { ...chartConfig };
  d.levers.forEach((l, i) => { cfg[`lv_${l.code}`] = { label: l.name, color: LEVER_COLORS[i % LEVER_COLORS.length] }; });
  const data = d.rows.map((r) => {
    const o: Record<string, number | null | boolean | Record<string, number>> = { ...r, base: r.pathway };
    d.levers.forEach((l) => { o[`lv_${l.code}`] = r.projected ? r.levers[l.code] ?? 0 : 0; });
    return o;
  });
  return (
    <div data-testid="pathway-chart">
      <ChartContainer config={cfg} className="h-[420px] w-full">
        <ComposedChart data={data} margin={{ top: 16, right: 24, left: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="year" tickLine={false} axisLine={false} interval={2} />
          <YAxis tickLine={false} axisLine={false} width={72} tickFormatter={fmtTick} label={{ value: "tCO2e", angle: -90, position: "insideLeft", fill: "#586a64", fontSize: 11 }} />
          <ChartTooltip content={<PathwayTooltip levers={d.levers} />} />
          <Legend content={(p: any) => <ChartLegendContent payload={(p.payload ?? []).filter((x: any) => x.value !== "base")} />} />
          <Area dataKey="base" stackId="w" stroke="none" fill="transparent" legendType="none" isAnimationActive={false} activeDot={false} />
          {d.levers.map((l, i) => (
            <Area key={l.code} dataKey={`lv_${l.code}`} stackId="w" stroke="none" fill={LEVER_COLORS[i % LEVER_COLORS.length]} fillOpacity={0.35} isAnimationActive={false} activeDot={false} />
          ))}
          <Line dataKey="bau" stroke="var(--color-bau)" strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
          <Line dataKey="target" stroke="var(--color-target)" strokeWidth={2} strokeDasharray="3 3" dot={false} isAnimationActive={false} />
          <Line dataKey="pathway" stroke="var(--color-pathway)" strokeWidth={2} dot={false} isAnimationActive={false} />
          <Line dataKey="actual" stroke="var(--color-actual)" strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "#fff" }} connectNulls={false} isAnimationActive={false} />
          <ReferenceLine x={d.nearTerm.year} stroke="#93a49d" strokeDasharray="4 4" label={{ value: `Near-term −${d.target.nearTermReductionPct}%`, position: "top", fill: "#33423d", fontSize: 11 }} />
          <ReferenceLine x={d.target.netZeroYear} stroke="#93a49d" strokeDasharray="4 4" label={{ value: `Net zero ${d.target.netZeroYear}`, position: "top", fill: "#33423d", fontSize: 11 }} />
          <ReferenceDot x={d.nearTerm.year} y={d.nearTerm.target} r={6} fill="#778882" stroke="#fff" strokeWidth={2} />
        </ComposedChart>
      </ChartContainer>
    </div>
  );
}

function GapTable({ d }: { d: TargetOut }) {
  const keyYears = new Set([d.rows[0]?.year, d.lastActualYear, d.nearTerm.year, 2035, 2040, d.target.netZeroYear, 2050]);
  const [all, setAll] = useState(false);
  const rows = all ? d.rows : d.rows.filter((r) => keyYears.has(r.year) || (r.year > (d.lastActualYear ?? 0) && r.year <= d.nearTerm.year));
  return (
    <>
      <div className="overflow-x-auto">
        <Table data-testid="gap-table">
          <TableHeader>
            <TableRow>
              <TableHead>Year</TableHead>
              <TableHead className="text-right">Actual</TableHead>
              <TableHead className="text-right">BAU</TableHead>
              <TableHead className="text-right">Lever abatement</TableHead>
              <TableHead className="text-right">Pathway</TableHead>
              <TableHead className="text-right">Target</TableHead>
              <TableHead className="text-right">Gap (tCO2e)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.year} data-testid="gap-row" data-year={r.year} data-gap={r.gap}>
                <TableCell className="font-medium">{r.year}{r.year === d.nearTerm.year ? <Badge className="ml-2 border-slate-200 bg-slate-50 text-slate-700">near-term</Badge> : r.year === d.target.netZeroYear ? <Badge className="ml-2 border-slate-200 bg-slate-50 text-slate-700">net zero</Badge> : null}</TableCell>
                <TableCell className="text-right tabular-nums">{r.actual === null ? "—" : fmtNum(r.actual)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtNum(r.bau)}</TableCell>
                <TableCell className="text-right tabular-nums">{r.projected ? fmtNum(r.abatement) : "—"}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtNum(r.pathway)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmtNum(r.target)}</TableCell>
                <TableCell className={cn("text-right font-semibold tabular-nums", r.gap > 0 ? "text-rose-700" : "text-emerald-700")}>{r.gap > 0 ? "+" : ""}{fmtNum(r.gap)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Button variant="link" size="sm" className="mt-1 px-0" onClick={() => setAll((v) => !v)}>{all ? "Show key years" : `Show all ${d.rows.length} years`}</Button>
    </>
  );
}

function TargetDialog({ open, d, onClose, onDone }: { open: boolean; d: TargetOut; onClose: () => void; onDone: () => void }) {
  const [baseYear, setBaseYear] = useState(d.target.baseYear);
  const [nearYear, setNearYear] = useState(d.target.nearTermYear);
  const [pct, setPct] = useState(String(d.target.nearTermReductionPct));
  const [nz, setNz] = useState(String(d.target.netZeroYear));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  const { toast } = useToast();
  if (open && !wasOpen) {
    setWasOpen(true);
    setBaseYear(d.target.baseYear); setNearYear(d.target.nearTermYear); setPct(String(d.target.nearTermReductionPct)); setNz(String(d.target.netZeroYear)); setErr(null);
  }
  if (!open && wasOpen) setWasOpen(false);
  const nearOptions = Array.from({ length: 10 }, (_, i) => 2026 + i).map((y) => `FY ${y}-${String(y + 1).slice(2)}`);
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await esgApi("/climate/target", { method: "PUT", json: { baseYear, nearTermYear: nearYear, nearTermReductionPct: Number(pct), netZeroYear: Number(nz) } });
      toast({ title: "Target updated", description: "The pathway and gap were recalculated.", variant: "success" });
      onDone();
    } catch (e: any) {
      setErr(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent data-testid="target-dialog">
        <DialogHeader>
          <DialogTitle>Edit climate target</DialogTitle>
          <DialogDescription>Changes are audited. The base value is taken from the calculated Scope 1 + 2 total of the chosen base year.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="t-base">Base year</Label>
            <Select id="t-base" value={baseYear} onValueChange={setBaseYear}>
              {d.fyOptions.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="t-near">Near-term target year</Label>
            <Select id="t-near" value={nearYear} onValueChange={setNearYear}>
              {nearOptions.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="t-pct">Near-term reduction (%)</Label>
            <Input id="t-pct" type="number" min={1} max={100} step="0.1" value={pct} onChange={(e) => setPct(e.target.value)} data-testid="target-pct" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="t-nz">Net-zero year</Label>
            <Input id="t-nz" type="number" min={2030} max={2070} value={nz} onChange={(e) => setNz(e.target.value)} data-testid="target-nz" />
          </div>
        </div>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy} data-testid="target-save">{busy && <Spinner />} Save target</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LeverDialog({ lever, onClose, onDone }: { lever: Lever | null; onClose: () => void; onDone: () => void }) {
  const [ab, setAb] = useState("");
  const [start, setStart] = useState("");
  const [full, setFull] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const { toast } = useToast();
  if (lever && lever.id !== last) {
    setLast(lever.id);
    setAb(String(lever.annualAbatementTco2e)); setStart(String(lever.startYear)); setFull(String(lever.fullYear)); setErr(null);
  }
  const close = () => { setLast(null); onClose(); };
  const save = async () => {
    if (!lever) return;
    setBusy(true);
    setErr(null);
    try {
      await esgApi(`/climate/levers/${lever.id}`, { method: "PUT", json: { annualAbatementTco2e: Number(ab), startYear: Number(start), fullYear: Number(full) } });
      toast({ title: `${lever.name} updated`, variant: "success" });
      setLast(null);
      onDone();
    } catch (e: any) {
      setErr(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={!!lever} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent data-testid="lever-dialog">
        <DialogHeader>
          <DialogTitle>Edit lever</DialogTitle>
          <DialogDescription>{lever?.name}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-3">
            <Label htmlFor="l-ab">Full annual abatement (tCO2e / year)</Label>
            <Input id="l-ab" type="number" min={0} step="0.1" value={ab} onChange={(e) => setAb(e.target.value)} data-testid="lever-abatement" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="l-start">Start year</Label>
            <Input id="l-start" type="number" min={2020} max={2050} value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="l-full">Full-effect year</Label>
            <Input id="l-full" type="number" min={2020} max={2060} value={full} onChange={(e) => setFull(e.target.value)} />
          </div>
        </div>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        <DialogFooter>
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button onClick={save} disabled={busy} data-testid="lever-save">{busy && <Spinner />} Save lever</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
