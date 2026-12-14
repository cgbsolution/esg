"use client";

// External supplier questionnaire. Nothing internal appears here: no
// navigation, no links into the portal, no account.

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, FileText, Loader2, Paperclip, RefreshCw, Send, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

type Question = { code: string; section: string; kind: "number" | "percent" | "yesno"; unit: string | null; required: boolean; evidence: boolean; text: string; help: string };
type Saved = { questionCode: string; answer: string | null; numericValue: number | null; evidenceId?: string | null };
type Portal = {
  company: string; partnerName: string; fy: string; status: string; dueDate: string | null; respondedAt: string | null; editable: boolean;
  questions: Question[]; answers: Saved[]; previousAnswers: Saved[]; evidence: { id: string; name: string; sizeBytes: number; mimeType: string }[];
};
type Draft = { value: string; choice: string; detail: string; evidenceId: string | null; evidenceName: string | null };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? "—" : `${String(d.getDate()).padStart(2, "0")}-${MONTHS[d.getMonth()]}-${d.getFullYear()}`;
}

const SEP = " — ";
function splitChoice(a: string | null): { choice: string; detail: string } {
  if (!a) return { choice: "", detail: "" };
  for (const c of ["Yes", "No", "Partly"]) {
    if (a === c) return { choice: c, detail: "" };
    if (a.startsWith(c + SEP)) return { choice: c, detail: a.slice(c.length + SEP.length) };
  }
  return { choice: "", detail: a };
}

function draftsFrom(p: Portal): Record<string, Draft> {
  const src = p.answers.length ? p.answers : p.previousAnswers;
  const by = Object.fromEntries(src.map((a) => [a.questionCode, a]));
  const ev = Object.fromEntries(p.evidence.map((e) => [e.id, e.name]));
  const out: Record<string, Draft> = {};
  for (const q of p.questions) {
    const a = by[q.code];
    const { choice, detail } = splitChoice(q.kind === "yesno" ? a?.answer ?? null : null);
    const eid = p.answers.length ? a?.evidenceId ?? null : null;
    out[q.code] = {
      value: a?.numericValue !== null && a?.numericValue !== undefined ? String(a.numericValue) : "",
      choice, detail, evidenceId: eid, evidenceName: eid ? ev[eid] ?? "Uploaded file" : null,
    };
  }
  return out;
}

const api = (token: string, sub = "") => `/api/esg/portal/supplier/${encodeURIComponent(token)}${sub}`;

async function readError(res: Response): Promise<string> {
  try {
    const b = await res.json();
    const d = b?.detail ?? b;
    if (typeof d === "string") return d;
    if (d?.message) return d.message;
  } catch {
    /* not JSON */
  }
  return res.status >= 500 ? "The service could not save your answers. Please try again in a moment." : `Request failed (${res.status})`;
}

