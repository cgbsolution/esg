"use client";

// WS5 — the board paper (behind ff_board_v2): a headline written from facts (an AI
// rewording is shown only when every number in it is one of the facts'), KPI tiles
// with the mission glide path and status, intensity three ways, why each figure
// moved (activity, site mix, intensity), the new tiles, and the board pack PDF in
// which every figure names its calculation run.

import Link from "next/link";
import { type ReactNode, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, Droplets, FileText, MinusCircle, Sparkles, XCircle } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, XAxis, YAxis } from "recharts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionError, useAction } from "@/components/esg/core";
import { useEsgMe } from "@/components/esg/esg-provider";
import { AiBadge, DataState, LineageValue, Spinner } from "@/components/esg/ui";
import { esgApi, esgDownload, useEsg } from "@/lib/esg/api";
import { fmtDateTime, fmtPct, fmtShare, fmtTick, fmtValue, groupTrim, shortHash } from "@/lib/esg/format";
import { cn } from "@/lib/utils";

// ── types ────────────────────────────────────────────────────────────────────
export type Src = { origin: string; label: string; n: number };
/** "180 records: 120 from SafeOps360, 60 from the monthly safety return". */
function sourcesText(records: number, sources: Src[] | undefined, fromSafeOps: number): string {
  if (!sources) return `${fromSafeOps} of ${records} records from SafeOps360`;
  const parts = sources.filter((x) => x.n > 0).map((x) => `${x.n} from ${x.label}`);
  return `${records} record${records === 1 ? "" : "s"}${parts.length ? `: ${parts.join(", ")}` : ""}`;
}
type Fig = {
  value: number | null; unit: string; fy: string; resultId: string | null; resultCode: string | null; runId: string; runHash: string | null;
  computable: boolean; note: string | null; derived?: boolean; formula?: string;
} | null;
type Target = {
  objectiveCode: string; objectiveName: string; missionCode: string; metricCode: string; metricLabel: string; unit: string; direction: string;
  baselineYear: string; baselineValue: number; targetYear: string; targetValue: number; glideFy: string; glideValue: number;
  expectedPct: number; progressPct: number | null; status: "GREEN" | "AMBER" | "RED" | "NOT_TRACKED"; statusLabel: string;
  targetStatus?: string; statusRule?: string;
} | null;
type Intensity = { key: "REV" | "PPP" | "PIECE"; label: string; short: string; current: Fig; prior: Fig; yoyPct: number | null;
  factor?: { value: number; unit: string; citation: string; setCode: string; setVersion: number } | null };
export type Decomposition = {
  kpi: string; label: string; unit: string; basis: string; level: "COMPANY" | "SITE"; available: boolean; reason?: string; note?: string;
  activityLabel: string; intensityLabel: string; fy: string; compareFy: string; runs: Record<string, string | null>;
  before: number; after: number; change: number; changePct: number | null; activityChangePct: number | null; intensityChangePct: number | null;
  effects: Record<"activity" | "mix" | "intensity" | "other", number | null>; residual: number; sites?: { inBoth: number; other: number };
};
type Tile = {
  kind: string; code: string; label: string; unit: string; betterWhen: string; current: Fig; prior: Fig; yoyPct: number | null; trend: string | null;
  target: Target; intensity?: Intensity[]; decomposition?: Decomposition;
  supplierSpecific?: Fig; electricityKwh?: { grid: number; ppa: number; solar: number }; energyShare?: Fig;
  bySource?: { key: string; label: string; kl: number; sharePct: number | null }[]; sourceNote?: string;
  waterStress?: { flag: boolean; sitesFlagged: number; sitesAssessed: number; withdrawalKl: number; sharePct: number | null; basis: string };
  recovered?: Fig; disposed?: Fig; recoveredPct?: number | null; notSplit?: number | null;
  feed?: { linked: boolean; records: number; fromSafeOps: number; sources?: Src[]; lastSyncAt: string | null; lastSyncStatus: string | null;
    yearToDate: { fy: string; figure: Fig; records: number; fromSafeOps: number; sources?: Src[] } | null };
  byGroup?: { group: string; label: string; pct: number | null }[];
};
type Narrative = {
  text: string; template: string; shown: "TEMPLATE" | "POLISHED"; factsHash: string;
  lastAttempt: { id: string; at: string | null; shown: string; rejected: string | null; unknownNumbers: string[]; provider: string | null; current: boolean } | null;
};
type Paper = {
  fy: string; compareFy: string; basis: "TURNOVER" | "PRODUCTION"; companyName: string; canPolish: boolean; aiEnabled: boolean;
  runs: { fy: string; runId: string; runHash: string; kind: string; title: string | null }[];
  narrative: Narrative; tiles: Tile[]; decompositions: Record<string, Decomposition>;
  scenarios: { id: string; name: string; baseFy: string; lastFy: string; baseline: number | null; scenario: number | null; reproduced: boolean; outputsHash: string }[];
  packs: { id: string; sha256: string; pages: number; createdAt: string | null; createdBy: string | null; narrativeShown: string; basis: string }[];
};

