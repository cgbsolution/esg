"use client";

import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { type Mission, type ObjectiveSummary, type Rag, RAG_BAR, RAG_LABEL, RAGS, RagBadge } from "@/components/esg/missions";
import { DataState, KpiCard, LineageValue, StatusBadge } from "@/components/esg/ui";
import { useEsg } from "@/lib/esg/api";
import { periodQuery, usePeriod } from "@/lib/esg/period";
import { CompareWith } from "@/components/shell/period-control";
import { fmtPct, fmtValue } from "@/lib/esg/format";
import { BoardPaper } from "./board-paper";

type ResOut = { resultId: string | null; value: number | null; unit: string; computable: boolean; note: string | null } | null;
type Kpi = { code: string; label: string; unit: string; betterWhen: string; current: ResOut; prior: ResOut; priorFy: string; yoyPct: number | null; trend: string | null };
type Close = { month: string; label: string; fy: string; periodStatus: string; tasks: number; approved: number; submitted: number; open: number; completenessPct: number; openBlockers: number; openWarnings: number; sitesReady: number; sitesTotal: number; canLock: boolean } | null;
type Board = {
  fy: string; priorFy: string; runId: string | null; companyName: string; kpis: Kpi[]; missions: Mission[]; missionsAsOfFy: string | null; missionRag: Record<Rag, number>; objectiveRag: Record<Rag, number>;
  closeReadiness: Close; assurance: { openQueries: number; answeredQueries: number; activeEngagements: number }; method: string;
};

export default function BoardDashboardPage() {
  return (
    <RequirePerm perm={["ESG.EXEC", "ESG.READ"]}>
      <BoardDashboard />
    </RequirePerm>
  );
}

