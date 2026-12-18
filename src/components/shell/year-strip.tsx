"use client";

// The reporting year as twelve months, each showing whether it is still open,
// in review, locked or restated, on the overview.

import Link from "next/link";
import { fmtMonth } from "@/lib/esg/format";
import { cn } from "@/lib/utils";

export type Period = { id: string; month: string; label: string; fy: string; status: string; version: number; lockedAt: string | null; lockedBy: string | null; openBlockers: number };
export type YearMonth = { month: string; state: string; period: Period | null };

export const STATE_LABEL: Record<string, string> = { LOCKED: "Locked", RESTATED: "Restated", IN_REVIEW: "In review", OPEN: "Open", FUTURE: "Not started", NOT_OPENED: "Not opened" };
const CLOSED = new Set(["LOCKED", "RESTATED"]);

/** The financial year being worked on: the one holding the first month after the
 *  last lock. An old month opened only for an import does not count. */
export function workingYear(periods: Period[], today: Date = new Date()): { fy: string; months: YearMonth[] } | null {
  // A month that has not begun is "Not started", even when a row exists for it (an annual form is filed
  // against the year's last month). A month that has begun without being opened says so.
  const now = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const asc = [...periods].filter((p) => p.month.slice(0, 7) <= now || CLOSED.has(p.status)).sort((a, b) => a.month.localeCompare(b.month));
  const lastClosed = asc.map((p) => CLOSED.has(p.status)).lastIndexOf(true);
  const anchor = asc[lastClosed + 1] ?? asc[asc.length - 1];
  if (!anchor) return null;
  const start = Number(anchor.fy.slice(3, 7));
  const by = new Map(asc.map((p) => [p.month.slice(0, 7), p]));
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = ((i + 3) % 12) + 1;
    const month = `${start + (i >= 9 ? 1 : 0)}-${String(m).padStart(2, "0")}`;
    const period = by.get(month) ?? null;
    return { month: `${month}-01`, state: period?.status ?? (month <= now ? "NOT_OPENED" : "FUTURE"), period };
  });
  return { fy: anchor.fy, months };
}

const hrefOf = (m: YearMonth) => (CLOSED.has(m.state) ? "/periods" : `/close?month=${m.month}`);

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
            {m.period ? <Link href={hrefOf(m)} className={cn(cls, "hover:outline hover:outline-2 hover:outline-primary-900")} data-state={m.state}>{body}</Link> : <div className={cls} data-state={m.state}>{body}</div>}
          </li>
        );
      })}
    </ol>
  );
}