// ── colours: totals neutral, added clay, removed river (validated as a pair) ──
const UP = "#d9742f";
const DOWN = "#1f74a8";
const TOTAL = "#64748b";
const EFFECT_LABEL: Record<string, string> = { activity: "Activity", mix: "Site mix", intensity: "Intensity", other: "Other sites" };

export function StatusPill({ target }: { target: Target }) {
  if (!target) return <span className="text-xs text-slate-500" data-status="NONE">No target set for this figure</span>;
  const tone = { GREEN: "border-emerald-300 bg-emerald-50 text-emerald-800", AMBER: "border-amber-300 bg-amber-50 text-amber-900",
    RED: "border-rose-300 bg-rose-50 text-rose-800", NOT_TRACKED: "border-slate-300 bg-slate-50 text-slate-700" }[target.status];
  const Icon = { GREEN: CheckCircle2, AMBER: AlertTriangle, RED: XCircle, NOT_TRACKED: MinusCircle }[target.status];
  return (
    <span title={target.statusRule} aria-label={target.statusRule ? `${target.statusLabel}. ${target.statusRule}` : target.statusLabel}
          className="inline-flex cursor-help" data-testid="target-status" data-target-status={target.targetStatus}>
      <Badge className={tone} data-status={target.status}><Icon className="h-3 w-3" aria-hidden />{target.statusLabel}</Badge>
    </span>
  );
}

function TargetLine({ t }: { t: Target }) {
  if (!t) return <p className="mt-2 text-xs text-slate-500" data-testid="target-none">No target set for this figure.</p>;
  return (
    <div className="mt-2 space-y-1" data-testid="tile-target">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
        <StatusPill target={t} />
        <span>Glide path {t.glideFy}: <span className="font-semibold tabular-nums text-slate-800">{fmtValue(t.glideValue, t.unit)}</span></span>
      </div>
      <p className="text-[11.5px] text-slate-500">{t.missionCode} · {t.objectiveName}: {fmtValue(t.baselineValue, t.unit)} in {t.baselineYear} to {fmtValue(t.targetValue, t.unit)} by {t.targetYear}</p>
    </div>
  );
}

function Yoy({ tile }: { tile: Pick<Tile, "yoyPct" | "trend" | "prior"> & { unit: string; code?: string } }) {
  if (tile.yoyPct === null) return <span className="text-slate-500">No comparable figure</span>;
  const tone = tile.trend === "IMPROVING" ? "text-emerald-700" : tile.trend === "WORSENING" ? "text-rose-700" : "text-slate-500";
  return <span className={tone}>{fmtPct(tile.yoyPct)} vs {fmtValue(tile.prior?.value, tile.unit, true, tile.code)}</span>;
}

function FigValue({ fig, code, className }: { fig: Fig; code?: string; className?: string }) {
  if (!fig) return <span className="text-sm italic text-slate-500">Not calculated</span>;
  return <LineageValue resultId={fig.resultId} value={fig.value} unit={fig.unit} computable={fig.computable && fig.value !== null} note={fig.note ?? fig.formula} className={className} />;
}

