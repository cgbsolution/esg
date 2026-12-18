"use client";

// Shared bits for the F15–F18 screens (assurance, assessor, copilot,
// benchmarks, migration). Composed from shadcn primitives only.

import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/esg/format";

export type ThreadEntry = { id: string; authorName: string; side: "ASSESSOR" | "INTERNAL"; kind?: string; text: string; at: string };

export type AssuranceQuery = {
  id: string;
  engagementId: string;
  engagementName: string | null;
  resultCode: string;
  label: string;
  unit: string;
  fy: string;
  resultId: string | null;
  question: string;
  status: "OPEN" | "ANSWERED" | "CLOSED";
  raisedBy: string | null;
  createdAt: string;
  updatedAt: string | null;
  thread: ThreadEntry[];
};

/** BRSR Core may be assured (reasonable or limited) or assessed; each engagement says which. */
export const ENGAGEMENT_TYPES = [
  { value: "REASONABLE", label: "Reasonable assurance" },
  { value: "LIMITED", label: "Limited assurance" },
  { value: "ASSESSMENT", label: "Assessment" },
] as const;

export function engagementTypeLabel(level: string): string {
  return ENGAGEMENT_TYPES.find((t) => t.value === level)?.label ?? level;
}

/** Assessor queries the same way on every screen: open waits for the company, answered waits for the assessor. */
export function queryCountText(open: number, answered: number): string {
  return `${open} open · ${answered} answered`;
}

export type Engagement = {
  id: string;
  name: string;
  firmName: string;
  assuranceLevel: string;
  assuranceLevelLabel?: string;
  fy: string;
  fyLocked: boolean;
  status: string;
  assessors: { id: string; name: string; email: string }[];
  createdBy: string | null;
  createdAt: string;
  queryCounts: { OPEN: number; ANSWERED: number; CLOSED: number };
};

const Q_TONE: Record<string, string> = {
  OPEN: "border-amber-200 bg-amber-50 text-amber-900",
  ANSWERED: "border-blue-200 bg-blue-50 text-blue-800",
  CLOSED: "border-emerald-200 bg-emerald-50 text-emerald-800",
};
const Q_LABEL: Record<string, string> = { OPEN: "Open", ANSWERED: "Answered", CLOSED: "Closed" };

export function QueryStatusBadge({ status }: { status: string }) {
  return <Badge className={Q_TONE[status] ?? Q_TONE.OPEN} data-status={status}>{Q_LABEL[status] ?? status}</Badge>;
}

export function Thread({ entries }: { entries: ThreadEntry[] }) {
  return (
    <ol className="space-y-2" data-testid="query-thread">
      {entries.map((t) => (
        <li
          key={t.id}
          className={cn(
            "rounded-md border px-3 py-2 text-sm",
            t.side === "ASSESSOR" ? "border-slate-200 bg-slate-50" : "border-primary-100 bg-primary-50/40",
            t.kind === "CLOSE" && "border-emerald-200 bg-emerald-50/60",
          )}
        >
          <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">{t.authorName}</span>
            <Badge className={t.side === "ASSESSOR" ? "border-slate-300 bg-white text-slate-700" : "border-primary-200 bg-white text-primary-800"}>
              {t.side === "ASSESSOR" ? "Assessor" : t.kind === "CLOSE" ? "Closed by company" : "Company"}
            </Badge>
            <span>{fmtDateTime(t.at)}</span>
          </div>
          <p className="whitespace-pre-wrap text-slate-800">{t.text}</p>
        </li>
      ))}
    </ol>
  );
}

export type Citation = { ref: string; resultId: string; code: string; label: string; fy: string; value: number | null; unit: string };

/** Renders text with inline [R#] references as links to each cited figure's lineage. */
export function CitedText({ text, citations, className }: { text: string; citations: Citation[]; className?: string }) {
  const by = new Map(citations.map((c) => [c.ref, c]));
  const parts = text.split(/(\[R\d+\])/g);
  return (
    <p className={cn("whitespace-pre-wrap leading-relaxed text-slate-800", className)}>
      {parts.map((p, i) => {
        const m = /^\[(R\d+)\]$/.exec(p);
        const c = m ? by.get(m[1]) : undefined;
        if (!m) return <Fragment key={i}>{p}</Fragment>;
        if (!c) return <span key={i} className="text-slate-400 line-through" title="Not a valid citation">{p}</span>;
        return (
          <Link
            key={i}
            href={`/lineage/${c.resultId}`}
            className="mx-0.5 rounded bg-violet-50 px-1 text-xs font-semibold text-violet-800 underline-offset-2 hover:underline"
            title={`${c.label} · ${c.fy}`}
            data-testid="citation-link"
          >
            {p}
          </Link>
        );
      })}
    </p>
  );
}

export function Steps({ steps, current, onSelect, canSelect }: {
  steps: string[]; current: number; onSelect: (i: number) => void; canSelect: (i: number) => boolean;
}) {
  return (
    <ol className="flex flex-wrap items-center gap-2" data-testid="stepper">
      {steps.map((s, i) => {
        const active = i === current;
        const done = i < current;
        const enabled = canSelect(i);
        return (
          <li key={s} className="flex items-center gap-2">
            <Button
              type="button"
              variant="bare"
              disabled={!enabled}
              onClick={() => enabled && onSelect(i)}
              data-testid={`step-${i + 1}`}
              data-active={active}
              className={cn(
                "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                active ? "border-primary-600 bg-primary-700 text-white" : done ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-600",
              )}
            >
              <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold", active ? "bg-white/20" : "bg-slate-100 text-slate-700")}>{i + 1}</span>
              {s}
            </Button>
            {i < steps.length - 1 && <span className="hidden h-px w-6 bg-slate-200 sm:block" />}
          </li>
        );
      })}
    </ol>
  );
}

export function Field({ label, children, hint, htmlFor }: { label: string; children: ReactNode; hint?: string; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
