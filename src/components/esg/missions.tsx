"use client";

// Missions and objectives as every screen shows them: one set of statuses, one
// set of words, one shape. The API scores them in app/esg/progress.py.

import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type Rag = "GREEN" | "AMBER" | "RED" | "NOT_TRACKED";
/** Worked out by the API from the baseline, the target, the trajectory and the latest figure; never stored. */
export type TargetStatus = "ACHIEVED" | "ON_TRACK" | "AT_RISK" | "OFF_TRACK" | "NOT_TRACKED";

export type ObjectiveSummary = {
  id: string;
  missionId: string;
  code: string;
  name: string;
  unit: string;
  direction: "DECREASE" | "INCREASE";
  metricCode: string | null;
  metricLabel: string | null;
  baselineYear: string;
  baselineValue: number;
  targetYear: string;
  targetValue: number;
  ownerName: string | null;
  reductionUnit: string | null;
  latestActual: { fy: string; value: number; unit: string; resultId: string } | null;
  metricProgressPct: number | null;
  benefitProgressPct: number | null;
  progressPct: number | null;
  progressBasis: "VALIDATED_BENEFITS" | "METRIC_ACTUAL" | "NOT_TRACKED";
  expectedPct: number;
  rag: Rag;
  status: TargetStatus;
  statusLabel: string;
  statusRule: string;
  trajectoryValue: number | null;
  note: string | null;
  benefitUnit: string | null;
  benefitCount: number;
  claimedTotal: number;
  validatedTotal: number;
  pendingTotal: number;
  rejectedCount: number;
  rejectedClaimedTotal: number;
  validatedInObjectiveUnit: number | null;
  conversionFactor: number | null;
  conversionNote: string | null;
};

export type Mission = {
  id: string;
  code: string;
  name: string;
  pillar: string;
  ownerName: string | null;
  description: string | null;
  objectiveCount: number;
  trackedCount: number;
  progressPct: number | null;
  expectedPct: number;
  rag: Rag;
  status: TargetStatus;
  statusLabel: string;
  statusRule: string;
  ragCounts: Record<Rag, number>;
  statusCounts: Record<TargetStatus, number>;
  objectives: ObjectiveSummary[];
};

const RAG_TONE: Record<Rag, string> = {
  GREEN: "border-emerald-200 bg-emerald-50 text-emerald-800",
  AMBER: "border-amber-200 bg-amber-50 text-amber-900",
  RED: "border-rose-200 bg-rose-50 text-rose-800",
  NOT_TRACKED: "border-slate-200 bg-slate-50 text-slate-500",
};
export const RAGS: Rag[] = ["GREEN", "AMBER", "RED", "NOT_TRACKED"];
export const RAG_LABEL: Record<Rag, string> = { GREEN: "On track", AMBER: "At risk", RED: "Off track", NOT_TRACKED: "Not tracked" };
export const RAG_BAR: Record<Rag, string> = { GREEN: "bg-emerald-600", AMBER: "bg-amber-500", RED: "bg-rose-600", NOT_TRACKED: "bg-slate-300" };

export function RagBadge({ rag }: { rag: Rag }) {
  return (
    <Badge className={RAG_TONE[rag]} data-testid="rag-badge" data-rag={rag}>
      <span className={cn("h-1.5 w-1.5 rounded-full", RAG_BAR[rag])} aria-hidden />
      {RAG_LABEL[rag]}
    </Badge>
  );
}

const STATUS_TONE: Record<TargetStatus, string> = {
  ACHIEVED: "border-emerald-300 bg-emerald-100 text-emerald-900",
  ON_TRACK: RAG_TONE.GREEN,
  AT_RISK: RAG_TONE.AMBER,
  OFF_TRACK: RAG_TONE.RED,
  NOT_TRACKED: RAG_TONE.NOT_TRACKED,
};
const STATUS_RAG: Record<TargetStatus, Rag> = { ACHIEVED: "GREEN", ON_TRACK: "GREEN", AT_RISK: "AMBER", OFF_TRACK: "RED", NOT_TRACKED: "NOT_TRACKED" };
export const STATUS_LABEL: Record<TargetStatus, string> = {
  ACHIEVED: "Achieved", ON_TRACK: "On track", AT_RISK: "At risk", OFF_TRACK: "Off track", NOT_TRACKED: "Not tracked",
};

/** The status of a target, with the rule and the numbers behind it on hover (and to screen readers). */
export function StatusBadge({ status, rule, compact }: { status: TargetStatus; rule: string; compact?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-flex cursor-help rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-river-500"
              title={rule} aria-label={`${STATUS_LABEL[status]}. ${rule}`} data-testid="target-status" data-status={status}>
          <Badge className={cn(STATUS_TONE[status], compact && "px-1.5 py-0 text-[11px]")}>
            <span className={cn("h-1.5 w-1.5 rounded-full", RAG_BAR[STATUS_RAG[status]])} aria-hidden />
            {STATUS_LABEL[status]}
          </Badge>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-md" data-testid="target-status-rule">{rule}</TooltipContent>
    </Tooltip>
  );
}

export function ProgressLine({ value, expected, rag }: { value: number | null; expected: number; rag: Rag }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-slate-600">
        <span data-testid="progress-pct">{value === null ? "Not tracked" : `${(Math.round(value * 10) / 10 || 0).toFixed(1)}% of required change`}</span>
        <span className="text-slate-400">expected {expected.toFixed(0)}%</span>
      </div>
      <div className="relative">
        <Progress value={value ?? 0} indicatorClassName={RAG_BAR[rag]} />
        <div className="absolute top-[-2px] h-3 w-0.5 bg-slate-500" style={{ left: `${Math.min(100, expected)}%` }} title={`Expected by now: ${expected}%`} />
      </div>
    </div>
  );
}

export const BASIS_LABEL: Record<ObjectiveSummary["progressBasis"], string> = {
  VALIDATED_BENEFITS: "Validated benefits only",
  METRIC_ACTUAL: "Calculated actual",
  NOT_TRACKED: "Not tracked",
};
