"use client";

// Confirming a bill (WS2A): the page on the left with a box where each value was
// read, what was read on the right. Values the reader was not sure of are marked
// and must be ticked or corrected. The billing period is shared between months by
// days; confirming submits the ticked months, which go to the review queue.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AlertOctagon, AlertTriangle, ArrowLeft, Bot, CheckCircle2, Info, Loader2, Lock, RefreshCw, Send, Save, Undo2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { LoadingState, Spinner } from "@/components/esg/ui";
import { LangSwitch, TError, useAction } from "@/components/esg/core";
import { BillPages, docStatus, fieldText, readerName, stateKey, useBillMessages, type BillField, type BillPage } from "@/components/esg/bills";
import { EntryHistory } from "@/components/esg/history";
import { EsgApiError, esgApi, useEsg, usePoll } from "@/lib/esg/api";
import { fmtNum } from "@/lib/esg/format";
import { useEsgI18n, type EsgLocale } from "@/lib/esg/i18n";
import { cn } from "@/lib/utils";

type Check = { code: string; level: "ok" | "info" | "warn" | "block"; message: string; detail?: Record<string, unknown> };
type Draft = {
  metricCode: string; month: string; start: string; end: string; days: number; monthDays: number; value: number; unit: string; taskId: string | null;
  state: string; total?: number; covered?: number; overlap?: number; bills?: number; metricName?: string; nameHi?: string; nameKn?: string; nameTa?: string;
  assigneeId?: string; assigneeName?: string | null; recordId?: string | null;
};
type Doc = {
  id: string; name: string; status: string; busy: boolean; error: string | null; errorCode: string | null; uploadedById: string; docType: string | null;
  docTypeLabel: string | null; issuer: string | null; site: { id: string; code: string; name: string } | null; pages: BillPage[]; fields: BillField[];
  tod: { slot: string; value: number; confidence: number; page: number | null; bbox: [number, number, number, number] | null }[];
  checks: Check[]; drafts: Draft[]; locked: boolean; canEdit: boolean; note: string | null; provider: string | null; promptVersions: Record<string, string> | null;
  docTypes: { code: string; label: string }[]; lowConfidence: number;
  model: string | null; canWithdraw: boolean; canSeeAnswers: boolean;
};
/** One call to the reader for this bill, as kept for audit (auditors and administrators only). */
type Answer = {
  id: string; purpose: string; provider: string; providerLabel: string; model: string; promptVersion: string; status: string; error: string | null;
  pages: number | null; inputTokens: number | null; outputTokens: number | null; latencyMs: number | null; at: string; rawResponse: string | null;
};
type Flag = { rule: string; severity: string; explanation: string };
type Result = { key: string; status: "submitted" | "skipped"; reason?: string; recordId?: string; partial?: boolean; flags?: Flag[]; note?: string; leftOut?: string[] };

const LIVE = ["complete", "partial"];
const keyOf = (d: Draft) => `${d.metricCode}|${d.month}`;
function nameOf(d: Draft, l: EsgLocale) {
  return (l === "hi" && d.nameHi) || (l === "kn" && d.nameKn) || (l === "ta" && d.nameTa) || d.metricName || d.metricCode;
}

export default function ConfirmBillPage() {
  return (
    <RequirePerm perm={["ESG.ENTER", "ESG.CHECK"]}>
      <ConfirmBill />
    </RequirePerm>
  );
}

