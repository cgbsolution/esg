"use client";

// The reporting year as twelve months, each showing whether it is still open,
// in review, locked or restated. Small in the shell, large on the overview.

import Link from "next/link";
import { fmtMonth } from "@/lib/esg/format";
import { cn } from "@/lib/utils";

export type Period = { id: string; month: string; label: string; fy: string; status: string; version: number; lockedAt: string | null; lockedBy: string | null; openBlockers: number };
export type YearMonth = { month: string; state: string; period: Period | null };

export const STATE_LABEL: Record<string, string> = { LOCKED: "Locked", RESTATED: "Restated", IN_REVIEW: "In review", OPEN: "Open", FUTURE: "Not started" };
const CLOSED = new Set(["LOCKED", "RESTATED"]);

/** The financial year being worked on: the one holding the first month after the
 *  last lock. An old month opened only for an import does not count. */
export function workingYear(periods: Period[]): { fy: string; months: YearMonth[] } | null {
  const asc = [...periods].sort((a, b) => a.month.localeCompare(b.month));
  const lastClosed = asc.map((p) => CLOSED.has(p.status)).lastIndexOf(true);
  const anchor = asc[lastClosed + 1] ?? asc[asc.length - 1];
  if (!anchor) return null;
  const start = Number(anchor.fy.slice(3, 7));
  const by = new Map(asc.map((p) => [p.month.slice(0, 7), p]));
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = ((i + 3) % 12) + 1;
    const month = `${start + (i >= 9 ? 1 : 0)}-${String(m).padStart(2, "0")}`;
    const period = by.get(month) ?? null;
    return { month: `${month}-01`, state: period?.status ?? "FUTURE", period };
  });
  return { fy: anchor.fy, months };
}

const say = (m: YearMonth) =>
  `${fmtMonth(m.month)}: ${(STATE_LABEL[m.state] ?? m.state).toLowerCase()}${m.period?.openBlockers ? `, ${m.period.openBlockers} blocker${m.period.openBlockers === 1 ? "" : "s"}` : ""}`;
const hrefOf = (m: YearMonth) => (CLOSED.has(m.state) ? "/periods" : `/close?month=${m.month}`);

export function YearStripSmall({ periods }: { periods: Period[] }) {
  const y = workingYear(periods);
  if (!y) return null;
  return (
    <nav aria-label={`Reporting year ${y.fy}`} className="flex items-center gap-2.5" data-testid="year-strip">
      <span className="text-[13px] font-semibold text-slate-700">{y.fy}</span>
      <ol className="flex gap-[3px]">
        {y.months.map((m) => {
          const cls = "mo grid h-6 w-[22px] place-items-center rounded-sm text-[11px] font-semibold leading-none";
          const initial = fmtMonth(m.month)[0];
          return (
            <li key={m.month}>
              {m.period ? (
                <Link href={hrefOf(m)} className={cls} data-state={m.state} title={say(m)} aria-label={say(m)}>{initial}</Link>
              ) : (
                <span className={cls} data-state="FUTURE" title={say(m)} aria-label={say(m)} role="img">{initial}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function YearStripLarge({ periods }: { periods: Period[] }) {
  const y = workingYear(periods);
  if (!y) return null;
  return (
    <ol className="grid grid-cols-4 gap-1 sm:grid-cols-6 lg:grid-cols-12" data-testid="year-strip-large" aria-label={`Reporting year ${y.fy}`}>
      {y.months.map((m) => {
        const body = (
          <>
            <span className="text-[15px] font-semibold leading-none">{fmtMonth(m.month).slice(0, 3)}</span>
            <span className={cn("text-xs leading-tight", m.state === "IN_REVIEW" && "w-fit bg-primary-50 pr-1")}>
              {STATE_LABEL[m.state] ?? m.state}
              {m.period?.openBlockers ? <span className="block font-semibold text-rose-700">{m.period.openBlockers} blocker{m.period.openBlockers === 1 ? "" : "s"}</span> : null}
            </span>
          </>
        );
        const cls = "mo flex h-[84px] flex-col justify-between rounded-md p-2.5";
        return (
          <li key={m.month}>
            {m.period ? <Link href={hrefOf(m)} className={cn(cls, "hover:outline hover:outline-2 hover:outline-primary-900")} data-state={m.state}>{body}</Link> : <div className={cls} data-state="FUTURE">{body}</div>}
          </li>
        );
      })}
    </ol>
  );
}