// ── the paper ────────────────────────────────────────────────────────────────
export function BoardPaper({ fy, compare }: { fy: string; compare: string | null }) {
  const [basis, setBasis] = useState<"TURNOVER" | "PRODUCTION">("TURNOVER");
  const [variant, setVariant] = useState<"REV" | "PPP" | "PIECE">("REV");
  const q = new URLSearchParams({ fy, basis, ...(compare ? { compare } : {}) }).toString();
  const paper = useEsg<Paper>(`/board/paper?${q}`);
  const act = useAction();

  return (
    <DataState state={paper} rows={8}>
      {(p) => (
        <div className="space-y-6" data-testid="board-paper">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-500">Board paper · {p.fy} vs {p.compareFy}</h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-slate-300 p-0.5" role="group" aria-label="Split the change by" data-testid="basis-toggle">
                {(["TURNOVER", "PRODUCTION"] as const).map((b) => (
                  <button key={b} type="button" onClick={() => setBasis(b)} aria-pressed={basis === b} data-basis={b}
                    className={cn("rounded px-2.5 py-1 text-[13px] font-medium", basis === b ? "bg-primary-700 text-white" : "text-slate-600 hover:bg-slate-100")}>
                    {b === "TURNOVER" ? "By turnover" : "By production, site by site"}
                  </button>
                ))}
              </div>
              <Select value={variant} onValueChange={(v) => setVariant(v as typeof variant)} aria-label="Intensity shown on the tiles" className="w-full sm:w-60">
                <SelectItem value="REV">Intensity per ₹ crore</SelectItem>
                <SelectItem value="PPP">Intensity per USD mn (PPP)</SelectItem>
                <SelectItem value="PIECE">Intensity per piece</SelectItem>
              </Select>
              <Button variant="outline" disabled={act.busy === "pack"} data-testid="pack-download"
                onClick={() => act.run("pack", async () => { await esgDownload(`/board/pack.pdf?${q}`, `board-pack-${p.fy.replace(" ", "")}.pdf`); paper.reload(); })}>
                {act.busy === "pack" ? <Spinner /> : <Download className="h-4 w-4" />}Board pack (PDF)
              </Button>
            </div>
          </div>
          <ActionError error={act.error} />

          <NarrativeCard p={p} q={{ fy: p.fy, compare, basis }} onDone={paper.reload} />

          <section className="grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-4" data-testid="board-kpis-v2">
            {p.tiles.filter((t) => t.kind === "DECOMPOSED").map((t) => {
              const v = t.intensity?.find((i) => i.key === variant);
              return (
                <div key={t.code} className="border-t-2 border-slate-900 pt-2.5" data-testid={`tile-${t.code}`}>
                  <p className="text-[13px] font-medium text-slate-600">{t.label}</p>
                  <p className="mt-1.5 text-[25px] font-bold leading-tight tracking-[-0.02em]"><FigValue fig={t.current} className="font-bold" /></p>
                  <p className="mt-1 text-[13px]"><Yoy tile={t} /></p>
                  {v && (
                    <p className="mt-1.5 text-[13px] text-slate-600" data-testid="tile-intensity" data-variant={v.key}>
                      <FigValue fig={v.current} className="text-[13px] font-semibold" />
                      {v.yoyPct !== null && <span className={cn("ml-1", v.yoyPct < 0 ? "text-emerald-700" : v.yoyPct > 0 ? "text-rose-700" : "text-slate-500")}>{fmtPct(v.yoyPct)}</span>}
                      {v.factor && <span className="block text-[11.5px] text-slate-500">PPP {groupTrim(v.factor.value, 2)} {v.factor.unit} · {v.factor.setCode} v{v.factor.setVersion} · {v.factor.citation}</span>}
                      {v.current?.derived && <span className="block text-[11.5px] text-slate-500">Worked out: {v.current.formula}</span>}
                    </p>
                  )}
                  <TargetLine t={t.target} />
                </div>
              );
            })}
          </section>

          <WhyItMoved p={p} />
          <MoreTiles tiles={p.tiles} />

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Scenarios in the board pack</CardTitle>
                <CardDescription>Chosen on each scenario&apos;s page; recomputed from their stored inputs when the paper is read.</CardDescription>
              </CardHeader>
              <CardContent data-testid="board-scenarios">
                {p.scenarios.length === 0 ? <p className="text-sm text-slate-500">None. Open a scenario and switch on &ldquo;Include in the board pack&rdquo;.</p> : (
                  <ul className="divide-y divide-slate-100">
                    {p.scenarios.map((s) => (
                      <li key={s.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                        <div>
                          <Link href={`/analytics/scenarios/${s.id}`} className="font-medium text-slate-900 hover:underline">{s.name}</Link>
                          <p className="text-xs text-slate-500">{s.baseFy} to {s.lastFy}: Scope 1+2 {fmtValue(s.scenario, "tCO2e")} with the projects, {fmtValue(s.baseline, "tCO2e")} without</p>
                        </div>
                        {s.reproduced ? <Badge className="border-emerald-300 bg-emerald-50 text-emerald-800"><CheckCircle2 className="h-3 w-3" />Reproduced</Badge>
                          : <Badge className="border-rose-300 bg-rose-50 text-rose-800"><XCircle className="h-3 w-3" />Differs</Badge>}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Board packs exported for {p.fy}</CardTitle>
                <CardDescription>Each is kept with its SHA-256 and the runs its figures came from: {p.runs.map((r) => `${r.fy} ${shortHash(r.runHash)}`).join(" · ")}</CardDescription>
              </CardHeader>
              <CardContent data-testid="board-packs">
                {p.packs.length === 0 ? <p className="text-sm text-slate-500">No pack exported yet.</p> : (
                  <ul className="divide-y divide-slate-100 text-sm">
                    {p.packs.map((k) => (
                      <li key={k.id} className="flex items-center justify-between gap-3 py-2">
                        <span className="flex items-center gap-2"><FileText className="h-4 w-4 text-slate-400" />{fmtDateTime(k.createdAt)}{k.createdBy ? ` · ${k.createdBy}` : ""}</span>
                        <span className="text-xs tabular-nums text-slate-500">{k.pages} pages · {k.basis === "TURNOVER" ? "by turnover" : "by production"} · {shortHash(k.sha256)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </DataState>
  );
}

function NarrativeCard({ p, q, onDone }: { p: Paper; q: { fy: string; compare: string | null; basis: string }; onDone: () => void }) {
  const { has } = useEsgMe();
  const act = useAction();
  const n = p.narrative;
  const last = n.lastAttempt;
  return (
    <Card data-testid="board-narrative" data-shown={n.shown}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0 pb-2">
        <div>
          <CardTitle className="flex items-center gap-2 text-sm">
            Headline
            {n.shown === "POLISHED" ? <AiBadge label="AI-reworded, numbers checked" /> : <Badge className="border-slate-300 bg-slate-50 text-slate-700">Template</Badge>}
          </CardTitle>
          <CardDescription className="mt-1">
            {n.shown === "POLISHED" ? "Reworded by AI from the facts; every number in it is one of the facts'." : "Written from the facts: the decomposition, missions, the close and assurance queries."}
          </CardDescription>
        </div>
        {p.canPolish && has("ESG.EXEC") && (
          <Button size="sm" variant="outline" disabled={!!act.busy} data-testid="polish-button"
            onClick={() => act.run("polish", async () => { await esgApi("/board/narrative/polish", { method: "POST", json: q }); onDone(); })}>
            {act.busy ? <Spinner /> : <Sparkles className="h-4 w-4" />}Reword with AI
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="measure text-[17px] leading-relaxed text-slate-900" data-testid="narrative-text">{n.text}</p>
        {last && last.current && last.rejected && (
          <Alert data-testid="polish-rejected">
            <AlertTriangle />
            <div>
              <AlertTitle>The AI&apos;s rewording was not used</AlertTitle>
              <AlertDescription>
                {last.rejected}{last.unknownNumbers.length > 0 && <> Not in the facts: <span className="font-semibold">{last.unknownNumbers.join(", ")}</span>.</>} The template is shown instead.
              </AlertDescription>
            </div>
          </Alert>
        )}
        <ActionError error={act.error} />
      </CardContent>
    </Card>
  );
}

// ── why it moved ─────────────────────────────────────────────────────────────
type Step = { step: string; base: number; delta: number; value: number; kind: "total" | "up" | "down" };

export function steps(d: Decomposition): { rows: Step[]; floor: number; hi: number } {
  const rows: Step[] = [{ step: "Before", base: 0, delta: d.before, value: d.before, kind: "total" }];
  let run = d.before;
  for (const k of ["activity", "mix", "intensity", "other"] as const) {
    const v = d.effects[k];
    if (v === null || v === undefined) continue;
    rows.push({ step: EFFECT_LABEL[k], base: Math.min(run, run + v), delta: Math.abs(v), value: v, kind: v >= 0 ? "up" : "down" });
    run += v;
  }
  rows.push({ step: "After", base: 0, delta: d.after, value: d.after, kind: "total" });
  const ends = rows.flatMap((r) => (r.kind === "total" ? [r.value] : [r.base, r.base + r.delta]));
  const lo = Math.min(...ends);
  const hi = Math.max(...ends);
  const span = hi - lo || Math.abs(hi) || 1;
  const raw = Math.max(0, lo - span * 0.6);
  const mag = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, raw))) - 1);
  return { rows, floor: Math.floor(raw / mag) * mag, hi: hi + span * 0.08 };
}

function WaterfallTip({ active, payload, unit }: { active?: boolean; payload?: { payload: Step }[]; unit: string }) {
  if (!active || !payload?.length) return null;
  const s = payload[0].payload;
  return (
    <div className="rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] shadow-pop">
      <p className="font-semibold text-slate-700">{s.step}</p>
      <p className="tabular-nums text-slate-800">{s.kind === "total" ? fmtValue(s.value, unit) : `${s.value > 0 ? "+" : ""}${groupTrim(s.value, 1)} ${unit}`}</p>
    </div>
  );
}

export function Waterfall({ d, height = 260 }: { d: Decomposition; height?: number }) {
  const { rows, floor, hi } = steps(d);
  const cfg: ChartConfig = { delta: { label: d.label } };
  return (
    <div data-testid="waterfall" data-kpi={d.kpi}>
      <ChartContainer config={cfg} className="w-full" style={{ height }}>
        <BarChart data={rows} margin={{ top: 22, right: 8, left: 8, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} />
          <XAxis dataKey="step" tickLine={false} axisLine={false} />
          <YAxis tickLine={false} axisLine={false} width={72} domain={[floor, hi]} allowDataOverflow tickFormatter={fmtTick} />
          <ChartTooltip cursor={{ fill: "rgba(100,116,139,0.08)" }} content={<WaterfallTip unit={d.unit} />} />
          <Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />
          <Bar dataKey="delta" stackId="w" radius={[4, 4, 4, 4]} isAnimationActive={false}>
            {rows.map((r) => <Cell key={r.step} fill={r.kind === "total" ? TOTAL : r.kind === "up" ? UP : DOWN} />)}
            <LabelList dataKey="value" position="top" className="fill-slate-700 text-[11.5px] tabular-nums"
              formatter={(v: unknown) => groupTrim(Number(v), 1)} />
          </Bar>
        </BarChart>
      </ChartContainer>
      <p className="mt-1 text-[11.5px] text-slate-500">The axis starts at {groupTrim(floor, 0)}, not zero. Orange added to {d.label.toLowerCase()}, blue took it off; grey are the two years&apos; totals.</p>
    </div>
  );
}

export function EffectsTable({ d }: { d: Decomposition }) {
  const parts = (["activity", "mix", "intensity", "other"] as const).filter((k) => d.effects[k] !== null && d.effects[k] !== undefined);
  return (
    <Table data-testid="effects-table">
      <TableHeader>
        <TableRow><TableHead>Step</TableHead><TableHead className="text-right">{d.unit}</TableHead></TableRow>
      </TableHeader>
      <TableBody>
        <TableRow><TableCell>{d.compareFy}</TableCell><TableCell className="text-right tabular-nums">{groupTrim(d.before, 1)}</TableCell></TableRow>
        {parts.map((k) => (
          <TableRow key={k} data-testid={`effect-${k}`}>
            <TableCell>{EFFECT_LABEL[k]}{k === "activity" ? ` (${d.activityLabel} ${fmtPct(d.activityChangePct)})` : k === "intensity" ? ` (${d.intensityLabel} ${fmtPct(d.intensityChangePct)})` : ""}</TableCell>
            <TableCell className="text-right tabular-nums" data-value={d.effects[k]!}>{d.effects[k]! > 0 ? "+" : ""}{groupTrim(d.effects[k]!, 1)}</TableCell>
          </TableRow>
        ))}
        <TableRow className="font-semibold"><TableCell>{d.fy}</TableCell><TableCell className="text-right tabular-nums">{groupTrim(d.after, 1)}</TableCell></TableRow>
      </TableBody>
    </Table>
  );
}

function WhyItMoved({ p }: { p: Paper }) {
  const codes = Object.keys(p.decompositions);
  const [code, setCode] = useState(codes[0]);
  const d = p.decompositions[code] ?? p.decompositions[codes[0]];
  return (
    <Card data-testid="why-it-moved">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0 pb-2">
        <div>
          <CardTitle className="text-sm">Why it moved · {p.compareFy} to {p.fy}</CardTitle>
          <CardDescription className="mt-1">
            {p.basis === "TURNOVER" ? "The change split into what turnover did and what intensity per ₹ crore did (LMDI)."
              : "The change split into total production, production moving between sites, and each site's intensity per piece (LMDI)."}
          </CardDescription>
        </div>
        <Select value={code} onValueChange={setCode} aria-label="Figure to explain" className="w-full sm:w-64">
          {codes.map((c) => <SelectItem key={c} value={c}>{p.decompositions[c].label}</SelectItem>)}
        </Select>
      </CardHeader>
      <CardContent>
        {!d.available ? <p className="text-sm text-slate-500">{d.reason}</p> : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Waterfall d={d} />
            <div className="space-y-2">
              <EffectsTable d={d} />
              {d.note && <p className="text-xs text-slate-500">{d.note}</p>}
              {d.sites && <p className="text-xs text-slate-500">{d.sites.inBoth} sites produced in both years; {d.sites.other} other sites are shown together.</p>}
              <p className="text-xs text-slate-500">Run {shortHash(d.runs[d.fy])}{d.runs[d.compareFy] !== d.runs[d.fy] ? ` and ${shortHash(d.runs[d.compareFy])}` : ""}.</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── the new tiles ────────────────────────────────────────────────────────────
function MiniTile({ t, children }: { t: Tile; children?: ReactNode }) {
  return (
    <div className="border-t-2 border-slate-900 pt-2.5" data-testid={`tile-${t.code}`}>
      <p className="text-[13px] font-medium text-slate-600">{t.label}</p>
      <p className="mt-1.5 text-[22px] font-bold leading-tight tracking-[-0.02em]"><FigValue fig={t.current} code={t.code} className="font-bold" /></p>
      <p className="mt-1 text-[13px]"><Yoy tile={{ ...t, code: t.code }} /></p>
      {children}
      <TargetLine t={t.target} />
    </div>
  );
}

function Bar2({ parts }: { parts: { label: string; value: number; colour: string }[] }) {
  const total = parts.reduce((a, b) => a + b.value, 0) || 1;
  return (
    <div className="mt-2 flex h-2 w-full gap-[2px] overflow-hidden rounded-sm" aria-hidden>
      {parts.filter((x) => x.value > 0).map((x) => <span key={x.label} style={{ width: `${(x.value / total) * 100}%`, background: x.colour }} />)}
    </div>
  );
}

function MoreTiles({ tiles }: { tiles: Tile[] }) {
  const by = Object.fromEntries(tiles.map((t) => [t.kind, t]));
  const s3 = by.SCOPE3, re = by.RE_ELECTRICITY, w = by.WATER_SOURCES, ws = by.WASTE_SPLIT, lt = by.LTIFR, women = by.BASIC, wg = by.WAGES;
  return (
    <section className="grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-4" data-testid="board-more-tiles">
      {s3 && (
        <MiniTile t={s3}>
          <p className="mt-1.5 text-[13px] text-slate-600"><FigValue fig={s3.supplierSpecific ?? null} className="text-[13px] font-semibold" /> from supplier-specific data</p>
        </MiniTile>
      )}
      {re && (
        <MiniTile t={re}>
          {re.electricityKwh && (
            <>
              <Bar2 parts={[{ label: "PPA", value: re.electricityKwh.ppa, colour: "#2c7462" }, { label: "Solar", value: re.electricityKwh.solar, colour: "#4f9280" }, { label: "Grid", value: re.electricityKwh.grid, colour: "#cbd5e1" }]} />
              <p className="mt-1 text-[11.5px] text-slate-500">PPA {groupTrim(re.electricityKwh.ppa / 1e6, 2)} GWh · solar {groupTrim(re.electricityKwh.solar / 1e6, 2)} GWh · grid {groupTrim(re.electricityKwh.grid / 1e6, 2)} GWh</p>
            </>
          )}
          <p className="text-[11.5px] text-slate-500">Renewable share of all energy: <FigValue fig={re.energyShare ?? null} className="text-[11.5px]" /></p>
        </MiniTile>
      )}
      {w && (
        <MiniTile t={w}>
          <ul className="mt-2 space-y-0.5 text-[12.5px]" data-testid="water-sources">
            {w.bySource?.map((s) => (
              <li key={s.key} className="flex justify-between gap-2" data-source={s.key}>
                <span className="text-slate-600">{s.label}</span>
                <span className="tabular-nums text-slate-800">{groupTrim(s.kl, 0)} kL · {fmtShare(s.sharePct)}</span>
              </li>
            ))}
          </ul>
          {w.waterStress && (
            <p className={cn("mt-1.5 flex items-start gap-1 text-[12px]", w.waterStress.flag ? "text-amber-900" : "text-slate-500")} data-testid="water-stress" data-flag={String(w.waterStress.flag)} title={w.waterStress.basis}>
              <Droplets className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              {w.waterStress.flag ? `Water stress: ${w.waterStress.sitesFlagged} of ${w.waterStress.sitesAssessed} sites, ${fmtShare(w.waterStress.sharePct)} of withdrawal` : "No site in a water-stressed area"}
            </p>
          )}
        </MiniTile>
      )}
      {ws && (
        <MiniTile t={ws}>
          <Bar2 parts={[{ label: "Recovered", value: ws.recovered?.value ?? 0, colour: "#2c7462" }, { label: "Disposed", value: ws.disposed?.value ?? 0, colour: UP }, { label: "Not split", value: ws.notSplit ?? 0, colour: "#cbd5e1" }]} />
          <p className="mt-1 text-[12.5px] text-slate-600">Recovered <FigValue fig={ws.recovered ?? null} className="text-[12.5px]" /> ({fmtShare(ws.recoveredPct)}) · disposed <FigValue fig={ws.disposed ?? null} className="text-[12.5px]" /></p>
          {!!ws.notSplit && <p className="text-[11.5px] text-slate-500">{groupTrim(ws.notSplit, 1)} t not yet split into recovered or disposed.</p>}
        </MiniTile>
      )}
      {lt && (
        <MiniTile t={lt}>
          {lt.feed && (
            <p className="mt-1.5 text-[11.5px] text-slate-500" data-testid="ltifr-feed">
              {sourcesText(lt.feed.records, lt.feed.sources, lt.feed.fromSafeOps)}
              {lt.feed.lastSyncAt ? ` · last sync ${fmtDateTime(lt.feed.lastSyncAt)} (${lt.feed.lastSyncStatus?.toLowerCase()})` : lt.feed.linked || !lt.feed.fromSafeOps ? "" : " · SafeOps360 not linked"}
              {lt.feed.yearToDate && (
                <span className="block">{lt.feed.yearToDate.fy} so far: {lt.feed.yearToDate.figure?.value != null ? fmtValue(lt.feed.yearToDate.figure.value, lt.feed.yearToDate.figure.unit, true, "LTIFR") : "not yet computable"} · {sourcesText(lt.feed.yearToDate.records, lt.feed.yearToDate.sources, lt.feed.yearToDate.fromSafeOps)}</span>
              )}
            </p>
          )}
        </MiniTile>
      )}
      {women && <MiniTile t={women} />}
      {wg && (
        <MiniTile t={wg}>
          <ul className="mt-2 space-y-0.5 text-[12.5px]">
            {wg.byGroup?.map((g) => (
              <li key={g.group} className="flex justify-between gap-2"><span className="text-slate-600">{g.label}</span><span className="tabular-nums text-slate-800">{g.pct === null ? "—" : fmtShare(g.pct, 2)}</span></li>
            ))}
          </ul>
        </MiniTile>
      )}
    </section>
  );
}
