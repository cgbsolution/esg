// The one place figures and dates become text on the web, mirroring the API's
// formatting.py: Indian digit grouping (lakh, crore), INR, DD-MMM-YYYY dates in
// Asia/Kolkata, "FY 2025-26" labels, and the company's display decimals (tiles 2,
// intensities 2, LTIFR 2, percentages 1). Rounding here is for display only;
// storage, lineage and exports keep full precision. Do not call toLocaleString
// elsewhere: use these helpers.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const IST_MS = 330 * 60_000;

/** Calendar parts of an instant as seen in India, whatever the viewer's own time zone. */
function ist(iso: string): { y: number; m: number; d: number; hh: number; mm: number } | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split("-").map(Number);
    return { y, m: m - 1, d, hh: 0, mm: 0 };
  }
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  const s = new Date(t + IST_MS);
  return { y: s.getUTCFullYear(), m: s.getUTCMonth(), d: s.getUTCDate(), hh: s.getUTCHours(), mm: s.getUTCMinutes() };
}

export function fmtDate(iso: string | null | undefined): string {
  const p = iso ? ist(iso) : null;
  if (!p) return "—";
  return `${String(p.d).padStart(2, "0")}-${MONTHS[p.m]}-${p.y}`;
}

export function fmtDateTime(iso: string | null | undefined): string {
  const p = iso ? ist(iso) : null;
  if (!p) return "—";
  return `${fmtDate(iso)} ${String(p.hh).padStart(2, "0")}:${String(p.mm).padStart(2, "0")} IST`;
}

export function fmtMonth(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m] = iso.split("-");
  return `${MONTHS[Number(m) - 1]} ${y}`;
}

// ── numbers ─────────────────────────────────────────────────────────────────
export type DisplayRules = { tile: number; intensity: number; ltifr: number; percent: number; count: number; currency: number };
export const DISPLAY_DEFAULTS: DisplayRules = { tile: 2, intensity: 2, ltifr: 2, percent: 1, count: 0, currency: 0 };
let RULES: DisplayRules = DISPLAY_DEFAULTS;

/** Set once from /me so every screen uses the company's display decimals. */
export function setDisplayRules(r: Partial<DisplayRules> | null | undefined) {
  RULES = { ...DISPLAY_DEFAULTS, ...(r ?? {}) };
}

function groupDigits(digits: string): string {
  if (digits.length <= 3) return digits;
  let head = digits.slice(0, -3);
  const parts = [digits.slice(-3)];
  while (head.length > 2) {
    parts.unshift(head.slice(-2));
    head = head.slice(0, -2);
  }
  if (head) parts.unshift(head);
  return parts.join(",");
}

/** |n| rounded half away from zero at `decimals`, as the API does (Decimal ROUND_HALF_UP). */
function fixedAbs(n: number, decimals: number): string {
  const f = 10 ** decimals;
  const a = Math.abs(n);
  return (Math.round(a * f * (1 + Number.EPSILON)) / f).toFixed(decimals);
}

/** Indian digit grouping (12,34,56,789) with exactly `decimals` decimals. */
export function groupIn(n: number, decimals = 0): string {
  const abs = fixedAbs(n, decimals);
  const [whole, frac] = abs.split(".");
  const neg = n < 0 && Number(abs) !== 0;
  return `${neg ? "-" : ""}${groupDigits(whole)}${frac ? `.${frac}` : ""}`;
}

/** Grouped with at most `decimals` decimals, trailing zeros dropped. */
export function groupTrim(n: number, decimals = 2): string {
  const s = groupIn(n, decimals);
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

export type FigureKind = keyof DisplayRules;

export function kindOf(code?: string | null, unit?: string | null): FigureKind {
  if (code === "LTIFR") return "ltifr";
  if (unit === "%") return "percent";
  if (unit === "INR") return "currency";
  if (unit === "count" || unit === "pcs" || unit === "nos") return "count";
  return unit && unit.includes("/") ? "intensity" : "tile";
}

/** A figure's number under the display rules: tiles of 1,000 or more lose their decimals;
 *  a non-zero value too small to show reads "under 0.01" rather than a misleading 0. */
export function fmtFigureNumber(n: number, unit?: string | null, code?: string | null): string {
  const kind = kindOf(code, unit);
  let dp = RULES[kind];
  if (kind === "tile" && Math.abs(n) >= 1000) dp = 0;
  const floor = 10 ** -dp;
  if (n !== 0 && dp > 0 && Math.abs(n) < floor / 2) return `${n < 0 ? "-" : ""}under ${floor.toFixed(dp)}`;
  return kind === "ltifr" || kind === "percent" ? groupIn(n, dp) : groupTrim(n, dp);
}

export function fmtInr(n: number | null | undefined, decimals = 0): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return `₹${groupIn(n, decimals)}`;
}

/** Compact INR: ₹4,812 crore / ₹12.5 lakh. */
export function fmtInrCompact(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  if (Math.abs(n) >= 1e7) return `₹${groupTrim(n / 1e7, 2)} crore`;
  if (Math.abs(n) >= 1e5) return `₹${groupTrim(n / 1e5, 2)} lakh`;
  return fmtInr(n);
}

export function fmtNum(n: number | null | undefined, unit?: string | null, code?: string | null): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  if (unit === "INR") return fmtInrCompact(n);
  return fmtFigureNumber(n, unit, code);
}

