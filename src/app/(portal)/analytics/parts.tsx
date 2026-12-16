"use client";

// WS8 — shared pieces of the analytics screens: types, the abatement cost curve
// (variable-width bars, drawn here because no chart library bar has a width).

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { fmtInr, groupTrim } from "@/lib/esg/format";

export type Validation = "VALIDATED" | "PENDING_VALIDATION" | "REJECTED" | "NOT_CLAIMED";
export type Project = {
  id: string; code: string; name: string; lever: string; leverLabel: string; plantId: string | null; siteCode: string | null; siteName: string | null;
  scope: string | null; capexInr: number; opexDeltaInr: number; annualAbatement: number; abatementUnit: string; lifetimeYears: number; startYear: number;
  status: string; objectiveId: string | null; benefitId: string | null; source: string; needsSourceCheck: boolean; note: string | null;
  costPerUnit: number | null; npvInr: number; validation: Validation; objective: { id: string; code: string; name: string; missionId: string } | null;
};
export type Bar = {
  id: string; name: string; annual: number; cost: number; npv: number; x0: number; x1: number; code: string; lever: string; leverLabel: string;
  siteCode: string | null; status: string; validation: Validation; objective: Project["objective"]; capexInr: number; opexDeltaInr: number;
  lifetimeYears: number; startYear: number; scope: string | null;
};
export type Curve = {
  unit: string; rate: number; bars: Bar[]; skipped: { id: string; name: string; reason: string }[]; totalAnnual: number; payingForItself: number;
  discountRatePct: number; carbonPriceInr: number | null; method: string;
};
export type Setup = {
  discountRatePct: number; carbonPriceInr: number | null; gridTrendPct: number | null; levers: { code: string; label: string }[]; statuses: string[];
  units: string[]; scopes: string[]; sites: { id: string; code: string; name: string }[]; objectives: { id: string; code: string; name: string }[];
  benefits: { id: string; projectNo: string; title: string; status: string }[]; canEdit: boolean;
};

export const STATUS_LABEL: Record<string, string> = {
  IDEA: "Idea", PLANNED: "Planned", APPROVED: "Approved", IN_PROGRESS: "In progress", DONE: "Done", DROPPED: "Dropped",
};
export const VALIDATION_LABEL: Record<Validation, string> = {
  VALIDATED: "Savings validated", PENDING_VALIDATION: "Savings awaiting validation", REJECTED: "Savings rejected", NOT_CLAIMED: "No savings claimed yet",
};
export const VALIDATION_TONE: Record<Validation, string> = {
  VALIDATED: "bg-emerald-50 text-emerald-800 ring-emerald-200", PENDING_VALIDATION: "bg-amber-50 text-amber-800 ring-amber-200",
  REJECTED: "bg-rose-50 text-rose-800 ring-rose-200", NOT_CLAIMED: "bg-slate-50 text-slate-600 ring-slate-200",
};

export function ValidationBadge({ v }: { v: Validation }) {
  return <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", VALIDATION_TONE[v])}>{VALIDATION_LABEL[v]}</span>;
}

export const fmtCost = (n: number | null | undefined) => (n == null ? "—" : `${n < 0 ? "−" : ""}${fmtInr(Math.abs(n))}`);
export const fmtQty = (n: number | null | undefined, d = 1) => (n == null ? "—" : groupTrim(n, d));

