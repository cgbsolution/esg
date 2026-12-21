"use client";

// What happened to one entry: who did what, when, and the value before and after. The same panel stands on every
// screen where something is entered or decided. Rows come from the audit log; an entry loaded before the log began
// shows what the ledger kept of it, and says so.

import { useState, type ReactNode } from "react";
import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/esg/ui";
import { useEsg } from "@/lib/esg/api";
import { actionLabel, fmtDateTime, fmtNum, fmtValue, roleLabel, shortHash, STATUS_LABEL } from "@/lib/esg/format";
import { defineCompleteMessages, useMessages } from "@/lib/esg/messages";

export type AuditRow = {
  id: string; at: string; action: string; entity: string; entityId: string | null; actorId: string | null; actor: string | null; role: string | null;
  before: Record<string, unknown> | null; after: Record<string, unknown> | null; reason: string | null; detail: Record<string, unknown> | null;
  ip: string | null; hash: string | null; prevHash: string | null; fromEntry?: boolean;
  name?: string | null; siteCode?: string | null; site?: string | null; month?: string | null;
};

const HM = defineCompleteMessages({
  en: { title: "History", desc: "Every step of this entry, with the value before and after.", none: "Nothing has happened here yet.", all: "Show all {n} steps", less: "Show the latest steps", system: "System", fromEntry: "From the entry itself", empty: "empty", reason: "Reason" },
  hi: { title: "इतिहास", desc: "इस प्रविष्टि का हर चरण, पहले और बाद के मान के साथ।", none: "यहाँ अभी तक कुछ नहीं हुआ है।", all: "सभी {n} चरण दिखाएँ", less: "नवीनतम चरण दिखाएँ", system: "सिस्टम", fromEntry: "प्रविष्टि से ही", empty: "खाली", reason: "कारण" },
  kn: { title: "ಇತಿಹಾಸ", desc: "ಈ ನಮೂದಿನ ಪ್ರತಿ ಹಂತ, ಮೊದಲಿನ ಮತ್ತು ನಂತರದ ಮೌಲ್ಯದೊಂದಿಗೆ.", none: "ಇಲ್ಲಿ ಇನ್ನೂ ಏನೂ ನಡೆದಿಲ್ಲ.", all: "ಎಲ್ಲಾ {n} ಹಂತಗಳನ್ನು ತೋರಿಸಿ", less: "ಇತ್ತೀಚಿನ ಹಂತಗಳನ್ನು ತೋರಿಸಿ", system: "ವ್ಯವಸ್ಥೆ", fromEntry: "ನಮೂದಿನಿಂದಲೇ", empty: "ಖಾಲಿ", reason: "ಕಾರಣ" },
  ta: { title: "வரலாறு", desc: "இந்தப் பதிவின் ஒவ்வொரு படியும், முன் மற்றும் பின் மதிப்புடன்.", none: "இங்கு இன்னும் எதுவும் நடக்கவில்லை.", all: "அனைத்து {n} படிகளையும் காட்டு", less: "சமீபத்திய படிகளைக் காட்டு", system: "அமைப்பு", fromEntry: "பதிவிலிருந்தே", empty: "காலி", reason: "காரணம்" },
});

// Columns that say nothing to a reader: ids, positions in the chain, and what another line already says.
const NOISE = /Id$|Ids$|^id$|^isCurrent$|^version$|^sourceDetailJson$|^aiFieldsJson$|^normalised|^periodMonth$|^reviewedAt$|^submittedAt$|^resolvedAt$|^decidedAt$|^diffJson$|^threadJson$|Hash$/;

