"use client";

// Shared building blocks: page states, tags, and figures that link to their lineage.

import Link from "next/link";
import { AlertTriangle, Bot, FileSearch, Inbox, Loader2, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectItem } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { SOURCE_LABEL, STATUS_LABEL, fmtMonth, fmtValue } from "@/lib/esg/format";
import type { EsgApiError } from "@/lib/esg/api";

// ── states ──────────────────────────────────────────────────────────────────
export function LoadingState({ rows = 4, label = "Loading…" }: { rows?: number; label?: string }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label={label} data-testid="esg-loading">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

export function ErrorState({ error, onRetry, title = "This could not be loaded" }: { error: EsgApiError | Error | null; onRetry?: () => void; title?: string }) {
  if (!error) return null;
  return (
    <Alert variant="destructive" size="lg" data-testid="esg-error">
      <AlertTriangle />
      <div>
        <AlertTitle>{(error as EsgApiError).status === 403 ? "No access" : title}</AlertTitle>
        <AlertDescription className="mt-1">{error.message}</AlertDescription>
        {onRetry && (error as EsgApiError).status !== 403 && (
          <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" /> Try again
          </Button>
        )}
      </div>
    </Alert>
  );
}

export function EmptyState({ title, description, icon, action }: { title: string; description?: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex gap-3 rounded-lg border border-dashed border-slate-400/60 px-5 py-6" data-testid="esg-empty">
      <div className="mt-0.5 text-slate-400 [&>svg]:h-5 [&>svg]:w-5">{icon ?? <Inbox />}</div>
      <div>
        <p className="font-semibold text-slate-800">{title}</p>
        {description && <p className="measure mt-0.5 text-sm text-slate-600">{description}</p>}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}

/** Standard data wrapper: loading → error → empty → content. */
export function DataState<T>({ state, empty, children, rows }: {
  state: { data: T | null; error: EsgApiError | null; loading: boolean; reload: () => void };
  empty?: (d: T) => boolean;
  children: (d: T) => ReactNode;
  rows?: number;
}) {
  if (state.loading && !state.data) return <LoadingState rows={rows} />;
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (!state.data) return <EmptyState title="Nothing to show" icon={<FileSearch className="h-8 w-8" />} />;
  if (empty && empty(state.data)) return <EmptyState title="Nothing here yet" icon={<FileSearch className="h-8 w-8" />} />;
  return <>{children(state.data)}</>;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-4 w-4 animate-spin", className)} />;
}

// ── badges ──────────────────────────────────────────────────────────────────
const STATUS_TONE: Record<string, string> = {
  OPEN: "border-slate-200 bg-slate-50 text-slate-700",
  DRAFT: "border-slate-200 bg-slate-50 text-slate-700",
  EMPTY: "border-slate-200 bg-slate-50 text-slate-500",
  SUBMITTED: "border-blue-200 bg-blue-50 text-blue-800",
  SENT: "border-blue-200 bg-blue-50 text-blue-800",
  IN_REVIEW: "border-blue-200 bg-blue-50 text-blue-800",
  REQUESTED: "border-amber-200 bg-amber-50 text-amber-900",
  RETURNED: "border-amber-200 bg-amber-50 text-amber-900",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  PUBLISHED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  RESPONDED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  RESOLVED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  ACCEPTED: "border-teal-200 bg-teal-50 text-teal-800",
  REVIEWED: "border-teal-200 bg-teal-50 text-teal-800",
  LOCKED: "border-primary-400 bg-primary-100 text-primary-900",
  RESTATED: "border-violet-200 bg-violet-50 text-violet-800",
  SUPERSEDED: "border-slate-200 bg-slate-100 text-slate-500",
  REJECTED: "border-rose-200 bg-rose-50 text-rose-800",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <Badge className={STATUS_TONE[status] ?? "border-slate-200 bg-slate-50 text-slate-700"} data-status={status}>
      {label ?? STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  const tone = severity === "BLOCKER" ? "border-rose-200 bg-rose-50 text-rose-800" : severity === "WARN" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-sky-200 bg-sky-50 text-sky-800";
  return <Badge className={tone}>{severity === "WARN" ? "Warning" : severity === "BLOCKER" ? "Blocker" : "Info"}</Badge>;
}

const SOURCE_TONE: Record<string, string> = {
  METER: "border-cyan-200 bg-cyan-50 text-cyan-800",
  BILL: "border-blue-200 bg-blue-50 text-blue-800",
  MODULE: "border-violet-200 bg-violet-50 text-violet-800",
  IMPORT: "border-amber-200 bg-amber-50 text-amber-900",
  MANUAL: "border-slate-200 bg-slate-50 text-slate-700",
  API: "border-teal-200 bg-teal-50 text-teal-800",
};

export function SourceBadge({ source }: { source: string }) {
  return <Badge className={SOURCE_TONE[source] ?? SOURCE_TONE.MANUAL} title={`Source: ${SOURCE_LABEL[source] ?? source}`}>{SOURCE_LABEL[source] ?? source}</Badge>;
}

export function CoverageBadge({ coverage }: { coverage: string }) {
  const tone = coverage === "FULL" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : coverage === "PARTIAL" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-slate-200 bg-slate-50 text-slate-500";
  return <Badge className={tone}>{coverage === "FULL" ? "Fully covered" : coverage === "PARTIAL" ? "Partly covered" : "Not covered"}</Badge>;
}

export function AiBadge({ label = "AI-assisted" }: { label?: string }) {
  return (
    <Badge className="border-violet-200 bg-violet-50 text-violet-800">
      <Bot className="h-3 w-3" /> {label}
    </Badge>
  );
}

export function DemoBadge() {
  return <Badge className="border-amber-300 bg-amber-100 text-amber-900">DEMO DATA</Badge>;
}

// ── figures ─────────────────────────────────────────────────────────────────
/** A figure that links to its lineage (record → factor version → result) in one click. */
export function LineageValue({ resultId, value, unit, computable = true, note, className }: {
  resultId?: string | null; value: number | null | undefined; unit?: string | null; computable?: boolean; note?: string | null; className?: string;
}) {
  const text = fmtValue(value, unit, computable);
  if (!computable) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className={cn("cursor-help text-sm italic text-slate-500", className)} data-testid="cannot-be-computed">{text}</span>
        </TooltipTrigger>
        {note && <TooltipContent className="max-w-xs">{note}</TooltipContent>}
      </Tooltip>
    );
  }
  if (!resultId) return <span className={cn("tabular-nums", className)}>{text}</span>;
  return (
    <Link href={`/lineage/${resultId}`} title="Show how this figure was calculated" className={cn("tabular-nums font-semibold text-slate-900 underline decoration-river-400 decoration-dotted decoration-[1.5px] underline-offset-[5px] hover:text-river-700 hover:decoration-solid", className)} data-testid="lineage-link">
      {text}
    </Link>
  );
}

/** A headline figure as a ruled column, the way a printed report sets its key numbers. */
export function KpiCard({ label, value, unit, sub, resultId, computable = true, note, tone }: {
  label: string; value: number | null | undefined; unit?: string | null; sub?: ReactNode; resultId?: string | null;
  computable?: boolean; note?: string | null; tone?: "good" | "bad" | "neutral";
}) {
  return (
    <div className="h-full border-t-2 border-slate-900 pt-2.5">
      <p className="text-[13px] font-medium leading-snug text-slate-600">{label}</p>
      <p className="mt-1.5 text-[25px] font-bold leading-tight tracking-[-0.02em]">
        <LineageValue resultId={resultId} value={value} unit={unit} computable={computable} note={note} className={computable ? "font-bold" : "text-lg font-medium"} />
      </p>
      {sub && <div className={cn("mt-1.5 text-[13px] leading-snug", tone === "good" ? "text-emerald-700" : tone === "bad" ? "text-rose-700" : "text-slate-500")}>{sub}</div>}
    </div>
  );
}

// ── selectors ───────────────────────────────────────────────────────────────
export function FySelect({ value, options, onChange, id = "fy" }: { value: string; options: string[]; onChange: (v: string) => void; id?: string }) {
  return (
    <Select id={id} aria-label="Financial year" value={value} onValueChange={onChange} className="w-40 bg-white">
      {options.map((f) => (
        <SelectItem key={f} value={f}>{f}</SelectItem>
      ))}
    </Select>
  );
}

export function MonthSelect({ value, options, onChange, id = "month" }: { value: string; options: string[]; onChange: (v: string) => void; id?: string }) {
  return (
    <Select id={id} aria-label="Month" value={value} onValueChange={onChange} className="w-40 bg-white">
      {options.map((m) => (
        <SelectItem key={m} value={m}>{fmtMonth(m)}</SelectItem>
      ))}
    </Select>
  );
}

export function Section({ title, description, action, children }: { title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-x-4 gap-y-2 space-y-0">
        <div>
          <CardTitle className="text-[17px]">{title}</CardTitle>
          {description && <CardDescription className="mt-1">{description}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
