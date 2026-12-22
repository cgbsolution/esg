"use client";

// Pieces shared by the factor library, Scope 3 and calculations screens (WS3):
// the method-share bar, the data-quality badge, the impact preview of a factor
// or setting change, and the banner that asks for a restatement run.

import Link from "next/link";
import { AlertTriangle, RefreshCcw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useEsg } from "@/lib/esg/api";
import { defineMessages, useMessages } from "@/lib/esg/messages";
import { fmtPct, fmtShare, fmtValue, groupIn } from "@/lib/esg/format";
import { cn } from "@/lib/utils";

export const METHODS = ["SUPPLIER_SPECIFIC", "HYBRID", "AVERAGE_DATA", "SPEND"] as const;
export type Method = (typeof METHODS)[number];
export type Shares = Record<Method, number | null>;

// Ordinal, best to worst: one hue, dark to light (the method ladder is a quality order, not four unrelated kinds).
export const METHOD_COLOR: Record<Method, string> = { SUPPLIER_SPECIFIC: "#0b4f75", HYBRID: "#1f74a8", AVERAGE_DATA: "#6fa8cf", SPEND: "#bcd7ea" };

export type DiffRow = { fy: string; resultCode: string; label: string; unit: string; before: number | null; after: number | null; delta: number | null; deltaPct: number | null };
export type Impact = { fys: string[]; diff: DiffRow[]; changed: number; summary: string; scope3Before?: number | null; scope3After?: number | null; scope3Pct?: number | null };
export type CalcRestatement = {
  id: string; kind: "CALCULATION"; title: string; reason: string; fys: string[]; methodTo: number | null; status: string;
  requestedBy: string | null; requestedById: string; approver: string | null; approverId: string; createdAt: string; decidedAt: string | null;
  decisionNote: string | null; runId: string | null; href: string;
  preview: RestatePreview | null; diff: { diff: Diff[]; resolvedFlags: number; movedMonths: string[]; restatedMonths: string[]; runId: string } | null;
};
export type Diff = { fy: string; resultCode: string; label: string; unit: string | null; before: number | null; after: number | null; delta: number | null; deltaPct: number | null };
export type RestatePreview = { fys: string[]; diff: Diff[]; causes: string[]; causeText: string[]; pending: number; olderMethodMonths: string[]; methodTo: number | null; method: { current: number; label: string } };
export type Pending = {
  restatementRequired: boolean; fys: string[]; results: number; changes: { reason: string; refId: string; fys: string[]; results: number; since: string }[];
  method?: { current: number; label: string; olderMonths: number; olderFys: string[] }; request?: CalcRestatement | null;
};

export const S3M = defineMessages({
  en: {
    SUPPLIER_SPECIFIC: "Supplier-specific", HYBRID: "Hybrid", AVERAGE_DATA: "Average-data", SPEND: "Spend-based",
    methodShare: "Share of emissions by method", noShare: "No emissions calculated",
    dqi: "DQI {v}", dqiNone: "No score", dqiTitle: "GHG Protocol data-quality score: technology, time, geography, completeness, reliability. 1 is best, 5 is worst.",
    dq1: "very good", dq2: "good", dq3: "fair", dq4: "poor", dq5: "very poor",
    impact: "Impact preview", impactNone: "No calculated figure would change.", result: "Result", fy: "FY", before: "Before", after: "After", change: "Change",
    moreRows: "{n} more figures change.",
    pendingTitle: "A restatement is needed", pendingBody: "{n} figures for {fys} are waiting on a factor, GWP or Scope 3 change. Final runs and month locks wait until a restatement is asked for, with its reason, and approved by a second person.",
    waiting: "Waiting for {who} to approve: {title}.", openRequest: "Open the request",
    goCalc: "Go to calculations", FACTOR_CHANGE: "Factor change", GWP_CHANGE: "GWP set change", SCOPE3_DATA: "Scope 3 data for a closed year",
  },
  hi: { SUPPLIER_SPECIFIC: "आपूर्तिकर्ता-विशिष्ट", SPEND: "व्यय-आधारित", AVERAGE_DATA: "औसत डेटा", HYBRID: "हाइब्रिड" },
});

export function useS3M() {
  return useMessages(S3M);
}

