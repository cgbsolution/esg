"use client";

// One reporting period for the whole portal. The header holds the control; every
// page reads the same choice from here. The choice lives in the address
// (?fy=2025-26&month=2025-04&compare=2024-25) so a link opens the same view.
// A page says what it needs in nav.ts:
//   month  a single month (entries, close readiness)
//   year   a financial year (figures, reports, dashboards)
//   any    a year, optionally narrowed to one month (queues, data quality)
//   none   not filtered by period

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useEsgMe } from "@/components/esg/esg-provider";
import { STAGES, type PeriodKind } from "@/components/shell/nav";
import type { EsgState } from "./api";

export type FyInfo = { fy: string; complete: boolean; months: { month: string; status: string }[] };

export type PeriodState = {
  kind: PeriodKind;
  /** "FY 2025-26"; empty only when the company has no periods yet. */
  fy: string;
  /** "2025-04-01", or null for the whole year. Always set on month pages. */
  month: string | null;
  /** The year to compare with: chosen, or the year before `fy`. */
  compare: string | null;
  fys: FyInfo[];
  /** The year list as a loaded resource, for pages that wrap content in <DataState>. */
  fysState: EsgState<FyInfo[]>;
  setFy: (fy: string) => void;
  setMonth: (month: string | null) => void;
  setCompare: (fy: string) => void;
};

const CLOSED = new Set(["LOCKED", "RESTATED"]);
const KEYS = ["fy", "month", "compare"] as const;

/** "FY 2025-26" <-> "2025-26" in the address. */
/** "FY 2025-26" as the address writes it: 2025-26. Links that keep the year use it. */
export const fyToParam = (fy: string) => fy.replace(/^FY\s*/, "");
const fyFromParam = (v: string | null) => (v ? (v.startsWith("FY") ? v : `FY ${v}`) : null);
/** "2025-04" or "2025-04-01" -> "2025-04-01". */
const monthFromParam = (v: string | null) => (v && /^\d{4}-\d{2}/.test(v) ? `${v.slice(0, 7)}-01` : null);

