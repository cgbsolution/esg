"use client";

// F2 — checker queue. Blocking flags first, then warnings, then clean values.
// Each row shows the change on last month and on the same month last year, the
// anomaly flags and the evidence. A row opens a side panel with the explanations,
// the 13-month line, similar sites and return history; the full page is one
// click further. Clean values with evidence can be approved together; any
// values can be returned together with one comment.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Bot, CheckCircle2, ChevronRight, Plug, Truck, Undo2, UserCheck, X } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { LoadingState, Spinner, StatusBadge } from "@/components/esg/ui";
import { EvidenceViewer, LangSwitch, TDataState, TError, type EvidenceItem } from "@/components/esg/core";
import { BillDocuments } from "@/components/esg/bills";
import {
  ApproveDialog, ChangeCell, ConnectorSourceNote, EvidenceThumb, FlagChips, IssueList, ReviewInsights, openBlocks, useReviewActions, useReviewMessages,
  type EvidenceRef, type Flag, type PeriodIssue, type ReasonCode, type ReviewDetailData, type Severity,
} from "@/components/esg/review";
import { EsgApiError, esgApi, useEsg } from "@/lib/esg/api";
import { fmtNum, fmtValue } from "@/lib/esg/format";
import { metricName, useEsgI18n } from "@/lib/esg/i18n";
import { cn } from "@/lib/utils";
import type { TaskItem } from "../tasks/page";

export type ReviewItem = TaskItem & {
  value: number; valueUnit: string; normalisedValue: number; makerName: string | null; submittedAt: string | null;
  ownSubmission: boolean; aiAssisted: boolean; evidenceCount: number;
  lastMonth: number | null; lastYear: number | null; momPct: number | null; yoyPct: number | null;
  flags: Flag[]; worst: Severity | null; origin: string; ocr: boolean; supplier: boolean; connector: boolean; evidence: EvidenceRef; eligibleForBulk: boolean;
  canReturn?: boolean; fromSafeOps360?: boolean;
};
type Queue = { items: ReviewItem[]; issues: PeriodIssue[]; count: number; flagsOn: boolean; reasonCodes: ReasonCode[] };
type Chip = "all" | "blocked" | "warnings" | "clean" | "ocr" | "supplier" | "connector";

const CHIP_TEST: Record<Chip, (i: ReviewItem) => boolean> = {
  all: () => true,
  blocked: (i) => i.worst === "BLOCK",
  warnings: (i) => i.worst === "WARN",
  clean: (i) => i.worst === null,
  ocr: (i) => i.ocr,
  supplier: (i) => i.supplier,
  connector: (i) => i.connector,
};

export default function ReviewPage() {
  return (
    <RequirePerm perm="ESG.CHECK">
      <ReviewInbox />
    </RequirePerm>
  );
}