function ConfirmBill() {
  const { id } = useParams<{ id: string }>();
  const { me } = useEsgMe();
  const i18n = useEsgI18n(me.defaultLocale);
  const t = useBillMessages(me.defaultLocale);
  const st = useEsg<Doc>(`/intake/documents/${id}`);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);
  useEffect(() => { if (st.data) setDoc(st.data); }, [st.data]);

  const busy = doc?.busy ?? false;
  usePoll(st, busy, 1500);

  const sub = doc ? [doc.docTypeLabel, doc.issuer, doc.site ? `${doc.site.code} · ${doc.site.name}` : null].filter(Boolean).join(" · ") : undefined;
  const status = doc ? docStatus(doc) : null;

  return (
    <div className="mx-auto max-w-[1360px] space-y-5">
      <PageHeader title={doc?.name ?? "…"} description={sub} breadcrumbs={[{ label: t("back"), href: "/intake" }, { label: doc?.name ?? "…" }]}
        action={<>
          {status && <Badge className={cn("gap-1", status.tone)} data-testid="doc-status"><status.icon className={cn("h-3.5 w-3.5", busy && "animate-spin")} /> {t(status.key)}</Badge>}
          <LangSwitch i18n={i18n} />
        </>} />
      {st.error && !doc ? (
        <TError error={st.error} onRetry={st.reload} i18n={i18n} />
      ) : !doc ? (
        <LoadingState rows={8} label={i18n.t("loading")} />
      ) : doc.busy ? (
        <Card data-testid="doc-reading">
          <CardContent className="flex items-center gap-3 py-10">
            <Loader2 className="h-6 w-6 animate-spin text-river-700" />
            <div>
              <p className="font-semibold text-slate-900">{t("reading")}</p>
              <p className="text-sm text-slate-600">{t("readingDesc")}</p>
            </div>
          </CardContent>
        </Card>
      ) : doc.status === "FAILED" ? (
        <Failed doc={doc} t={t} onRetried={(d) => { setDoc({ ...doc, ...d, busy: true }); st.reload(); }} />
      ) : (
        <Review doc={doc} t={t} locale={i18n.locale} monthLabel={i18n.monthLabel} dateLabel={i18n.dateLabel}
          onChanged={setDoc} onResults={setResults} results={results} />
      )}
      {doc && !doc.busy && doc.status === "WITHDRAWN" && (
        <Alert variant="muted" data-testid="doc-withdrawn"><Undo2 /><AlertDescription>{t("withdrawn")}</AlertDescription></Alert>
      )}
      {doc && !doc.busy && doc.canWithdraw && <Withdraw doc={doc} t={t} onDone={(d) => { setDoc(d); setResults(null); }} />}
      {doc && !doc.busy && doc.canSeeAnswers && <Answers docId={doc.id} t={t} />}
      {doc && !doc.busy && <EntryHistory key={`${doc.status}:${results?.length ?? 0}`} kind="document" id={doc.id} locale={i18n.locale} />}
      <Button asChild variant="ghost" size="sm"><Link href="/intake"><ArrowLeft className="h-4 w-4" /> {t("back")}</Link></Button>
    </div>
  );
}

function Failed({ doc, t, onRetried }: { doc: Doc; t: ReturnType<typeof useBillMessages>; onRetried: (d: Partial<Doc>) => void }) {
  const [type, setType] = useState(doc.docType ?? "");
  const act = useAction();
  async function retry() {
    const r = await act.run("retry", () => esgApi<Partial<Doc>>(`/intake/documents/${doc.id}/retry`, { method: "POST", json: { docType: type || null } }));
    if (r) onRetried(r);
  }
  return (
    <div className="space-y-4">
      <Alert variant="destructive" size="lg" data-testid="doc-failed" data-code={doc.errorCode ?? ""}>
        <AlertOctagon />
        <div>
          <AlertTitle>{t("failed")}</AlertTitle>
          <AlertDescription className="mt-1">{doc.error}</AlertDescription>
        </div>
      </Alert>
      <Card>
        <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-end">
          <div className="space-y-1.5 sm:w-80">
            <Label htmlFor="doc-type">{t("docType")}</Label>
            <Select id="doc-type" value={type} onValueChange={setType} data-testid="retry-type">
              <SelectItem value="">—</SelectItem>
              {doc.docTypes.map((d) => <SelectItem key={d.code} value={d.code}>{d.label}</SelectItem>)}
            </Select>
          </div>
          <Button onClick={retry} disabled={!!act.busy} data-testid="retry">{act.busy ? <Spinner /> : <RefreshCw className="h-4 w-4" />} {t("readAgain")}</Button>
        </CardContent>
      </Card>
      {act.error && <p className="text-sm text-rose-700">{act.error.message}</p>}
    </div>
  );
}

