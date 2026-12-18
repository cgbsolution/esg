"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowLeft, Calculator, Camera, Check, CheckCircle2, ChevronLeft, ChevronRight, CloudOff, FileText, History, Loader2,
  MessageSquareWarning, Paperclip, Send, ShieldCheck, X,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectItem } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { SpLangSwitch, SpStateBadge, useSpText } from "@/components/esg/supplier-ui";
import { groupTrim } from "@/lib/esg/format";
import { fmtSize, preparePhoto } from "@/lib/esg/photo";
import {
  detailOf, isVisible, needsDetail, needsEvidence, SEP, sp, SpError, spUpload, yesOf,
  type SpProblem, type SpQuestion, type SpRequest, type SpScorecard,
} from "@/lib/esg/supplier";
import type { SupplierKey } from "@/lib/esg/supplier-messages";

type Draft = { value: string; unit: string; choice: string; detail: string; text: string; evidenceId: string | null; prefillSource: string | null };
type Item = { questionCode: string; numericValue: number | null; unit: string | null; answer: string | null; evidenceId: string | null; prefillSource: string | null };
type Worked = { questionCode: string; numericValue: number | null; unit: string | null };
type Cover = { total: number; asked: number; answered: number };

const MAX_UPLOAD = 10 * 1024 * 1024;
const SAVE_AFTER_MS = 800;
const RETRY_MS = 5000;
const IMPORTS: Record<string, string> = { HIGG_FEM: "Higg FEM", HIGG_FSLM: "Higg FSLM" };

function parseNumber(s: string): number | null | "bad" {
  const v = s.replace(/[,\s]/g, "");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : "bad";
}

function draftOf(q: SpQuestion, a?: SpRequest["answers"][number]): Draft {
  const yes = q.kind === "yesno" ? yesOf(a?.answer) : null;
  return {
    value: a?.numericValue !== null && a?.numericValue !== undefined ? String(a.numericValue) : "",
    unit: a?.unit ?? q.unit ?? "",
    choice: yes === true ? "Yes" : yes === false ? "No" : q.kind === "choice" ? a?.answer ?? "" : "",
    detail: q.kind === "yesno" ? detailOf(a?.answer) : "",
    text: q.kind === "text" ? a?.answer ?? "" : "",
    evidenceId: a?.evidenceId ?? null,
    prefillSource: a?.prefillSource ?? null,
  };
}

function itemOf(q: SpQuestion, d: Draft): Item | null {
  const base = { questionCode: q.code, evidenceId: d.evidenceId, prefillSource: d.prefillSource };
  if (q.kind === "number" || q.kind === "percent") {
    const n = parseNumber(d.value);
    if (n === "bad") return null; // not sent until it is a number
    return { ...base, numericValue: n, unit: q.kind === "number" ? d.unit || q.unit || null : null, answer: null };
  }
  if (q.kind === "yesno") {
    const ans = d.choice ? (d.detail.trim() ? `${d.choice}${SEP}${d.detail.trim()}` : d.choice) : null;
    return { ...base, numericValue: null, unit: null, answer: ans };
  }
  if (q.kind === "choice") return { ...base, numericValue: null, unit: null, answer: d.choice || null };
  if (q.kind === "text") return { ...base, numericValue: null, unit: null, answer: d.text.trim() || null };
  return { ...base, numericValue: null, unit: null, answer: null };
}

/** A figure the portal works out from other answers (a total, share or intensity). */
function isDerived(q: SpQuestion | undefined): boolean {
  return !!(q as (SpQuestion & { derived?: unknown }) | undefined)?.derived;
}

function fmtWorked(n: number): string {
  return groupTrim(n, Math.abs(n) >= 1 ? 2 : 4);
}

const UNIT_KEYS: Record<string, SupplierKey> = {
  people: "u_people", complaints: "u_complaints", incidents: "u_incidents", days: "u_days",
  "₹ crore": "u_crore", "₹ lakh": "u_lakh", "per million hours worked": "u_mhw",
};

/** Word units in the reader's language; symbols such as kL or tCO2e stay as they are. */
function unitLabel(u: string | null | undefined, t: T): string {
  if (!u) return "";
  const k = UNIT_KEYS[u];
  if (k) return t(k);
  const per = u.endsWith(" per ₹ crore") ? u.slice(0, -" per ₹ crore".length) : null;
  return per ? t("perCrore", { unit: per }) : u;
}

/** What the visibility rules read: the answer text and the number. */
function plainOf(q: SpQuestion | undefined, d: Draft | undefined) {
  if (!q || !d) return undefined;
  const it = itemOf(q, d);
  return it ? { answer: it.answer, numericValue: it.numericValue } : undefined;
}