/** Width is the yearly abatement, height the cost per unit; cheapest first. */
export function MaccChart({ curve, selected, onSelect }: { curve: Curve; selected: string | null; onSelect: (id: string | null) => void }) {
  const W = 1000, H = 380, L = 84, R = 16, T = 16, B = 44;
  const [hover, setHover] = useState<string | null>(null);
  const geo = useMemo(() => {
    const total = curve.bars.length ? curve.bars[curve.bars.length - 1].x1 : 1;
    const costs = curve.bars.map((b) => b.cost);
    const top = Math.max(0, ...costs, curve.carbonPriceInr ?? 0);
    const bottom = Math.min(0, ...costs);
    const pad = (top - bottom || 1) * 0.08;
    const y0 = top + pad, y1 = bottom - (bottom < 0 ? pad : 0);
    const sx = (v: number) => L + (v / (total || 1)) * (W - L - R);
    const sy = (v: number) => T + ((y0 - v) / (y0 - y1 || 1)) * (H - T - B);
    const ticks = niceTicks(y1, y0, 5);
    const xticks = niceTicks(0, total, 5).filter((v) => v >= 0 && v <= total);
    return { sx, sy, ticks, xticks, total };
  }, [curve]);
  const active = curve.bars.find((b) => b.id === (hover ?? selected));
  return (
    <figure className="space-y-2" data-testid="macc-chart">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img"
        aria-label={`Abatement cost curve: ${curve.bars.length} projects, ${groupTrim(geo.total, 1)} ${curve.unit} a year in all`}>
        {geo.ticks.map((t) => (
          <g key={`y${t}`}>
            <line x1={L} x2={W - R} y1={geo.sy(t)} y2={geo.sy(t)} className={t === 0 ? "stroke-slate-400" : "stroke-slate-200"} strokeWidth={t === 0 ? 1.2 : 1} />
            <text x={L - 8} y={geo.sy(t) + 4} textAnchor="end" className="fill-slate-500 text-[11px]">{compactInr(t)}</text>
          </g>
        ))}
        {geo.xticks.map((t) => (
          <text key={`x${t}`} x={geo.sx(t)} y={H - B + 18} textAnchor="middle" className="fill-slate-500 text-[11px]">{groupTrim(t, 0)}</text>
        ))}
        <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" className="fill-slate-600 text-[12px]">{`Abatement a year (${curve.unit}), cheapest first`}</text>
        <text x={14} y={(T + H - B) / 2} textAnchor="middle" transform={`rotate(-90 14 ${(T + H - B) / 2})`} className="fill-slate-600 text-[12px]">
          {`₹ per ${curve.unit}`}
        </text>
        {curve.bars.map((b) => {
          const x = geo.sx(b.x0), w = Math.max(1.5, geo.sx(b.x1) - geo.sx(b.x0) - 1);
          const yTop = geo.sy(Math.max(0, b.cost)), yBot = geo.sy(Math.min(0, b.cost));
          const on = b.id === (hover ?? selected);
          return (
            <rect key={b.id} x={x} y={yTop} width={w} height={Math.max(1, yBot - yTop)} rx={1.5}
              className={cn("cursor-pointer transition-opacity", b.cost < 0 ? "fill-emerald-500" : "fill-river-500", on ? "opacity-100" : "opacity-80 hover:opacity-100",
                on && "stroke-slate-900")}
              strokeWidth={on ? 1.5 : 0} tabIndex={0} role="button" aria-label={`${b.code} ${b.name}: ${fmtCost(b.cost)} per ${curve.unit}, ${groupTrim(b.annual, 1)} ${curve.unit} a year`}
              data-testid="macc-bar" data-cost={b.cost} data-id={b.id}
              onMouseEnter={() => setHover(b.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(b.id)} onBlur={() => setHover(null)}
              onClick={() => onSelect(selected === b.id ? null : b.id)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(selected === b.id ? null : b.id); } }} />
          );
        })}
        {curve.carbonPriceInr != null && (
          <g data-testid="macc-carbon-price">
            <line x1={L} x2={W - R} y1={geo.sy(curve.carbonPriceInr)} y2={geo.sy(curve.carbonPriceInr)} className="stroke-rose-500" strokeDasharray="6 4" strokeWidth={1.5} />
            <text x={W - R - 4} y={geo.sy(curve.carbonPriceInr) - 6} textAnchor="end" className="fill-rose-700 text-[11px]">
              {`Internal carbon price ${compactInr(curve.carbonPriceInr)}`}
            </text>
          </g>
        )}
      </svg>
      <figcaption className="flex min-h-[2.5rem] flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600" aria-live="polite">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />Saves money over its life</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-river-500" />Costs money per {curve.unit}</span>
        {active && (
          <span className="font-medium text-slate-800" data-testid="macc-active">
            {active.code} {active.name}: {fmtCost(active.cost)} per {curve.unit} · {groupTrim(active.annual, 1)} {curve.unit} a year · {active.siteCode ?? "company-wide"}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

function compactInr(v: number): string {
  const a = Math.abs(v), s = v < 0 ? "−" : "";
  if (a >= 1e7) return `${s}₹${groupTrim(a / 1e7, 1)} cr`;
  if (a >= 1e5) return `${s}₹${groupTrim(a / 1e5, 1)} L`;
  return `${s}₹${groupTrim(a, 0)}`;
}

function niceTicks(lo: number, hi: number, n: number): number[] {
  if (hi === lo) return [lo];
  const raw = (hi - lo) / n;
  const p = Math.pow(10, Math.floor(Math.log10(Math.abs(raw))));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? 10 * p;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.abs(v) < 1e-9 ? 0 : v);
  return out;
}