export const fieldLabel = (k: string) => {
  const w = k.replace(/Json$/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();
  return w.charAt(0).toUpperCase() + w.slice(1);
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function show(v: unknown, empty: string): string {
  if (v === null || v === undefined || v === "") return empty;
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (typeof v === "number") return fmtNum(v);
  if (typeof v === "string") return STATUS_LABEL[v] ?? (/^\d{4}-\d\d-\d\dT/.test(v) ? fmtDateTime(v) : v);
  if (isObj(v)) return Object.entries(v).slice(0, 6).map(([k, x]) => `${fieldLabel(k)}: ${show(x, empty)}`).join(", ");
  return (v as unknown[]).map((x) => show(x, empty)).join(", ");
}

/** "Value 4.2 t → 4.4 t", one line per field that changed. */
export function Changes({ row, empty, limit = 6 }: { row: Pick<AuditRow, "before" | "after">; empty: string; limit?: number }) {
  const b = row.before ?? {}, a = row.after ?? {};
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !NOISE.test(k) && JSON.stringify(b[k]) !== JSON.stringify(a[k]));
  const lines: { k: string; was: string | null; now: string }[] = [];
  const num = (o: Record<string, unknown>) => (typeof o.value === "number" ? fmtValue(o.value, typeof o.unit === "string" ? o.unit : null) : null);
  if (keys.includes("value")) lines.push({ k: "Value", was: row.before && "value" in b ? num(b) ?? empty : null, now: num(a.unit === undefined ? { ...a, unit: b.unit } : a) ?? empty });
  for (const k of keys) {
    if (k === "value" || (k === "unit" && keys.includes("value"))) continue;
    if (!row.before && (a[k] === null || a[k] === "" || a[k] === false)) continue;
    lines.push({ k: fieldLabel(k), was: row.before ? show(b[k], empty) : null, now: show(a[k], empty) });
  }
  if (!lines.length) return null;
  return (
    <ul className="space-y-0.5 text-sm text-slate-700">
      {lines.slice(0, limit).map((l) => (
        <li key={l.k} className="flex flex-wrap items-baseline gap-x-1.5 break-words">
          <span className="text-slate-500">{l.k}</span>
          {l.was !== null && <><span className="tabular-nums line-through decoration-slate-400">{l.was}</span><ArrowRight className="h-3 w-3 shrink-0 self-center text-slate-500" aria-label="to" /></>}
          <span className="font-medium tabular-nums">{l.now}</span>
        </li>
      ))}
      {lines.length > limit && <li className="text-xs text-slate-500">+{lines.length - limit}</li>}
    </ul>
  );
}

const SHOWN = 6;

export function EntryHistory({ kind, id, locale, actions }: { kind: string; id: string; locale?: string; actions?: ReactNode }) {
  const t = useMessages(HM, locale);
  const st = useEsg<{ items: AuditRow[] }>(`/history/${kind}/${encodeURIComponent(id)}`);
  const [all, setAll] = useState(false);
  const items = [...(st.data?.items ?? [])].reverse();
  const shown = all ? items : items.slice(0, SHOWN);
  return (
    <Card data-testid="entry-history">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div><CardTitle className="text-base">{t("title")}</CardTitle><CardDescription>{t("desc")}</CardDescription></div>
          {actions}
        </div>
      </CardHeader>
      <CardContent>
        {st.error ? <ErrorState error={st.error} onRetry={st.reload} /> : !st.data ? <LoadingState rows={3} /> : !items.length ? (
          <p className="text-sm text-slate-500" data-testid="history-none">{t("none")}</p>
        ) : (
          <>
            <ol className="space-y-3 border-l border-slate-200 pl-4">
              {shown.map((r) => (
                <li key={r.id} className="relative" data-testid="history-row" data-action={r.action}>
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-river-600" aria-hidden />
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                    <span className="font-medium text-slate-900">{actionLabel(r.action)}</span>
                    <span className="text-slate-600">{r.actor ?? t("system")}{r.role ? ` (${roleLabel(r.role)})` : ""}</span>
                    <time className="text-slate-500" dateTime={r.at}>{fmtDateTime(r.at)}</time>
                    {r.fromEntry && <Badge className="border-slate-200 bg-slate-50 text-slate-600">{t("fromEntry")}</Badge>}
                  </p>
                  <Changes row={r} empty={t("empty")} />
                  {r.reason && <p className="mt-0.5 break-words text-sm text-slate-600"><span className="text-slate-500">{t("reason")}: </span>{r.reason}</p>}
                  {r.hash && <p className="font-mono text-[11px] text-slate-500" title={r.hash}>{shortHash(r.hash)}</p>}
                </li>
              ))}
            </ol>
            {items.length > SHOWN && (
              <Button variant="ghost" size="sm" className="mt-3" onClick={() => setAll(!all)} data-testid="history-all">
                {all ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />} {all ? t("less") : t("all", { n: items.length })}
              </Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