function ReviewInbox() {
  const { me } = useEsgMe();
  const i18n = useEsgI18n(me.defaultLocale);
  const { t, locale, monthLabel, statusLabel } = i18n;
  const m = useReviewMessages();
  const [state, setState] = useState("SUBMITTED");
  const sp = useSearchParams();
  const [chip, setChip] = useState<Chip>(() => { const c = sp.get("chip") as Chip | null; return c && c in CHIP_TEST ? c : "all"; });
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [panel, setPanel] = useState<string | null>(null);
  const [returnOpen, setReturnOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [bulkErr, setBulkErr] = useState<EsgApiError | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const month = /^\d{4}-\d{2}$/.test(sp.get("month") ?? "") ? sp.get("month") : null;  // a link from Close readiness opens on its month
  const st = useEsg<Queue>(`/review?state=${state}${month ? `&month=${month}` : ""}`);
  const items = useMemo(() => st.data?.items ?? [], [st.data]);
  const shown = useMemo(() => items.filter(CHIP_TEST[chip]), [items, chip]);
  const selectable = state === "SUBMITTED";
  const chosen = items.filter((i) => sel.has(i.id));
  const allEligible = chosen.length > 0 && chosen.every((i) => i.eligibleForBulk);
  const feedChosen = chosen.filter((i) => i.canReturn === false).length;  // SafeOps360 figures are corrected there, never returned
  const label = (id: string) => {
    const i = items.find((x) => x.id === id);
    return i ? `${metricName(i, locale)} · ${i.siteCode} · ${monthLabel(i.periodMonth)}` : id;
  };

  function switchTab(v: string) {
    setState(v);
    setSel(new Set());
    setChip("all");
    setDone(null);
  }
  function toggle(id: string, on: boolean) {
    setSel((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  }
  async function bulk(kind: "approve" | "return") {
    setBusy(kind);
    setBulkErr(null);
    try {
      const ids = chosen.map((i) => i.id);
      const res = kind === "approve"
        ? await esgApi<{ approved: number }>("/review/bulk-approve", { method: "POST", json: { taskIds: ids } })
        : await esgApi<{ returned: number }>("/review/bulk-return", { method: "POST", json: { taskIds: ids, comment: comment.trim() } });
      setDone(kind === "approve" ? m("bulkApproved", { n: (res as any).approved }) : m("bulkReturned", { n: (res as any).returned }));
      setSel(new Set());
      setReturnOpen(false);
      setComment("");
      st.reload();
    } catch (e: any) {
      setBulkErr(e);
    } finally {
      setBusy(null);
    }
  }
  const refused: { taskId: string; reason: string }[] = (bulkErr?.detail as any)?.refused ?? [];
  /** ↑ ↓ / J K move focus from row to row, X selects the focused row; Enter opens it (the row's own button). */
  function onRowKeys(e: React.KeyboardEvent<HTMLTableSectionElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const rows = Array.from(e.currentTarget.querySelectorAll<HTMLTableRowElement>("tr[data-task-id]"));
    const at = rows.indexOf((document.activeElement as HTMLElement | null)?.closest("tr") as HTMLTableRowElement);
    const step = ({ ArrowDown: 1, j: 1, J: 1, ArrowUp: -1, k: -1, K: -1 } as Record<string, number>)[e.key];
    if (step) {
      const next = rows[at < 0 ? 0 : Math.min(rows.length - 1, Math.max(0, at + step))];
      next?.querySelector<HTMLButtonElement>('[data-testid="review-link"]')?.focus();
      e.preventDefault();
    } else if ((e.key === "x" || e.key === "X") && selectable && at >= 0) {
      const it = shown.find((i) => i.id === rows[at].dataset.taskId);
      if (it && !it.ownSubmission) toggle(it.id, !sel.has(it.id));
      e.preventDefault();
    }
  }
  const counts = (c: Chip) => items.filter(CHIP_TEST[c]).length;
  const chips: Chip[] = ["all", "blocked", "warnings", "clean", "ocr", "supplier", "connector"];

  return (
    <div className="space-y-5 pb-20">
      <PageHeader title={t("reviewQueue")} description={t("reviewQueueDesc")}
        breadcrumbs={[{ label: t("reviewQueue") }]} action={<LangSwitch i18n={i18n} />} />
      <Tabs value={state} onValueChange={switchTab}>
        <TabsList>
          <TabsTrigger value="SUBMITTED" data-testid="review-tab-submitted">{t("waiting")}</TabsTrigger>
          <TabsTrigger value="RETURNED" data-testid="review-tab-returned">{t("tabReturned")}</TabsTrigger>
          <TabsTrigger value="APPROVED" data-testid="review-tab-approved">{t("tabApproved")}</TabsTrigger>
        </TabsList>
      </Tabs>
      {month && (
        <p className="text-sm text-slate-600" data-testid="review-month">{m("onlyMonth", { month: monthLabel(`${month}-01`) })} <Link href="/review" className="text-river-700 hover:underline">{m("allMonths")}</Link></p>
      )}
      {st.data && st.data.flagsOn && items.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={m("flags")} data-testid="review-chips">
          {chips.map((c) => (
            <button key={c} type="button" onClick={() => { setChip(c); setSel(new Set()); }} aria-pressed={chip === c} data-testid={`chip-${c}`}
              className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm",
                chip === c ? "border-primary-700 bg-primary-700 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-500")}>
              {m(c)} <span className={cn("tabular-nums", chip === c ? "text-white/80" : "text-slate-500")}>{counts(c)}</span>
            </button>
          ))}
        </div>
      )}
      {done && (
        <Alert variant="success" data-testid="bulk-done"><CheckCircle2 /><AlertDescription>{done}</AlertDescription></Alert>
      )}
      {bulkErr && (
        <Alert variant="destructive" data-testid="bulk-refused">
          <div>
            <AlertTitle>{refused.length ? m("bulkRefused") : bulkErr.message}</AlertTitle>
            {refused.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-sm">{refused.map((r) => <li key={r.taskId}>{label(r.taskId)}: {r.reason}</li>)}</ul>
            )}
          </div>
        </Alert>
      )}
      {state === "SUBMITTED" && !!st.data?.issues.length && (
        <Card data-testid="period-issues">
          <CardHeader className="pb-3"><CardTitle className="text-base">{m("issuesTitle")}</CardTitle><CardDescription>{m("issuesDesc")}</CardDescription></CardHeader>
          <CardContent><IssueList issues={st.data.issues} t={m} month={monthLabel} /></CardContent>
        </Card>
      )}
      <TDataState state={st} i18n={i18n} empty={(d) => d.items.length === 0} emptyTitle={t("nothingToReview")} emptyDesc={t("nothingToReviewDesc")}>
        {() => (
          <>
            <div className="space-y-2 md:hidden">
              {shown.map((it) => (
                <Link key={it.id} href={`/review/${it.id}`} className="block rounded-lg border bg-white p-3 shadow-sm" data-testid="review-card">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{metricName(it, locale)}</p>
                      <p className="text-xs text-slate-500">{it.siteCode} · {monthLabel(it.periodMonth)}</p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums">{fmtNum(it.value, it.valueUnit)} {it.valueUnit}</span>
                  </div>
                  <div className="mt-2"><FlagChips flags={it.flags} t={m} /></div>
                </Link>
              ))}
            </div>
            <Card className="hidden md:block">
              <CardContent className="pt-6">
                <p id="review-keys" className="mb-2 text-xs text-slate-500" data-testid="review-keys">{m("keysHint")}</p>
                <Table data-testid="review-table" aria-describedby="review-keys">
                  <TableHeader>
                    <TableRow>
                      {selectable && (
                        <TableHead className="w-8">
                          <Checkbox aria-label={m("selectAll")} checked={shown.length > 0 && shown.filter((i) => !i.ownSubmission).every((i) => sel.has(i.id))}
                            onCheckedChange={(v) => setSel(v ? new Set(shown.filter((i) => !i.ownSubmission).map((i) => i.id)) : new Set())} data-testid="select-all" />
                        </TableHead>
                      )}
                      <TableHead>{t("item")}</TableHead>
                      <TableHead>{t("site")}</TableHead>
                      <TableHead>{t("month")}</TableHead>
                      <TableHead className="text-right">{t("value")}</TableHead>
                      <TableHead>{m("vsLastMonth")}</TableHead>
                      <TableHead>{m("vsLastYear")}</TableHead>
                      <TableHead>{m("flags")}</TableHead>
                      <TableHead>{m("evidence")}</TableHead>
                      <TableHead className="w-8" />
                    </TableRow>
                  </TableHeader>
                  <TableBody onKeyDown={onRowKeys}>
                    {shown.map((it) => (
                      <TableRow key={it.id} data-testid={`review-row-${it.metricCode}-${it.periodMonth.slice(0, 7)}`} data-task-id={it.id}
                        data-site={it.siteCode} data-worst={it.worst ?? "CLEAN"}
                        className={cn("cursor-pointer", panel === it.id && "bg-primary-50/60")} onClick={() => setPanel(it.id)}>
                        {selectable && (
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Checkbox aria-label={m("selectRow", { item: `${metricName(it, locale)} ${it.siteCode}` })} disabled={it.ownSubmission}
                              checked={sel.has(it.id)} onCheckedChange={(v) => toggle(it.id, !!v)} data-testid="select-row" />
                          </TableCell>
                        )}
                        <TableCell>
                          <button type="button" className="rounded-sm text-left font-medium text-primary-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2" data-testid="review-link"
                            onClick={(e) => { e.stopPropagation(); setPanel(it.id); }}>{metricName(it, locale)}</button>
                          <div className="mt-0.5 flex flex-wrap gap-1.5">
                            {it.ocr && <Badge className="border-violet-200 bg-violet-50 text-violet-800"><Bot className="h-3 w-3" /> {m("ocr")}</Badge>}
                            {it.supplier && <Badge className="border-slate-200 bg-white text-slate-700"><Truck className="h-3 w-3" /> {m("supplier")}</Badge>}
                            {it.connector && <Badge className="border-teal-200 bg-teal-50 text-teal-800" data-testid="badge-connector"><Plug className="h-3 w-3" /> {m("connector")}</Badge>}
                            {it.ownSubmission && <Badge className="border-amber-200 bg-amber-50 text-amber-900"><UserCheck className="h-3 w-3" /> {t("ownSubmission")}</Badge>}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-slate-600">{it.siteCode}</TableCell>
                        <TableCell className="whitespace-nowrap text-slate-600">{monthLabel(it.periodMonth)}</TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums" data-testid="row-value">{fmtNum(it.value, it.valueUnit)} {it.valueUnit}</TableCell>
                        <TableCell><ChangeCell pct={it.momPct} base={it.lastMonth} unit={it.unit} /></TableCell>
                        <TableCell><ChangeCell pct={it.yoyPct} base={it.lastYear} unit={it.unit} /></TableCell>
                        <TableCell>{state === "SUBMITTED" ? <FlagChips flags={it.flags} t={m} /> : <StatusBadge status={it.status} label={statusLabel(it.status)} />}</TableCell>
                        <TableCell><EvidenceThumb ev={it.evidence} count={it.evidenceCount} label={m("evidence")} /></TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <Link href={`/review/${it.id}`} aria-label={m("openFull")} className="text-slate-400 hover:text-primary-700"><ChevronRight className="h-4 w-4" /></Link>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </>
        )}
      </TDataState>

      {selectable && sel.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-white/95 px-4 py-3 shadow-pop backdrop-blur" data-testid="bulk-bar">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-slate-800">{m("nSelected", { n: sel.size })}</span>
            <Button variant="success" size="sm" disabled={!allEligible || !!busy} onClick={() => bulk("approve")} data-testid="bulk-approve">
              {busy === "approve" ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} {m("approveN", { n: sel.size })}
            </Button>
            <Button variant="outline" size="sm" disabled={!!busy || feedChosen > 0} onClick={() => { setComment(""); setReturnOpen(true); }} data-testid="bulk-return">
              <Undo2 className="h-4 w-4" /> {m("returnN", { n: sel.size })}
            </Button>
            {feedChosen > 0 && <span className="text-xs text-slate-500" data-testid="bulk-feed-hint">{feedChosen} from SafeOps360: correct {feedChosen === 1 ? "it" : "them"} in SafeOps360, they cannot be returned</span>}
            <Button variant="ghost" size="sm" onClick={() => setSel(new Set())}><X className="h-4 w-4" /> {m("clear")}</Button>
            {!allEligible && <span className="text-xs text-slate-500" data-testid="bulk-hint">{m("bulkOnlyClean")}</span>}
          </div>
        </div>
      )}

      <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
        <DialogContent data-testid="bulk-return-dialog">
          <DialogHeader>
            <DialogTitle>{m("bulkReturnTitle", { n: sel.size })}</DialogTitle>
            <DialogDescription>{m("bulkReturnDesc")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="bulk-comment">{t("returnReason")}</Label>
            <Textarea id="bulk-comment" rows={4} value={comment} onChange={(e) => setComment(e.target.value)} data-testid="bulk-comment" />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setReturnOpen(false)}>{m("cancel")}</Button>
            <Button onClick={() => bulk("return")} disabled={!comment.trim() || !!busy} data-testid="bulk-return-confirm">
              {busy === "return" ? <Spinner /> : <Undo2 className="h-4 w-4" />} {m("returnN", { n: sel.size })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReviewPanel taskId={panel} reasons={st.data?.reasonCodes ?? []} onClose={() => setPanel(null)}
        onDone={() => { setPanel(null); st.reload(); }} />
    </div>
  );
}

type PanelData = ReviewDetailData & {
  task: TaskItem & { lastMonthValue: number | null };
  record: { id: string; value: number; unit: string; normalisedValue: number; normalisedUnit: string; conversionNote: string | null; comment: string | null;
    makerName: string | null; submittedAt: string | null } | null;
  evidence: EvidenceItem[]; ownSubmission?: boolean; canReturn?: boolean; returnNote?: string | null;
};

function ReviewPanel({ taskId, reasons, onClose, onDone }: { taskId: string | null; reasons: ReasonCode[]; onClose: () => void; onDone: () => void }) {
  const { me, has, flag } = useEsgMe();
  const i18n = useEsgI18n(me.defaultLocale);
  const { t, locale, monthLabel, dateLabel } = i18n;
  const m = useReviewMessages();
  const st = useEsg<PanelData>(taskId ? `/review/${taskId}` : null);
  const d = st.data && st.data.task.id === taskId ? st.data : null;
  const act = useReviewActions(taskId, () => onDone());
  const [returning, setReturning] = useState(false);
  const [comment, setComment] = useState("");
  const own = !!d?.ownSubmission;
  const actionable = !!d && d.task.status === "SUBMITTED" && !!d.record;

  return (
    <Dialog open={!!taskId} onOpenChange={(v) => { if (!v) { setReturning(false); onClose(); } }}>
      <DialogContent className="left-auto right-0 top-0 h-[100dvh] max-h-[100dvh] w-full max-w-xl translate-x-0 translate-y-0 content-start rounded-none border-t-0 border-l-4 border-l-primary-700"
        data-testid="review-panel" aria-describedby={undefined}>
        {!d ? (st.error ? <TError error={st.error} i18n={i18n} /> : <LoadingState rows={6} label={t("loading")} />) : (
          <div className="space-y-5">
            <DialogHeader>
              <DialogTitle className="pr-8">{metricName(d.task, locale)} — {monthLabel(d.task.periodMonth)}</DialogTitle>
              <DialogDescription>{d.task.siteName} · {t("submittedBy")}: {d.record?.makerName ?? "—"} · {dateLabel(d.record?.submittedAt)}</DialogDescription>
            </DialogHeader>
            {d.record && (
              <div>
                <p className="text-3xl font-semibold tabular-nums text-slate-900" data-testid="panel-value">{fmtValue(d.record.value, d.record.unit)}</p>
                {d.record.conversionNote && <p className="mt-1 text-xs text-slate-500">{t("conversion")}: {d.record.conversionNote}</p>}
                {d.record.comment && <p className="mt-2 rounded bg-slate-50 p-2 text-sm text-slate-700">{d.record.comment}</p>}
              </div>
            )}
            {actionable && (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button variant="success" className="sm:flex-1" disabled={own || !!act.busy} onClick={() => act.approve(d.anomalies)} data-testid="panel-approve">
                  {act.busy === "approve" ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} {t("approve")}
                </Button>
                {d.canReturn !== false && <Button variant="outline" className="sm:flex-1" disabled={own || !!act.busy} onClick={() => { setComment(""); setReturning(true); }} data-testid="panel-return">
                  <Undo2 className="h-4 w-4" /> {t("returnIt")}
                </Button>}
              </div>
            )}
            {actionable && d.canReturn === false && d.returnNote && <p className="rounded-md border border-sky-200 bg-sky-50 p-2 text-sm text-sky-900" data-testid="feed-no-return">{d.returnNote}</p>}
            {returning && (
              <div className="space-y-2 rounded-md border p-3">
                <Label htmlFor="panel-comment">{t("returnReason")}</Label>
                <Textarea id="panel-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} data-testid="panel-comment" />
                <div className="flex gap-2">
                  <Button size="sm" disabled={!comment.trim() || !!act.busy} onClick={() => act.doReturn(comment.trim())} data-testid="panel-return-confirm">
                    {act.busy === "return" ? <Spinner /> : <Undo2 className="h-4 w-4" />} {t("returnIt")}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setReturning(false)}>{m("cancel")}</Button>
                </div>
              </div>
            )}
            {act.error && !act.askReason && <TError error={act.error} i18n={i18n} />}
            <ReviewInsights d={d} unit={d.task.unit} t={m} />
            {d.documents && d.documents.length > 0 && <BillDocuments docs={d.documents} unit={d.record?.unit ?? d.task.unit} defaultLocale={me.defaultLocale} />}
            {d.connector && <ConnectorSourceNote src={d.connector} t={m} canOpen={has("ESG.IMPORT") && flag("ff_connectors")} />}
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-800">{m("evidence")}</h3>
              <EvidenceViewer items={d.evidence} openLabel={t("openFile")} emptyLabel={t("noEvidence")} noPreviewLabel={t("noPreview")} />
            </section>
            <Button asChild variant="outline" size="sm"><Link href={`/review/${d.task.id}`} data-testid="panel-full">{m("openFull")} <ChevronRight className="h-4 w-4" /></Link></Button>
            <ApproveDialog open={!!act.askReason} onOpenChange={(v) => { if (!v) act.setAskReason(null); }} blocks={act.askReason ?? openBlocks(d.anomalies)}
              reasons={d.reasonCodes.length ? d.reasonCodes : reasons} busy={act.busy === "approve"} error={act.error}
              errorView={<TError error={act.error} i18n={i18n} />} onConfirm={act.approveWithReason} t={m} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
