"use client";

// The period control in the header, and the "Compare with" control a page adds
// when it shows one year against another. Both write to the address.

import { Select, SelectItem } from "@/components/ui/select";
import { fmtMonth } from "@/lib/esg/format";
import { usePeriod } from "@/lib/esg/period";
import { cn } from "@/lib/utils";
import { STATE_LABEL } from "./year-strip";

const FULL_YEAR = "";

export function PeriodControl({ className, idPrefix = "period" }: { className?: string; idPrefix?: string }) {
  const p = usePeriod();
  if (p.kind === "none" || p.fys.length === 0) return null;
  const months = p.fys.find((f) => f.fy === p.fy)?.months ?? [];
  const fyOptions = [...p.fys].reverse();
  return (
    <div role="group" aria-label="Reporting period" className={cn("flex items-center gap-1.5", className)} data-testid="period-control">
      <Select id={`${idPrefix}-fy`} aria-label="Financial year" value={p.fy} onValueChange={p.setFy} className="h-9 w-[124px] bg-white">
        {fyOptions.map((f) => (
          <SelectItem key={f.fy} value={f.fy}>{f.fy}</SelectItem>
        ))}
      </Select>
      {p.kind !== "year" && (
        <Select id={`${idPrefix}-month`} aria-label="Month" value={p.month ?? FULL_YEAR} onValueChange={(v) => p.setMonth(v || null)} className="h-9 min-w-0 flex-1 bg-white md:w-[172px] md:flex-none">
          {p.kind === "any" && <SelectItem value={FULL_YEAR}>Full year</SelectItem>}
          {months.map((m) => (
            <SelectItem key={m.month} value={m.month}>
              {fmtMonth(m.month)} · {(STATE_LABEL[m.status] ?? m.status).toLowerCase()}
            </SelectItem>
          ))}
        </Select>
      )}
    </div>
  );
}

/** Shown when the chosen year has nothing on this page but other years do: offers
 *  those years instead of a second year picker. */
export function YearsWithData({ years, what }: { years: string[]; what: string }) {
  const p = usePeriod();
  if (!p.fy || years.length === 0 || years.includes(p.fy)) return null;
  const listed = [...years].reverse();
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900" data-testid="years-with-data">
      <span>There are no {what} for {p.fy}. Years with {what}:</span>
      {listed.map((fy) => (
        <button key={fy} type="button" onClick={() => p.setFy(fy)} className="rounded-sm font-semibold underline underline-offset-4 hover:text-sky-700">{fy}</button>
      ))}
    </div>
  );
}

/** For pages that set one year against another. Defaults to the year before the chosen one. */
export function CompareWith({ className }: { className?: string }) {
  const p = usePeriod();
  const others = [...p.fys].reverse().filter((f) => f.fy !== p.fy);
  if (!others.length) return null;
  return (
    <label className={cn("flex items-center gap-2 text-sm font-medium text-slate-700", className)} data-testid="compare-with">
      Compare with
      <Select id="compare-fy" aria-label="Compare with" value={p.compare ?? ""} onValueChange={p.setCompare} className="h-9 w-[124px] bg-white">
        {!p.compare && <SelectItem value="" disabled>Choose a year</SelectItem>}
        {others.map((f) => (
          <SelectItem key={f.fy} value={f.fy}>{f.fy}</SelectItem>
        ))}
      </Select>
    </label>
  );
}
