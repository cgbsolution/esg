"use client";

// F1 — entry screen for one data item: evidence (upload or camera), optional AI
// bill reading with per-field confidence and human correction, value + unit,
// last month and live variance, comment, submit. Read-only once submitted.

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowLeft, Bot, Camera, CheckCircle2, ChevronRight, FileText, Lock, MessageSquareWarning, Paperclip, Pencil, Upload,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { LoadingState, Spinner, StatusBadge } from "@/components/esg/ui";
import {
  EvidenceViewer, LangSwitch, TError, evidenceUrl, fmtBytes, toCanonical, useAction, variancePct, type EvidenceItem,
} from "@/components/esg/core";
import { EntryHistory } from "@/components/esg/history";
import { EsgApiError, esgApi, esgUpload, useEsg } from "@/lib/esg/api";
import { useBillMessages } from "@/components/esg/bills";
import { fmtNum, fmtValue } from "@/lib/esg/format";
import { fieldLabel, metricName, useEsgI18n, type EsgI18n } from "@/lib/esg/i18n";
import { cn } from "@/lib/utils";
import type { TaskItem } from "../page";

type AiField = { value: string | number | null; confidence: number; corrected?: boolean; original?: string | number | null; label?: string };
type Rec = {
  id: string; value: number; unit: string; normalisedValue: number; normalisedUnit: string; conversionNote: string | null; status: string;
  aiAssisted: boolean; aiFields: { fields?: Record<string, AiField>; provider?: string | null } | null; comment: string | null; reviewComment: string | null;
  makerName: string | null; checkerName: string | null; submittedAt: string | null; version: number;
};
type Detail = {
  task: TaskItem & { lastMonthValue: number | null; currentRecordId: string | null };
  record: Rec | null; history: Rec[]; evidence: EvidenceItem[]; periodStatus: string; allowedUnits: string[];
  draftAiFields: {
    provider: string; evidenceId: string; fields: Record<string, AiField>; origin?: string;
    portions?: { documentId: string; name: string; start: string; end: string; days: number; value: number }[];
    coverage?: { days: number; monthDays: number; overlap: number };
  } | null;
  aiEnabled: boolean; canEdit: boolean;
};
type Dup = { name: string; uploadedAt: string; sameSite: boolean; href: string | null; file: File; method: "UPLOAD" | "CAMERA" };
type SubmitResp = { recordId: string; status: string; normalisedValue: number; conversionNote: string | null; lastMonth: number | null; variancePct: number | null; warning: boolean };

const LOW = 0.7;

export default function TaskEntryPage() {
  return (
    <RequirePerm perm="ESG.ENTER">
      <TaskEntry />
    </RequirePerm>
  );
}

