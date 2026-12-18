"use client";

// Overview: where the reporting year stands, what is waiting on this person,
// and the figures the company is judged on. No list of menu links.

import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { YearStripLarge, workingYear, type Period } from "@/components/shell/year-strip";
import { PageHeader } from "@/components/page-header";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useEsgMe } from "@/components/esg/esg-provider";
import { type Mission, type Rag, RAG_LABEL } from "@/components/esg/missions";
import { DataState, LineageValue, LoadingState } from "@/components/esg/ui";
import { CompareWith } from "@/components/shell/period-control";
import { useEsg, type EsgState } from "@/lib/esg/api";
import { periodQuery, usePeriod } from "@/lib/esg/period";
import { fmtNum, fmtPct, fmtTick } from "@/lib/esg/format";
import { defineMessages, useMessages } from "@/lib/esg/messages";
import { cn } from "@/lib/utils";

type Res = { resultId: string | null; value: number | null; unit: string; computable: boolean; note: string | null } | null;
type Board = {
  fy: string; priorFy: string;
  kpis: { code: string; label: string; unit: string; betterWhen: string; current: Res; prior: Res; yoyPct: number | null; trend: string | null }[];
  missions: Mission[];
};
type Close = { label: string; fy: string; periodStatus: string; completenessPct: number; openBlockers: number; anomalyBlocks?: number; openWarnings: number; canLock: boolean;
  sites: { blockers: number; anomalyBlocks?: number; warnings: number }[] };
type Target = {
  target: { baseYear: string; nearTermYear: string; nearTermReductionPct: number }; nearTerm: { year: number; target: number };
  rows: { year: number; actual: number | null; target: number }[];
};

export default function OverviewPage() {
  const { me, has } = useEsgMe();
  const router = useRouter();
  const canRead = has("ESG.READ");
  useEffect(() => {
    if (!canRead && has("ESG.ASSURE")) router.replace("/assessor");
  }, [canRead, has, router]);

  const close = useEsg<Close>(canRead ? "/close-readiness" : null);
  const periods = useEsg<Period[]>(canRead ? "/periods" : null);
  const { fy, compare } = usePeriod();
  const board = useEsg<Board>(fy && canRead ? `/dashboard/board?${periodQuery({ fy, month: null }, { compare })}` : null);
  if (!canRead) return <LoadingState rows={4} />;

  const year = periods.data ? workingYear(periods.data) : null;
  return (
    <div className="space-y-11">
      <section>
        {close.loading && !close.data ? <Skeleton className="mb-7 h-10 w-2/3" /> : (
          <PageHeader title={headline(close.data)} description={`${me.companyName}${year ? `, ${year.fy}` : ""}. ${mine(close.data, me.allSites, me.sites.length)}A month locks once every site's data is approved and no blocker is open.`} />
        )}
        <DataState state={periods} rows={2}>{(p) => <YearStripLarge periods={p} />}</DataState>
      </section>

      <div className="grid gap-x-12 gap-y-11 xl:grid-cols-12">
        <div className="xl:col-span-8"><Figures board={board} /></div>
        <div className="space-y-11 xl:col-span-4">
          <Waiting close={close.data} />
          <Missions board={board.data} />
        </div>
      </div>

      {has("ESG.STRATEGY") && <Pathway />}
    </div>
  );
}

/** For someone who looks after a few sites: how much of the company-wide count is theirs. */
function mine(c: Close | null, all: boolean, siteCount: number): string {
  if (!c || all || siteCount > 3 || c.openBlockers === 0) return "";
  const n = c.sites.reduce((a, s) => a + s.blockers, 0);
  const where = siteCount === 1 ? "your site" : "your sites";
  return n === 0 ? `None of the blockers ${c.openBlockers === 1 ? "is" : "are"} at ${where}. ` : `${n} of the ${c.openBlockers} ${n === 1 ? "is" : "are"} at ${where}. `;
}

/** The page title states the situation instead of naming the page. */
function headline(c: Close | null): string {
  if (!c) return "Where the reporting year stands";
  if (c.periodStatus === "LOCKED" || c.periodStatus === "RESTATED") return "Every reported month is locked";
  if (c.canLock) return `${c.label} is ready to lock`;
  if (c.openBlockers > 0) return `${c.openBlockers} blocker${c.openBlockers === 1 ? " stands" : "s stand"} between ${c.label} and its lock`;
  return `${c.label} is ${c.completenessPct}% approved`;
}

