// ESG display formatting: INR with Indian digit grouping, DD-MMM-YYYY dates,
// "FY 2025-26" labels, and values always shown with their unit.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${String(d.getDate()).padStart(2, "0")}-${MONTHS[d.getMonth()]}-${d.getFullYear()}`;
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${fmtDate(iso)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function fmtMonth(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m] = iso.split("-");
  return `${MONTHS[Number(m) - 1]} ${y}`;
}

/** Indian digit grouping (12,34,56,789) for any number. */
export function groupIn(n: number, decimals = 0): string {
  return n.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function fmtInr(n: number | null | undefined, decimals = 0): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return `₹${groupIn(n, decimals)}`;
}

/** Compact INR: ₹4,812 crore / ₹12.5 lakh. */
export function fmtInrCompact(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  if (Math.abs(n) >= 1e7) return `₹${groupIn(n / 1e7, 1)} crore`;
  if (Math.abs(n) >= 1e5) return `₹${groupIn(n / 1e5, 1)} lakh`;
  return fmtInr(n);
}

export function fmtNum(n: number | null | undefined, unit?: string | null): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  if (unit === "INR") return fmtInrCompact(n);
  if (unit === "%") return (n + 0).toLocaleString("en-IN", { maximumFractionDigits: Math.abs(n) < 1 ? 2 : 1 });
  if (unit === "count") return groupIn(n);
  const abs = Math.abs(n);
  const decimals = abs >= 1000 ? 0 : abs >= 100 ? 1 : abs >= 1 ? 2 : abs === 0 ? 0 : 4;
  return groupIn(n, decimals);
}

/** A value with its unit, or the explicit "cannot be computed". */
export function fmtValue(n: number | null | undefined, unit?: string | null, computable = true): string {
  if (!computable || n === null || n === undefined) return "Cannot be computed";
  if (unit === "INR") return fmtInrCompact(n);
  if (unit === "count") return fmtNum(n, unit);
  return unit === "%" ? `${fmtNum(n, unit)}%` : unit ? `${fmtNum(n, unit)} ${unit}` : fmtNum(n);
}

export function fmtPct(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined) return "—";
  const floor = 10 ** -digits;
  if (n !== 0 && Math.abs(n) < floor / 2) return `${n > 0 ? "under +" : "under -"}${floor}%`;
  return `${n > 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

/** "1 partner", "1,204 partners". Pass the plural when adding an s is wrong. */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${groupIn(n)} ${n === 1 ? one : many}`;
}

/** Axis labels: whole numbers stay whole, small ranges keep the decimals that tell ticks apart. */
export function fmtTick(v: number | string): string {
  const n = Number(v);
  const a = Math.abs(n);
  return n.toLocaleString("en-IN", { maximumFractionDigits: a >= 100 || a === 0 ? 0 : a >= 10 ? 1 : 2 });
}

export function shortHash(h: string | null | undefined): string {
  return h ? `${h.slice(0, 10)}…` : "—";
}

/** "RESTATEMENT_APPROVE" reads as "Restatement approve" in an audit trail. */
export function actionLabel(code: string): string {
  const w = code.replace(/^DQ_/, "DATA-QUALITY ").replace(/_/g, " ").toLowerCase();
  return w.charAt(0).toUpperCase() + w.slice(1);
}

export const SOURCE_LABEL: Record<string, string> = { METER: "Meter", BILL: "Bill", MODULE: "Safety return", IMPORT: "Import", MANUAL: "Manual", API: "API" };

export const STATUS_LABEL: Record<string, string> = {
  OPEN: "Open",
  SUBMITTED: "Submitted",
  RETURNED: "Returned",
  APPROVED: "Approved",
  SUPERSEDED: "Superseded",
  IN_REVIEW: "In review",
  LOCKED: "Locked",
  RESTATED: "Restated",
  RESOLVED: "Resolved",
  ACCEPTED: "Accepted",
  REQUESTED: "Awaiting approval",
  REJECTED: "Rejected",
  DRAFT: "Draft",
  PUBLISHED: "Published",
  EMPTY: "Not started",
  SENT: "Sent",
  RESPONDED: "Responded",
  REVIEWED: "Reviewed",
};

/** "ESG_SUSTAINABILITY_LEAD" reads as "Sustainability lead". */
export function roleLabel(code: string): string {
  const w = code.replace(/^ESG_/, "").replace(/_/g, " ").toLowerCase();
  return (w.charAt(0).toUpperCase() + w.slice(1)).replace(/\b(esg|hr)\b/gi, (x) => x.toUpperCase());
}
