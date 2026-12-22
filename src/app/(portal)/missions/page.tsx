"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Info, Plus, Target } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, EmptyState } from "@/components/esg/ui";
import { useEsg } from "@/lib/esg/api";
import { type Mission, type Rag, type TargetStatus, ProgressLine, StatusBadge } from "@/components/esg/missions";
import { type MetricOption, ObjectiveDialog } from "./objective-dialog";

type MissionsOut = {
  asOfFy: string | null;
  method: string;
  statusRule: string;
  summary: { missions: number; objectives: number; rag: Record<Rag, number>; status: Record<TargetStatus, number>; claimedBenefitLines: number };
  missions: Mission[];
  canEdit: boolean;
  metricOptions: MetricOption[];
  completeFys: string[];
};

const PILLAR: Record<string, string> = { ENV: "Environment", SOCIAL: "Social", GOV: "Governance" };

export default function MissionsPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <MissionsInner />
    </RequirePerm>
  );
}

function MissionsInner() {
  const st = useEsg<MissionsOut>("/missions");
  const [adding, setAdding] = useState(false);
  const d0 = st.data;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Missions and reductions"
        description="2030 missions and their objectives: each objective's calculated figure against the straight line from its baseline to its target. Project savings are shown beside it and never decide the status."
        breadcrumbs={[{ label: "Missions & reductions" }]}
        action={d0?.canEdit ? (
          <Button onClick={() => setAdding(true)} data-testid="add-objective"><Plus className="h-4 w-4" /> Add objective</Button>
        ) : undefined}
      />
      {d0?.canEdit && (
        <ObjectiveDialog open={adding} onOpenChange={setAdding} missions={d0.missions.map((m) => ({ id: m.id, code: m.code, name: m.name }))}
                         metrics={d0.metricOptions} completeFys={d0.completeFys} onSaved={st.reload} />
      )}
      <DataState state={st} rows={6} empty={(d) => d.missions.length === 0}>
        {(d) => (
          <>
            <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
              <SummaryTile label="Missions" value={d.summary.missions} testId="missions-count" />
              <SummaryTile label="Objectives" value={d.summary.objectives} testId="objectives-count" />
              <SummaryTile label="Achieved" value={d.summary.status.ACHIEVED} tone="text-emerald-800" title={d.statusRule} />
              <SummaryTile label="On track" value={d.summary.status.ON_TRACK} tone="text-emerald-700" title={d.statusRule} />
              <SummaryTile label="At risk" value={d.summary.status.AT_RISK} tone="text-amber-700" title={d.statusRule} />
              <SummaryTile label="Off track" value={d.summary.status.OFF_TRACK} tone="text-rose-700" title={d.statusRule} />
            </div>
            <Alert variant="info" size="lg">
              <Info />
              <AlertDescription>
                <span className="font-semibold">How progress is measured{d.asOfFy ? ` (as of ${d.asOfFy})` : ""}: </span>
                {d.method}
              </AlertDescription>
            </Alert>
            {d.missions.length === 0 ? (
              <EmptyState title="No missions yet" icon={<Target className="h-8 w-8" />} />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="missions-grid">
                {d.missions.map((m) => (
                  <MissionCard key={m.id} m={m} />
                ))}
              </div>
            )}
          </>
        )}
      </DataState>
    </div>
  );
}

function SummaryTile({ label, value, tone, testId, title }: { label: string; value: number; tone?: string; testId?: string; title?: string }) {
  return (
    <Card title={title}>
      <CardHeader className="pb-3">
        <CardDescription className="text-xs font-medium">{label}</CardDescription>
        <CardTitle className={`text-2xl tabular-nums ${tone ?? ""}`} data-testid={testId}>{value}</CardTitle>
      </CardHeader>
    </Card>
  );
}

function MissionCard({ m }: { m: Mission }) {
  return (
    <Card className="flex flex-col" data-testid="mission-card" data-code={m.code}>
      <CardHeader className="space-y-2 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-slate-500">{m.code} · {PILLAR[m.pillar] ?? m.pillar}</p>
            <CardTitle className="mt-0.5 text-base">{m.name}</CardTitle>
          </div>
          <StatusBadge status={m.status} rule={m.statusRule} />
        </div>
        <ProgressLine value={m.progressPct} expected={m.expectedPct} rag={m.rag} />
        <p className="text-xs text-slate-500">
          {m.trackedCount} of {m.objectiveCount} objectives tracked{m.ownerName ? ` · Owner ${m.ownerName}` : ""}
        </p>
      </CardHeader>
      <CardContent className="mt-auto space-y-1 pt-0">
        {m.objectives.map((o) => (
          <div key={o.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50" data-testid="objective-row" data-code={o.code}>
            <StatusBadge status={o.status} rule={o.statusRule} compact />
            <Link href={`/missions/${o.id}`} className="flex min-w-0 flex-1 items-center gap-2" data-testid="objective-link" data-code={o.code}>
            <span className="w-10 shrink-0 text-xs text-slate-500">{o.code}</span>
            <span className="min-w-0 flex-1 leading-tight">{o.name}</span>
            {o.benefitCount > 0 && (
              <Badge className="shrink-0 border-slate-200 bg-white px-1.5 text-slate-600" title={`${o.benefitCount} linked project benefits`}>{o.benefitCount} {o.benefitCount === 1 ? "project" : "projects"}</Badge>
            )}
            <span className="w-14 shrink-0 text-right text-xs tabular-nums text-slate-600">
              {fmtPctPlain(o.progressPct)}
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </Link>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function fmtPctPlain(v: number | null): string {
  if (v === null) return "—";
  const r = Math.round(v * 10) / 10;
  return `${r === 0 ? "0.0" : r.toFixed(1)}%`;
}