function H2({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex min-h-10 flex-wrap items-end justify-between gap-3">
      <h2 className="text-xl font-bold tracking-[-0.015em]">{children}</h2>
      {aside}
    </div>
  );
}
const more = "text-sm font-medium text-river-700 underline decoration-river-300 underline-offset-4 hover:decoration-river-700";

/** A site user's list counts only what they can open. */
const sum = (c: Close, k: "blockers" | "warnings" | "anomalyBlocks") => c.sites.reduce((a, s) => a + (s[k] ?? 0), 0);

const WAIT_M = defineMessages({
  en: { flaggedOne: "value with a blocking flag in {month}", flaggedMany: "values with blocking flags in {month}" },
  hi: { flaggedOne: "{month} में रोकने वाली चेतावनी वाला मान", flaggedMany: "{month} में रोकने वाली चेतावनियों वाले मान" },
});

// ── waiting ─────────────────────────────────────────────────────────────────
type Item = { key: string; count: number | null; one: string; many: string; href: string };

function Waiting({ close }: { close: Close | null }) {
  const { me, has } = useEsgMe();
  const tasks = useEsg<{ items: { status: string }[] }>(has("ESG.ENTER") ? "/tasks" : null);
  const review = useEsg<{ count: number }>(has("ESG.CHECK") ? "/review" : null);
  const restate = useEsg<{ status: string; approverId: string | null }[]>(has("ESG.RESTATE_APPROVE") ? "/restatements" : null);
  // the same count the board dashboard and the assessor see: open waits for the company, answered for the assessor
  const queries = useEsg<{ openQueries: number; answeredQueries: number }>(has("ESG.ASSURANCE_MANAGE") ? "/assurance/query-counts" : null);
  const answered = queries.data?.answeredQueries ? ` · ${queries.data.answeredQueries} answered` : "";
  const wm = useMessages(WAIT_M);

  const items: Item[] = [
    has("ESG.ENTER") && { key: "enter", count: tasks.data?.items.filter((t) => t.status === "OPEN" || t.status === "RETURNED").length ?? null, one: "value for you to enter", many: "values for you to enter", href: "/tasks" },
    has("ESG.CHECK") && { key: "check", count: review.data?.count ?? null, one: "entry to check", many: "entries to check", href: "/review" },
    { key: "flagged", count: close ? (me.allSites ? close.anomalyBlocks ?? 0 : sum(close, "anomalyBlocks")) : null,
      one: wm("flaggedOne", { month: close?.label ?? "" }), many: wm("flaggedMany", { month: close?.label ?? "" }), href: "/review?chip=blocked" },
    { key: "block", count: close ? (me.allSites ? close.openBlockers - (close.anomalyBlocks ?? 0) : sum(close, "blockers") - sum(close, "anomalyBlocks")) : null, one: `data blocker in ${close?.label ?? "this month"}`, many: `data blockers in ${close?.label ?? "this month"}`, href: "/quality?severity=BLOCKER&state=OPEN" },
    { key: "warn", count: close ? (me.allSites ? close.openWarnings : sum(close, "warnings")) : null, one: `data warning in ${close?.label ?? "this month"}`, many: `data warnings in ${close?.label ?? "this month"}`, href: "/quality?severity=WARN&state=OPEN" },
    has("ESG.RESTATE_APPROVE") && { key: "restate", count: restate.data?.filter((r) => r.status === "REQUESTED" && r.approverId === me.user.id).length ?? null, one: "restatement for you to approve", many: "restatements for you to approve", href: "/periods" },
    has("ESG.ASSURANCE_MANAGE") && { key: "query", count: queries.data?.openQueries ?? null, one: `open assessor query${answered}`, many: `open assessor queries${answered}`, href: "/assurance" },
  ].filter(Boolean) as Item[];

  const loading = items.some((i) => i.count === null);
  const live = items.filter((i) => (i.count ?? 0) > 0);
  return (
    <section data-testid="waiting">
      <H2>Waiting for action</H2>
      <ul className="border-t-[1.5px] border-slate-900">
        {live.map((i) => (
          <li key={i.key} className="border-b border-slate-300">
            <Link href={i.href} className="group flex items-baseline gap-4 py-3 hover:bg-white" data-testid={`waiting-${i.key}`}>
              <span className="w-12 shrink-0 text-right text-2xl font-bold tabular-nums leading-none tracking-[-0.02em]">{i.count}</span>
              <span className="flex-1 text-[15px] text-slate-700 group-hover:text-slate-900">{i.count === 1 ? i.one : i.many}</span>
              <ArrowRight className="h-4 w-4 shrink-0 self-center text-slate-400 group-hover:text-slate-900" aria-hidden />
            </Link>
          </li>
        ))}
        {loading && <li className="py-3"><Skeleton className="h-7 w-full" /></li>}
        {!loading && live.length === 0 && <li className="py-4 text-[15px] text-slate-600">Nothing is waiting. New entries, data issues and questions appear here.</li>}
      </ul>
    </section>
  );
}