export function MethodBar({ shares, className, compact = false, testId = "method-bar" }: { shares: Partial<Shares>; className?: string; compact?: boolean; testId?: string }) {
  const t = useS3M();
  const parts = METHODS.map((m) => ({ m, v: shares[m] ?? 0 })).filter((p) => p.v > 0);
  if (!parts.length) return <span className="text-xs text-slate-400">{t("noShare")}</span>;
  return (
    <div className={cn("space-y-1.5", className)} data-testid={testId}>
      <div className={cn("flex w-full gap-[2px] overflow-hidden rounded bg-white", compact ? "h-2.5" : "h-3.5")} role="img"
        aria-label={`${t("methodShare")}: ${parts.map((p) => `${t(p.m)} ${fmtShare(p.v, 1)}`).join(", ")}`}>
        {parts.map((p) => (
          <div key={p.m} className="h-full first:rounded-l last:rounded-r" style={{ width: `${p.v}%`, background: METHOD_COLOR[p.m] }} title={`${t(p.m)} ${fmtShare(p.v, 1)}`}
            data-method={p.m} data-share={p.v} />
        ))}
      </div>
      {!compact && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
          {METHODS.map((m) => (
            <li key={m} className="flex items-center gap-1.5" data-testid={`share-${m}`} data-share={shares[m] ?? 0}>
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: METHOD_COLOR[m] }} aria-hidden />
              {t(m)} <span className="tabular-nums text-slate-900">{fmtShare(shares[m] ?? 0, 1)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DqiBadge({ score, testId }: { score: number | null | undefined; testId?: string }) {
  const t = useS3M();
  if (score === null || score === undefined) return <Badge className="border-slate-200 bg-slate-50 text-slate-500" data-testid={testId}>{t("dqiNone")}</Badge>;
  const band = score <= 1.5 ? 1 : score <= 2.5 ? 2 : score <= 3.5 ? 3 : score <= 4.5 ? 4 : 5;
  const tone = ["", "border-emerald-200 bg-emerald-50 text-emerald-800", "border-emerald-200 bg-emerald-50 text-emerald-800", "border-sky-200 bg-sky-50 text-sky-800",
    "border-amber-200 bg-amber-50 text-amber-900", "border-rose-200 bg-rose-50 text-rose-800"][band];
  return <Badge className={tone} title={t("dqiTitle")} data-testid={testId} data-score={score}>{t("dqi", { v: groupIn(score, 1) })} · {t(`dq${band}` as "dq1")}</Badge>;
}

export function ImpactView({ impact, limit = 12, testId = "impact" }: { impact: Impact; limit?: number; testId?: string }) {
  const t = useS3M();
  return (
    <div className="space-y-2" data-testid={testId}>
      <p className={cn("text-sm font-medium", impact.changed ? "text-amber-900" : "text-slate-600")} data-testid={`${testId}-summary`}>{impact.summary}</p>
      {impact.diff.length === 0 ? null : (
        <>
          <Table>
            <TableHeader><TableRow><TableHead>{t("result")}</TableHead><TableHead>{t("fy")}</TableHead><TableHead className="text-right">{t("before")}</TableHead><TableHead className="text-right">{t("after")}</TableHead><TableHead className="text-right">{t("change")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {impact.diff.slice(0, limit).map((x) => (
                <TableRow key={`${x.fy}-${x.resultCode}`}>
                  <TableCell className="text-sm">{x.label}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">{x.fy}</TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums text-sm">{fmtValue(x.before, x.unit)}</TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums text-sm">{fmtValue(x.after, x.unit)}</TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums text-sm">{fmtPct(x.deltaPct, 2)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {impact.diff.length > limit && <p className="text-xs text-slate-500">{t("moreRows", { n: impact.diff.length - limit })}</p>}
        </>
      )}
    </div>
  );
}

/** Shown wherever a figure can be waiting on a restatement run. */
export function RestatementBanner({ pending, showLink = true }: { pending: Pending | null; showLink?: boolean }) {
  const t = useS3M();
  if (!pending?.restatementRequired) return null;
  return (
    <Alert variant="warning" data-testid="restatement-banner">
      <AlertTriangle />
      <div className="space-y-2">
        <AlertTitle>{t("pendingTitle")}</AlertTitle>
        <AlertDescription>{t("pendingBody", { n: groupIn(pending.results), fys: pending.fys.join(", ") })}</AlertDescription>
        <div className="flex flex-wrap gap-1.5">
          {pending.changes.map((c) => <Badge key={`${c.reason}-${c.refId}`} className="border-amber-200 bg-white text-amber-900">{t(c.reason as "FACTOR_CHANGE")} · {c.fys.join(", ")}</Badge>)}
        </div>
        {pending.request && (
          <p className="text-sm" data-testid="restatement-waiting">{t("waiting", { who: pending.request.approver ?? "the approver", title: pending.request.title })}{" "}
            <Link className="font-medium underline" href={pending.request.href}>{t("openRequest")}</Link></p>
        )}
        {showLink && <Button asChild size="sm" variant="outline"><Link href="/calculations" data-testid="go-restate"><RefreshCcw className="h-3.5 w-3.5" /> {t("goCalc")}</Link></Button>}
      </div>
    </Alert>
  );
}

export function usePending(enabled = true) {
  return useEsg<Pending>(enabled ? "/calc/pending" : null);
}
