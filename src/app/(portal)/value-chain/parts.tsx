"use client";

// Small presentational pieces shared by the value-chain screens.

import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/esg/ui";
import { groupIn } from "@/lib/esg/format";

export const CATEGORY_LABEL: Record<string, string> = {
  FABRIC_MILL: "Fabric mill", YARN: "Yarn", ELASTIC_TRIMS: "Elastics & trims", PACKAGING: "Packaging", LOGISTICS: "Logistics",
};
export const catLabel = (c: string) => CATEGORY_LABEL[c] ?? c.replace(/_/g, " ").toLowerCase().replace(/^./, (x) => x.toUpperCase());

const Q_LABEL: Record<string, string> = { NOT_SENT: "Not sent", EXPIRED: "Link expired" };

export function PartnerFlags({ p }: { p: { isTwoPct: boolean; isTopTen: boolean; isMsme: boolean } }) {
  return (
    <div className="flex flex-wrap gap-1">
      {p.isTwoPct && <Badge className="border-indigo-200 bg-indigo-50 text-indigo-800" data-testid="flag-2pct">≥ 2%</Badge>}
      {p.isTopTen && <Badge className="border-sky-200 bg-sky-50 text-sky-800" data-testid="flag-top10">Top 10</Badge>}
      {p.isMsme && <Badge className="border-slate-200 bg-slate-50 text-slate-700">MSME</Badge>}
    </div>
  );
}

export function ShareBar({ pct, max }: { pct: number; max: number }) {
  const w = max > 0 ? Math.max(2, Math.round((pct / max) * 100)) : 0;
  return (
    <div className="flex min-w-[140px] items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden>
        <div className={`h-full rounded-full ${pct >= 2 ? "bg-indigo-600" : "bg-slate-400"}`} style={{ width: `${w}%` }} />
      </div>
      <span className="w-14 text-right text-xs tabular-nums text-slate-700">{pct.toFixed(2)}%</span>
    </div>
  );
}

export function QuestionnaireBadge({ status }: { status: string }) {
  if (status === "NOT_SENT") return <Badge className="border-slate-200 bg-white text-slate-500">Not sent</Badge>;
  if (status === "EXPIRED") return <Badge className="border-amber-200 bg-amber-50 text-amber-900">Link expired</Badge>;
  return <StatusBadge status={status} label={Q_LABEL[status]} />;
}

export function ContradictionBadge() {
  return (
    <Badge className="border-rose-300 bg-rose-50 text-rose-800" data-testid="contradiction-badge" title="A questionnaire answer contradicts this partner's audit finding">
      <AlertTriangle className="h-3 w-3" /> Contradicts audit
    </Badge>
  );
}

export function CertBadge({ status, days }: { status: string; days: number }) {
  if (status === "EXPIRED") return <Badge className="border-rose-200 bg-rose-50 text-rose-800">Expired {Math.abs(days)} d ago</Badge>;
  if (status === "EXPIRING") return <Badge className="border-amber-200 bg-amber-50 text-amber-900">Expires in {days} d</Badge>;
  return <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">Valid · {days} d left</Badge>;
}

/** A whole-number KPI (counts never show decimals). */
export function CountCard({ label, value, unit, sub, tone, testId }: {
  label: string; value: number; unit?: string; sub?: ReactNode; tone?: "good" | "bad" | "neutral"; testId?: string;
}) {
  return (
    <div data-testid={testId} className="h-full border-t-2 border-slate-900 pt-2.5">
      <p className="text-[13px] font-medium leading-snug text-slate-600">{label}</p>
      <p className="mt-1.5 text-[25px] font-bold leading-tight tracking-[-0.02em] tabular-nums text-slate-900">
        {groupIn(value)}
        {unit && <span className="ml-1.5 text-sm font-normal text-slate-500">{value === 1 ? unit.replace(/^(partner|line|certificate|result|site|action|answer)s$/, "$1") : unit}</span>}
      </p>
      {sub && <div className={`mt-1.5 text-[13px] leading-snug ${tone === "good" ? "text-emerald-700" : tone === "bad" ? "text-rose-700" : "text-slate-500"}`}>{sub}</div>}
    </div>
  );
}
