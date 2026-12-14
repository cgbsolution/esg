"use client";

// Building blocks for the core ESG flows (F1–F6): language switcher and
// translated data states for the contributor / checker screens, the evidence
// viewer, unit conversion preview and a small async-action helper.

import { AlertTriangle, ExternalLink, FileText, Globe, Image as ImageIcon, RefreshCw } from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Select, SelectItem } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { EsgApiError } from "@/lib/esg/api";
import { LOCALES, type EsgI18n, type EsgLocale } from "@/lib/esg/i18n";
import { EmptyState, LoadingState } from "./ui";

// ── language ────────────────────────────────────────────────────────────────
export function LangSwitch({ i18n }: { i18n: EsgI18n }) {
  return (
    <div className="flex items-center gap-2">
      <Globe className="h-4 w-4 text-slate-500" aria-hidden />
      <Select aria-label={i18n.t("language")} value={i18n.locale} onValueChange={(v) => i18n.setLocale(v as EsgLocale)}
        className="w-32" data-testid="lang-switch">
        {LOCALES.map((l) => (
          <SelectItem key={l.code} value={l.code}>{l.label}</SelectItem>
        ))}
      </Select>
    </div>
  );
}

// ── translated states (F1/F2 screens show no English when another language is chosen) ──
export function TError({ error, onRetry, i18n }: { error: EsgApiError | Error | null; onRetry?: () => void; i18n: EsgI18n }) {
  if (!error) return null;
  const st = (error as EsgApiError).status;
  return (
    <Alert variant="destructive" size="lg" data-testid="esg-error">
      <AlertTriangle />
      <div>
        <AlertTitle>{st === 403 ? i18n.t("noAccess") : i18n.t("loadError")}</AlertTitle>
        <AlertDescription className="mt-1">{error.message}</AlertDescription>
        {onRetry && st !== 403 && (
          <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" /> {i18n.t("retry")}
          </Button>
        )}
      </div>
    </Alert>
  );
}

export function TDataState<T>({ state, i18n, empty, emptyTitle, emptyDesc, children, rows }: {
  state: { data: T | null; error: EsgApiError | null; loading: boolean; reload: () => void };
  i18n: EsgI18n;
  empty?: (d: T) => boolean;
  emptyTitle: string;
  emptyDesc?: string;
  children: (d: T) => ReactNode;
  rows?: number;
}) {
  if (state.loading && !state.data) return <LoadingState rows={rows} label={i18n.t("loading")} />;
  if (state.error) return <TError error={state.error} onRetry={state.reload} i18n={i18n} />;
  if (!state.data || (empty && empty(state.data))) return <EmptyState title={emptyTitle} description={emptyDesc} />;
  return <>{children(state.data)}</>;
}

