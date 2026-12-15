"use client";

// Pieces shared by the company-side supplier portal screens (WS7): campaigns,
// supplier answers and questionnaire versions.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Badge } from "@/components/ui/badge";

export const STATES = ["NOT_OPENED", "IN_PROGRESS", "SUBMITTED", "RETURNED", "ACCEPTED"] as const;
export type BoardState = (typeof STATES)[number] | "EXPIRED";

export const STATE_LABEL: Record<string, string> = {
  NOT_OPENED: "Not opened", IN_PROGRESS: "In progress", SUBMITTED: "Submitted", RETURNED: "Returned", ACCEPTED: "Accepted", EXPIRED: "Expired",
};

const STATE_TONE: Record<string, string> = {
  NOT_OPENED: "border-slate-300 bg-slate-100 text-slate-700",
  IN_PROGRESS: "border-river-300 bg-river-50 text-river-800",
  SUBMITTED: "border-violet-300 bg-violet-50 text-violet-800",
  RETURNED: "border-amber-400 bg-amber-50 text-amber-900",
  ACCEPTED: "border-emerald-300 bg-emerald-50 text-emerald-800",
  EXPIRED: "border-slate-300 bg-white text-slate-500",
};

export function StateBadge({ state }: { state: string }) {
  return <Badge className={STATE_TONE[state] ?? STATE_TONE.NOT_OPENED} data-state={state}>{STATE_LABEL[state] ?? state}</Badge>;
}

const CAMPAIGN_TONE: Record<string, string> = {
  DRAFT: "border-slate-300 bg-slate-100 text-slate-700",
  ACTIVE: "border-emerald-300 bg-emerald-50 text-emerald-800",
  CLOSED: "border-slate-300 bg-white text-slate-500",
};

export function CampaignBadge({ status }: { status: string }) {
  return <Badge className={CAMPAIGN_TONE[status] ?? CAMPAIGN_TONE.DRAFT} data-status={status}>{status === "ACTIVE" ? "Running" : status === "DRAFT" ? "Draft" : "Closed"}</Badge>;
}

export function FlagBadge({ severity, label }: { severity: string; label?: string }) {
  const block = severity === "BLOCK";
  return (
    <Badge className={block ? "border-rose-300 bg-rose-50 text-rose-800" : "border-amber-300 bg-amber-50 text-amber-900"} data-severity={severity}>
      {label ?? (block ? "Blocks acceptance" : "Warning")}
    </Badge>
  );
}

export const FILTER_LABEL: Record<string, string> = {
  FLAGGED: "≥ 2% or top 10", TWO_PCT: "≥ 2% of purchases", TOP_TEN: "Top 10", MSME: "MSME", NONE: "All partners", ALL: "All partners",
};

const TABS = [
  { href: "/value-chain/campaigns", label: "Campaigns" },
  { href: "/value-chain/supplier-answers", label: "Supplier answers" },
  { href: "/value-chain/questionnaires", label: "Questionnaires" },
];

/** Moves between the three supplier portal screens. */
export function SupplierTabs() {
  const path = usePathname() ?? "";
  return (
    <nav className="flex flex-wrap gap-1 border-b border-slate-200" aria-label="Supplier portal">
      {TABS.map((t) => {
        const on = path === t.href || path.startsWith(`${t.href}/`);
        return (
          <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${on ? "border-primary-700 text-slate-900" : "border-transparent text-slate-600 hover:text-slate-900"}`}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
