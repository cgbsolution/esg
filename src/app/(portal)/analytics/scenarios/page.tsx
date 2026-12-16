"use client";

// WS8B — scenarios. The base is the latest final calculation run; growth, a grid
// factor path, renewable targets and chosen projects carry it forward year by
// year. The engine is deterministic: the same choices give the same hashes, and a
// scenario with no project and no change is the base run itself.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { GitCompare, Plus, Trash2 } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, XAxis, YAxis } from "recharts";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ActionError, useAction } from "@/components/esg/core";
import { DataState, EmptyState, Section, Spinner } from "@/components/esg/ui";
import { EsgApiError, esgApi, useEsg } from "@/lib/esg/api";
import { fmtTick, groupTrim } from "@/lib/esg/format";
import { type Project, type Setup, STATUS_LABEL, ValidationBadge, fmtQty } from "../parts";
import {
  type Assumptions, type Base, LINE_COLORS, type Outputs, type Scenario, ScenarioChart, type Series, SeriesPicker, TargetList, YearTable,
  fmtVal, short,
} from "../scenario-parts";

type Point = { year: string; value: string };
type Form = {
  name: string; description: string; horizonYear: "2030" | "2035"; productionGrowthPct: string; turnoverGrowthPct: string;
  gridMode: "FLAT" | "TREND" | "PATH"; trendPct: string; path: Point[]; reShare: Point[]; projectIds: string[];
};
type Preview = { outputs: Outputs; inputsHash: string; outputsHash: string; base: Base };

const blank = (trend: number | null): Form => ({
  name: "", description: "", horizonYear: "2030", productionGrowthPct: "0", turnoverGrowthPct: "0", gridMode: "FLAT",
  trendPct: trend != null ? String(trend) : "-2", path: [{ year: "2030", value: "" }], reShare: [], projectIds: [],
});

function assumptionsOf(f: Form): Assumptions {
  const pts = (xs: Point[]) => xs.filter((p) => p.year.trim() && p.value.trim());
  return {
    horizonYear: Number(f.horizonYear), productionGrowthPct: f.productionGrowthPct || "0", turnoverGrowthPct: f.turnoverGrowthPct || "0",
    gridFactor: f.gridMode === "FLAT" ? { mode: "FLAT" } : f.gridMode === "TREND" ? { mode: "TREND", trendPct: f.trendPct || "0" }
      : { mode: "PATH", path: pts(f.path).map((p) => ({ year: Number(p.year), value: p.value })) },
    reShare: pts(f.reShare).map((p) => ({ year: Number(p.year), pct: p.value })),
    projectIds: [...f.projectIds].sort(),
  };
}