export function SupplierQuestionnaire({ id }: { id: string }) {
  const { t, locale, choose, dateLabel } = useSpText();
  const [req, setReq] = useState<SpRequest | null>(null);
  const [loadErr, setLoadErr] = useState<SpError | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [problems, setProblems] = useState<SpProblem[]>([]);
  const [rejected, setRejected] = useState<SpProblem[]>([]);
  const [progress, setProgress] = useState<{ answered: number; asked: number }>({ answered: 0, asked: 0 });
  const [step, setStep] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<{ code: string; msg: string } | null>(null);
  const [attest, setAttest] = useState({ name: "", designation: "", agreed: false });
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [card, setCard] = useState<SpScorecard | null>(null);

  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  const dirty = useRef<Set<string>>(new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef<Promise<void> | null>(null);
  const started = useRef(false);

  const sections = req?.template.sections ?? [];
  const qBy = useMemo(() => Object.fromEntries(sections.flatMap((s) => s.questions.map((q) => [q.code, q]))), [sections]);
  const qByRef = useRef(qBy);
  qByRef.current = qBy;
  const returned = useMemo(
    () => Object.fromEntries((req?.answers ?? []).filter((a) => a.reviewStatus === "RETURNED").map((a) => [a.questionCode, a.reviewComment ?? ""])),
    [req]);
  const offered = useMemo(() => Object.fromEntries((req?.offered ?? []).map((o) => [o.questionCode, o])), [req]);
  const evidenceName = useMemo(() => Object.fromEntries((req?.evidence ?? []).map((e) => [e.id, e])), [req]);

  // ── load: the questionnaire text follows the language; typed answers stay ──
  const loads = useRef(0);
  const load = useCallback(async (loc: string) => {
    const n = ++loads.current;
    try {
      const r = await sp<SpRequest>(`/requests/${encodeURIComponent(id)}?locale=${loc}`);
      if (n !== loads.current) return; // a newer load (another language) wins
      setReq(r);
      setLoadErr(null);
      if (!started.current) {
        started.current = true;
        const by = Object.fromEntries(r.answers.map((a) => [a.questionCode, a]));
        const qs = r.template.sections.flatMap((s) => s.questions);
        setDrafts(Object.fromEntries(qs.map((q) => [q.code, draftOf(q, by[q.code])])));
        setProblems(r.problems);
        setProgress({ answered: r.answered, asked: r.asked });
        if (r.attestation) setAttest((a) => ({ ...a, name: r.attestation!.name, designation: r.attestation!.designation }));
        const firstReturned = r.template.sections.findIndex((s) => s.questions.some((q) => by[q.code]?.reviewStatus === "RETURNED"));
        if (firstReturned > 0) setStep(firstReturned);
      }
    } catch (e) {
      if (n === loads.current) setLoadErr(e as SpError);
    }
  }, [id]);

  useEffect(() => {
    void load(locale);
  }, [load, locale]);

  useEffect(() => {
    if (!req?.scorecard || req.editable && step < sections.length) return;
    sp<SpScorecard>(`/requests/${encodeURIComponent(id)}/scorecard`).then(setCard, () => setCard(null));
  }, [req?.scorecard, req?.editable, req?.state, step, sections.length, id]);

  // ── autosave ──────────────────────────────────────────────────────────────
  const flush = useCallback(async (): Promise<void> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (saving.current) {
      await saving.current;
      if (dirty.current.size) return flush();
      return;
    }
    const codes = [...dirty.current].filter((c) => qByRef.current[c] && !isDerived(qByRef.current[c]));
    const items = codes.map((c) => itemOf(qByRef.current[c], draftsRef.current[c])).filter((x): x is Item => !!x);
    dirty.current.clear();
    if (!items.length) return;
    setSave("saving");
    const run = (async () => {
      try {
        const r = await sp<{ savedAt: string; state: string; rejected: SpProblem[]; answered: number; asked: number; problems: SpProblem[]; derived?: Worked[] }>(
          `/requests/${encodeURIComponent(id)}/answers`, { method: "PUT", json: { items } });
        if (r.derived?.length) {
          const worked = r.derived;
          const patch = (d: Record<string, Draft>) => {
            const out = { ...d };
            for (const x of worked) {
              if (out[x.questionCode]) out[x.questionCode] = { ...out[x.questionCode], value: x.numericValue === null ? "" : String(x.numericValue), unit: x.unit ?? out[x.questionCode].unit };
            }
            return out;
          };
          draftsRef.current = patch(draftsRef.current);
          setDrafts(patch);
        }
        setProblems(r.problems);
        setRejected((old) => [...old.filter((p) => !codes.includes(p.questionCode)), ...r.rejected]);
        setProgress({ answered: r.answered, asked: r.asked });
        setReq((q) => (q && q.state === "NOT_OPENED" ? { ...q, state: "IN_PROGRESS" } : q));
        setSave("saved");
      } catch (e) {
        const err = e as SpError;
        if (err.status === 409) {
          started.current = false;
          void load(locale);
          setSave("idle");
          return;
        }
        codes.forEach((c) => dirty.current.add(c));
        setSave("error");
        if (err.status !== 401) timer.current = setTimeout(() => void flush(), RETRY_MS);
      }
    })();
    saving.current = run;
    await run;
    saving.current = null;
  }, [id, load, locale]);

  const touch = useCallback((code: string) => {
    dirty.current.add(code);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
  }, [flush]);

  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      void flush();
    };
  }, [flush]);

  const set = (code: string, patch: Partial<Draft>) => {
    setDrafts((d) => ({ ...d, [code]: { ...d[code], ...patch } }));
    draftsRef.current = { ...draftsRef.current, [code]: { ...draftsRef.current[code], ...patch } };
    touch(code);
  };

  const visible = (q: SpQuestion) => isVisible(q, (c) => plainOf(qBy[c], drafts[c]));

  // ── evidence ──────────────────────────────────────────────────────────────
  const upload = async (q: SpQuestion, picked: File | undefined) => {
    if (!picked) return;
    setUploadErr(null);
    setUploading(q.code);
    try {
      let file = picked;
      if (picked.type.startsWith("image/")) {
        try {
          file = (await preparePhoto(picked)).whole;
        } catch {
          /* a format the browser cannot draw goes as it is */
        }
      }
      if (file.size > MAX_UPLOAD) throw new SpError(413, "");
      const e = await spUpload<{ id: string; name: string; sizeBytes: number; mimeType: string }>(
        `/requests/${encodeURIComponent(id)}/evidence`, file, { questionCode: q.code });
      setReq((r) => (r ? { ...r, evidence: [...r.evidence, { id: e.id, name: e.name, sizeBytes: e.sizeBytes, mimeType: e.mimeType }] } : r));
      set(q.code, { evidenceId: e.id });
    } catch (e) {
      const s = (e as SpError).status;
      setUploadErr({ code: q.code, msg: s === 413 || s === 415 ? t("fileHint") : s === 0 ? t("offline") : t("failed") });
    } finally {
      setUploading(null);
    }
  };

  // ── problems ──────────────────────────────────────────────────────────────
  const problemText = (p: SpProblem) => isDerived(qBy[p.questionCode]) && p.problem === "range"
    ? t("p_derived")
    : t(`p_${p.problem}` as SupplierKey, { min: p.min ?? "", max: p.max ?? "" });
  const problemsOf = (code: string): SpProblem[] => {
    const local: SpProblem[] = [];
    const q = qBy[code];
    if (q && (q.kind === "number" || q.kind === "percent") && parseNumber(drafts[code]?.value ?? "") === "bad") local.push({ questionCode: code, problem: "number" });
    const server = problems.filter((p) => p.questionCode === code && (showAll || p.problem === "range"));
    return [...local, ...rejected.filter((p) => p.questionCode === code), ...server];
  };
  const visibleProblems = problems.filter((p) => qBy[p.questionCode] && visible(qBy[p.questionCode]));

  const sectionOf = (code: string) => sections.findIndex((s) => s.questions.some((q) => q.code === code));
  const goTo = (code: string) => {
    setStep(sectionOf(code));
    setTimeout(() => document.getElementById(`sp-q-${code}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  };
  const move = async (to: number) => {
    void flush();
    if (to >= sections.length) setShowAll(true);
    setStep(to);
    window.scrollTo({ top: 0 });
  };

  const submit = async () => {
    setSubmitErr(null);
    if (!attest.name.trim() || !attest.designation.trim() || !attest.agreed) {
      setSubmitErr(t("attestMissing"));
      return;
    }
    setSubmitting(true);
    try {
      await flush();
      await sp(`/requests/${encodeURIComponent(id)}/submit`, { method: "POST", json: { name: attest.name.trim(), designation: attest.designation.trim(), agreed: true } });
      started.current = false;
      await load(locale);
      window.scrollTo({ top: 0 });
    } catch (e) {
      const err = e as SpError;
      const code = err.detail?.code;
      if (code === "INCOMPLETE" && Array.isArray(err.detail?.problems)) {
        setProblems(err.detail.problems);
        setShowAll(true);
        setSubmitErr(t("outstanding", { n: err.detail.problems.length }));
      } else if (code === "ATTESTATION") {
        setSubmitErr(t("attestMissing"));
      } else {
        setSubmitErr(err.status === 0 ? t("offline") : t("failed"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  // ── render ────────────────────────────────────────────────────────────────
  if (loadErr && !req) {
    return (
      <main className="mx-auto max-w-xl px-4 py-8">
        <Alert variant={loadErr.status === 404 ? "warning" : "destructive"} size="lg" data-testid="sp-load-error">
          <AlertTriangle />
          <div>
            <AlertDescription>{loadErr.status === 404 ? t("notFound") : t("loadError")}</AlertDescription>
            <div className="mt-3 flex gap-2">
              {loadErr.status !== 404 && <Button size="sm" variant="outline" onClick={() => void load(locale)}>{t("retry")}</Button>}
              <Button size="sm" variant="outline" asChild><Link href="/esg-supplier/home">{t("backHome")}</Link></Button>
            </div>
          </div>
        </Alert>
      </main>
    );
  }
  if (!req) {
    return (
      <main className="mx-auto max-w-xl space-y-3 px-4 py-8" aria-busy="true">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 w-full" />)}
      </main>
    );
  }

  const summaryStep = step >= sections.length;
  const sec = sections[Math.min(step, sections.length - 1)];
  const nReturned = Object.keys(returned).length;
  const pct = progress.asked ? Math.round((progress.answered / progress.asked) * 100) : 0;
  const cover = (req as SpRequest & { attributes?: Cover }).attributes;

  const header = (
    <header className="space-y-3 border-b border-slate-200 pb-4">
      <div className="flex items-center justify-between gap-2">
        <Link href="/esg-supplier/home" className="inline-flex items-center gap-1 text-sm font-medium text-river-700 hover:underline" data-testid="sp-back-home">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {t("backHome")}
        </Link>
        <SpLangSwitch locale={locale} onChange={(l) => void flush().then(() => choose(l))} label={t("language")} />
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-primary-700">{req.company}</p>
          <h1 className="text-lg font-semibold leading-snug text-slate-900 sm:text-xl" data-testid="sp-title">{req.template.title}</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            {req.partnerName} · {t("forFy", { fy: req.fy })}{req.dueDate ? ` · ${t("dueOn", { date: dateLabel(req.dueDate) })}` : ""}
          </p>
          {cover && cover.asked > 0 && (
            <p className="mt-0.5 text-xs text-slate-500" data-testid="sp-attributes">{t("attrCover", { n: cover.asked, total: cover.total })}</p>
          )}
        </div>
        <SpStateBadge state={req.state} label={t(`st_${req.state}`)} />
      </div>
      {(req.translation.machine > 0 || req.translation.english > 0) && (
        <p className="text-xs text-slate-500" data-testid="sp-translation-note">
          {req.translation.machine > 0 ? t("machineNote") : ""} {req.translation.english > 0 ? t("englishNote") : ""}
        </p>
      )}
    </header>
  );

  // Submitted or accepted: what was sent, and the scorecard.
  if (!req.editable) {
    return (
      <main className="mx-auto max-w-xl px-4 py-6" data-testid="sp-questionnaire" data-state={req.state}>
        {header}
        <div className="mt-5 space-y-4">
          <Alert variant="success" size="lg" data-testid="sp-submitted">
            <CheckCircle2 />
            <div>
              <AlertTitle>{req.state === "ACCEPTED" ? t("acceptedTitle") : t("submittedTitle")}</AlertTitle>
              <AlertDescription>
                {req.state === "ACCEPTED" ? t("readOnly") : t("submittedBody", { company: req.company })}
              </AlertDescription>
            </div>
          </Alert>
          {req.attestation && (
            <p className="flex items-center gap-2 text-sm text-slate-600">
              <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden />
              {t("attestedBy", { name: req.attestation.name, designation: req.attestation.designation, date: dateLabel(req.attestation.at) })}
            </p>
          )}
          {req.reviewNote && <ReviewNote title={t("reviewNote", { company: req.company })} note={req.reviewNote} />}
          {card && <Scorecard card={card} t={t} qBy={qBy} />}
          <AnswerList req={req} drafts={drafts} visible={visible} t={t} evidenceName={evidenceName} />
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl px-4 pb-28 pt-6" data-testid="sp-questionnaire" data-state={req.state}>
      {header}

      {nReturned > 0 && (
        <Alert variant="warning" className="mt-4" data-testid="sp-returned-banner">
          <MessageSquareWarning />
          <AlertDescription>{t("returnedBanner", { company: req.company, n: nReturned })}</AlertDescription>
        </Alert>
      )}
      {req.reviewNote && req.state === "RETURNED" && <div className="mt-3"><ReviewNote title={t("reviewNote", { company: req.company })} note={req.reviewNote} /></div>}

      {/* progress over the sections; each can be opened directly */}
      <nav className="mt-4 space-y-2" aria-label={t("summary")}>
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span data-testid="sp-step-label">{summaryStep ? t("summary") : t("sectionOf", { n: step + 1, total: sections.length })}</span>
          <span>{t("progress", { done: progress.answered, total: progress.asked })}</span>
        </div>
        <Progress value={pct} />
        <ol className="flex gap-1.5 overflow-x-auto pb-1">
          {sections.map((s, i) => {
            const flagged = s.questions.some((q) => returned[q.code] !== undefined);
            return (
              <li key={s.code}>
                <button type="button" onClick={() => void move(i)} aria-current={i === step ? "step" : undefined}
                  className={`h-8 min-w-8 rounded-sm border px-2 text-xs font-semibold ${i === step ? "border-primary-700 bg-primary-700 text-white" : flagged ? "border-amber-500 bg-amber-50 text-amber-900" : "border-slate-300 bg-white text-slate-700"}`}>
                  {i + 1}
                </button>
              </li>
            );
          })}
          <li>
            <button type="button" onClick={() => void move(sections.length)} aria-current={summaryStep ? "step" : undefined}
              className={`h-8 rounded-sm border px-2 text-xs font-semibold ${summaryStep ? "border-primary-700 bg-primary-700 text-white" : "border-slate-300 bg-white text-slate-700"}`}>
              <Check className="inline h-3.5 w-3.5" aria-hidden /> {t("summary")}
            </button>
          </li>
        </ol>
      </nav>

      {!summaryStep && sec && (
        <section className="mt-5 space-y-4" aria-labelledby="sp-section-title">
          {step === 0 && req.template.intro && <p className="text-sm text-slate-600">{req.template.intro}</p>}
          <h2 id="sp-section-title" className="text-base font-semibold text-slate-900" data-testid="sp-section-title" data-code={sec.code}>{sec.title}</h2>
          {sec.questions.filter(visible).map((q) => isDerived(q) ? (
            <WorkedCard key={q.code} q={q} d={drafts[q.code]} t={t} problems={problemsOf(q.code)} problemText={problemText} />
          ) : (
            <QuestionCard key={q.code} q={q} d={drafts[q.code]} t={t} set={(p) => set(q.code, p)}
              returned={returned[q.code]} company={req.company} offer={offered[q.code]} problems={problemsOf(q.code)} problemText={problemText}
              evidence={drafts[q.code]?.evidenceId ? evidenceName[drafts[q.code].evidenceId!] : undefined}
              uploading={uploading === q.code} uploadErr={uploadErr?.code === q.code ? uploadErr.msg : null} onUpload={(f) => void upload(q, f)} />
          ))}
        </section>
      )}

      {summaryStep && (
        <section className="mt-5 space-y-4" data-testid="sp-summary">
          {visibleProblems.length > 0 ? (
            <Alert variant="warning" data-testid="sp-outstanding">
              <AlertTriangle />
              <div className="w-full">
                <AlertTitle>{t("outstanding", { n: visibleProblems.length })}</AlertTitle>
                <ul className="mt-2 space-y-1.5">
                  {visibleProblems.map((p, i) => (
                    <li key={`${p.questionCode}-${p.problem}-${i}`} className="flex items-start justify-between gap-3 text-[13px]">
                      <span><span className="font-medium">{qBy[p.questionCode]?.text}</span> — {problemText(p)}</span>
                      <Button size="sm" variant="outline" className="shrink-0" onClick={() => goTo(p.questionCode)}>{t("goTo")}</Button>
                    </li>
                  ))}
                </ul>
              </div>
            </Alert>
          ) : (
            <Alert variant="success" data-testid="sp-all-ready">
              <CheckCircle2 />
              <AlertDescription>{t("allReady")}</AlertDescription>
            </Alert>
          )}

          {card && <Scorecard card={card} t={t} qBy={qBy} />}

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-5 w-5 text-primary-700" aria-hidden /> {t("attestTitle")}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="sp-att-name">{t("yourName")}</Label>
                <Input id="sp-att-name" autoComplete="name" value={attest.name} onChange={(e) => setAttest({ ...attest, name: e.target.value })} className="h-11" data-testid="sp-attest-name" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sp-att-des">{t("yourDesignation")}</Label>
                <Input id="sp-att-des" autoComplete="organization-title" value={attest.designation} onChange={(e) => setAttest({ ...attest, designation: e.target.value })} className="h-11" data-testid="sp-attest-designation" />
              </div>
              <label className="flex items-start gap-3 text-sm text-slate-800">
                <Checkbox checked={attest.agreed} onCheckedChange={(v) => setAttest({ ...attest, agreed: v === true })} className="mt-0.5" data-testid="sp-attest-agree" />
                <span>{t("agree", { partner: req.partnerName })}</span>
              </label>
              {submitErr && <p className="text-sm font-medium text-rose-700" role="alert" data-testid="sp-submit-error">{submitErr}</p>}
              <Button size="lg" className="w-full" disabled={submitting || visibleProblems.length > 0} onClick={() => void submit()} data-testid="sp-submit">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
                {submitting ? t("submitting") : t("submit")}
              </Button>
            </CardContent>
          </Card>
        </section>
      )}

      {/* the way on, always in reach of a thumb */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <Button variant="outline" size="lg" disabled={step === 0} onClick={() => void move(step - 1)} data-testid="sp-back">
            <ChevronLeft className="h-4 w-4" aria-hidden /> {t("back")}
          </Button>
          <SaveState state={save} t={t} />
          {!summaryStep && (
            <Button size="lg" onClick={() => void move(step + 1)} data-testid={step === sections.length - 1 ? "sp-to-summary" : "sp-next"}>
              {step === sections.length - 1 ? t("toSummary") : t("next")} <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
          )}
          {summaryStep && <span className="w-24" />}
        </div>
      </div>
    </main>
  );
}

type T = (k: SupplierKey, v?: Record<string, string | number>) => string;

function SaveState({ state, t }: { state: "idle" | "saving" | "saved" | "error"; t: T }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-slate-600" aria-live="polite" data-testid="sp-save-state" data-state={state}>
      {state === "saving" && <><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> {t("saving")}</>}
      {state === "saved" && <><Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden /> {t("saved")}</>}
      {state === "error" && <><CloudOff className="h-3.5 w-3.5 text-rose-700" aria-hidden /> <span className="truncate">{t("notSaved")}</span></>}
    </span>
  );
}

function ReviewNote({ title, note }: { title: string; note: string }) {
  return (
    <div className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm" data-testid="sp-review-note">
      <p className="text-xs font-semibold text-slate-600">{title}</p>
      <p className="mt-0.5 whitespace-pre-line text-slate-800">{note}</p>
    </div>
  );
}

function QuestionCard(props: {
  q: SpQuestion; d: Draft | undefined; t: T; set: (p: Partial<Draft>) => void; returned?: string; company: string;
  offer?: SpRequest["offered"][number]; problems: SpProblem[]; problemText: (p: SpProblem) => string;
  evidence?: { id: string; name: string; sizeBytes: number }; uploading: boolean; uploadErr: string | null; onUpload: (f: File | undefined) => void;
}) {
  const { q, d, t, set, returned, offer, problems, problemText } = props;
  if (!d) return null;
  const item = itemOf(q, d);
  const answered = !!item && (item.numericValue !== null || !!item.answer);
  const wantsEvidence = q.kind === "file" || q.evidence !== "none";
  const evidenceNeeded = q.kind === "file" ? q.required : needsEvidence(q, item?.answer ?? null);
  const showDetail = q.kind === "yesno" && q.detail !== "none" && !!d.choice;
  const detailNeeded = q.kind === "yesno" && needsDetail(q, item?.answer ?? null);
  const fmtOffer = (o: NonNullable<typeof offer>) =>
    o.numericValue !== null ? `${groupTrim(o.numericValue, 3)} ${unitLabel(o.unit, t)}`.trim() : (o.answer ?? "");
  const useOffer = () => {
    if (!offer) return;
    if (q.kind === "number" || q.kind === "percent") set({ value: String(offer.numericValue ?? ""), unit: offer.unit ?? q.unit ?? "", prefillSource: offer.source });
    else if (q.kind === "yesno") {
      const y = yesOf(offer.answer);
      set({ choice: y === true ? "Yes" : y === false ? "No" : "", detail: detailOf(offer.answer), prefillSource: offer.source });
    } else if (q.kind === "choice") set({ choice: offer.answer ?? "", prefillSource: offer.source });
    else set({ text: offer.answer ?? "", prefillSource: offer.source });
  };

  return (
    <Card id={`sp-q-${q.code}`} data-testid={`sp-q-${q.code}`} className={returned !== undefined ? "border-amber-500" : problems.length ? "border-rose-400" : undefined}>
      <CardContent className="space-y-3 pt-5">
        <div>
          <p className="font-medium leading-snug text-slate-900">
            {q.text} <span className="ml-1 whitespace-nowrap text-xs font-normal text-slate-500">{q.required ? t("required") : t("optional")}</span>
          </p>
          {q.help && <p className="mt-1 text-[13px] text-slate-600">{q.help}</p>}
        </div>

        {returned !== undefined && (
          <div className="rounded-md border border-amber-400 bg-amber-50 px-3 py-2 text-sm text-amber-950" data-testid={`sp-returned-${q.code}`}>
            <p className="flex items-center gap-1.5 text-xs font-semibold"><MessageSquareWarning className="h-3.5 w-3.5" aria-hidden /> {t("reviewerSays", { company: props.company })}</p>
            <p className="mt-0.5 whitespace-pre-line">{returned}</p>
          </div>
        )}

        {offer && !answered && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-river-200 bg-river-50 px-3 py-2 text-sm text-river-900" data-testid={`sp-offer-${q.code}`}>
            <span className="flex items-center gap-1.5">
              <History className="h-4 w-4" aria-hidden />
              {offer.source === "LAST_YEAR"
                ? t("lastYear", { ref: offer.sourceRef ?? "", value: fmtOffer(offer) })
                : t("fromImport", { source: IMPORTS[offer.source] ?? offer.source, ref: offer.sourceRef ?? "", value: fmtOffer(offer) })}
            </span>
            <Button size="sm" variant="outline" onClick={useOffer} data-testid={`sp-use-offer-${q.code}`}>{t("useThis")}</Button>
          </div>
        )}
        {d.prefillSource && answered && <p className="text-xs text-river-800">{t("prefilled")}</p>}

        {(q.kind === "number" || q.kind === "percent") && (
          <div className="flex items-stretch gap-2">
            <Input inputMode="decimal" autoComplete="off" value={d.value} aria-label={q.text}
              onChange={(e) => set({ value: e.target.value, prefillSource: null })} className="h-12 flex-1 text-base" data-testid={`sp-input-${q.code}`} />
            {q.kind === "number" && (q.units?.length ?? 0) > 1 ? (
              <Select aria-label={t("unit")} value={d.unit || q.unit || ""} onValueChange={(v) => set({ unit: v, prefillSource: null })} className="h-12 w-36" data-testid={`sp-unit-${q.code}`}>
                {q.units!.map((u) => <SelectItem key={u} value={u}>{unitLabel(u, t)}</SelectItem>)}
              </Select>
            ) : (
              <span className="flex items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700">{q.kind === "percent" ? "%" : unitLabel(q.unit, t)}</span>
            )}
          </div>
        )}

        {q.kind === "yesno" && (
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={q.text}>
            {(["Yes", "No"] as const).map((c) => (
              <button key={c} type="button" role="radio" aria-checked={d.choice === c} onClick={() => set({ choice: d.choice === c ? "" : c, prefillSource: null })}
                className={`h-12 rounded-md border text-sm font-semibold transition-colors ${d.choice === c ? "border-primary-700 bg-primary-700 text-white" : "border-slate-400/70 bg-white text-slate-900 hover:border-slate-900"}`}
                data-testid={`sp-${c === "Yes" ? "yes" : "no"}-${q.code}`}>
                {c === "Yes" ? t("yes") : t("no")}
              </button>
            ))}
          </div>
        )}
        {showDetail && (
          <div className="space-y-1.5">
            <Label htmlFor={`sp-detail-${q.code}`}>{t("explain")} {!detailNeeded && <span className="text-xs font-normal text-slate-500">({t("optional")})</span>}</Label>
            <Textarea id={`sp-detail-${q.code}`} rows={3} value={d.detail} onChange={(e) => set({ detail: e.target.value, prefillSource: null })} data-testid={`sp-detail-${q.code}`} />
          </div>
        )}

        {q.kind === "choice" && (
          <div className="grid gap-2" role="radiogroup" aria-label={q.text}>
            {(q.options ?? []).map((o, i) => (
              <button key={o} type="button" role="radio" aria-checked={d.choice === o} onClick={() => set({ choice: d.choice === o ? "" : o, prefillSource: null })}
                className={`flex h-11 items-center gap-2 rounded-md border px-3 text-left text-sm ${d.choice === o ? "border-primary-700 bg-primary-50 font-semibold text-primary-900" : "border-slate-300 bg-white text-slate-800"}`}>
                <span className={`h-4 w-4 shrink-0 rounded-full border ${d.choice === o ? "border-[5px] border-primary-700" : "border-slate-400"}`} aria-hidden />
                {q.optionLabels?.[i] ?? o}
              </button>
            ))}
          </div>
        )}

        {q.kind === "text" && (
          <Textarea rows={4} value={d.text} aria-label={q.text} onChange={(e) => set({ text: e.target.value, prefillSource: null })} data-testid={`sp-input-${q.code}`} />
        )}

        {wantsEvidence && (
          <div className="space-y-2 rounded-md border border-dashed border-slate-300 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Paperclip className="h-3.5 w-3.5" aria-hidden /> {t("evidence")}
              <span className="font-normal text-slate-500">{evidenceNeeded ? `· ${t("required")}` : `· ${t("optional")}`}</span>
            </p>
            {d.evidenceId ? (
              <div className="flex items-center justify-between gap-2 text-sm" data-testid={`sp-evidence-${q.code}`}>
                <span className="flex min-w-0 items-center gap-1.5 text-slate-800">
                  <FileText className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden />
                  <span className="truncate">{props.evidence?.name ?? t("attached")}</span>
                  {props.evidence && <span className="shrink-0 text-xs text-slate-500">{fmtSize(props.evidence.sizeBytes)}</span>}
                </span>
                <Button size="sm" variant="ghost" onClick={() => set({ evidenceId: null })} aria-label={t("remove")}><X className="h-4 w-4" aria-hidden /></Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" asChild disabled={props.uploading}>
                  <label className="cursor-pointer">
                    {props.uploading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Paperclip className="h-4 w-4" aria-hidden />}
                    {props.uploading ? t("uploading") : t("attach")}
                    <input type="file" className="sr-only" accept=".pdf,.csv,.xlsx,.xls,image/jpeg,image/png,image/webp" data-testid={`sp-file-${q.code}`}
                      onChange={(e) => { props.onUpload(e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                </Button>
                <Button size="sm" variant="outline" asChild disabled={props.uploading}>
                  <label className="cursor-pointer">
                    <Camera className="h-4 w-4" aria-hidden /> {t("photo")}
                    <input type="file" className="sr-only" accept="image/*" capture="environment"
                      onChange={(e) => { props.onUpload(e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                </Button>
              </div>
            )}
            {!d.evidenceId && <p className="text-[11.5px] text-slate-500">{t("fileHint")}</p>}
            {props.uploadErr && <p className="text-xs font-medium text-rose-700" role="alert">{props.uploadErr}</p>}
          </div>
        )}

        {problems.length > 0 && (
          <ul className="space-y-0.5" data-testid={`sp-problems-${q.code}`}>
            {problems.map((p, i) => <li key={i} className="text-[13px] font-medium text-rose-700">{problemText(p)}</li>)}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** A figure worked out from the answers above it: shown, never typed. */
function WorkedCard({ q, d, t, problems, problemText }: {
  q: SpQuestion; d: Draft | undefined; t: T; problems: SpProblem[]; problemText: (p: SpProblem) => string;
}) {
  const n = d ? parseNumber(d.value) : null;
  const has = typeof n === "number";
  return (
    <Card id={`sp-q-${q.code}`} data-testid={`sp-q-${q.code}`} data-derived="true" className={`bg-slate-50 ${problems.length ? "border-rose-400" : ""}`}>
      <CardContent className="space-y-2 pt-5">
        <div>
          <p className="font-medium leading-snug text-slate-900">{q.text}</p>
          {q.help && <p className="mt-1 text-[13px] text-slate-600">{q.help}</p>}
        </div>
        <p className="flex items-center gap-2" data-testid={`sp-derived-${q.code}`} aria-live="polite">
          <Calculator className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
          {has ? (
            <span>
              <span className="text-lg font-semibold tabular-nums text-slate-900">{fmtWorked(n)}</span>{" "}
              <span className="text-sm text-slate-600">{q.kind === "percent" ? "%" : unitLabel(d?.unit || q.unit, t)}</span>
            </span>
          ) : (
            <span className="text-sm text-slate-600">{t("derivedPending")}</span>
          )}
        </p>
        {has && <p className="text-xs text-slate-500">{t("derivedNote")}</p>}
        {problems.length > 0 && (
          <ul className="space-y-0.5" data-testid={`sp-problems-${q.code}`}>
            {problems.map((p, i) => <li key={i} className="text-[13px] font-medium text-rose-700">{problemText(p)}</li>)}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function Scorecard({ card, t, qBy }: { card: SpScorecard; t: T; qBy: Record<string, SpQuestion> }) {
  return (
    <Card data-testid="sp-scorecard">
      <CardHeader><CardTitle className="text-base">{t("scorecard")}</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <dl className="grid grid-cols-2 gap-3">
          <Kpi label={t("completeness")} value={`${groupTrim(card.completenessPct, 1)}%`} />
          <Kpi label={t("dqi")} value={groupTrim(card.dqi, 2)} />
          <Kpi label={t("evidenceShare")} value={`${groupTrim(card.evidenceShare, 1)}%`} />
          <Kpi label={t("openFindings")} value={String(card.openFindings)} />
        </dl>
        {card.auditFindings.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-slate-600">{t("auditFindings")}{card.auditRef ? ` (${card.auditRef})` : ""}</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px] text-slate-800">
              {card.auditFindings.map((f, i) => <li key={i}><span className="font-medium">{f.area}</span>{f.note ? ` — ${f.note}` : ""}</li>)}
            </ul>
          </div>
        )}
        {card.returned.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-5 text-[13px] text-amber-900">
            {card.returned.map((r) => <li key={r.questionCode}>{qBy[r.questionCode]?.text ?? r.questionCode}: {r.comment}</li>)}
          </ul>
        )}
        {card.openFindings === 0 && <p className="text-[13px] text-slate-600">{t("noFindings")}</p>}
      </CardContent>
    </Card>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-slate-200 px-3 py-2">
      <dt className="text-[11.5px] text-slate-600">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{value}</dd>
    </div>
  );
}

function AnswerList({ req, drafts, visible, t, evidenceName }: {
  req: SpRequest; drafts: Record<string, Draft>; visible: (q: SpQuestion) => boolean; t: T;
  evidenceName: Record<string, { name: string }>;
}) {
  const show = (q: SpQuestion, d: Draft | undefined): string => {
    if (!d) return t("notAnswered");
    if (q.kind === "number" || q.kind === "percent") {
      const n = parseNumber(d.value);
      if (typeof n !== "number") return t("notAnswered");
      return `${isDerived(q) ? fmtWorked(n) : groupTrim(n, 3)} ${q.kind === "percent" ? "%" : unitLabel(d.unit || q.unit, t)}`.trim();
    }
    if (q.kind === "yesno") return d.choice ? `${d.choice === "Yes" ? t("yes") : t("no")}${d.detail ? ` — ${d.detail}` : ""}` : t("notAnswered");
    if (q.kind === "choice") {
      const i = (q.options ?? []).indexOf(d.choice);
      return i >= 0 ? q.optionLabels?.[i] ?? d.choice : t("notAnswered");
    }
    if (q.kind === "text") return d.text || t("notAnswered");
    return d.evidenceId ? evidenceName[d.evidenceId]?.name ?? t("attached") : t("notAnswered");
  };
  return (
    <div className="space-y-4" data-testid="sp-answers">
      {req.template.sections.map((s) => (
        <Card key={s.code}>
          <CardHeader><CardTitle className="text-base">{s.title}</CardTitle></CardHeader>
          <CardContent>
            <dl className="divide-y divide-slate-100">
              {s.questions.filter(visible).map((q) => (
                <div key={q.code} className="py-2">
                  <dt className="text-[13px] text-slate-600">{q.text}</dt>
                  <dd className="mt-0.5 text-sm font-medium text-slate-900">
                    {show(q, drafts[q.code])}
                    {q.kind !== "file" && drafts[q.code]?.evidenceId && (
                      <span className="ml-2 inline-flex items-center gap-1 text-xs font-normal text-slate-500">
                        <Paperclip className="h-3 w-3" aria-hidden />{evidenceName[drafts[q.code].evidenceId!]?.name}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