// The last part of an address that names one record (a task, a value under review, an issue).
const ITEM_ID = /^([0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export function kindOf(path: string): PeriodKind {
  // A page about one record carries its own month (shown in its title), so the header
  // offers no period: a chosen month there would contradict the record.
  if (ITEM_ID.test(path.split("/").pop() ?? "")) return "none";
  let best: { kind: PeriodKind; len: number } = { kind: "none", len: -1 };
  for (const s of STAGES) {
    for (const p of s.pages) {
      for (const base of [p.href, ...(p.also ?? [])]) {
        const hit = base === "/" ? path === "/" : path === base || path.startsWith(`${base}/`);
        // Pages reached through `also` (lineage, records) show one item, not a period.
        if (hit && base.length > best.len) best = { kind: base === p.href ? p.period ?? "none" : "none", len: base.length };
      }
    }
  }
  return best.kind;
}

/** The address params that are the period, so the shell can ignore them when deciding to remount a page. */
export function withoutPeriod(search: string): string {
  const q = new URLSearchParams(search);
  KEYS.forEach((k) => q.delete(k));
  return q.toString();
}

const Ctx = createContext<PeriodState | null>(null);
// The last choice made on purpose, kept for the session so moving between pages keeps it.
const MEMORY = "esg.period";

export function PeriodProvider({ children }: { children: ReactNode }) {
  const { me } = useEsgMe();
  const path = usePathname();
  const router = useRouter();
  const sp = useSearchParams();
  const kind = kindOf(path);

  const fys = useMemo<FyInfo[]>(() => {
    const by = new Map<string, FyInfo>();
    for (const p of me.periods ?? []) {
      const f = by.get(p.fy) ?? { fy: p.fy, complete: false, months: [] };
      f.months.push({ month: p.month, status: p.status });
      by.set(p.fy, f);
    }
    return [...by.values()]
      .map((f) => ({ ...f, months: f.months.sort((a, b) => a.month.localeCompare(b.month)), complete: f.months.length === 12 && f.months.every((m) => CLOSED.has(m.status)) }))
      .sort((a, b) => a.fy.localeCompare(b.fy));
  }, [me.periods]);

  const qFy = fyFromParam(sp.get("fy"));
  const qMonth = monthFromParam(sp.get("month"));
  const qCompare = fyFromParam(sp.get("compare"));
  const known = (fy: string | null) => !!fy && fys.some((f) => f.fy === fy);
  const fyOfMonth = (m: string | null) => (m ? fys.find((f) => f.months.some((x) => x.month === m))?.fy ?? null : null);

  // Defaults: month pages open on the working month; year pages on the latest complete year.
  const latestComplete = [...fys].reverse().find((f) => f.complete)?.fy ?? fys[fys.length - 1]?.fy ?? "";
  let fy: string;
  let month: string | null;
  if (kind === "month") {
    month = qMonth && fyOfMonth(qMonth) ? qMonth : null;
    fy = month ? fyOfMonth(month)! : known(qFy) ? qFy! : me.currentFy ?? latestComplete;
    if (!month) {
      const inFy = fys.find((f) => f.fy === fy)?.months ?? [];
      month = fy === me.currentFy && me.currentMonth ? me.currentMonth : inFy.find((m) => !CLOSED.has(m.status))?.month ?? inFy[inFy.length - 1]?.month ?? null;
    }
  } else {
    // Year pages report on the latest complete year; work lists ("any") on the working year.
    const fallback = kind === "any" && known(me.currentFy) ? me.currentFy! : latestComplete;
    fy = known(qFy) ? qFy! : fyOfMonth(qMonth) ?? fallback;
    month = kind === "any" && qMonth && fyOfMonth(qMonth) === fy ? qMonth : null;
  }
  const before = fys[fys.findIndex((f) => f.fy === fy) - 1]?.fy ?? null;
  const compare = known(qCompare) && qCompare !== fy ? qCompare : before;

  const write = useCallback(
    (next: { fy?: string | null; month?: string | null; compare?: string | null }) => {
      const q = new URLSearchParams(sp.toString());
      for (const k of KEYS) {
        if (!(k in next)) continue;
        const v = next[k];
        if (v) q.set(k, k === "month" ? v.slice(0, 7) : fyToParam(v));
        else q.delete(k);
      }
      try {
        sessionStorage.setItem(MEMORY, JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, q.get(k)]))));
      } catch { /* private mode */ }
      const s = q.toString();
      router.replace(s ? `${path}?${s}` : path, { scroll: false });
    },
    [sp, path, router],
  );

  // Arriving without a period in the address: bring the last deliberate choice along.
  const restored = useRef<string | null>(null);
  useEffect(() => {
    if (kind === "none" || KEYS.some((k) => sp.has(k)) || restored.current === path) return;
    restored.current = path;
    let saved: Record<string, string | null> = {};
    try {
      saved = JSON.parse(sessionStorage.getItem(MEMORY) ?? "{}");
    } catch { /* ignore */ }
    if (!saved.fy && !saved.month) return;
    const q = new URLSearchParams(sp.toString());
    for (const k of KEYS) if (saved[k]) q.set(k, saved[k]!);
    router.replace(`${path}?${q.toString()}`, { scroll: false });
  }, [kind, path, sp, router]);

  const fysState = useMemo<EsgState<FyInfo[]>>(() => ({ data: fys, error: null, loading: false, reload: () => undefined }), [fys]);
  const value: PeriodState = {
    kind,
    fy,
    month,
    compare,
    fys,
    fysState,
    setFy: (next) => write({ fy: next, month: null, compare: null }),
    setMonth: (m) => write(m ? { fy: fyOfMonth(m), month: m } : { month: null }),
    setCompare: (c) => write({ compare: c }),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePeriod(): PeriodState {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePeriod must be used inside <PeriodProvider>");
  return c;
}

/** Query string for an API call: fy, and month when one is chosen. */
export function periodQuery(p: Pick<PeriodState, "fy" | "month">, extra: Record<string, string | undefined | null> = {}): string {
  const q = new URLSearchParams();
  if (p.fy) q.set("fy", p.fy);
  if (p.month) q.set("month", p.month);
  for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
  return q.toString();
}