function TaskEntry() {
  const { id } = useParams<{ id: string }>();
  const { me } = useEsgMe();
  const i18n = useEsgI18n(me.defaultLocale);
  const { t, locale, monthLabel, dateLabel, statusLabel } = i18n;
  const st = useEsg<Detail>(`/tasks/${id}`);
  const [done, setDone] = useState<SubmitResp | null>(null);
  const d = st.data;
  const title = d ? `${metricName(d.task, locale)} — ${monthLabel(d.task.periodMonth)}` : t("enterValue");

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title={title}
        description={d ? `${d.task.siteName} · ${t("dueOn", { date: dateLabel(d.task.dueDate) })}` : undefined}
        breadcrumbs={[{ label: t("myTasks"), href: "/tasks" }, { label: d ? metricName(d.task, locale) : "…" }]}
        action={<LangSwitch i18n={i18n} />}
      />
      {st.loading && !d ? (
        <LoadingState rows={6} label={t("loading")} />
      ) : st.error ? (
        <TError error={st.error} onRetry={st.reload} i18n={i18n} />
      ) : !d ? null : done ? (
        <SubmittedState d={d} res={done} i18n={i18n} />
      ) : d.task.href ? (
        <Alert size="lg" data-testid="safety-task">
          <AlertTitle>Filed with the month&apos;s safety return</AlertTitle>
          <AlertDescription>
            {d.task.siteCode}&apos;s safety figures for {d.task.periodLabel} come from {d.task.safety?.label.toLowerCase() ?? "the Safety page"}: the hours and the people trained are entered there, the injuries are counted from the incident register, and every figure goes for review together.
            <span className="mt-2 block"><Button asChild size="sm"><Link href={d.task.href} data-testid="safety-task-link">Open the safety return</Link></Button></span>
          </AlertDescription>
        </Alert>
      ) : d.canEdit ? (
        <EntryForm d={d} i18n={i18n} aiOn={me.aiEnabled && d.aiEnabled} builtIn={me.aiProvider === "mock"} onReload={st.reload} onDone={setDone} />
      ) : (
        <ReadOnly d={d} i18n={i18n} />
      )}
      {d && <EntryHistory key={`${d.record?.id}:${!!done}`} kind="task" id={d.task.id} locale={i18n.locale} />}
      <div>
        <Button asChild variant="ghost" size="sm">
          <Link href={d ? `/tasks?month=${d.task.periodMonth.slice(0, 7)}` : "/tasks"} data-testid="back-to-tasks"><ArrowLeft className="h-4 w-4" /> {t("back")}</Link>
        </Button>
      </div>
      {d && !done && <span className="sr-only" data-testid="task-status">{statusLabel(d.task.status)}</span>}
    </div>
  );
}

