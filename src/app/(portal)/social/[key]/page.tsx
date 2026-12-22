"use client";

// WS6 — one BRSR social or governance table as a form. The person who owns it
// types the figures, saves a draft and submits; a reviewer (never the same
// person) approves or returns the whole form. Worked-out cells (totals, shares,
// LTIFR) are previews of what the report will show; only approved figures reach it.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, ExternalLink, Lock, MessageSquareWarning, Save, Send, Undo2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { LangSwitch, TDataState, TError, useAction } from "@/components/esg/core";
import { Spinner } from "@/components/esg/ui";
import { FormStatus, cellText, sayCode, useSocialMessages, type FormOut, type LayoutCell, type ST } from "@/components/esg/social";
import { EntryHistory } from "@/components/esg/history";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fyToParam, usePeriod } from "@/lib/esg/period";
import { useEsgI18n } from "@/lib/esg/i18n";
import { cn } from "@/lib/utils";

const MIN_JUSTIFICATION = 20;

export default function SocialFormPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <SocialForm />
    </RequirePerm>
  );
}

function SocialForm() {
  const { key } = useParams<{ key: string }>();
  const { fy } = usePeriod();
  const { me } = useEsgMe();
  const i18n = useEsgI18n(me.defaultLocale);
  const t = useSocialMessages(me.defaultLocale);
  const st = useEsg<FormOut>(fy ? `/social/forms/${encodeURIComponent(key)}?fy=${encodeURIComponent(fy)}&lang=${i18n.locale}` : null);
  const title = st.data?.title ?? key;

  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        description={st.data ? `BRSR ${st.data.brsr}${st.data.gri.length ? ` · GRI ${st.data.gri.join(", ")}` : ""} · ${sayCode(t, st.data.owner)} · ${st.data.fy}` : undefined}
        breadcrumbs={[{ label: t("title"), href: "/social" }, { label: title }]}
        action={<LangSwitch i18n={i18n} />}
      />
      <TDataState state={st} i18n={i18n} emptyTitle={t("noForms")}>
        {(d) => (
          <div className="space-y-5">
            <Editor d={d} reload={st.reload} t={t} />
            <EntryHistory key={JSON.stringify(d.counts)} kind="EsgSocialForm" id={`${key}:${d.fy}`} locale={i18n.locale} />
          </div>
        )}
      </TDataState>
      <Button asChild variant="ghost" size="sm"><Link href={fy ? `/social?fy=${fyToParam(fy)}` : "/social"}><ArrowLeft className="h-4 w-4" /> {t("allForms")}</Link></Button>
    </div>
  );
}

/** What is in an input box now, for each entered cell. */
type Typed = Record<string, string>;

const startValue = (d: FormOut, code: string) => {
  const e = d.entries[code];
  const v = e ? (e.draft ?? e.value) : null;
  return v === null || v === undefined ? "" : String(v);
};

function parse(s: string): number | null {
  const x = s.trim().replace(/,/g, "");
  if (!x) return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : NaN;
}

function problem(cell: LayoutCell, s: string, t: ST): string | null {
  const v = parse(s);
  if (v === null) return null;
  if (Number.isNaN(v)) return t("wholeNumber");
  if (v < 0) return t("notNegative");
  if (cell.unit === "count" && !Number.isInteger(v)) return t("wholeNumber");
  if (cell.unit === "%" && v > 100) return t("atMost100");
  return null;
}