/** A value with its unit, or the explicit "cannot be computed". Pass the metric code so LTIFR gets its own rule. */
export function fmtValue(n: number | null | undefined, unit?: string | null, computable = true, code?: string | null): string {
  if (!computable || n === null || n === undefined) return "Cannot be computed";
  if (unit === "INR") return fmtInrCompact(n);
  const s = fmtNum(n, unit, code);
  if (unit === "count" || unit === "nos" || !unit) return s;
  return unit === "%" ? `${s}%` : `${s} ${unit}`;
}

/** A share of a whole (0–100), so no sign: "30.5%". */
export function fmtShare(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined) return "—";
  return `${groupIn(n, digits)}%`;
}

export function fmtPct(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined) return "—";
  const floor = 10 ** -digits;
  if (n !== 0 && Math.abs(n) < floor / 2) return `${n > 0 ? "under +" : "under -"}${floor}%`;
  return `${n > 0 ? "+" : ""}${groupIn(n, digits)}%`;
}

/** "1 partner", "1,204 partners". Pass the plural when adding an s is wrong. */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${groupIn(n)} ${n === 1 ? one : many}`;
}

/** Axis labels: whole numbers stay whole, small ranges keep the decimals that tell ticks apart. */
export function fmtTick(v: number | string): string {
  const n = Number(v);
  const a = Math.abs(n);
  return groupTrim(n, a >= 100 || a === 0 ? 0 : a >= 10 ? 1 : 2);
}

export function shortHash(h: string | null | undefined): string {
  return h ? `${h.slice(0, 10)}…` : "—";
}

const ACTION: Record<string, string> = {
  RECORD_SUBMIT: "Submitted", RECORD_CREATE: "Entered", RECORD_APPROVE: "Approved", RECORD_AUTO_APPROVE: "Approved by rule", RECORD_RETURN: "Returned",
  RECORD_REVIEWED: "Reviewed", RECORD_IMPORT: "Imported", ANOMALY_SIGN_OFF: "Flag signed off", FLAG_OVERRIDE: "Accepted over a blocking flag", DQ_CORRECTION: "Corrected", DQ_RESOLVE: "Issue closed", DQ_RUN: "Checks run",
  EVIDENCE_UPLOAD: "File attached", EVIDENCE_REATTACH: "File attached again", EVIDENCE_VIEW: "File opened", EVIDENCE_DOWNLOAD: "File downloaded",
  PERIOD_LOCK: "Month locked", PERIOD_LOCK_OVERRIDE: "Month locked with something open", PERIOD_STATUS: "Month status changed", RESTATEMENT_REQUEST: "Restatement asked for", RESTATEMENT_APPROVE: "Restatement approved",
  RESTATEMENT_REJECT: "Restatement rejected", DOCUMENT_UPLOAD: "Bill uploaded", DOCUMENT_DRAFTED: "Bill read", DOCUMENT_CONFIRM: "Bill figures confirmed",
  DOCUMENT_EDIT: "Bill figures changed", DOCUMENT_FAILED: "Bill could not be read", DOCUMENT_RETRY: "Bill read again", AI_EXTRACT: "Bill read",
  FACTOR_CREATE: "Drafted", FACTOR_UPDATE: "Edited", FACTOR_SUBMIT: "Sent for approval", FACTOR_APPROVE: "Approved", FACTOR_RETURN: "Returned",
  FACTOR_RETIRE: "Retired", FACTOR_IMPORT: "Imported from CSV", FACTOR_SEED: "Loaded at setup",
  CREATED: "Created", OPENED: "Opened", SUBMITTED: "Submitted", REVIEWED: "Reviewed", APPROVED: "Approved", PUBLISHED: "Published", RESOLVED: "Closed", DECIDED: "Decided",
  LOGIN: "Signed in", LOGIN_FAILED: "Sign-in failed", LOGIN_LOCKED: "Sign-in locked", SETTINGS_UPDATE: "Settings changed", CALC_RUN: "Calculation run",
  CALC_RESTATE: "Restatement run", AUDIT_EXPORT: "Audit trail exported", FACTOR_SET_PUBLISH: "Factor set published", SOCIAL_FORM_DRAFT: "Draft saved",
};

/** "RESTATEMENT_APPROVE" reads as "Restatement approved" in an audit trail; a code without words of its own is spelt out. */
export function actionLabel(code: string): string {
  if (ACTION[code]) return ACTION[code];
  const w = code.replace(/^DQ_/, "DATA-QUALITY ").replace(/_/g, " ").toLowerCase();
  return (w.charAt(0).toUpperCase() + w.slice(1)).replace(/safeops360/i, "SafeOps360");
}

/** Who wrote an answer or a draft, as a reader should see it: never the code name of the provider. */
export const providerLabel = (p: string | null | undefined): string =>
  ({ mock: "Test reader (not for production)", anthropic: "Claude", azure_openai: "Azure OpenAI" })[p ?? "mock"] ?? p ?? "";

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
  FUTURE: "Not started",
  SENT: "Sent",
  RESPONDED: "Responded",
  REVIEWED: "Reviewed",
  NEEDS_SOURCE_CHECK: "Needs source check",
  RETIRED: "Retired",
};

/** "ESG_SUSTAINABILITY_LEAD" reads as "Sustainability lead". */
export function roleLabel(code: string): string {
  const w = code.replace(/^ESG_/, "").replace(/_/g, " ").toLowerCase();
  return (w.charAt(0).toUpperCase() + w.slice(1)).replace(/\b(esg|hr)\b/gi, (x) => x.toUpperCase());
}