// ── editable form ───────────────────────────────────────────────────────────
function EntryForm({ d, i18n, aiOn, builtIn, onReload, onDone }: {
  d: Detail; i18n: EsgI18n; aiOn: boolean; builtIn: boolean; onReload: () => void; onDone: (r: SubmitResp) => void;
}) {
  const { t, dateLabel } = i18n;
  const task = d.task;
  const [evidence, setEvidence] = useState<EvidenceItem[]>(d.evidence);
  const [dup, setDup] = useState<Dup | null>(null);
  const ocr = d.draftAiFields?.origin === "ocr" ? d.draftAiFields : null;
  const bt = useBillMessages(i18n.locale);
  // a draft made by reading bills is checked on its own page; the generic AI panel is for one bill read here
  const [fields, setFields] = useState<Record<string, AiField> | null>(ocr ? null : d.draftAiFields?.fields ?? null);
  const [value, setValue] = useState<string>(task.draftValue !== null && task.draftValue !== undefined ? String(task.draftValue) : "");
  const [unit, setUnit] = useState<string>(task.draftUnit ?? task.unit);
  const [comment, setComment] = useState("");
  const [formErr, setFormErr] = useState<string | null>(null);
  const act = useAction();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);

  useEffect(() => setEvidence(d.evidence), [d.evidence]);
  // the server refused to post a value read from a bill nobody has confirmed: say which bills, with links
  const unconfirmed = (act.error as EsgApiError | null)?.detail as { code?: string; message?: string; documents?: { id: string; name: string; href: string }[] } | null | undefined;
  const confirmBill = unconfirmed?.code === "CONFIRM_BILL" ? unconfirmed : null;

  const num = value.trim() === "" ? null : Number(value);
  const canon = num === null || Number.isNaN(num) ? null : toCanonical(num, unit, task.unit);
  const pct = variancePct(canon, task.lastMonthValue);
  const warn = pct !== null && Math.abs(pct) > 25;

  async function upload(file: File | undefined, method: "UPLOAD" | "CAMERA", attachExisting = false) {
    if (!file) return;
    setDup(null);
    const r = await act.run("upload", async () => {
      try {
        return await esgUpload<any>(`/tasks/${task.id}/evidence`, file, { captureMethod: method, ...(attachExisting ? { attachExisting: "true" } : {}) });
      } catch (e) {
        const err = e as EsgApiError;
        const det = err.detail as { code?: string; existing?: { name: string; uploadedAt: string; sameSite?: boolean; href?: string | null } } | null;
        if (err.status === 409 && det?.code === "DUPLICATE_FILE" && det.existing) {
          setDup({ name: det.existing.name, uploadedAt: det.existing.uploadedAt, sameSite: !!det.existing.sameSite, href: det.existing.href ?? null, file, method });
          return undefined;
        }
        throw e;
      }
    });
    if (r) {
      setEvidence((ev) => ev.some((x) => x.id === r.id) ? ev
        : [...ev, { id: r.id, name: r.name, sha256: r.sha256, sizeBytes: r.sizeBytes, mimeType: r.mimeType, captureMethod: method, capturedAt: new Date().toISOString(), duplicateOfId: null }]);
    }
    if (fileRef.current) fileRef.current.value = "";
    if (camRef.current) camRef.current.value = "";
  }

  // The bill is read on its own page, by the same reader and with the same checks and confirmation as bills sent in from Bills.
  async function extract() {
    const target = (builtIn ? [...evidence].reverse().find((e) => e.mimeType === "application/pdf") : null) ?? evidence[evidence.length - 1];
    if (!target) return;
    const r = await act.run("extract", () => esgApi<{ documentId: string; href: string }>(`/tasks/${task.id}/extract`, { method: "POST", json: { evidenceId: target.id } }));
    if (r) router.push(r.href);
  }

  function setField(k: string, v: string) {
    setFields((f) => {
      if (!f) return f;
      const cur = f[k];
      const orig = cur.original ?? null;
      const typed: string | number = typeof orig === "number" && v.trim() !== "" && !Number.isNaN(Number(v)) ? Number(v) : v;
      // any human edit of the field counts as a correction / verification; the AI original is kept
      return { ...f, [k]: { ...cur, value: typed, corrected: true, original: orig } };
    });
  }
  function confirmField(k: string) {
    setFields((f) => (f ? { ...f, [k]: { ...f[k], corrected: true, original: f[k].original ?? f[k].value } } : f));
  }

  async function submit() {
    setFormErr(null);
    if (num === null || Number.isNaN(num)) return setFormErr(t("valueRequired"));
    if (task.evidenceRequired && evidence.length === 0) return setFormErr(t("evidenceMissing"));
    const r = await act.run("submit", () => esgApi<SubmitResp>(`/tasks/${task.id}/submit`, {
      method: "POST", json: { value: num, unit, comment: comment.trim() || null, aiFields: fields ?? undefined },
    }));
    if (r) onDone(r);
  }

  const unitsField = fields?.unitsKwh;

  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <div className="space-y-5 lg:col-span-3">
        {task.status === "RETURNED" && task.lastComment && (
          <Alert variant="warning" size="lg" data-testid="returned-banner">
            <MessageSquareWarning />
            <div>
              <AlertTitle>{t("returnedBy")}{task.checkerName ? ` — ${task.checkerName}` : ""}</AlertTitle>
              <AlertDescription className="mt-1">{task.lastComment}</AlertDescription>
            </div>
          </Alert>
        )}

        {/* evidence */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base"><Paperclip className="h-4 w-4" /> {t("evidence")}
              {task.evidenceRequired && <Badge className="border-amber-200 bg-amber-50 text-amber-900">{t("required")}</Badge>}
            </CardTitle>
            <CardDescription>{t("uploadHint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={!!act.busy} data-testid="upload-btn" className="sm:flex-1">
                {act.busy === "upload" ? <Spinner /> : <Upload className="h-4 w-4" />} {act.busy === "upload" ? t("uploading") : t("uploadBill")}
              </Button>
              <Button variant="outline" onClick={() => camRef.current?.click()} disabled={!!act.busy} data-testid="camera-btn" className="sm:flex-1">
                <Camera className="h-4 w-4" /> {builtIn ? t("attachPhoto") : t("takePhoto")}
              </Button>
              <Input ref={fileRef} type="file" accept="application/pdf,image/*,.heic,.heif" className="hidden" data-testid="evidence-file"
                onChange={(e) => upload(e.target.files?.[0], "UPLOAD")} aria-label={t("uploadBill")} />
              <Input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" data-testid="evidence-camera"
                onChange={(e) => upload(e.target.files?.[0], "CAMERA")} aria-label={t("takePhoto")} />
            </div>
            {dup && (
              <Alert variant="warning" data-testid="duplicate-warning">
                <AlertTriangle />
                <div>
                  <AlertTitle>{bt("dupTitle")}</AlertTitle>
                  <AlertDescription>{t("duplicateFileDesc", { name: dup.name, date: dateLabel(dup.uploadedAt) })}</AlertDescription>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {dup.sameSite && (
                      <Button size="sm" variant="outline" onClick={() => upload(dup.file, dup.method, true)} disabled={!!act.busy} data-testid="attach-stored">
                        <Paperclip className="h-4 w-4" /> {bt("attachStored")}
                      </Button>
                    )}
                    {dup.href && <Button asChild size="sm" variant="ghost"><Link href={dup.href}>{bt("openWhere")}</Link></Button>}
                  </div>
                </div>
              </Alert>
            )}
            {evidence.length === 0 ? (
              <p className="text-sm text-slate-500" data-testid="no-evidence">{t("noEvidence")}</p>
            ) : (
              <ul className="space-y-1.5" data-testid="evidence-list">
                {evidence.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 rounded-md border bg-slate-50 px-3 py-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      {e.captureMethod === "CAMERA" ? <Camera className="h-4 w-4 shrink-0 text-slate-500" /> : <FileText className="h-4 w-4 shrink-0 text-slate-500" />}
                      <span className="truncate">{e.name}</span>
                      <span className="shrink-0 text-xs text-slate-500">{fmtBytes(e.sizeBytes)}</span>
                      {e.duplicateOfId && <Badge className="border-amber-200 bg-amber-50 text-amber-900">{t("duplicateFile")}</Badge>}
                    </span>
                    <Button variant="link" size="sm" className="h-auto p-0" onClick={() => window.open(evidenceUrl(e.id), "_blank", "noopener")}>{t("openFile")}</Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {ocr && (
          <Card className="border-river-200" data-testid="ocr-draft">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base"><FileText className="h-4 w-4 text-river-700" /> {bt("ocrDraft")}</CardTitle>
              <CardDescription>{bt("ocrDraftDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <ul className="divide-y rounded-md border text-sm">
                {(ocr.portions ?? []).map((p) => (
                  <li key={p.documentId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-slate-800">{p.name}</span>
                      <span className="block text-xs text-slate-500">{dateLabel(p.start)} – {dateLabel(p.end)} · {p.days}</span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="tabular-nums">{fmtNum(p.value)} {task.unit}</span>
                      <Link href={`/intake/${p.documentId}`} className="text-river-700 underline underline-offset-4">{bt("ocrCheck")}</Link>
                    </span>
                  </li>
                ))}
              </ul>
              {ocr.coverage && (
                <p className={cn("text-sm", ocr.coverage.days < ocr.coverage.monthDays ? "text-amber-900" : "text-emerald-800")} data-testid="ocr-coverage">
                  {bt("ocrCoverage", { n: ocr.coverage.days, m: ocr.coverage.monthDays })}
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* AI bill reading — hidden entirely when AI is off */}
        {aiOn && evidence.length > 0 && (
          <Card className="border-violet-200" data-testid="ai-panel">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base"><Bot className="h-4 w-4 text-violet-700" /> {builtIn ? t("readBill") : t("extract")}</CardTitle>
              <CardDescription>{builtIn ? t("readerNote") : t("aiNote")} {t("readOpens")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button variant="outline" className="border-violet-300 text-violet-800" onClick={extract} disabled={!!act.busy} data-testid="ai-extract">
                {act.busy === "extract" ? <Spinner /> : <Bot className="h-4 w-4" />} {act.busy === "extract" ? t("extracting") : builtIn ? t("readBill") : t("extract")}
              </Button>
              {fields && (
                <div className="space-y-2" data-testid="ai-fields">
                  <p className="text-xs text-slate-600">{builtIn ? t("extractedBuiltIn") : t("extracted")}</p>
                  {Object.entries(fields).map(([k, f]) => {
                    const low = (f.confidence ?? 0) < LOW;
                    const label = fieldLabel(k, f, t);
                    return (
                      <div key={k} data-testid={`ai-field-${k}`} data-low={low ? "true" : "false"} data-corrected={f.corrected ? "true" : "false"}
                        className={cn("rounded-md border p-3", low && !f.corrected ? "border-amber-300 bg-amber-50" : low ? "border-emerald-200 bg-emerald-50" : "bg-white")}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-medium text-slate-800">{label}</span>
                          <span className="flex items-center gap-2">
                            <Badge className={low ? "border-amber-300 bg-amber-100 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-800"} data-testid={`ai-conf-${k}`}>
                              {Math.round((f.confidence ?? 0) * 100)}% {t("confidence")}
                            </Badge>
                            {f.corrected && <Badge className="border-emerald-200 bg-white text-emerald-800">{t("corrected")}</Badge>}
                          </span>
                        </div>
                        {low ? (
                          <div className="mt-2 space-y-1.5">
                            {!f.corrected && <p className="flex items-center gap-1 text-xs font-medium text-amber-900"><AlertTriangle className="h-3.5 w-3.5" /> {t("lowConfidence")}</p>}
                            <div className="flex flex-col gap-2 sm:flex-row">
                              <Input value={f.value === null || f.value === undefined ? "" : String(f.value)} onChange={(e) => setField(k, e.target.value)}
                                aria-label={`${t("correctField")}: ${label}`} data-testid={`ai-input-${k}`} className="sm:flex-1" />
                              {!f.corrected && (
                                <Button variant="outline" size="sm" className="h-10" onClick={() => confirmField(k)} data-testid={`ai-confirm-${k}`}>
                                  <CheckCircle2 className="h-4 w-4" /> {t("corrected")}
                                </Button>
                              )}
                            </div>
                            {f.corrected && f.original !== undefined && String(f.original) !== String(f.value) && (
                              <p className="text-xs text-slate-500">{builtIn ? t("builtInRead", { v: String(f.original ?? "—") }) : t("aiRead", { v: String(f.original ?? "—") })}</p>
                            )}
                          </div>
                        ) : (
                          <p className="mt-1 break-words text-sm tabular-nums text-slate-900">
                            {f.value === null || f.value === undefined ? <span className="italic text-slate-500">{t("notFound")}</span>
                              : typeof f.value === "number" ? fmtNum(f.value) : String(f.value)}
                          </p>
                        )}
                        {k === "unitsKwh" && typeof f.value === "number" && task.metricCode.startsWith("ELEC_") && (
                          <Button variant="link" size="sm" className="mt-1 h-auto p-0 text-violet-800" data-testid="ai-use-units"
                            onClick={() => { setValue(String(f.value)); setUnit(d.allowedUnits.includes("kWh") ? "kWh" : unit); }}>
                            <Pencil className="h-3 w-3" /> {t("useValue")}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* value */}
      <div className="space-y-5 lg:col-span-2">
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">{t("enterValue")}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="esg-value">{t("value")}</Label>
                <Input id="esg-value" type="number" inputMode="decimal" step="any" min={0} value={value} onChange={(e) => setValue(e.target.value)} data-testid="value-input" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="esg-unit">{t("unit")}</Label>
                <Select id="esg-unit" aria-label={t("unit")} value={unit} onValueChange={setUnit} data-testid="unit-select">
                  {d.allowedUnits.map((u) => (
                    <SelectItem key={u} value={u}>{u}</SelectItem>
                  ))}
                </Select>
              </div>
            </div>
            {unitsField && typeof unitsField.value === "number" && num === null && (
              <p className="text-xs text-violet-800">{t("readFromBill")}: {fmtNum(unitsField.value)} kWh</p>
            )}
            <div className="rounded-md border bg-slate-50 p-3 text-sm" data-testid="last-month">
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">{t("lastMonth")}</span>
                <span className="font-medium tabular-nums text-slate-900" data-testid="last-month-value">
                  {task.lastMonthValue === null || task.lastMonthValue === undefined ? t("noLastMonth") : `${fmtNum(task.lastMonthValue)} ${task.unit}`}
                </span>
              </div>
              {pct !== null && (
                <div className="mt-1 flex justify-between gap-2">
                  <span className="text-slate-600">{t("variance")}</span>
                  <span className={cn("font-semibold tabular-nums", warn ? "text-amber-800" : "text-slate-900")} data-testid="variance">
                    {pct > 0 ? "+" : ""}{pct.toFixed(1)}%
                  </span>
                </div>
              )}
              {canon !== null && unit !== task.unit && (
                <p className="mt-1 text-xs text-slate-500" data-testid="conversion-preview">{t("conversion")}: {fmtNum(num)} {unit} = {fmtValue(canon, task.unit)}</p>
              )}
            </div>
            {warn && (
              <Alert variant="warning" data-testid="variance-warning">
                <AlertTriangle />
                <AlertDescription>{t("varianceWarn")}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="esg-comment">{t("comment")}</Label>
              <Textarea id="esg-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} data-testid="comment-input" />
            </div>
            {formErr && <p className="text-sm font-medium text-rose-700" data-testid="form-error">{formErr}</p>}
            {confirmBill ? (
              <Alert variant="warning" size="lg" data-testid="confirm-bill">
                <AlertTriangle />
                <div>
                  <AlertTitle>{t("confirmBill")}</AlertTitle>
                  <AlertDescription className="mt-1">{confirmBill.message}</AlertDescription>
                  <ul className="mt-2 space-y-1 text-sm">
                    {(confirmBill.documents ?? []).map((x) => <li key={x.id}><Link href={x.href} className="text-river-700 underline underline-offset-4">{x.name}</Link></li>)}
                  </ul>
                </div>
              </Alert>
            ) : act.error && <TError error={act.error} i18n={i18n} />}
            <Button className="w-full" size="lg" onClick={submit} disabled={!!act.busy} data-testid="submit-btn">
              {act.busy === "submit" ? <Spinner /> : null} {act.busy === "submit" ? t("submitting") : t("submit")}
            </Button>
          </CardContent>
        </Card>
        {d.history.length > 0 && <History d={d} i18n={i18n} />}
      </div>
    </div>
  );
}

function History({ d, i18n }: { d: Detail; i18n: EsgI18n }) {
  const { t, statusLabel } = i18n;
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">{t("submittedValue")}</CardTitle></CardHeader>
      <CardContent className="space-y-1.5 text-sm">
        {d.history.map((h) => (
          <div key={h.id} className="flex items-center justify-between gap-2">
            <span className="tabular-nums">v{h.version} · {fmtValue(h.value, h.unit)}</span>
            <StatusBadge status={h.status} label={statusLabel(h.status)} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// ── after submit ────────────────────────────────────────────────────────────
function SubmittedState({ d, res, i18n }: { d: Detail; res: SubmitResp; i18n: EsgI18n }) {
  const { t, statusLabel } = i18n;
  const siblings = useEsg<{ items: TaskItem[] }>(`/tasks?month=${d.task.periodMonth.slice(0, 7)}`);
  const next = useMemo(() => (siblings.data?.items ?? []).find((x) => x.id !== d.task.id && (x.status === "OPEN" || x.status === "RETURNED")), [siblings.data, d.task.id]);
  return (
    <Card className="border-emerald-200" data-testid="submit-success">
      <CardContent className="space-y-4 pt-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
          <div>
            <p className="font-semibold text-emerald-900">{t("submittedOk")}</p>
            <p className="mt-1 text-sm text-slate-700">
              {t("submittedValue")}: <span className="font-medium tabular-nums">{fmtValue(res.normalisedValue, d.task.unit)}</span>{" "}
              <StatusBadge status={res.status} label={statusLabel(res.status)} />
            </p>
            {res.conversionNote && <p className="mt-1 text-xs text-slate-500" data-testid="conversion-note">{t("conversion")}: {res.conversionNote}</p>}
            {res.variancePct !== null && (
              <p className={cn("mt-1 text-sm", res.warning ? "text-amber-800" : "text-slate-600")}>
                {t("variance")}: {res.variancePct > 0 ? "+" : ""}{res.variancePct}%
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild variant="outline"><Link href={`/tasks?month=${d.task.periodMonth.slice(0, 7)}`} data-testid="success-back"><ArrowLeft className="h-4 w-4" /> {t("back")}</Link></Button>
          {next && (
            <Button asChild><Link href={`/tasks/${next.id}`} data-testid="success-next">{t("nextItem")} <ChevronRight className="h-4 w-4" /></Link></Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ── read-only ───────────────────────────────────────────────────────────────
function ReadOnly({ d, i18n }: { d: Detail; i18n: EsgI18n }) {
  const { t, statusLabel, dateLabel } = i18n;
  const r = d.record;
  const locked = d.periodStatus === "LOCKED" || d.periodStatus === "RESTATED";
  const ai = r?.aiFields?.fields ?? null;
  // Read by the built-in reader (PDF text), not by an AI model: never labelled AI.
  const readByBuiltIn = (r?.aiFields?.provider ?? "mock") === "mock";
  return (
    <div className="grid gap-5 lg:grid-cols-5" data-testid="readonly-view">
      <div className="space-y-4 lg:col-span-2">
        <Alert variant={locked ? "muted" : "info"}>
          {locked ? <Lock /> : <CheckCircle2 />}
          <AlertDescription>{locked ? t("periodLocked") : t("readOnly")}</AlertDescription>
        </Alert>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-base">{t("submittedValue")} <StatusBadge status={d.task.status} label={statusLabel(d.task.status)} /></CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {r ? (
              <>
                <p className="text-2xl font-semibold tabular-nums" data-testid="readonly-value">{fmtValue(r.value, r.unit)}</p>
                {r.conversionNote && <p className="text-xs text-slate-500">{t("conversion")}: {r.conversionNote}</p>}
                <div className="flex justify-between"><span className="text-slate-600">{t("lastMonth")}</span>
                  <span className="tabular-nums">{d.task.lastMonthValue === null ? t("noLastMonth") : `${fmtNum(d.task.lastMonthValue)} ${d.task.unit}`}</span></div>
                {r.submittedAt && <div className="flex justify-between"><span className="text-slate-600">{t("submittedOn")}</span><span>{dateLabel(r.submittedAt)}</span></div>}
                {r.comment && <p className="rounded bg-slate-50 p-2 text-slate-700">{r.comment}</p>}
                {r.reviewComment && <p className="rounded bg-amber-50 p-2 text-amber-900"><span className="font-semibold">{t("checkerComment")}:</span> {r.reviewComment}</p>}
                {r.aiAssisted && <Badge className="border-violet-200 bg-violet-50 text-violet-800"><Bot className="h-3 w-3" /> {readByBuiltIn ? t("readFromBill") : t("aiAssisted")}</Badge>}
              </>
            ) : (
              <p className="text-slate-500">—</p>
            )}
          </CardContent>
        </Card>
        {ai && (
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">{readByBuiltIn ? t("billFields") : t("aiFields")}</CardTitle></CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              {Object.entries(ai).map(([k, f]) => (
                <div key={k} className="flex flex-wrap justify-between gap-2">
                  <span className="text-slate-600">{fieldLabel(k, f, t)}</span>
                  <span className="tabular-nums">{f.value === null ? "—" : String(f.value)} <span className="text-xs text-slate-500">({Math.round((f.confidence ?? 0) * 100)}%{f.corrected ? ` · ${t("corrected")}` : ""})</span></span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
      <Card className="lg:col-span-3">
        <CardHeader className="pb-2"><CardTitle className="text-base">{t("evidence")}</CardTitle></CardHeader>
        <CardContent>
          <EvidenceViewer items={d.evidence} openLabel={t("openFile")} emptyLabel={t("noEvidence")} noPreviewLabel={t("noPreview")} />
        </CardContent>
      </Card>
    </div>
  );
}
