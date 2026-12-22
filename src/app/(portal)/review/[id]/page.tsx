"use client";

// F2 — side-by-side review: the submitted value (with AI fields, corrections,
// conversion and variance) next to the evidence viewer, then what the anomaly
// checks found, the 13-month line, similar sites and return history. Approve,
// or return with a required comment. A value with blocking flags needs a reason
// and a justification to approve. Maker ≠ checker is enforced by the server; the
// UI also disables the actions on your own submission.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, ArrowLeft, Bot, CheckCircle2, MessageSquareWarning, Undo2, UserX } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { LoadingState, Spinner, StatusBadge } from "@/components/esg/ui";
import { EvidenceViewer, LangSwitch, TError, type EvidenceItem } from "@/components/esg/core";
import { BillDocuments } from "@/components/esg/bills";
import { ApproveDialog, ConnectorSourceNote, FlagChips, ReviewInsights, openBlocks, useReviewActions, useReviewMessages, type ReviewDetailData } from "@/components/esg/review";
import { EntryHistory } from "@/components/esg/history";
import { useEsg } from "@/lib/esg/api";
import { fmtNum, fmtValue } from "@/lib/esg/format";
import { fieldLabel, metricName, useEsgI18n } from "@/lib/esg/i18n";
import { cn } from "@/lib/utils";
import type { TaskItem } from "../../tasks/page";

type AiField = { value: string | number | null; confidence: number; corrected?: boolean; original?: string | number | null; label?: string };
type Detail = ReviewDetailData & {
  task: TaskItem & { lastMonthValue: number | null };
  record: {
    id: string; value: number; unit: string; normalisedValue: number; normalisedUnit: string; conversionNote: string | null; status: string;
    aiAssisted: boolean; aiFields: { fields?: Record<string, AiField>; provider?: string } | null; comment: string | null; makerName: string | null;
    submittedAt: string | null; version: number; sourceType: string; approvalReason?: string | null; approvalJustification?: string | null;
  } | null;
  evidence: EvidenceItem[]; periodStatus: string; ownSubmission?: boolean;
  canReturn?: boolean; returnNote?: string | null;  // a SafeOps360 figure is approved or left waiting, never returned
  variance?: { lastMonth: number | null; variancePct: number | null; warning: boolean };
};

export default function ReviewDetailPage() {
  return (
    <RequirePerm perm="ESG.CHECK">
      <ReviewDetail />
    </RequirePerm>
  );
}