function Editor({ d, reload, t }: { d: FormOut; reload: () => void; t: ST }) {
  const { me } = useEsgMe();
  const i18n = useEsgI18n(me.defaultLocale);
  const { toast } = useToast();
  const act = useAction();
  const cells = useMemo(() => d.rows.flatMap((r) => Object.values(r.cells)), [d.rows]);
  const entered = useMemo(() => cells.filter((c) => c.editable), [cells]);
  const initial = useMemo(() => Object.fromEntries(entered.map((c) => [c.code, startValue(d, c.code)])), [entered, d]);
  const [typed, setTyped] = useState<Typed>(initial);
  useEffect(() => setTyped(initial), [initial]);

  const [submitOpen, setSubmitOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [needReason, setNeedReason] = useState(false);
  const [reasonCode, setReasonCode] = useState("");
  const [justification, setJustification] = useState("");

  // a figure can be typed while it is not waiting for review or approved
  const canType = (code: string) => d.canEdit && !["SUBMITTED", "APPROVED"].includes(d.entries[code]?.state ?? "EMPTY");
  const changed = entered.filter((c) => canType(c.code) && typed[c.code] !== initial[c.code]);
  const problems = Object.fromEntries(entered.map((c) => [c.code, problem(c, typed[c.code] ?? "", t)]).filter(([, p]) => p));
  const hasProblems = Object.keys(problems).length > 0;
  const values = () => Object.fromEntries(changed.map((c) => [c.code, parse(typed[c.code])]));

  const waiting = d.counts.SUBMITTED ?? 0;
  const mine = Object.values(d.entries).some((e) => e.state === "SUBMITTED" && e.makerId === me.user.id);
  const fileable = d.canEdit && (changed.length > 0 || (d.counts.DRAFT ?? 0) > 0 || (d.counts.RETURNED ?? 0) > 0);
  const returned = Object.entries(d.entries).filter(([, e]) => e.state === "RETURNED" && (e.lastComment || e.reviewComment));
  const returnedNote = returned[0]?.[1].lastComment ?? returned[0]?.[1].reviewComment ?? null;

  async function saveDraft() {
    const ok = await act.run("draft", () => esgApi(`/social/forms/${d.key}/draft`, { method: "POST", json: { fy: d.fy, values: values() } }));
    if (ok) {
      toast({ title: t("saved"), variant: "success" });
      reload();
    }
  }
  async function submit() {
    const ok = await act.run("submit", () => esgApi(`/social/forms/${d.key}/submit`, { method: "POST", json: { fy: d.fy, values: values(), comment: comment || null } }));
    if (ok) {
      setSubmitOpen(false);
      setComment("");
      toast({ title: t("submittedMsg"), variant: "success" });
      reload();
    }
  }
  async function review(action: "approve" | "return") {
    const body = { fy: d.fy, action, comment: comment || null, ...(action === "approve" && needReason ? { reasonCode, justification } : {}) };
    const ok = await act.run(action, () => esgApi(`/social/forms/${d.key}/review`, { method: "POST", json: body }));
    if (ok) {
      setApproveOpen(false);
      setReturnOpen(false);
      setComment("");
      setNeedReason(false);
      setReasonCode("");
      setJustification("");
      toast({ title: action === "approve" ? t("approvedMsg") : t("returnedMsg"), variant: "success" });
      reload();
    }
  }
  // the server asks for a reason when a figure has a blocking flag
  useEffect(() => {
    const det = act.error?.detail as { code?: string } | undefined;
    if (act.error?.status === 422 && det?.code === "JUSTIFICATION_REQUIRED") setNeedReason(true);
  }, [act.error]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <FormStatus status={d.feed === "hr" ? "FEED_HR" : d.feed ? "FEED" : d.status} t={t} />
        {waiting > 0 && <span className="text-sm text-slate-600" data-testid="form-waiting">{t("waiting", { n: waiting })}</span>}
        <span className="text-sm text-slate-500">{t("approvedOf", { n: d.counts.APPROVED ?? 0, m: d.counts.cells ?? 0 })}</span>
      </div>

      {d.locked && (
        <Alert variant="muted" data-testid="form-locked">
          <Lock />
          <AlertDescription>{t("yearLocked", { fy: d.fy })}</AlertDescription>
        </Alert>
      )}
      {!d.locked && !d.feed && (
        <p className="text-sm text-slate-600">{t("yearOpen", { fy: d.fy, month: i18n.monthLabel(d.month) })}</p>
      )}
      {d.feed && (
        <Alert variant="info" data-testid="form-feed">
          <ExternalLink />
          <div>
            <AlertDescription>{d.feed === "hr" ? t("feedNoteHr", { fy: d.fy }) : t("feedNote")}</AlertDescription>
            <Button asChild variant="outline" size="sm" className="mt-2">
              {d.feed === "hr" ? <Link href={`/hr?fy=${fyToParam(d.fy)}`} data-testid="form-feed-hr">{t("openFeedHr")}</Link> : <Link href="/safety?tab=ledger">{t("openFeed")}</Link>}
            </Button>
          </div>
        </Alert>
      )}
      {returnedNote && (
        <Alert variant="warning" data-testid="form-returned">
          <MessageSquareWarning />
          <AlertDescription>{t("reviewerSaid", { comment: returnedNote })}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="pt-4">
          <div className="overflow-x-auto">
            <Table data-testid="form-grid">
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[14rem]" />
                  {d.cols.map((c) => <TableHead key={c.key} className="min-w-[8rem] text-right">{c.label}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.rows.map((r) => (
                  <TableRow key={r.key}>
                    <TableCell className="text-sm">{r.label}</TableCell>
                    {d.cols.map((c) => {
                      const cell = r.cells[c.key];
                      if (!cell) return <TableCell key={c.key} />;
                      return (
                        <TableCell key={c.key} className="text-right align-top" data-code={cell.code} data-state={d.entries[cell.code]?.state}>
                          <FormCell d={d} cell={cell} t={t} typed={typed[cell.code] ?? ""} editable={cell.editable && canType(cell.code)}
                            problem={problems[cell.code] ?? null} onChange={(v) => setTyped((x) => ({ ...x, [cell.code]: v }))} />
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {d.note && <p className="mt-3 text-xs text-slate-500">{d.note}</p>}
        </CardContent>
      </Card>

      {d.checks.length > 0 && (
        <Alert variant="warning" data-testid="form-checks">
          <MessageSquareWarning />
          <div>
            <AlertTitle>{t("checks")}</AlertTitle>
            <ul className="mt-1 list-disc pl-4">{d.checks.map((c) => <li key={c.code}>{c.message}</li>)}</ul>
          </div>
        </Alert>
      )}

      {!submitOpen && !approveOpen && !returnOpen && act.error && <TError error={act.error} i18n={i18n} />}

      <div className="flex flex-wrap items-center gap-2">
        {d.canEdit && (
          <>
            <Button variant="outline" onClick={saveDraft} disabled={!changed.length || hasProblems || !!act.busy} data-testid="form-save">
              {act.busy === "draft" ? <Spinner /> : <Save className="h-4 w-4" />} {t("saveDraft")}
            </Button>
            <Button onClick={() => { act.setError(null); setSubmitOpen(true); }} disabled={!fileable || hasProblems || !!act.busy} data-testid="form-submit">
              <Send className="h-4 w-4" /> {t("submit")}
            </Button>
            {changed.length > 0 && <span className="text-xs text-slate-500">{t("unsaved", { n: changed.length })}</span>}
          </>
        )}
        {d.canReview && waiting > 0 && (
          mine ? <p className="text-sm text-slate-600" data-testid="form-own">{t("ownFigures")}</p> : (
            <>
              <Button onClick={() => { act.setError(null); setApproveOpen(true); }} disabled={!!act.busy} data-testid="form-approve">
                <CheckCircle2 className="h-4 w-4" /> {t("approve")}
              </Button>
              <Button variant="outline" onClick={() => { act.setError(null); setReturnOpen(true); }} disabled={!!act.busy} data-testid="form-return">
                <Undo2 className="h-4 w-4" /> {t("return")}
              </Button>
            </>
          )
        )}
      </div>

      <Dialog open={submitOpen} onOpenChange={setSubmitOpen}>
        <DialogContent data-testid="submit-dialog">
          <DialogHeader>
            <DialogTitle>{t("submitTitle")}</DialogTitle>
            <DialogDescription>{t("submitDesc")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="submit-comment">{t("comment")}</Label>
            <Textarea id="submit-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} data-testid="submit-comment" />
          </div>
          {act.error && <TError error={act.error} i18n={i18n} />}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setSubmitOpen(false)}>{t("cancel")}</Button>
            <Button onClick={submit} disabled={!!act.busy} data-testid="submit-confirm">{act.busy === "submit" ? <Spinner /> : <Send className="h-4 w-4" />} {t("submit")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={approveOpen} onOpenChange={(v) => { setApproveOpen(v); if (!v) setNeedReason(false); }}>
        <DialogContent data-testid="approve-dialog">
          <DialogHeader>
            <DialogTitle>{t("approveTitle")}</DialogTitle>
            <DialogDescription>{t("approveDesc")}</DialogDescription>
          </DialogHeader>
          {needReason && (
            <div className="space-y-3" data-testid="approve-reason">
              <Alert variant="warning"><MessageSquareWarning /><AlertDescription>{t("flagged")}</AlertDescription></Alert>
              <div className="space-y-1.5">
                <Label htmlFor="approve-reason-code">{t("reason")}</Label>
                <Select id="approve-reason-code" value={reasonCode} onValueChange={setReasonCode} placeholder={t("reason")} data-testid="approve-reason-code">
                  {d.reasonCodes.map((r) => <SelectItem key={r.code} value={r.code}>{sayCode(t, r.code)}</SelectItem>)}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="approve-justification">{t("explanation")}</Label>
                <Textarea id="approve-justification" rows={3} value={justification} onChange={(e) => setJustification(e.target.value)} data-testid="approve-justification" />
                <p className="text-xs text-slate-500">{justification.trim().length} / {MIN_JUSTIFICATION}</p>
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="approve-comment">{t("comment")}</Label>
            <Textarea id="approve-comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} data-testid="approve-comment" />
          </div>
          {/* over a blocking flag only the Sustainability Lead approves: the server says so in act.error */}
          {act.error && !(needReason && act.error.status === 422) && <TError error={act.error} i18n={i18n} />}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setApproveOpen(false)}>{t("cancel")}</Button>
            <Button onClick={() => review("approve")} data-testid="approve-confirm"
              disabled={!!act.busy || (needReason && (!reasonCode || justification.trim().length < MIN_JUSTIFICATION))}>
              {act.busy === "approve" ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} {t("approve")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
        <DialogContent data-testid="return-dialog">
          <DialogHeader>
            <DialogTitle>{t("returnTitle")}</DialogTitle>
            <DialogDescription>{t("returnDesc")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="return-comment">{t("whatToChange")}</Label>
            <Textarea id="return-comment" rows={4} value={comment} onChange={(e) => setComment(e.target.value)} data-testid="return-comment" />
          </div>
          {act.error && <TError error={act.error} i18n={i18n} />}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setReturnOpen(false)}>{t("cancel")}</Button>
            <Button onClick={() => review("return")} disabled={!!act.busy || !comment.trim()} data-testid="return-confirm">
              {act.busy === "return" ? <Spinner /> : <Undo2 className="h-4 w-4" />} {t("return")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const STATE_RING: Record<string, string> = {
  RETURNED: "border-amber-400 bg-amber-50", SUBMITTED: "border-river-300 bg-river-50", APPROVED: "border-emerald-300 bg-emerald-50",
};

function FormCell({ d, cell, t, typed, editable, problem, onChange }: {
  d: FormOut; cell: LayoutCell; t: ST; typed: string; editable: boolean; problem: string | null; onChange: (v: string) => void;
}) {
  const e = d.entries[cell.code];
  if (cell.op !== "IN") {
    // worked out from the figures on the form
    const p = d.cells[cell.code];
    return (
      <span className="text-sm tabular-nums text-slate-500" title={p?.formula ?? t("workedOut")} data-testid="form-derived">
        {cellText(p?.value, cell.unit, t)}
      </span>
    );
  }
  if (!editable) {
    const v = e ? (e.state === "DRAFT" || e.state === "RETURNED" ? e.draft ?? e.value : e.value ?? e.draft) : d.cells[cell.code]?.value ?? null;
    return (
      <span className={cn("inline-block rounded border px-2 py-0.5 text-sm tabular-nums", STATE_RING[e?.state ?? ""] ?? "border-transparent")}
        title={[e?.maker && t("enteredBy", { name: e.maker }), e?.checker && t("checkedBy", { name: e.checker })].filter(Boolean).join(" · ") || undefined}>
        {cellText(v, cell.unit, t)}
      </span>
    );
  }
  if (cell.unit === "flag") {
    return (
      <Select aria-label={cell.code} value={typed === "" ? "" : typed === "1" ? "1" : "0"} onValueChange={onChange} placeholder="—"
        className={cn("ml-auto w-28", STATE_RING[e?.state ?? ""])} data-testid={`cell-${cell.code}`}>
        <SelectItem value="1">{t("yes")}</SelectItem>
        <SelectItem value="0">{t("no")}</SelectItem>
      </Select>
    );
  }
  return (
    <div className="ml-auto w-32">
      <Input inputMode="decimal" aria-label={cell.code} aria-invalid={!!problem} value={typed} onChange={(ev) => onChange(ev.target.value)}
        className={cn("text-right tabular-nums", STATE_RING[e?.state ?? ""], problem && "border-rose-500")} data-testid={`cell-${cell.code}`} />
      {problem && <p className="mt-0.5 text-left text-xs text-rose-700">{problem}</p>}
    </div>
  );
}