// ── async action helper ─────────────────────────────────────────────────────
/** Runs one async action at a time and keeps its error for display. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<EsgApiError | null>(null);
  const run = useCallback(async <T,>(key: string, fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(key);
    setError(null);
    try {
      return await fn();
    } catch (e: any) {
      setError(e instanceof EsgApiError ? e : new EsgApiError(0, String(e?.message ?? e)));
      return undefined;
    } finally {
      setBusy(null);
    }
  }, []);
  return { busy, error, setError, run };
}

export function ActionError({ error, title = "That did not work" }: { error: EsgApiError | null; title?: string }) {
  if (!error) return null;
  return (
    <Alert variant="destructive" data-testid="action-error">
      <AlertTriangle />
      <div>
        <AlertTitle>{error.status === 403 ? "Not allowed" : error.status === 423 ? "Period locked" : title}</AlertTitle>
        <AlertDescription>{error.message}</AlertDescription>
      </div>
    </Alert>
  );
}

// ── evidence ────────────────────────────────────────────────────────────────
export type EvidenceItem = {
  id: string; name: string; sha256: string; sizeBytes: number; mimeType: string; captureMethod: string; capturedAt: string;
  aiExtraction?: any; duplicateOfId?: string | null;
};

export const evidenceUrl = (id: string) => `/api/esg/evidence/${id}/download`;

export function fmtBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

/** PDF / image viewer for a piece of evidence, with an Open button (downloads are logged server-side). */
export function EvidenceViewer({ items, openLabel = "Open", emptyLabel = "No evidence attached.", noPreviewLabel = "No preview for this file type — use Open.", className }: {
  items: EvidenceItem[]; openLabel?: string; emptyLabel?: string; noPreviewLabel?: string; className?: string;
}) {
  const [sel, setSel] = useState(0);
  if (!items.length) return <p className="text-sm text-slate-500" data-testid="evidence-empty">{emptyLabel}</p>;
  const cur = items[Math.min(sel, items.length - 1)];
  const isPdf = cur.mimeType === "application/pdf";
  const isImg = cur.mimeType.startsWith("image/");
  return (
    <div className={cn("space-y-3", className)} data-testid="evidence-viewer">
      <div className="flex flex-wrap items-center gap-2">
        {items.length > 1 ? (
          <Select aria-label="Evidence file" value={String(sel)} onValueChange={(v) => setSel(Number(v))} className="min-w-0 flex-1">
            {items.map((e, i) => (
              <SelectItem key={e.id} value={String(i)}>{e.name}</SelectItem>
            ))}
          </Select>
        ) : (
          <span className="flex min-w-0 flex-1 items-center gap-2 truncate text-sm font-medium text-slate-800">
            {isPdf ? <FileText className="h-4 w-4 shrink-0" /> : <ImageIcon className="h-4 w-4 shrink-0" />} <span className="truncate">{cur.name}</span>
          </span>
        )}
        <Button variant="outline" size="sm" onClick={() => window.open(evidenceUrl(cur.id), "_blank", "noopener")} data-testid="evidence-open">
          <ExternalLink className="h-3.5 w-3.5" /> {openLabel}
        </Button>
      </div>
      <div className="overflow-hidden rounded-md border bg-slate-50">
        {isPdf ? (
          <object data={evidenceUrl(cur.id)} type="application/pdf" className="h-[480px] w-full" aria-label={cur.name} data-testid="evidence-pdf">
            <iframe src={evidenceUrl(cur.id)} title={cur.name} className="h-[480px] w-full" />
          </object>
        ) : isImg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={evidenceUrl(cur.id)} alt={cur.name} className="mx-auto max-h-[480px] object-contain" data-testid="evidence-img" />
        ) : (
          <p className="p-6 text-center text-sm text-slate-500">{noPreviewLabel}</p>
        )}
      </div>
      <p className="break-all text-[11px] text-slate-500">SHA-256 {cur.sha256.slice(0, 16)}… · {fmtBytes(cur.sizeBytes)}</p>
    </div>
  );
}

// ── units (mirrors app/esg/units.py; preview only — the server converts and logs) ──
const DIMS: Record<string, Record<string, number>> = {
  kWh: { Wh: 0.001, kWh: 1, MWh: 1000, GWh: 1_000_000 },
  GJ: { MJ: 0.001, GJ: 1, TJ: 1000 },
  L: { mL: 0.001, L: 1, kL: 1000 },
  kL: { L: 0.001, kL: 1, m3: 1, ML: 1000 },
  scm: { scm: 1, m3: 1, MMSCM: 1_000_000 },
  kg: { g: 0.001, kg: 1, t: 1000, MT: 1000 },
  t: { kg: 0.001, t: 1, MT: 1 },
  h: { min: 1 / 60, h: 1 },
  count: { count: 1, pcs: 1, nos: 1 },
  pcs: { count: 1, pcs: 1, nos: 1 },
  INR: { INR: 1, "INR lakh": 100_000, "INR crore": 10_000_000 },
};

export function toCanonical(value: number, unit: string, canonical: string): number | null {
  if (unit === canonical) return value;
  const t = DIMS[canonical];
  if (!t || !(unit in t) || !(canonical in t)) return null;
  return (value * t[unit]) / t[canonical];
}

export function variancePct(value: number | null, last: number | null | undefined): number | null {
  if (value === null || last === null || last === undefined || last === 0) return null;
  return ((value - last) * 100) / last;
}