function ReviewDetail() {
  const { id } = useParams<{ id: string }>();
  const { me, has, flag } = useEsgMe();
  const i18n = useEsgI18n(me.defaultLocale);
  const { t, locale, monthLabel, dateLabel, statusLabel } = i18n;
  const m = useReviewMessages();
  const st = useEsg<Detail>(`/review/${id}`);
  const [outcome, setOutcome] = useState<"APPROVED" | "RETURNED" | null>(null);
  const act = useReviewActions(id, (o) => { setReturnOpen(false); setOutcome(o); });
  const [returnOpen, setReturnOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [commentErr, setCommentErr] = useState(false);
  const d = st.data;
  const r = d?.record;
  const own = !!d?.ownSubmission;
  const actionable = !!d && d.task.status === "SUBMITTED" && !!r && !outcome;

  async function doReturn() {
    if (!comment.trim()) return setCommentErr(true);
    await act.doReturn(comment.trim());
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={d ? `${metricName(d.task, locale)} — ${monthLabel(d.task.periodMonth)}` : t("reviewQueue")}
        description={d ? `${d.task.siteName} · ${t("side")}` : undefined}
        breadcrumbs={[{ label: t("reviewQueue"), href: "/review" }, { label: d ? metricName(d.task, locale) : "…" }]}
        action={<LangSwitch i18n={i18n} />}
      />
      {st.loading && !d ? <LoadingState rows={6} label={t("loading")} /> : st.error ? <TError error={st.error} onRetry={st.reload} i18n={i18n} /> : d && (
        <>
          {outcome && (
            <Alert variant={outcome === "APPROVED" ? "success" : "warning"} size="lg" data-testid="review-outcome" data-outcome={outcome}>
              {outcome === "APPROVED" ? <CheckCircle2 /> : <Undo2 />}
              <div>
                <AlertTitle>{outcome === "APPROVED" ? t("approvedOk") : t("returnedOk")}</AlertTitle>
                <AlertDescription className="mt-2">
                  <Button asChild size="sm" variant="outline"><Link href="/review" data-testid="outcome-back"><ArrowLeft className="h-3.5 w-3.5" /> {t("backToQueue")}</Link></Button>
                </AlertDescription>
              </div>
            </Alert>
          )}
          {own && (
            <Alert variant="warning" size="lg" data-testid="maker-is-you">
              <UserX />
              <AlertDescription>{t("makerIsYou")}</AlertDescription>
            </Alert>
          )}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center justify-between gap-2 text-base">
                  {t("submittedValue")}
                  <span className="flex items-center gap-2">
                    {d.flagsOn && !outcome && d.task.status === "SUBMITTED" && <FlagChips flags={d.anomalies.filter((a) => a.status === "OPEN")} t={m} />}
                    <StatusBadge status={outcome ?? d.task.status} label={statusLabel(outcome ?? d.task.status)} />
                  </span>
                </CardTitle>
                <CardDescription>{t("submittedBy")}: {r?.makerName ?? "—"} · {dateLabel(r?.submittedAt)}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                {r ? (
                  <>
                    <div>
                      <p className="text-3xl font-semibold tabular-nums text-slate-900" data-testid="review-value">{fmtValue(r.value, r.unit)}</p>
                      {r.conversionNote && <p className="mt-1 text-xs text-slate-500" data-testid="review-conversion">{t("conversion")}: {r.conversionNote}</p>}
                    </div>
                    <div className="rounded-md border bg-slate-50 p-3">
                      <div className="flex justify-between"><span className="text-slate-600">{t("lastMonth")}</span>
                        <span className="tabular-nums">{d.task.lastMonthValue === null ? t("noLastMonth") : `${fmtNum(d.task.lastMonthValue)} ${d.task.unit}`}</span></div>
                      {d.variance?.variancePct !== null && d.variance?.variancePct !== undefined && (
                        <div className="mt-1 flex justify-between"><span className="text-slate-600">{t("variance")}</span>
                          <span className={cn("font-semibold tabular-nums", d.variance.warning ? "text-amber-800" : "")} data-testid="review-variance">
                            {d.variance.variancePct > 0 ? "+" : ""}{d.variance.variancePct}%</span></div>
                      )}
                    </div>
                    {d.variance?.warning && (
                      <Alert variant="warning"><AlertTriangle /><AlertDescription>{t("varianceWarn")}</AlertDescription></Alert>
                    )}
                    {r.comment && <p className="rounded bg-slate-50 p-2 text-slate-700"><MessageSquareWarning className="mr-1 inline h-3.5 w-3.5" />{r.comment}</p>}
                    {r.aiAssisted && r.aiFields?.fields && (
                      <div className="space-y-2" data-testid="review-ai-fields">
                        <p className="flex items-center gap-2 font-medium text-slate-800"><Bot className="h-4 w-4 text-violet-700" /> {builtInRead(r) ? t("billFields") : t("aiFields")}</p>
                        {Object.entries(r.aiFields.fields).map(([k, f]) => {
                          const low = (f.confidence ?? 0) < 0.7;
                          return (
                            <div key={k} className={cn("rounded-md border p-2", low && !f.corrected ? "border-amber-300 bg-amber-50" : "")} data-testid={`review-ai-${k}`}>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-slate-600">{fieldLabel(k, f, t)}</span>
                                <span className="flex items-center gap-1.5">
                                  <Badge className={low ? "border-amber-300 bg-amber-100 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-800"}>{Math.round((f.confidence ?? 0) * 100)}% {t("confidence")}</Badge>
                                  <Badge className={f.corrected ? "border-emerald-200 bg-white text-emerald-800" : "border-slate-200 bg-white text-slate-600"}>{f.corrected ? t("correctedByUser") : builtInRead(r) ? t("asReadFromBill") : t("asReadByAi")}</Badge>
                                </span>
                              </div>
                              <p className="mt-1 break-words tabular-nums">{f.value === null || f.value === undefined ? "—" : String(f.value)}</p>
                              {f.corrected && f.original !== undefined && String(f.original) !== String(f.value) && (
                                <p className="text-xs text-slate-500">{builtInRead(r) ? t("builtInRead", { v: String(f.original ?? "—") }) : t("aiRead", { v: String(f.original ?? "—") })}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                ) : <p className="text-slate-500">—</p>}

                {act.error && !act.askReason && !returnOpen && <TError error={act.error} i18n={i18n} />}
                {r?.approvalJustification && (
                  <p className="rounded-md border border-slate-200 bg-slate-50 p-2 text-slate-700" data-testid="approval-reason">
                    {m("approvedReason", { reason: r.approvalReason ?? "" })} — “{r.approvalJustification}”
                  </p>
                )}
                {actionable && (
                  <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row">
                    <Button variant="success" className="sm:flex-1" onClick={() => act.approve(d.anomalies)} disabled={own || !!act.busy} data-testid="approve-btn">
                      {act.busy === "approve" ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} {t("approve")}
                    </Button>
                    {d.canReturn !== false && <Button variant="outline" className="sm:flex-1" onClick={() => { setComment(""); setCommentErr(false); setReturnOpen(true); }} disabled={own || !!act.busy} data-testid="return-btn">
                      <Undo2 className="h-4 w-4" /> {t("returnIt")}
                    </Button>}
                  </div>
                )}
                {actionable && d.canReturn === false && d.returnNote && <p className="rounded-md border border-sky-200 bg-sky-50 p-2 text-sm text-sky-900" data-testid="feed-no-return">{d.returnNote}</p>}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">{t("viewer")}</CardTitle></CardHeader>
              <CardContent className="space-y-5">
                {d.documents && d.documents.length > 0 && <BillDocuments docs={d.documents} unit={d.record?.unit ?? d.task.unit} defaultLocale={me.defaultLocale} />}
                {d.connector && <ConnectorSourceNote src={d.connector} t={m} canOpen={has("ESG.IMPORT") && flag("ff_connectors")} />}
                <EvidenceViewer items={d.evidence} openLabel={t("openFile")} emptyLabel={t("noEvidence")} noPreviewLabel={t("noPreview")} />
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">{m("side")}</CardTitle></CardHeader>
            <CardContent><ReviewInsights d={d} unit={d.task.unit} t={m} /></CardContent>
          </Card>
          <EntryHistory key={`${d.record?.id}:${d.record?.status}`} kind="task" id={d.task.id} locale={me.defaultLocale} />
          <ApproveDialog open={!!act.askReason} onOpenChange={(v) => { if (!v) act.setAskReason(null); }} blocks={act.askReason ?? openBlocks(d.anomalies)}
            reasons={d.reasonCodes} busy={act.busy === "approve"} error={act.error} errorView={<TError error={act.error} i18n={i18n} />}
            onConfirm={act.approveWithReason} t={m} />
          <Button asChild variant="ghost" size="sm"><Link href="/review"><ArrowLeft className="h-4 w-4" /> {t("backToQueue")}</Link></Button>
        </>
      )}

      <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
        <DialogContent data-testid="return-dialog">
          <DialogHeader>
            <DialogTitle>{t("returnIt")}</DialogTitle>
            <DialogDescription>{t("returnReason")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="return-comment">{t("returnReason")}</Label>
            <Textarea id="return-comment" rows={4} value={comment} onChange={(e) => { setComment(e.target.value); setCommentErr(false); }} data-testid="return-comment" />
            {commentErr && <p className="text-sm text-rose-700" data-testid="return-comment-error">{t("commentRequired")}</p>}
          </div>
          {act.error && <TError error={act.error} i18n={i18n} />}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setReturnOpen(false)}>{t("cancel")}</Button>
            <Button onClick={doReturn} disabled={!!act.busy} data-testid="return-confirm">{act.busy === "return" ? <Spinner /> : <Undo2 className="h-4 w-4" />} {t("returnIt")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Read by the Test reader (PDF text), not by an AI model: such fields are never labelled AI. */
function builtInRead(r: { aiFields: { provider?: string | null } | null }): boolean {
  return (r.aiFields?.provider ?? "mock") === "mock";
}
