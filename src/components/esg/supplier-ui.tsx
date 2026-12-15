"use client";

// Pieces shared by the supplier portal screens (WS7): the top bar with the
// language switch, state badges, and the hook that gives every screen its
// strings in the supplier's language.

import { useCallback, useState, type ReactNode } from "react";
import { Globe, LogOut } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectItem } from "@/components/ui/select";
import { LOCALES, setEsgLocale, useEsgI18n, type EsgLocale } from "@/lib/esg/i18n";
import { translate } from "@/lib/esg/messages";
import { sp, type SpState } from "@/lib/esg/supplier";
import { SM, type SupplierKey } from "@/lib/esg/supplier-messages";

export function useSpText(defaultLocale?: string) {
  const i18n = useEsgI18n(defaultLocale);
  const t = useCallback((k: SupplierKey, vars?: Record<string, string | number>) => translate(SM, i18n.locale, k, vars), [i18n.locale]);
  /** Changes the language on this device and remembers it for the contact (reminder emails follow it). */
  const choose = useCallback(async (l: EsgLocale, remember = true) => {
    setEsgLocale(l);
    if (remember) await sp("/me", { method: "PATCH", json: { locale: l }, quiet401: true }).catch(() => null);
  }, []);
  return { locale: i18n.locale, t, choose, dateLabel: i18n.dateLabel };
}

export function SpLangSwitch({ locale, onChange, label }: { locale: EsgLocale; onChange: (l: EsgLocale) => void; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <Globe className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
      <Select aria-label={label} value={locale} onValueChange={(v) => onChange(v as EsgLocale)} className="h-9 w-[7.5rem]" data-testid="sp-lang">
        {LOCALES.map((l) => (
          <SelectItem key={l.code} value={l.code} data-testid={`sp-lang-${l.code}`}>{l.label}</SelectItem>
        ))}
      </Select>
    </div>
  );
}

export function SpTopBar({ title, sub, right }: { title: string; sub?: string | null; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold leading-tight text-slate-900 sm:text-2xl">{title}</h1>
        {sub && <p className="mt-1 text-sm text-slate-600">{sub}</p>}
      </div>
      {right && <div className="flex items-center gap-2">{right}</div>}
    </div>
  );
}

export function SignOutButton({ label }: { label: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button variant="ghost" size="sm" disabled={busy} data-testid="sp-signout" onClick={async () => {
      setBusy(true);
      await fetch("/api/supplier-session", { method: "DELETE" }).catch(() => null);
      window.location.assign("/esg-supplier/signin?why=signedout");
    }}>
      <LogOut className="h-4 w-4" aria-hidden /> {label}
    </Button>
  );
}

const TONE: Record<SpState, string> = {
  NOT_OPENED: "border-slate-300 bg-slate-100 text-slate-700",
  IN_PROGRESS: "border-river-300 bg-river-50 text-river-800",
  SUBMITTED: "border-violet-300 bg-violet-50 text-violet-800",
  RETURNED: "border-amber-400 bg-amber-50 text-amber-900",
  ACCEPTED: "border-emerald-300 bg-emerald-50 text-emerald-800",
};

export function SpStateBadge({ state, label }: { state: SpState; label: string }) {
  return <Badge className={TONE[state] ?? TONE.NOT_OPENED} data-testid="sp-state" data-state={state}>{label}</Badge>;
}