export default function ScenariosPage() {
  const setup = useEsg<Setup>("/analytics/setup");
  const list = useEsg<{ items: Scenario[] }>("/analytics/scenarios");
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState<string[] | null>(null);
  const [building, setBuilding] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader title="Scenarios" breadcrumbs={[{ label: "Improve" }, { label: "Scenarios" }]}
        description="Carry the last final year forward with growth, the grid, renewable targets and projects, and see where each year lands against the targets."
        action={setup.data?.canEdit && !building ? <Button onClick={() => setBuilding(true)} data-testid="scenario-new"><Plus />New scenario</Button> : undefined} />
      {building && setup.data && <Builder setup={setup.data} onClose={() => setBuilding(false)} />}
      <Section title="Saved scenarios" description="Pick two to four to compare them side by side.">
        <DataState state={list} rows={3}>
          {(l) => l.items.length === 0 ? <EmptyState title="No scenario saved yet" description="Build one with New scenario." /> : (
            <div className="space-y-3">
              <div className="overflow-x-auto">
                <Table data-testid="scenario-list">
                  <TableHeader><TableRow>
                    <TableHead className="w-10"><span className="sr-only">Compare</span></TableHead><TableHead>Scenario</TableHead><TableHead>Base year</TableHead>
                    <TableHead>Horizon</TableHead><TableHead className="text-right">Projects</TableHead><TableHead>Board pack</TableHead><TableHead>Saved</TableHead>
                    <TableHead>Result hash</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {l.items.map((s) => (
                      <TableRow key={s.id} data-testid="scenario-row" data-name={s.name}>
                        <TableCell><Checkbox aria-label={`Compare ${s.name}`} checked={picked.includes(s.id)} data-testid="scenario-pick"
                          onCheckedChange={(c) => setPicked((p) => (c === true ? [...p, s.id].slice(-4) : p.filter((x) => x !== s.id)))} /></TableCell>
                        <TableCell><Link className="font-medium text-river-700 underline" href={`/analytics/scenarios/${s.id}`}>{s.name}</Link>
                          {s.description && <p className="text-xs text-slate-500">{s.description}</p>}</TableCell>
                        <TableCell>{s.baseFy}</TableCell>
                        <TableCell>{s.horizonYear}</TableCell>
                        <TableCell className="text-right tabular-nums">{s.projects}</TableCell>
                        <TableCell>{s.inBoardPack ? "Included" : "—"}</TableCell>
                        <TableCell className="text-xs text-slate-600">{s.createdBy ?? "Demo scenario"}{s.createdAt ? ` · ${new Date(s.createdAt).toLocaleDateString("en-IN")}` : ""}</TableCell>
                        <TableCell className="font-mono text-xs text-slate-600">{short(s.outputsHash)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <Button variant="outline" disabled={picked.length < 2} onClick={() => setComparing([...picked])} data-testid="scenario-compare">
                <GitCompare />Compare {picked.length >= 2 ? picked.length : ""} side by side</Button>
            </div>
          )}
        </DataState>
      </Section>
      {comparing && <Compare ids={comparing} />}
    </div>
  );
}

// ── building one ────────────────────────────────────────────────────────────
function Builder({ setup, onClose }: { setup: Setup; onClose: () => void }) {
  const router = useRouter();
  const projects = useEsg<{ items: Project[] }>("/analytics/projects");
  const [f, setF] = useState<Form>(() => blank(setup.gridTrendPct));
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  const a = useMemo(() => assumptionsOf(f), [f]);
  const key = JSON.stringify(a);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState<EsgApiError | null>(null);
  const [loading, setLoading] = useState(false);
  const [series, setSeries] = useState<Series>("S12_LB");
  const { run, busy, error } = useAction();

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const p = await esgApi<Preview>("/analytics/scenarios/preview", { method: "POST", json: { name: "Preview", assumptions: JSON.parse(key) } });
        if (live) { setPreview(p); setPreviewError(null); }
      } catch (e: any) {
        if (live) setPreviewError(e instanceof EsgApiError ? e : new EsgApiError(0, String(e?.message ?? e)));
      } finally {
        if (live) setLoading(false);
      }
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [key]);

  const save = () => run("save", async () => {
    const s = await esgApi<Scenario>("/analytics/scenarios", { method: "POST", json: { name: f.name.trim(), description: f.description.trim() || null, assumptions: a } });
    router.push(`/analytics/scenarios/${s.id}`);
  });
  const toggle = (id: string, on: boolean) => set({ projectIds: on ? [...f.projectIds, id] : f.projectIds.filter((x) => x !== id) });

  return (
    <Card data-testid="scenario-builder">
      <CardHeader><CardTitle>New scenario</CardTitle></CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3">
            <div><Label htmlFor="sc-name">Name</Label><Input id="sc-name" value={f.name} onChange={(e) => set({ name: e.target.value })} data-testid="sc-name" /></div>
            <div><Label htmlFor="sc-desc">What it tests</Label><Textarea id="sc-desc" rows={2} value={f.description} onChange={(e) => set({ description: e.target.value })} /></div>
            <div><Label>Horizon</Label>
              <Select value={f.horizonYear} onValueChange={(v) => set({ horizonYear: v as Form["horizonYear"] })} aria-label="Horizon">
                <SelectItem value="2030">To FY 2029-30</SelectItem><SelectItem value="2035">To FY 2034-35</SelectItem></Select></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="sc-prod">Production growth, % a year</Label><Input id="sc-prod" inputMode="decimal" value={f.productionGrowthPct}
                onChange={(e) => set({ productionGrowthPct: e.target.value })} data-testid="sc-production" /></div>
              <div><Label htmlFor="sc-turn">Turnover growth, % a year</Label><Input id="sc-turn" inputMode="decimal" value={f.turnoverGrowthPct}
                onChange={(e) => set({ turnoverGrowthPct: e.target.value })} data-testid="sc-turnover" /></div>
            </div>
          </div>
          <div className="space-y-3">
            <div><Label>Grid emission factor</Label>
              <Select value={f.gridMode} onValueChange={(v) => set({ gridMode: v as Form["gridMode"] })} aria-label="Grid factor">
                <SelectItem value="FLAT">Stays at the base year's</SelectItem>
                <SelectItem value="TREND">Changes by a set % a year</SelectItem>
                <SelectItem value="PATH">Follows given values</SelectItem></Select>
              {preview?.outputs.gridFactorBase != null && <p className="mt-1 text-xs text-slate-500">Base year: {groupTrim(preview.outputs.gridFactorBase, 3)} kgCO2e/kWh</p>}</div>
            {f.gridMode === "TREND" && <div><Label htmlFor="sc-trend">Change, % a year</Label><Input id="sc-trend" inputMode="decimal" value={f.trendPct}
              onChange={(e) => set({ trendPct: e.target.value })} /><p className="mt-1 text-xs text-slate-500">Negative as the grid gets cleaner.</p></div>}
            {f.gridMode === "PATH" && <Points label="Grid factor (kgCO2e/kWh) by year" what="value" points={f.path} onChange={(path) => set({ path })} />}
            <Points label="Renewable share of electricity (%) by year" what="pct" points={f.reShare} onChange={(reShare) => set({ reShare })} testid="sc-re" />
            {preview?.outputs.reShareBase != null && <p className="text-xs text-slate-500">Base year: {groupTrim(preview.outputs.reShareBase, 1)} %</p>}
          </div>
          <div className="space-y-2">
            <Label>Projects to switch on</Label>
            <DataState state={projects} rows={4}>
              {(p) => p.items.length === 0 ? <p className="text-sm text-slate-500">No project yet. Add them on the cost curve.</p> : (
                <ul className="max-h-72 space-y-1 overflow-y-auto rounded-md border border-slate-200 p-2" data-testid="sc-projects">
                  {p.items.filter((x) => x.status !== "DROPPED").map((x) => (
                    <li key={x.id} className="flex items-start gap-2 text-sm">
                      <Checkbox id={`sc-p-${x.id}`} checked={f.projectIds.includes(x.id)} onCheckedChange={(c) => toggle(x.id, c === true)}
                        aria-label={`${x.code} ${x.name}`} data-testid="sc-project" data-code={x.code} />
                      <label htmlFor={`sc-p-${x.id}`} className="leading-tight">
                        <span className="font-medium">{x.code}</span> {x.name}
                        <span className="block text-xs text-slate-500">{fmtQty(x.annualAbatement)} {x.abatementUnit} a year · {STATUS_LABEL[x.status] ?? x.status}
                          {x.abatementUnit === "kL" ? " · water, not modelled" : ""}</span>
                        <ValidationBadge v={x.validation} />
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </DataState>
          </div>
        </div>

        <div className="space-y-4 border-t border-slate-200 pt-4" aria-live="polite">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-sm font-semibold text-slate-900">Preview</h3>
            {loading && <Spinner />}
            {preview && <p className="text-xs text-slate-500" data-testid="sc-base">From {preview.base.fy}, run {short(preview.base.runHash)} ({preview.base.runKind.toLowerCase()})
              · result hash <span className="font-mono" data-testid="sc-preview-hash">{short(preview.outputsHash)}</span></p>}
            {preview && <div className="ml-auto"><SeriesPicker value={series} onChange={setSeries} labels={preview.outputs.labels} /></div>}
          </div>
          <ActionError error={previewError} title="This cannot be projected" />
          {preview && (
            <>
              <ScenarioChart out={preview.outputs} series={series} />
              <TargetList out={preview.outputs} />
              <YearTable out={preview.outputs} />
            </>
          )}
        </div>

        <ActionError error={error} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!!busy || f.name.trim().length < 3 || !!previewError} data-testid="sc-save">{busy ? "Saving…" : "Save scenario"}</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Points({ label, what, points, onChange, testid }: { label: string; what: "value" | "pct"; points: Point[]; onChange: (p: Point[]) => void; testid?: string }) {
  const edit = (i: number, p: Partial<Point>) => onChange(points.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <div className="space-y-1" data-testid={testid}>
      <Label>{label}</Label>
      {points.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input className="w-24" inputMode="numeric" aria-label="Year" placeholder="Year" value={p.year} onChange={(e) => edit(i, { year: e.target.value })} />
          <Input className="w-28" inputMode="decimal" aria-label={what === "pct" ? "Per cent" : "Factor"} placeholder={what === "pct" ? "%" : "factor"}
            value={p.value} onChange={(e) => edit(i, { value: e.target.value })} />
          <Button variant="ghost" size="sm" aria-label="Remove" onClick={() => onChange(points.filter((_, j) => j !== i))}><Trash2 /></Button>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => onChange([...points, { year: points.length ? String(Number(points[points.length - 1].year || 2025) + 5) : "2030", value: "" }])}>
        <Plus />Add a year</Button>
      <p className="text-xs text-slate-500">The year a financial year ends in. Values in between follow a straight line.</p>
    </div>
  );
}

// ── side by side ────────────────────────────────────────────────────────────
const COMPARE_ROWS: Series[] = ["S12_LB", "S12_MB", "S3", "S123_MB", "INTENSITY_REV", "PER_PIECE", "RE_PCT_ELEC"];

function Compare({ ids }: { ids: string[] }) {
  const data = useEsg<{ items: Scenario[] }>(`/analytics/scenarios/compare?ids=${ids.join(",")}`);
  const [series, setSeries] = useState<Series>("S12_LB");
  return (
    <Section title="Side by side" description="Each scenario at its own horizon. A scenario recomputed from its stored inputs must give the same hash.">
      <DataState state={data} rows={4}>
        {(d) => {
          const first = d.items[0].outputs!;
          const cfg: ChartConfig = Object.fromEntries(d.items.map((s, i) => [`s${i}`, { label: s.name, color: LINE_COLORS[i % LINE_COLORS.length] }]));
          const fys = Array.from(new Set(d.items.flatMap((s) => s.outputs!.years.map((y) => y.fy)))).sort();
          const rows = fys.map((fy) => Object.fromEntries([["fy", fy], ...d.items.map((s, i) => [`s${i}`, s.outputs!.years.find((y) => y.fy === fy)?.scenario[series] ?? null])]));
          const unit = first.labels[series].unit;
          return (
            <Card data-testid="compare"><CardContent className="space-y-4 pt-6">
              <div className="flex justify-end"><SeriesPicker value={series} onChange={setSeries} labels={first.labels} /></div>
              <ChartContainer config={cfg} className="h-[320px] w-full">
                <LineChart data={rows} margin={{ top: 16, right: 24, left: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="fy" tickLine={false} axisLine={false} tickFormatter={(fy: string) => fy.replace("FY ", "")} />
                  <YAxis tickLine={false} axisLine={false} width={72} tickFormatter={fmtTick}
                    label={{ value: unit, angle: -90, position: "insideLeft", fill: "#586a64", fontSize: 11 }} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Legend content={(p: any) => <ChartLegendContent payload={p.payload} />} />
                  {d.items.map((_, i) => <Line key={i} dataKey={`s${i}`} stroke={`var(--color-s${i})`} strokeWidth={2} dot={{ r: 2 }} connectNulls isAnimationActive={false} />)}
                </LineChart>
              </ChartContainer>
              <div className="overflow-x-auto">
                <Table data-testid="compare-table">
                  <TableHeader><TableRow><TableHead>At the horizon</TableHead>
                    {d.items.map((s) => <TableHead key={s.id} className="text-right" data-testid="compare-col">{s.name}
                      <span className="block text-[11px] font-normal text-slate-400">{s.outputs!.years[s.outputs!.years.length - 1].fy}</span></TableHead>)}
                  </TableRow></TableHeader>
                  <TableBody>
                    {COMPARE_ROWS.map((k) => (
                      <TableRow key={k}><TableCell>{first.labels[k].label} <span className="text-xs text-slate-400">{first.labels[k].unit}</span></TableCell>
                        {d.items.map((s) => { const y = s.outputs!.years[s.outputs!.years.length - 1];
                          return <TableCell key={s.id} className="text-right tabular-nums">{fmtVal(y.scenario[k], first.labels[k].unit)}</TableCell>; })}
                      </TableRow>
                    ))}
                    <TableRow><TableCell>Targets met</TableCell>
                      {d.items.map((s) => <TableCell key={s.id} className="text-right tabular-nums">{s.outputs!.targets.filter((t) => t.met).length} of {s.outputs!.targets.length}</TableCell>)}</TableRow>
                    <TableRow><TableCell>Base run</TableCell>
                      {d.items.map((s) => <TableCell key={s.id} className="text-right font-mono text-xs">{s.baseFy} · {short(s.baseRunHash)}</TableCell>)}</TableRow>
                    <TableRow><TableCell>Recomputes to the same hash</TableCell>
                      {d.items.map((s) => <TableCell key={s.id} className={s.reproduced ? "text-right text-emerald-700" : "text-right font-medium text-rose-700"}>
                        {s.reproduced ? "Yes" : "No"}</TableCell>)}</TableRow>
                  </TableBody>
                </Table>
              </div>
            </CardContent></Card>
          );
        }}
      </DataState>
    </Section>
  );
}