export function SupplierEsgPortal({ token }: { token: string }) {
  const [state, setState] = useState<"loading" | "invalid" | "error" | "ready" | "thanks">("loading");
  const [portal, setPortal] = useState<Portal | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const res = await fetch(api(token), { cache: "no-store" });
      if (res.status === 404) return setState("invalid");
      if (!res.ok) return setState("error");
      const p = (await res.json()) as Portal;
      setPortal(p);
      setDrafts(draftsFrom(p));
      setState("ready");
    } catch {
      setState("error");
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const sections = useMemo(() => {
    const out: { name: string; qs: Question[] }[] = [];
    for (const q of portal?.questions ?? []) {
      const s = out.find((x) => x.name === q.section);
      if (s) s.qs.push(q);
      else out.push({ name: q.section, qs: [q] });
    }
    return out;
  }, [portal]);

  const set = (code: string, patch: Partial<Draft>) => setDrafts((d) => ({ ...d, [code]: { ...d[code], ...patch } }));

  const upload = async (q: Question, file: File | undefined) => {
    if (!file) return;
    setUploading(q.code);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("questionCode", q.code);
      const res = await fetch(api(token, "/evidence"), { method: "POST", body: fd });
      if (!res.ok) throw new Error(await readError(res));
      const e = await res.json();
      set(q.code, { evidenceId: e.id, evidenceName: e.name });
    } catch (e: any) {
      setErr(e?.message ?? String(e));
    } finally {
      setUploading(null);
    }
  };

  const submit = async () => {
    if (!portal) return;
    setErr(null);
    const answers = portal.questions.map((q) => {
      const d = drafts[q.code];
      if (q.kind === "yesno") {
        const ans = d.choice ? (d.detail.trim() ? `${d.choice}${SEP}${d.detail.trim()}` : d.choice) : d.detail.trim();
        return { questionCode: q.code, answer: ans || null, numericValue: null, evidenceId: d.evidenceId };
      }
      const v = d.value.trim() === "" ? null : Number(d.value.replace(/,/g, ""));
      return { questionCode: q.code, answer: null, numericValue: v !== null && Number.isFinite(v) ? v : null, evidenceId: d.evidenceId };
    });
    const missing = portal.questions.filter((q) => q.required && !answers.find((a) => a.questionCode === q.code && (a.answer || a.numericValue !== null)));
    if (missing.length) {
      setErr(`Please answer every required question (${missing.length} left).`);
      document.getElementById(`q-${missing[0].code}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(api(token, "/submit"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, respondentName: name || null, respondentRole: role || null }),
      });
      if (!res.ok) throw new Error(await readError(res));
      setState("thanks");
      window.scrollTo({ top: 0 });
    } catch (e: any) {
      setErr(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  const company = portal?.company ?? "the company that invited you";

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <header className="mb-8 border-b border-slate-200 pb-6" data-testid="portal-header">
        <p className="text-xs font-semibold text-emerald-700">Supplier ESG questionnaire</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900 sm:text-3xl">{company} — supplier ESG questionnaire</h1>
        <p className="mt-2 text-sm text-slate-600">
          BRSR Core-lite and apparel chemistry questions for our value-chain partners. Your answers are used only for {company}&apos;s
          sustainability reporting and supplier development.
        </p>
      </header>

      {state === "loading" && (
        <div className="space-y-3" aria-busy="true" data-testid="portal-loading">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
        </div>
      )}

      {state === "invalid" && (
        <Card data-testid="portal-invalid">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <AlertTriangle className="h-10 w-10 text-amber-500" />
            <p className="text-lg font-semibold text-slate-900">This questionnaire link is not valid</p>
            <p className="max-w-md text-sm text-slate-600">It may have expired, been replaced by a newer link, or been copied incompletely. Please ask your contact at {company} to send you a new link.</p>
          </CardContent>
        </Card>
      )}

      {state === "error" && (
        <Alert variant="destructive" size="lg" data-testid="portal-error">
          <AlertTriangle />
          <div>
            <AlertTitle>The questionnaire could not be loaded</AlertTitle>
            <AlertDescription className="mt-1">Please check your connection and try again.</AlertDescription>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => void load()}><RefreshCw className="h-3.5 w-3.5" /> Try again</Button>
          </div>
        </Alert>
      )}

      {state === "thanks" && (
        <Card data-testid="portal-thanks">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <CheckCircle2 className="h-12 w-12 text-emerald-600" />
            <p className="text-xl font-semibold text-slate-900">Thank you — your answers have been received</p>
            <p className="max-w-md text-sm text-slate-600">{company}&apos;s sustainability team will review your response. You can come back to this link to correct an answer until the review is complete.</p>
            <Button variant="outline" className="mt-2" onClick={() => void load()}>Review my answers</Button>
          </CardContent>
        </Card>
      )}

      {state === "ready" && portal && (
        <div className="space-y-6">
          <Card>
            <CardContent className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs text-slate-500">Questionnaire for</p>
                <p className="text-lg font-semibold text-slate-900" data-testid="portal-partner">{portal.partnerName}</p>
                <p className="text-xs text-slate-500">Reporting year {portal.fy} · due {fmtDate(portal.dueDate)}</p>
              </div>
              {portal.status === "SENT" ? <Badge className="border-blue-200 bg-blue-50 text-blue-800">Awaiting your response</Badge>
                : portal.status === "RESPONDED" ? <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">Submitted {fmtDate(portal.respondedAt)}</Badge>
                  : <Badge className="border-teal-200 bg-teal-50 text-teal-800">Reviewed</Badge>}
            </CardContent>
          </Card>

          {!portal.editable && (
            <Alert variant="info" size="lg"><ShieldCheck /><div><AlertTitle>Your response has been reviewed</AlertTitle><AlertDescription className="mt-1">Answers can no longer be changed through this link.</AlertDescription></div></Alert>
          )}
          {portal.editable && portal.status === "RESPONDED" && (
            <Alert variant="success"><AlertDescription>You have already submitted this questionnaire. You can update your answers until the review is complete.</AlertDescription></Alert>
          )}
          {portal.editable && portal.answers.length === 0 && portal.previousAnswers.length > 0 && (
            <Alert variant="muted"><AlertDescription>Answers from your previous response are pre-filled — please update them for this year.</AlertDescription></Alert>
          )}

          {sections.map((s) => (
            <Card key={s.name}>
              <CardHeader>
                <CardTitle className="text-base">{s.name}</CardTitle>
                <CardDescription>{s.qs.filter((q) => q.required).length} required question{s.qs.filter((q) => q.required).length === 1 ? "" : "s"}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {s.qs.map((q) => {
                  const d = drafts[q.code];
                  if (!d) return null;
                  return (
                    <div key={q.code} id={`q-${q.code}`} className="space-y-2" data-testid={`portal-question-${q.code}`}>
                      <Label htmlFor={`in-${q.code}`} className="text-sm font-medium text-slate-900">
                        {q.text}{q.required && <span className="ml-0.5 text-rose-600">*</span>}
                      </Label>
                      <p className="text-xs text-slate-500">{q.help}</p>
                      {q.kind === "yesno" ? (
                        <div className="space-y-2">
                          <RadioGroup value={d.choice} onValueChange={(v) => set(q.code, { choice: v })} className="flex flex-wrap gap-4" disabled={!portal.editable}
                            aria-label={q.text} data-testid={`portal-choice-${q.code}`}>
                            {["Yes", "No", "Partly"].map((c) => (
                              <div key={c} className="flex items-center gap-2">
                                <RadioGroupItem value={c} id={`in-${q.code}-${c}`} />
                                <Label htmlFor={`in-${q.code}-${c}`} className="text-sm font-normal">{c}</Label>
                              </div>
                            ))}
                          </RadioGroup>
                          <Textarea id={`in-${q.code}`} rows={2} value={d.detail} disabled={!portal.editable} onChange={(e) => set(q.code, { detail: e.target.value })}
                            placeholder="Details (optional) — e.g. sample dates, report reference" data-testid={`portal-detail-${q.code}`} />
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Input id={`in-${q.code}`} inputMode="decimal" value={d.value} disabled={!portal.editable}
                            onChange={(e) => set(q.code, { value: e.target.value })} placeholder="0" className="w-44 sm:w-56" data-testid={`portal-input-${q.code}`} />
                          <span className="whitespace-nowrap text-sm text-slate-600" data-testid={`portal-unit-${q.code}`}>{q.unit}</span>
                        </div>
                      )}
                      {q.evidence && (
                        <div className="flex flex-col gap-2 rounded-md border border-dashed border-slate-300 p-3 sm:flex-row sm:items-center">
                          <Paperclip className="hidden h-4 w-4 text-slate-400 sm:block" />
                          <div className="flex-1 text-xs text-slate-600">
                            {d.evidenceName ? (
                              <span className="flex items-center gap-1.5 text-emerald-800" data-testid={`portal-evidence-${q.code}`}><FileText className="h-3.5 w-3.5" /> {d.evidenceName}</span>
                            ) : "Supporting document (PDF, photo, CSV or XLSX, up to 10 MB)"}
                          </div>
                          {portal.editable && (
                            <div className="flex items-center gap-2">
                              {uploading === q.code && <Loader2 className="h-4 w-4 animate-spin text-slate-500" />}
                              <Input type="file" accept=".pdf,image/*,.csv,.xlsx" className="max-w-[240px] text-xs" aria-label={`Upload evidence for ${q.text}`}
                                data-testid={`portal-file-${q.code}`} disabled={uploading !== null}
                                onChange={(e) => void upload(q, e.target.files?.[0])} />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))}

          {portal.editable && (
            <Card>
              <CardHeader><CardTitle className="text-base">Submitted by</CardTitle><CardDescription>Optional — helps us follow up on the right person.</CardDescription></CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor="resp-name">Your name</Label><Input id="resp-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
                <div className="space-y-1.5"><Label htmlFor="resp-role">Role</Label><Input id="resp-role" value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Sustainability manager" /></div>
              </CardContent>
            </Card>
          )}

          {err && <Alert variant="destructive" size="lg" data-testid="portal-submit-error"><AlertTriangle /><AlertDescription>{err}</AlertDescription></Alert>}

          {portal.editable && (
            <div className="flex justify-end">
              <Button size="lg" onClick={() => void submit()} disabled={busy || uploading !== null} data-testid="portal-submit">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {portal.status === "SENT" ? "Submit answers" : "Update answers"}
              </Button>
            </div>
          )}
        </div>
      )}

      <footer className="mt-12 border-t border-slate-200 pt-4 text-center text-xs text-slate-400">
        Private questionnaire link for {portal?.partnerName ?? "our supplier"}. Please do not forward it.
      </footer>
    </div>
  );
}