function Review({ doc, t, locale, monthLabel, dateLabel, onChanged, onResults, results }: {
  doc: Doc; t: ReturnType<typeof useBillMessages>; locale: EsgLocale; monthLabel: (s: string) => string; dateLabel: (s: string) => string;
  onChanged: (d: Doc) => void; onResults: (r: Result[] | null) => void; results: Result[] | null;
}) {
  const { me } = useEsgMe();
  const initial = useMemo(() => Object.fromEntries(doc.fields.map((f) => [f.name, fieldText(f)])), [doc.fields]);
  const [vals, setVals] = useState<Record<string, string>>(initial);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [site, setSite] = useState<string>(doc.site?.id ?? "");
  const [active, setActive] = useState<string | null>(null);
  const [missing, setMissing] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const live = doc.drafts.filter((d) => LIVE.includes(d.state) && d.assigneeId === me.user.id);
  const [months, setMonths] = useState<Set<string>>(new Set(live.filter((d) => d.state === "complete").map(keyOf)));
  const act = useAction();
  const edit = doc.canEdit && !doc.locked;

  useEffect(() => {
    setVals(initial);
    setTicked(new Set());
    setMissing(new Set());
  }, [initial]);
  useEffect(() => setSite(doc.site?.id ?? ""), [doc.site?.id]);

  const changed = Object.fromEntries(Object.entries(vals).filter(([k, v]) => v !== initial[k]));
  const weak = doc.fields.filter((f) => f.low && !f.corrected && !f.checked && !(f.name in changed) && !ticked.has(f.name));
  const body = () => ({ fields: changed, checked: Array.from(ticked), plantId: site && site !== doc.site?.id ? site : null });

  async function save() {
    setNotice(null);
    const r = await act.run("save", () => esgApi<Doc>(`/intake/documents/${doc.id}/fields`, { method: "POST", json: body() }));
    if (r) {
      onChanged(r);
      setNotice(t("saved"));
    }
  }
  async function confirm() {
    setNotice(null);
    if (weak.length) {
      setMissing(new Set(weak.map((f) => f.name)));
      return act.setError(new EsgApiError(422, t("needCheck")));
    }
    const r = await act.run("confirm", async () => {
      try {
        return await esgApi<{ results: Result[]; document: Doc }>(`/intake/documents/${doc.id}/confirm`, {
          method: "POST", json: { ...body(), submit: Array.from(months) },
        });
      } catch (e) {
        const det = ((e as EsgApiError).detail ?? null) as { code?: string; fields?: string[] } | null;
        if (det?.code === "CHECK_FIELDS" && det.fields) setMissing(new Set(det.fields));
        throw e;
      }
    });
    if (r) {
      onResults(r.results);
      onChanged(r.document);
    }
  }

  const sitesForEdit = me.sites;
  const needsSite = doc.checks.some((c) => c.code === "SITE_MISSING" || c.code === "SITE_MATCH");

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <div className="lg:col-span-7">
        <div className="lg:sticky lg:top-[76px]">
          <BillPages docId={doc.id} pages={doc.pages} fields={doc.fields} active={active} onActive={setActive} t={t} />
          <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500" data-testid="doc-source">
            <span>{doc.model && doc.provider !== "mock" ? t("sourceModel", { provider: readerName(doc.provider, t), model: doc.model }) : t("source", { provider: readerName(doc.provider, t) })}</span>
            {doc.provider === "mock" && <Badge className="border-amber-300 bg-amber-50 text-amber-900" data-testid="test-reader">{t("testReader")}</Badge>}
          </p>
        </div>
      </div>
      <div className="space-y-5 lg:col-span-5">
        {results && <Results results={results} drafts={doc.drafts} t={t} locale={locale} monthLabel={monthLabel} />}
        {doc.locked && !results && (
          <Alert data-testid="doc-locked"><Lock /><AlertDescription>{t("locked")}</AlertDescription></Alert>
        )}
        {doc.note && <Alert><Info /><AlertDescription>{doc.note}</AlertDescription></Alert>}

        {(needsSite || (edit && !doc.site)) && edit && (
          <Card>
            <CardContent className="space-y-1.5 pt-5">
              <Label htmlFor="doc-site">{t("site")}</Label>
              <Select id="doc-site" value={site} onValueChange={setSite} data-testid="doc-site">
                <SelectItem value="" disabled>{t("chooseSite")}</SelectItem>
                {sitesForEdit.map((s) => <SelectItem key={s.id} value={s.id}>{s.code} · {s.name}</SelectItem>)}
              </Select>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">{t("checks")}</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-1.5" data-testid="doc-checks">
              {doc.checks.filter((c) => c.code !== "LOW_CONFIDENCE").map((c, i) => (
                <li key={`${c.code}${i}`} data-testid={`check-${c.code}`} data-level={c.level} className="flex gap-2 text-sm">
                  {c.level === "block" ? <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" /> : c.level === "warn" ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    : c.level === "info" ? <Info className="mt-0.5 h-4 w-4 shrink-0 text-river-700" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />}
                  <span className={cn(c.level === "block" ? "text-rose-900" : "text-slate-700")}>{c.message}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t("fields")}</CardTitle>
            <CardDescription>{t("fieldsHint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2" data-testid="doc-fields">
            {doc.fields.map((f) => {
              const isWeak = f.low && !f.corrected && !f.checked;
              const edited = f.name in changed;
              const ok = ticked.has(f.name) || f.checked;
              return (
                <div key={f.name} data-testid={`field-${f.name}`} data-low={f.low ? "true" : "false"}
                  onMouseEnter={() => setActive(f.name)} onMouseLeave={() => setActive(null)}
                  className={cn("rounded-md border p-2.5", isWeak && !edited && !ok ? (missing.has(f.name) ? "border-rose-400 bg-rose-50" : "border-amber-300 bg-amber-50") : active === f.name ? "border-river-300 bg-river-50" : "bg-white")}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor={`bill-field-${f.name}`} className="text-sm font-medium text-slate-800">{f.label}{f.unit && f.kind === "number" && f.unit !== "count" ? ` (${f.unit})` : ""}</Label>
                    <span className="flex items-center gap-1.5">
                      {f.value === null ? <Badge className="border-slate-200 bg-slate-50 text-slate-600">{t("notRead")}</Badge>
                        : f.corrected || edited ? <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">{t("corrected")}</Badge>
                        : f.confidence !== null ? <Badge className={isWeak ? "border-amber-300 bg-amber-100 text-amber-900" : "border-slate-200 bg-white text-slate-600"}>{t("sure", { n: Math.round(f.confidence * 100) })}</Badge> : null}
                    </span>
                  </div>
                  <Input id={`bill-field-${f.name}`} value={vals[f.name] ?? ""} disabled={!edit} onFocus={() => setActive(f.name)} onBlur={() => setActive(null)}
                    onChange={(e) => setVals((v) => ({ ...v, [f.name]: e.target.value }))} className="mt-1.5 h-9 tabular-nums" data-testid={`input-${f.name}`}
                    inputMode={f.kind === "number" ? "decimal" : undefined} placeholder={f.kind === "date" ? "DD-MM-YYYY" : undefined} />
                  {f.corrected && f.original !== null && f.original !== undefined && (
                    <p className="mt-1 text-xs text-slate-500">{t("readAs", { v: fieldText({ kind: f.kind, value: f.original }) })}</p>
                  )}
                  {isWeak && !edited && (
                    <div className="mt-2 space-y-1">
                      <p className="flex items-center gap-1 text-xs font-medium text-amber-900"><AlertTriangle className="h-3.5 w-3.5" /> {t("notSure")}</p>
                      {f.checkNote && (
                        <p className="text-xs text-amber-900" data-testid={`why-${f.name}`}>{t("lowered", { why: f.checkNote, n: Math.round((f.modelConfidence ?? f.confidence ?? 0) * 100) })}</p>
                      )}
                      {edit && (
                        <label className="flex items-center gap-2 text-sm text-slate-800">
                          <Checkbox checked={ok} onCheckedChange={(c) => setTicked((s) => { const n = new Set(s); if (c) n.add(f.name); else n.delete(f.name); return n; })}
                            data-testid={`check-field-${f.name}`} />
                          {t("checkedThis")}
                        </label>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {doc.tod.length > 0 && (
              <div className="pt-2">
                <p className="mb-1 text-sm font-medium text-slate-800">{t("tod")}</p>
                <ul className="divide-y rounded-md border text-sm">
                  {doc.tod.map((r) => (
                    <li key={r.slot} className="flex justify-between gap-3 px-3 py-1.5"><span className="text-slate-600">{r.slot}</span><span className="tabular-nums">{fmtNum(r.value)} kWh</span></li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>

        {doc.drafts.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t("months")}</CardTitle>
              <CardDescription>{t("monthsHint")}</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table data-testid="doc-months">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("colMonth")}</TableHead>
                    <TableHead className="text-right">{t("colFromDoc")}</TableHead>
                    <TableHead className="text-right">{t("colTotal")}</TableHead>
                    <TableHead>{t("colCovered")}</TableHead>
                    <TableHead>{t("colSubmit")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {doc.drafts.map((d) => {
                    const k = keyOf(d);
                    const can = edit && LIVE.includes(d.state) && d.assigneeId === me.user.id;
                    return (
                      <TableRow key={k} data-testid={`month-${d.month.slice(0, 7)}`} data-state={d.state}>
                        <TableCell>
                          <span className="block font-medium text-slate-900">{monthLabel(d.month)}</span>
                          <span className="block text-xs text-slate-500">{nameOf(d, locale)}</span>
                          <span className="block text-xs text-slate-500"><span className="whitespace-nowrap">{dateLabel(d.start)}</span> – <span className="whitespace-nowrap">{dateLabel(d.end)}</span></span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">{fmtNum(d.value)} {d.unit}<span className="block text-xs text-slate-500">{d.days} / {d.monthDays}</span></TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">{d.total !== undefined && d.total !== null ? `${fmtNum(d.total)} ${d.unit}` : "—"}
                          {d.bills && d.bills > 1 ? <span className="block text-xs text-slate-500">{t("bills", { n: d.bills })}</span> : null}</TableCell>
                        <TableCell>
                          <span className="text-sm">{d.covered !== undefined && d.covered !== null ? t("coveredOf", { n: d.covered, m: d.monthDays }) : "—"}</span>
                          <span className={cn("block text-xs", d.state === "partial" ? "text-amber-800" : d.state === "complete" || d.state === "submitted" || d.state === "approved" ? "text-emerald-800" : "text-slate-500")}>
                            {t(stateKey(d.state))}
                          </span>
                          {d.assigneeName && d.assigneeId !== me.user.id && <span className="block text-xs text-slate-500">{t("assignedTo", { name: d.assigneeName })}</span>}
                        </TableCell>
                        <TableCell>
                          {can ? (
                            <Checkbox checked={months.has(k)} aria-label={`${t("colSubmit")} ${monthLabel(d.month)}`} data-testid={`submit-${d.month.slice(0, 7)}`}
                              onCheckedChange={(c) => setMonths((s) => { const n = new Set(s); if (c) n.add(k); else n.delete(k); return n; })} />
                          ) : d.recordId ? <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-label={t(stateKey(d.state))} /> : null}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {live.some((d) => d.state === "partial") && edit && <p className="mt-2 text-xs text-amber-900">{t("partialNote")}</p>}
            </CardContent>
          </Card>
        )}

        {edit && (
          <div className="space-y-2">
            {act.error && (
              <Alert variant="destructive" data-testid="confirm-error">
                <AlertTriangle />
                <AlertDescription>{act.error.message}</AlertDescription>
              </Alert>
            )}
            {notice && <p className="text-sm text-emerald-800" role="status">{notice}</p>}
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={save} disabled={!!act.busy} data-testid="save-fields">{act.busy === "save" ? <Spinner /> : <Save className="h-4 w-4" />} {t("save")}</Button>
              <Button onClick={confirm} disabled={!!act.busy} data-testid="confirm">
                {act.busy === "confirm" ? <Spinner /> : <Send className="h-4 w-4" />} {months.size ? t("confirm") : t("confirmOnly")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Results({ results, drafts, t, locale, monthLabel }: {
  results: Result[]; drafts: Draft[]; t: ReturnType<typeof useBillMessages>; locale: EsgLocale; monthLabel: (s: string) => string;
}) {
  const label = (key: string) => {
    const d = drafts.find((x) => keyOf(x) === key);
    const [metric, month] = key.split("|");
    return `${d ? nameOf(d, locale) : metric}, ${monthLabel(month)}`;
  };
  return (
    <Alert variant="success" size="lg" data-testid="confirm-results">
      <CheckCircle2 />
      <div className="space-y-1.5">
        <AlertTitle>{t("doneTitle")}</AlertTitle>
        {results.length > 0 && <AlertDescription>{t("doneDesc")}</AlertDescription>}
        <ul className="space-y-0.5 text-sm">
          {results.map((r) => (
            <li key={r.key} data-testid={`result-${r.key}`} data-status={r.status}>
              {label(r.key)}: {r.status === "submitted" ? t("submitted") : t("skipped", { reason: r.reason ?? "" })}
              {r.note && <span className="block text-xs text-slate-700" data-testid="result-note">{r.note}</span>}
              {(r.flags ?? []).length > 0 && (
                <ul className="mt-1 space-y-0.5 text-xs text-amber-800" data-testid="result-flags">
                  {(r.flags ?? []).map((f) => (
                    <li key={f.rule}>{f.severity === "BLOCK" ? t("flagBlocked") : t("flagWarn")}: {f.explanation}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        <Button asChild size="sm" variant="outline" className="mt-1"><Link href="/tasks">{t("toEntries")}</Link></Button>
      </div>
    </Alert>
  );
}

/** Taking a wrong bill back: its values leave the drafts, the file stays as evidence, the step is in the history. */
function Withdraw({ doc, t, onDone }: { doc: Doc; t: ReturnType<typeof useBillMessages>; onDone: (d: Doc) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const act = useAction();
  async function go() {
    const q = reason.trim() ? `?reason=${encodeURIComponent(reason.trim())}` : "";
    const r = await act.run("withdraw", () => esgApi<Doc>(`/intake/documents/${doc.id}${q}`, { method: "DELETE" }));
    if (r) { setOpen(false); onDone(r); }
  }
  return (
    <Card data-testid="withdraw">
      <CardContent className="space-y-3 pt-5">
        {!open ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">{t("withdrawDesc")}</p>
            <Button variant="outline" onClick={() => setOpen(true)} data-testid="withdraw-open"><Undo2 className="h-4 w-4" /> {t("withdraw")}</Button>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-800">{t("withdraw")}</p>
            <p className="text-sm text-slate-600">{t("withdrawDesc")}</p>
            <Label htmlFor="withdraw-reason">{t("withdrawReason")}</Label>
            <Input id="withdraw-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} data-testid="withdraw-reason" />
            {act.error && <p className="text-sm text-rose-700" role="alert">{act.error.message}</p>}
            <div className="flex gap-2">
              <Button variant="destructive" onClick={go} disabled={!!act.busy} data-testid="withdraw-go">{act.busy ? <Spinner /> : <Undo2 className="h-4 w-4" />} {t("withdrawNow")}</Button>
              <Button variant="ghost" onClick={() => setOpen(false)} disabled={!!act.busy}>{t("cancel")}</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** For auditors: every call made to read this bill, with the model, prompt version and the answer as the model wrote it. */
function Answers({ docId, t }: { docId: string; t: ReturnType<typeof useBillMessages> }) {
  const [items, setItems] = useState<Answer[] | null>(null);
  const act = useAction();
  async function load() {
    const r = await act.run("answers", () => esgApi<{ items: Answer[] }>(`/intake/documents/${docId}/answers`));
    if (r) setItems(r.items);
  }
  return (
    <Card data-testid="ai-answers">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base"><Bot className="h-4 w-4 text-violet-700" /> {t("answers")}</CardTitle>
        <CardDescription>{t("answersDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {items === null ? (
          <Button variant="outline" size="sm" onClick={load} disabled={!!act.busy} data-testid="answers-show">{act.busy ? <Spinner /> : null} {t("answersShow")}</Button>
        ) : items.length === 0 ? <p className="text-sm text-slate-500">{t("noAnswers")}</p> : (
          <ul className="space-y-3">
            {items.map((a) => (
              <li key={a.id} className="rounded-md border p-3 text-sm" data-testid="answer">
                <p className="font-medium text-slate-800">{t("callLine", { purpose: a.purpose, provider: a.providerLabel, model: a.model, version: a.promptVersion, status: a.status })}</p>
                {a.error && <p className="mt-1 text-xs text-rose-700">{a.error}</p>}
                {a.rawResponse && <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-50 p-2 font-mono text-xs text-slate-800">{a.rawResponse}</pre>}
              </li>
            ))}
          </ul>
        )}
        {act.error && <p className="text-sm text-rose-700" role="alert">{act.error.message}</p>}
      </CardContent>
    </Card>
  );
}
