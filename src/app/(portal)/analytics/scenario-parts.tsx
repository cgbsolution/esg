"use client";

// WS8B — pieces shared by the scenario builder, a saved scenario and the
// side-by-side comparison: types, the year-by-year chart against targets, the
// targets list and the year table.

import { useState } from "react";
import { CartesianGrid, ComposedChart, Legend, Line, ReferenceDot, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { fmtTick, groupTrim } from "@/lib/esg/format";

export type Series =
  | "S1" | "S2_LB" | "S2_MB" | "S3" | "S12_LB" | "S12_MB" | "S123_MB" | "ENERGY_GJ" | "RE_PCT_ELEC" | "RE_PCT_ENERGY"
  | "REVENUE_INR" | "PIECES" | "INTENSITY_REV" | "INTENSITY_REV_MB" | "PER_PIECE";
type Row = Record<Series, number | null>;
export type Year = {
  fy: string; year: number; isBase: boolean; baseline: Row; scenario: Row; abated: { S1: number; S2: number; S3: number; GJ: number }; capped: string[];
};
export type Target = {
  code: string; label: string; metric: Series; fy: string; value: number; direction: string; source: string; objectiveId?: string;
  scenarioValue: number | null; gap: number | null; met: boolean;
};
export type Outputs = {
  engineVersion: number; baseFy: string; horizonYear: number; gridFactorBase: number | null; reShareBase: number | null;
  years: Year[]; targets: Target[]; notModelled: string[]; labels: Record<Series, { label: string; unit: string }>;
  assumptions: Assumptions;
};
export type Assumptions = {
  horizonYear: number; productionGrowthPct: string; turnoverGrowthPct: string;
  gridFactor: { mode: "FLAT" | "TREND" | "PATH"; trendPct?: string; path?: { year: number; value: string }[] };
  reShare: { year: number; pct: string }[]; projectIds: string[];
};
export type UsedProject = { id: string; code: string; name: string; abatementUnit: string; annualAbatement: number; scope: string | null; startYear: number; lifetimeYears: number; status: string };
export type Base = { fy: string; runId: string; runHash: string | null; runKind: string };
export type Scenario = {
  id: string; name: string; description: string | null; baseFy: string; baseRunId: string; baseRunHash: string | null; horizonYear: number;
  assumptions: Assumptions; inputsHash: string; outputsHash: string; engineVersion: number; inBoardPack: boolean; archived: boolean;
  createdAt: string | null; createdBy: string | null; projects: number; outputs?: Outputs; projectsUsed?: UsedProject[]; base?: Base;
  reproduced?: boolean; baseRunIsLatest?: boolean;
};

/** The series a person picks to chart; the rest show in the table. */
export const CHART_SERIES: Series[] = ["S12_LB", "S12_MB", "S1", "S2_LB", "S2_MB", "S3", "S123_MB", "INTENSITY_REV", "PER_PIECE", "ENERGY_GJ", "RE_PCT_ELEC"];
const TABLE_SERIES: Series[] = ["S1", "S2_LB", "S2_MB", "S3", "S12_LB", "INTENSITY_REV", "PER_PIECE", "ENERGY_GJ", "RE_PCT_ELEC"];
export const LINE_COLORS = ["#164c40", "#1f6a99", "#d9742f", "#963a6b"];

export const short = (h: string | null | undefined) => (h ? h.slice(0, 12) : "—");
const dp = (unit: string) => (unit === "%" ? 1 : unit.includes("/") ? 2 : 1);
export const fmtVal = (v: number | null | undefined, unit: string) => (v == null ? "—" : groupTrim(v, dp(unit)));

export function SeriesPicker({ value, onChange, labels }: { value: Series; onChange: (s: Series) => void; labels: Outputs["labels"] }) {
  return (
    <div className="w-72">
      <Select value={value} onValueChange={(v) => onChange(v as Series)} aria-label="Series to chart">
        {CHART_SERIES.map((k) => <SelectItem key={k} value={k}>{labels[k].label}</SelectItem>)}
      </Select>
    </div>
  );
}

/** With and without the projects, year by year, with the targets for the series as dots. */
export function ScenarioChart({ out, series }: { out: Outputs; series: Series }) {
  const lab = out.labels[series];
  const cfg: ChartConfig = {
    baseline: { label: "Without projects", color: "#778882" },
    scenario: { label: "With the chosen projects", color: "#164c40" },
  };
  const data = out.years.map((y) => ({ fy: y.fy, baseline: y.baseline[series], scenario: y.scenario[series] }));
  // Targets on the same year and value share one dot, so their labels do not overprint.
  const dots: { key: string; fy: string; value: number; met: boolean; codes: string[] }[] = [];
  for (const t of out.targets.filter((x) => x.metric === series)) {
    const d = dots.find((x) => x.fy === t.fy && Math.abs(x.value - t.value) <= Math.abs(t.value) * 0.005);
    if (d) { d.codes.push(t.code); d.met = d.met && t.met; } else dots.push({ key: t.code, fy: t.fy, value: t.value, met: t.met, codes: [t.code] });
  }
  return (
    <div data-testid="scenario-chart" data-series={series}>
      <ChartContainer config={cfg} className="h-[340px] w-full">
        <ComposedChart data={data} margin={{ top: 16, right: 24, left: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="fy" tickLine={false} axisLine={false} tickFormatter={(fy: string) => fy.replace("FY ", "")} />
          <YAxis tickLine={false} axisLine={false} width={72} tickFormatter={fmtTick}
            label={{ value: lab.unit, angle: -90, position: "insideLeft", fill: "#586a64", fontSize: 11 }} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Legend content={(p: any) => <ChartLegendContent payload={p.payload} />} />
          <Line dataKey="baseline" stroke="var(--color-baseline)" strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
          <Line dataKey="scenario" stroke="var(--color-scenario)" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
          {dots.map((t) => (
            <ReferenceDot key={t.key} x={t.fy} y={t.value} r={6} fill={t.met ? "#26844b" : "#d9742f"}
              stroke="#fff" strokeWidth={2} label={{ value: t.codes.join(", "), position: "left", fill: "#33423d", fontSize: 11 }} />
          ))}
        </ComposedChart>
      </ChartContainer>
    </div>
  );
}

export function TargetList({ out }: { out: Outputs }) {
  if (!out.targets.length) return <p className="text-sm text-slate-500">No target falls inside this horizon for a series the scenario projects.</p>;
  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200" data-testid="scenario-targets">
      {out.targets.map((t) => {
        const unit = out.labels[t.metric]?.unit ?? "";
        return (
          <li key={t.code} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-sm" data-testid="scenario-target" data-met={t.met ? "yes" : "no"}>
            <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
              t.met ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-amber-200")}>{t.met ? "Met" : "Missed"}</span>
            <span className="font-medium text-slate-900">{t.code}</span>
            <span className="text-slate-700">{t.label}</span>
            <span className="text-xs text-slate-500">{t.source} · {out.labels[t.metric]?.label} by {t.fy}</span>
            <span className="ml-auto tabular-nums text-slate-700">
              target {fmtVal(t.value, unit)} · scenario {fmtVal(t.scenarioValue, unit)} {unit}
              {t.gap != null && <span className={cn("ml-2 font-medium", t.met ? "text-emerald-700" : "text-rose-700")}>
                ({t.gap > 0 ? "+" : ""}{fmtVal(t.gap, unit)})</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function YearTable({ out }: { out: Outputs }) {
  const [which, setWhich] = useState<"scenario" | "baseline">("scenario");
  return (
    <div className="space-y-2">
      <div className="inline-flex rounded-md border border-slate-300 p-0.5 text-sm" role="radiogroup" aria-label="Figures shown">
        {(["scenario", "baseline"] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={which === k} onClick={() => setWhich(k)}
            className={cn("rounded px-3 py-1", which === k ? "bg-primary-700 text-white" : "text-slate-600 hover:text-slate-900")}>
            {k === "scenario" ? "With the projects" : "Without projects"}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <Table data-testid="scenario-years">
          <TableHeader><TableRow>
            <TableHead>Year</TableHead>
            {TABLE_SERIES.map((k) => <TableHead key={k} className="text-right">{out.labels[k].label}<span className="block text-[11px] font-normal text-slate-400">{out.labels[k].unit}</span></TableHead>)}
            {which === "scenario" && <TableHead className="text-right">Cut that year<span className="block text-[11px] font-normal text-slate-400">tCO2e</span></TableHead>}
          </TableRow></TableHeader>
          <TableBody>
            {out.years.map((y) => (
              <TableRow key={y.fy} data-testid="scenario-year" data-fy={y.fy}>
                <TableCell className="whitespace-nowrap font-medium">{y.fy}{y.isBase && <span className="ml-1 text-xs font-normal text-slate-500">base</span>}</TableCell>
                {TABLE_SERIES.map((k) => <TableCell key={k} className="text-right tabular-nums" data-series={k}>{fmtVal(y[which][k], out.labels[k].unit)}</TableCell>)}
                {which === "scenario" && <TableCell className="text-right tabular-nums">
                  {fmtVal(y.abated.S1 + y.abated.S2 + y.abated.S3, "tCO2e")}{y.capped.length > 0 && <span className="ml-1 text-xs text-amber-700" title="A cut was larger than what was left; it stops at zero.">capped</span>}
                </TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export function describeAssumptions(a: Assumptions): string[] {
  const g = a.gridFactor;
  const grid = g.mode === "FLAT" ? "Grid factor held at the base year's"
    : g.mode === "TREND" ? `Grid factor changes ${groupTrim(Number(g.trendPct ?? 0), 2)} % a year`
    : `Grid factor follows ${(g.path ?? []).map((p) => `${groupTrim(Number(p.value), 3)} by ${p.year}`).join(", ")}`;
  return [
    `Production grows ${groupTrim(Number(a.productionGrowthPct), 2)} % a year; turnover ${groupTrim(Number(a.turnoverGrowthPct), 2)} % a year`,
    grid,
    a.reShare.length ? `Renewable electricity ${a.reShare.map((r) => `${groupTrim(Number(r.pct), 1)} % by ${r.year}`).join(", ")}` : "Renewable share held at the base year's",
    `${a.projectIds.length} project${a.projectIds.length === 1 ? "" : "s"} switched on`,
  ];
}