function BoardDashboard() {
  const { fy, compare, fysState: fys } = usePeriod();
  const { flag } = useEsgMe();
  const paper = flag("ff_board_v2");
  const data = useEsg<Board>(fy ? `/dashboard/board?${periodQuery({ fy, month: null }, { compare })}` : null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Board dashboard"
        description={paper
          ? "The board paper: why each headline figure moved, where it stands against its target, and a board pack in which every figure names its calculation run."
          : "Missions on track, BRSR Core headline KPIs year on year, this month's close and open assurance queries — every figure links to its lineage."}
        breadcrumbs={[{ label: "Board dashboard" }]}
        action={<CompareWith />}
      />
      <DataState state={fys} rows={6} empty={(l) => l.length === 0}>
        {() => (
          <DataState state={data} rows={8}>
            {(d) => (
              <div className="space-y-6">
                {paper && fy ? <BoardPaper fy={d.fy} compare={compare} /> : (
                <section>
                  <h2 className="mb-3 text-sm font-semibold text-slate-500">Headline KPIs · {d.fy} vs {d.priorFy}</h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5" data-testid="board-kpis">
                    {d.kpis.map((k) => (
                      <div key={k.code} data-testid={`kpi-${k.code}`}>
                        <KpiCard label={k.label} value={k.current?.value} unit={k.unit} resultId={k.current?.resultId} computable={k.current?.computable ?? false} note={k.current?.note}
                          tone={k.trend === "IMPROVING" ? "good" : k.trend === "WORSENING" ? "bad" : "neutral"}
                          sub={k.yoyPct === null ? <>No comparable {k.priorFy} figure</> : <>YoY {fmtPct(k.yoyPct)} vs {k.priorFy} ({fmtValue(k.prior?.value, k.unit)}) · {k.trend === "IMPROVING" ? "improving" : k.trend === "WORSENING" ? "worsening" : "flat"}</>} />
                      </div>
                    ))}
                  </div>
                </section>
                )}

                <div className="grid gap-4 lg:grid-cols-3">
                  <Card data-testid="missions-rag-summary">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">Mission status</CardTitle>
                      <CardDescription>{d.missions.length} missions · {Object.values(d.objectiveRag).reduce((a, b) => a + b, 0)} objectives</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {RAGS.map((k) => (
                        <div key={k} className="flex items-center justify-between text-sm">
                          <RagBadge rag={k} />
                          <span className="tabular-nums text-slate-700"><span className="font-semibold" data-testid={`mission-rag-${k}`}>{d.missionRag[k]}</span> mission{d.missionRag[k] === 1 ? "" : "s"} · {d.objectiveRag[k]} objective{d.objectiveRag[k] === 1 ? "" : "s"}</span>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                  <Card data-testid="close-readiness">
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center justify-between gap-2 text-sm">
                        Close readiness {d.closeReadiness ? `— ${d.closeReadiness.label}` : ""}
                        {d.closeReadiness && <StatusBadge status={d.closeReadiness.periodStatus} />}
                      </CardTitle>
                      <CardDescription>Company-wide, the earliest month not yet locked.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {d.closeReadiness ? (
                        <>
                          <div>
                            <div className="mb-1 flex justify-between text-xs text-slate-600"><span>Data approved</span><span>{d.closeReadiness.approved} / {d.closeReadiness.tasks} ({d.closeReadiness.completenessPct}%)</span></div>
                            <Progress value={d.closeReadiness.completenessPct} />
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                            <span><span className="font-semibold text-rose-700">{d.closeReadiness.openBlockers}</span> blockers</span>
                            <span><span className="font-semibold text-amber-700">{d.closeReadiness.openWarnings}</span> warnings</span>
                            <span><span className="font-semibold">{d.closeReadiness.sitesReady}</span> / {d.closeReadiness.sitesTotal} sites ready</span>
                          </div>
                          <p className="text-xs text-slate-500">{d.closeReadiness.canLock ? "Ready to lock." : "Cannot lock yet — open items or blockers remain."}</p>
                        </>
                      ) : (
                        <p className="text-sm text-slate-500">Every month is locked.</p>
                      )}
                    </CardContent>
                  </Card>
                  <Card data-testid="assurance-card">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">Assurance</CardTitle>
                      <CardDescription>Queries raised by the external assessor on reported figures.</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="text-3xl font-semibold tabular-nums text-slate-900" data-testid="open-queries">{d.assurance.openQueries}</div>
                      <p className="text-sm text-slate-600" data-testid="query-counts">open · {d.assurance.answeredQueries} answered</p>
                      <p className="mt-2 text-xs text-slate-500">Open: waiting for the company. Answered: waiting for the assessor. {d.assurance.activeEngagements} active engagement{d.assurance.activeEngagements === 1 ? "" : "s"}.</p>
                    </CardContent>
                  </Card>
                </div>

                <section>
                  <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                    <h2 className="text-sm font-semibold text-slate-500">Missions and objectives</h2>
                    <Link href="/missions" className="text-sm font-medium text-primary-700 hover:underline">Open mission tracker</Link>
                  </div>
                  <p className="measure mb-3 text-[13px] text-slate-500">{d.missionsAsOfFy ? `Scored at the end of ${d.missionsAsOfFy}. ` : ""}{d.method}</p>
                  <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3" data-testid="missions">
                    {d.missions.map((m) => (
                      <Card key={m.id} data-testid={`mission-${m.code}`}>
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <CardTitle className="text-sm">{m.code} · {m.name}</CardTitle>
                              <CardDescription className="mt-0.5 text-xs">{m.pillar === "ENV" ? "Environment" : m.pillar === "SOCIAL" ? "Social" : "Governance"}{m.ownerName ? ` · owner ${m.ownerName}` : ""}</CardDescription>
                            </div>
                            <RagBadge rag={m.rag} />
                          </div>
                        </CardHeader>
                        <CardContent>
                          <ul className="divide-y divide-slate-100">
                            {m.objectives.map((o) => <ObjectiveRow key={o.id} o={o} />)}
                          </ul>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </DataState>
        )}
      </DataState>
    </div>
  );
}

function ObjectiveRow({ o }: { o: ObjectiveSummary }) {
  const tracked = o.progressPct !== null;
  return (
    <li className="space-y-1 py-2.5" data-testid={`objective-${o.code}`}>
      <div className="flex items-start justify-between gap-3">
        <Link href={`/missions/${o.id}`} className="text-sm font-medium text-slate-900 hover:underline">{o.name}</Link>
        <span className="flex shrink-0 items-center gap-1.5 text-xs text-slate-600" data-rag={o.rag}>
          <span className={`h-2 w-2 rounded-full ${RAG_BAR[o.rag]}`} aria-hidden />{RAG_LABEL[o.rag]}
        </span>
      </div>
      {tracked && (
        <div className="flex items-center gap-2">
          <Progress value={Math.max(0, Math.min(100, o.progressPct!))} className="h-1.5" indicatorClassName={RAG_BAR[o.rag]} aria-label={`${o.progressPct}% of the planned change achieved`} />
          <span className="w-32 shrink-0 text-right text-xs tabular-nums text-slate-600">{fmtValue(o.progressPct, "%")} of {fmtValue(o.expectedPct, "%")} due</span>
        </div>
      )}
      {o.latestActual && (
        <p className="text-xs text-slate-600">
          <LineageValue resultId={o.latestActual.resultId} value={o.latestActual.value} unit={o.unit} computable className="text-xs" /> in {o.latestActual.fy}, target {fmtValue(o.targetValue, o.unit)} by {o.targetYear}
        </p>
      )}
      {o.progressBasis === "VALIDATED_BENEFITS" && (
        <p className="text-xs text-slate-500">
          Scored on validated savings: {fmtValue(o.validatedTotal, o.benefitUnit)} of {fmtValue(o.claimedTotal, o.benefitUnit)} claimed
        </p>
      )}
      {o.note && <p className="text-xs text-slate-500">{o.note}</p>}
    </li>
  );
}
