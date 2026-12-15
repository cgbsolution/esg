"use client";

// Client side of the supplier portal (WS7). Every call goes through this app's
// /api/esg/portal/sp route, which adds the supplier's session from its httpOnly
// cookie. A supplier has no staff account, so an ended session goes back to the
// supplier sign-in page, never to the staff one.

import { useCallback, useEffect, useRef, useState } from "react";

export class SpError extends Error {
  status: number;
  detail: any;
  constructor(status: number, message: string, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

const BASE = "/api/esg/portal/sp";

function messageOf(body: any, status: number): string {
  const d = body?.detail ?? body;
  if (typeof d === "string") return d;
  if (d && typeof d === "object" && typeof d.message === "string") return d.message;
  return `Request failed (${status})`;
}

export function toSupplierSignIn(reason = "expired") {
  const { pathname, search } = window.location;
  if (!pathname.startsWith("/esg-supplier/signin")) {
    window.location.assign(`/esg-supplier/signin?why=${reason}&next=${encodeURIComponent(pathname + search)}`);
  }
}

export async function sp<T = any>(path: string, init: RequestInit & { json?: unknown; quiet401?: boolean } = {}): Promise<T> {
  const { json, headers, quiet401, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...rest,
      headers: json !== undefined ? { "Content-Type": "application/json", ...(headers ?? {}) } : headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      cache: "no-store",
    });
  } catch {
    throw new SpError(0, "offline");
  }
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (res.status === 401 && !quiet401) toSupplierSignIn();
  if (!res.ok) throw new SpError(res.status, messageOf(body, res.status), body?.detail ?? body);
  return body as T;
}

export async function spUpload<T = any>(path: string, file: File, fields: Record<string, string> = {}): Promise<T> {
  const fd = new FormData();
  fd.append("file", file);
  Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
  return sp<T>(path, { method: "POST", body: fd });
}

export function useSp<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<SpError | null>(null);
  const [loading, setLoading] = useState(!!path);
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (!path) return;
    const n = ++seq.current;
    setLoading(true);
    try {
      const d = await sp<T>(path);
      if (n === seq.current) {
        setData(d);
        setError(null);
      }
    } catch (e) {
      if (n === seq.current) setError(e as SpError);
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    void load();
  }, [load]);
  return { data, error, loading, reload: load, setData };
}

// ── shapes ──────────────────────────────────────────────────────────────────
export type SpState = "NOT_OPENED" | "IN_PROGRESS" | "SUBMITTED" | "RETURNED" | "ACCEPTED";

export type SpMe = {
  contact: { name: string; email: string; designation: string | null; locale: string; remindersOff: boolean };
  company: string; partnerName: string | null;
  requests: { id: string; fy: string; state: SpState; dueDate: string | null; campaign: string | null; answered: number; asked: number;
    submittedAt: string | null; returnedFields: number }[];
};

export type SpQuestion = {
  code: string; kind: "number" | "percent" | "yesno" | "text" | "choice" | "file"; text: string; help?: string;
  unit?: string; units?: string[]; options?: string[]; optionLabels?: string[]; required: boolean;
  evidence: "none" | "optional" | "required" | "if_yes" | "if_no"; detail: "none" | "optional" | "if_yes" | "if_no";
  showIf?: { q: string; eq?: string; gt?: number; lt?: number } | null; min?: number; max?: number;
};
export type SpSection = { code: string; title: string; questions: SpQuestion[] };
export type SpAnswer = {
  questionCode: string; numericValue: number | null; unit: string | null; answer: string | null; evidenceId: string | null;
  prefillSource: string | null; reviewStatus: string | null; reviewComment: string | null; savedAt: string | null;
};
export type SpProblem = { questionCode: string; problem: "missing" | "range" | "choose" | "detail" | "evidence" | "unknown" | "unit" | "number"; min?: number; max?: number };
export type SpRequest = {
  id: string; company: string; partnerName: string; fy: string; dueDate: string | null; state: SpState; editable: boolean; round: number;
  submittedAt: string | null; attestation: { name: string; designation: string; at: string } | null; reviewNote: string | null;
  locale: string; translation: { machine: number; english: number };
  template: { code: string; version: number; title: string; intro?: string; sections: SpSection[] };
  answers: SpAnswer[];
  offered: { questionCode: string; numericValue: number | null; answer: string | null; unit: string | null; source: string; sourceRef: string | null; verified: boolean }[];
  evidence: { id: string; name: string; sizeBytes: number; mimeType: string }[];
  problems: SpProblem[]; answered: number; asked: number; scorecard: boolean;
};
export type SpScorecard = {
  completenessPct: number; dqi: number; dqiParts: Record<string, number>; numericAnswers: number; evidenceShare: number;
  auditRef: string | null; auditFindings: { area: string; result: string; note: string }[];
  returned: { questionCode: string; comment: string }[]; openFindings: number;
};

// ── answer rules, as the API applies them (suppliers/templates.py) ─────────
export const SEP = " — ";

export function yesOf(answer: string | null | undefined): boolean | null {
  const a = (answer ?? "").trim().toLowerCase();
  if (a.startsWith("yes")) return true;
  if (a.startsWith("no")) return false;
  return null;
}

export function detailOf(answer: string | null | undefined): string {
  return answer && answer.includes(SEP) ? answer.split(SEP).slice(1).join(SEP).trim() : "";
}

export function isVisible(q: SpQuestion, get: (code: string) => { answer: string | null; numericValue: number | null } | undefined): boolean {
  const c = q.showIf;
  if (!c) return true;
  const a = get(c.q);
  if (c.eq !== undefined) {
    const want = String(c.eq).toLowerCase();
    if (want === "yes" || want === "no") return yesOf(a?.answer) === (want === "yes");
    return (a?.answer ?? "").trim().toLowerCase() === want;
  }
  const v = a?.numericValue;
  if (v === null || v === undefined) return false;
  if (c.gt !== undefined) return v > c.gt;
  if (c.lt !== undefined) return v < c.lt;
  return true;
}

export function needsEvidence(q: SpQuestion, answer: string | null): boolean {
  if (q.evidence === "required") return true;
  const y = yesOf(answer);
  return (q.evidence === "if_yes" && y === true) || (q.evidence === "if_no" && y === false);
}

export function needsDetail(q: SpQuestion, answer: string | null): boolean {
  const y = yesOf(answer);
  return (q.detail === "if_yes" && y === true) || (q.detail === "if_no" && y === false);
}

export const isSpLocale = (v: unknown): v is "en" | "hi" | "kn" | "ta" => v === "en" || v === "hi" || v === "kn" || v === "ta";