// ── figures and missions ────────────────────────────────────────────────────
function Figures({ board }: { board: EsgState<Board> }) {
  const { fy } = usePeriod();
  return (
    <section data-testid="headline-figures">
        <H2 aside={<CompareWith />}>Headline figures{fy ? ` · ${fy}` : ""}</H2>
        <DataState state={board} rows={8}>
          {(b) => (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Measure</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">{b.priorFy}</TableHead>
                    <TableHead className="text-right">{b.fy}</TableHead>
                    <TableHead className="text-right">Change</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {b.kpis.map((k) => (
                    <TableRow key={k.code} className="hover:bg-white">
                      <TableCell className="py-3 text-[15px]">{k.label}<span className="ml-1.5 text-[13px] text-slate-500">{k.unit}</span></TableCell>
                      <TableCell className="hidden text-right sm:table-cell"><Figure r={k.prior} muted /></TableCell>
                      <TableCell className="text-right text-base"><Figure r={k.current} /></TableCell>
                      <TableCell className="text-right"><Change pct={k.yoyPct} trend={k.trend} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
          )}
        </DataState>
        <p className="measure mt-3 text-[13px] text-slate-500">Open any figure to see the records, checks and emission factors it was calculated from.</p>
      </section>
  );
}

function Missions({ board }: { board: Board | null }) {
  if (!board?.missions.length) return null;
  return (
    <section data-testid="missions-summary">
      <H2 aside={<Link href="/missions" className={more}>All missions</Link>}>Missions</H2>
      <ul className="border-t-[1.5px] border-slate-900">
        {board.missions.map((m) => (
          <li key={m.id} className="flex items-center gap-3 border-b border-slate-300 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium leading-snug">{m.name}</span>
              <span className="block text-[13px] text-slate-500">{tally(m)}</span>
            </span>
            <RagWord rag={m.rag} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function tally(m: Mission): string {
  return m.trackedCount === 0 ? `${m.objectiveCount} objectives, none tracked yet` : `${m.trackedCount} of ${m.objectiveCount} objectives tracked`;
}

const RAG_CLS: Record<Rag, string> = {
  GREEN: "border-emerald-600 bg-emerald-600 text-white",
  AMBER: "border-amber-500 bg-amber-100 text-amber-900",
  RED: "border-rose-600 bg-white text-rose-700",
  NOT_TRACKED: "border-dashed border-slate-400 bg-transparent text-slate-600",
};
function RagWord({ rag }: { rag: Rag }) {
  return <span className={cn("shrink-0 rounded-sm border px-1.5 py-1 text-xs font-semibold leading-none", RAG_CLS[rag])} data-rag={rag}>{RAG_LABEL[rag]}</span>;
}

function Figure({ r, muted }: { r: Res; muted?: boolean }) {
  if (!r) return <span className="text-slate-400">No figure</span>;
  if (!r.computable) return <LineageValue value={null} computable={false} note={r.note} />;
  return (
    <Link href={r.resultId ? `/lineage/${r.resultId}` : "#"} data-testid="lineage-link" title="Show how this figure was calculated"
      className={cn("tabular-nums underline decoration-dotted decoration-[1.5px] underline-offset-[5px] hover:text-river-700 hover:decoration-solid", muted ? "text-slate-600 decoration-slate-300" : "font-bold decoration-river-400")}>
      {fmtNum(r.value, r.unit)}
    </Link>
  );
}

function Change({ pct, trend }: { pct: number | null; trend: string | null }) {
  if (pct === null) return <span className="text-[13px] text-slate-500">No comparison</span>;
  if (trend === "FLAT" || pct === 0) return <span className="text-slate-500">No change</span>;
  const good = trend === "IMPROVING";
  const Icon = pct > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap font-semibold", good ? "text-emerald-700" : "text-rose-700")}>
      <Icon className="h-4 w-4" aria-hidden />{fmtPct(pct)}<span className="hidden font-normal sm:inline">{good ? "better" : "worse"}</span>
    </span>
  );
}

// ── emissions against the target ────────────────────────────────────────────
const CFG: ChartConfig = { actual: { label: "Actual", color: "#14201c" }, target: { label: "Target path", color: "#1f74a8" } };

function Pathway() {
  const st = useEsg<Target>("/climate/target");
  return (
    <section data-testid="overview-pathway">
      <H2 aside={<Link href="/climate" className={more}>Levers and net-zero pathway</Link>}>Scope 1 and 2 against the near-term target</H2>
      <DataState state={st} rows={5}>
        {(d) => {
          const rows = d.rows.filter((r) => r.year <= d.nearTerm.year);
          const last = [...rows].reverse().find((r) => r.actual !== null);
          const gap = last ? (last.actual as number) - last.target : 0;
          return (
            <div className="grid items-center gap-x-12 gap-y-5 border-t-[1.5px] border-slate-900 pt-5 xl:grid-cols-12">
              <p className="measure text-[15px] leading-relaxed text-slate-700 xl:col-span-4">
                The target is {d.target.nearTermReductionPct}% below {d.target.baseYear} by {d.target.nearTermYear}.{" "}
                {last && (gap > 0
                  ? <>At the last full year, emissions were <strong className="text-slate-900">{fmtNum(gap)} tCO2e above</strong> the path to it.</>
                  : <>At the last full year, emissions were <strong className="text-slate-900">{fmtNum(-gap)} tCO2e below</strong> the path to it.</>)}
                <span className="mt-4 flex gap-5 text-[13px]">
                  {Object.entries(CFG).map(([k, c]) => (
                    <span key={k} className="flex items-center gap-2"><svg width="22" height="6" aria-hidden><line x1="0" y1="3" x2="22" y2="3" stroke={c.color} strokeWidth="2.5" strokeDasharray={k === "target" ? "5 4" : undefined} /></svg>{c.label}</span>
                  ))}
                </span>
              </p>
              <ChartContainer config={CFG} className="h-[260px] w-full xl:col-span-8">
                <LineChart data={rows} margin={{ top: 8, right: 40, left: 4, bottom: 0 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="year" tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(y) => `FY ${Number(y) - 1}-${String(y).slice(2)}`} interval="preserveStartEnd" />
                  <YAxis tickLine={false} axisLine={false} width={62} tickFormatter={fmtTick} />
                  <ChartTooltip content={<PathTip />} />
                  <Line dataKey="target" stroke="var(--color-target)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
                  <Line dataKey="actual" stroke="var(--color-actual)" strokeWidth={2.5} dot={{ r: 4.5, fill: "#14201c", stroke: "#f1f4f2", strokeWidth: 2 }} isAnimationActive={false} />
                </LineChart>
              </ChartContainer>
            </div>
          );
        }}
      </DataState>
    </section>
  );
}

function PathTip({ active, payload }: { active?: boolean; payload?: { payload: Target["rows"][number] }[] }) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload;
  return (
    <div className="rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] shadow-pop">
      <p className="mb-1 font-semibold">FY {r.year - 1}-{String(r.year).slice(2)}</p>
      {r.actual !== null && <p className="flex justify-between gap-6"><span className="text-slate-600">Actual</span><span className="font-semibold tabular-nums">{fmtNum(r.actual)} tCO2e</span></p>}
      <p className="flex justify-between gap-6"><span className="text-slate-600">Target path</span><span className="font-semibold tabular-nums">{fmtNum(r.target)} tCO2e</span></p>
    </div>
  );
}
