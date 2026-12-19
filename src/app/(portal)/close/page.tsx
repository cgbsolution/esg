"use client";

// F3 — close-readiness board: per-site completeness and open data-quality
// issues for one month, "Move to review" and "Lock period". The lock is
// refused server-side (409) while any BLOCKER issue is open.

import Link from "next/link";
import { useState } from "react";
import { ArrowRightCircle, Lock, PlayCircle, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, Spinner, StatusBadge } from "@/components/esg/ui";
import { defineMessages, useMessages } from "@/lib/esg/messages";

const CLOSE_M = defineMessages({
  en: { dqBlockers: "{n} in data quality", flagged: "{n} flagged values (waiting or returned)", flaggedOne: "1 flagged value (waiting or returned)",
        siteFlagged: "{n} flagged", clean: "Clean",
        noBill: "{n} values without their bill", noBillOne: "1 value without its bill", siteNoBill: "{n} bills missing", siteNoBillOne: "1 bill missing",
        waiting: "Waiting for {n}", missingFeed: "{what} not received",
        warnNote: "Warnings do not block the lock. Missing bills, returned values and flagged values do." },
  hi: { dqBlockers: "डेटा गुणवत्ता में {n}", flagged: "{n} चेतावनी वाले मान (प्रतीक्षा में या लौटाए गए)", flaggedOne: "1 चेतावनी वाला मान (प्रतीक्षा में या लौटाया गया)",
        siteFlagged: "{n} चेतावनी", clean: "ठीक",
        noBill: "{n} मान बिना बिल के", noBillOne: "1 मान बिना बिल के", siteNoBill: "{n} बिल नहीं", siteNoBillOne: "1 बिल नहीं", waiting: "{n} बाकी", missingFeed: "{what} नहीं मिला",
        warnNote: "चेतावनियाँ लॉक नहीं रोकतीं। बिना बिल के, लौटाए गए और चेतावनी वाले मान रोकते हैं।" },
});
import { useAction } from "@/components/esg/core";
import { EsgApiError, esgApi, useEsg } from "@/lib/esg/api";
import { usePeriod } from "@/lib/esg/period";
import { count, fmtDateTime } from "@/lib/esg/format";
import { cn } from "@/lib/utils";

type Period = { id: string; month: string; label: string; fy: string; status: string; version: number; lockedAt: string | null; lockedBy: string | null; openBlockers: number };
type SiteRow = { plantId: string; siteCode: string; siteName: string; siteType: string; tasks: number; approved: number; submitted: number; returned: number; open: number; completenessPct: number; blockers: number; anomalyBlocks?: number; evidenceMissing?: number; missingFeeds?: string[]; warnings: number; info: number; state?: string };
type Readiness = { month: string; label: string; fy: string; periodStatus: string; completenessPct: number; openBlockers: number; anomalyBlocks?: number; evidenceMissing?: number; openWarnings: number; canLock: boolean; sites: SiteRow[] };

export default function ClosePage() {
  return (
    <RequirePerm perm="ESG.READ">
      <CloseBoard />
    </RequirePerm>
  );
}

function CloseBoard() {
  const { has, reload: reloadMe } = useEsgMe();
  const cm = useMessages(CLOSE_M);
  const periods = useEsg<Period[]>("/periods");
  const { month } = usePeriod();
  const st = useEsg<Readiness>(month ? `/close-readiness?month=${month.slice(0, 7)}` : "/close-readiness");
  const act = useAction();
  const [lockBlock, setLockBlock] = useState<{ message: string; issueIds?: string[]; recordIds?: string[]; flagged?: number; restatementRequired?: boolean } | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const d = st.data;
  const locked = d && (d.periodStatus === "LOCKED" || d.periodStatus === "RESTATED");

  async function moveToReview() {
    if (!d) return;
    setOkMsg(null);
    const r = await act.run("review", () => esgApi(`/periods/${d.month.slice(0, 7)}/status`, { method: "POST", json: { status: "IN_REVIEW" } }));
    if (r) { setOkMsg(`${d.label} moved to review — data-quality checks re-run.`); st.reload(); periods.reload(); reloadMe(); }
  }
  async function runChecks() {
    if (!d) return;
    setOkMsg(null);
    const r = await act.run("dq", () => esgApi<any>("/dq/run", { method: "POST", json: { months: [d.month.slice(0, 7)] } }));
    if (r) { setOkMsg(`Checks re-run for ${d.label}: ${count(r.evaluated, "finding")}, ${r.created} new, ${r.autoCleared} cleared.`); st.reload(); }
  }
  async function lock() {
    if (!d) return;
    setLockBlock(null);
    setOkMsg(null);
    try {
      act.setError(null);
      const r = await act.run("lock", async () => {
        try {
          return await esgApi<any>(`/periods/${d.month.slice(0, 7)}/lock`, { method: "POST" });
        } catch (e) {
          if (e instanceof EsgApiError && e.status === 409) {
            const det = e.detail as any;
            setLockBlock({ message: e.message, issueIds: det?.issueIds, recordIds: det?.recordIds, flagged: det?.flagged, restatementRequired: !!det?.restatementRequired });
            return null;
          }
          throw e;
        }
      });
      if (r) { setOkMsg(`${d.label} is locked. Calculation run ${String(r.runId).slice(0, 8)} · outputs hash ${String(r.outputsHash).slice(0, 12)}…`); st.reload(); periods.reload(); reloadMe(); }
    } finally {
      /* state handled above */
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Close readiness" description="Approved data items per site and the data-quality issues that stand between this month and its lock."
        breadcrumbs={[{ label: "Close readiness" }]} />
      <DataState state={st} rows={6}>
        {(r) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Completeness · {r.label}</CardDescription>
                  <CardTitle className="text-2xl tabular-nums" data-testid="close-completeness">{r.completenessPct}%</CardTitle></CardHeader>
                <CardContent className="pt-0"><Progress value={r.completenessPct} /></CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Open blockers</CardDescription>
                  <CardTitle className={cn("text-2xl tabular-nums", r.openBlockers ? "text-rose-700" : "text-emerald-700")} data-testid="close-blockers">{r.openBlockers}</CardTitle></CardHeader>
                <CardContent className="space-y-0.5 pt-0 text-xs text-slate-500">
                  <Link className="block text-primary-700 hover:underline" href={`/quality?month=${r.month.slice(0, 7)}&severity=BLOCKER&state=OPEN`}>{cm("dqBlockers", { n: r.openBlockers - (r.anomalyBlocks ?? 0) - (r.evidenceMissing ?? 0) })}</Link>
                  {(r.anomalyBlocks ?? 0) > 0 && <Link className="block text-primary-700 hover:underline" href="/review?chip=blocked" data-testid="close-flagged">{r.anomalyBlocks === 1 ? cm("flaggedOne") : cm("flagged", { n: r.anomalyBlocks ?? 0 })}</Link>}
                  {(r.evidenceMissing ?? 0) > 0 && <span className="block text-rose-700" data-testid="close-no-bill">{r.evidenceMissing === 1 ? cm("noBillOne") : cm("noBill", { n: r.evidenceMissing ?? 0 })}</span>}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Open warnings</CardDescription>
                  <CardTitle className="text-2xl tabular-nums text-amber-700" data-testid="close-warnings">{r.openWarnings}</CardTitle></CardHeader>
                <CardContent className="pt-0 text-xs text-slate-500">{cm("warnNote")}</CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Period status · {r.fy}</CardDescription>
                  <CardTitle className="text-2xl"><span data-testid="close-period-status"><StatusBadge status={r.periodStatus} /></span></CardTitle></CardHeader>
                <CardContent className="pt-0 text-xs text-slate-500">{(periods.data ?? []).find((p) => p.month === r.month)?.lockedAt ? `Locked ${fmtDateTime((periods.data ?? []).find((p) => p.month === r.month)?.lockedAt)} by ${(periods.data ?? []).find((p) => p.month === r.month)?.lockedBy}` : "Not locked"}</CardContent>
              </Card>
            </div>

            {!locked && (
              <Card>
                <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-slate-600">
                    {r.canLock ? "Every item is approved and no blocker is open — this month can be locked." : "Resolve every blocker and get every item approved before locking."}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {has("ESG.CLOSE") && (
                      <Button variant="outline" onClick={runChecks} disabled={!!act.busy} data-testid="run-checks">
                        {act.busy === "dq" ? <Spinner /> : <PlayCircle className="h-4 w-4" />} Run checks
                      </Button>
                    )}
                    {has("ESG.CLOSE") && r.periodStatus === "OPEN" && (
                      <Button variant="outline" onClick={moveToReview} disabled={!!act.busy} data-testid="move-to-review">
                        {act.busy === "review" ? <Spinner /> : <ArrowRightCircle className="h-4 w-4" />} Move to review
                      </Button>
                    )}
                    {has("ESG.LOCK") && (
                      <Button onClick={lock} disabled={!!act.busy} data-testid="lock-period">
                        {act.busy === "lock" ? <Spinner /> : <Lock className="h-4 w-4" />} {act.busy === "lock" ? "Locking and calculating…" : "Lock period"}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
            {lockBlock && (
              <Alert variant="destructive" size="lg" data-testid="lock-refused">
                <ShieldAlert />
                <div>
                  <AlertTitle>Lock refused</AlertTitle>
                  <AlertDescription className="mt-1 space-y-2">
                    <p>{lockBlock.message}</p>
                    {lockBlock.restatementRequired && <Link href="/calculations" className="inline-block font-medium underline" data-testid="go-restate">Go to calculations to run the restatement</Link>}
                    {((lockBlock.issueIds?.length ?? 0) > 0 || (lockBlock.flagged ?? 0) > 0 || (lockBlock.recordIds?.length ?? 0) > 0) && (
                      <div className="flex flex-wrap gap-2">
                        {(lockBlock.issueIds ?? []).map((id, i) => (
                          <Link key={id} href={`/quality/${id}`} className="rounded border border-rose-300 bg-white px-2 py-0.5 text-xs font-medium text-rose-800 hover:bg-rose-100" data-testid="blocking-issue-link">
                            Data-quality issue {i + 1}
                          </Link>
                        ))}
                        {(lockBlock.flagged ?? 0) > 0 && (
                          <Link href="/review?chip=blocked" className="rounded border border-rose-300 bg-white px-2 py-0.5 text-xs font-medium text-rose-800 hover:bg-rose-100" data-testid="blocking-flagged-link">
                            {lockBlock.flagged === 1 ? "The flagged value" : `The ${lockBlock.flagged} flagged values`}
                          </Link>
                        )}
                        {(lockBlock.recordIds ?? []).map((id, i, all) => (
                          <Link key={id} href={`/records/${id}`} className="rounded border border-rose-300 bg-white px-2 py-0.5 text-xs font-medium text-rose-800 hover:bg-rose-100" data-testid="blocking-record-link">
                            {all.length === 1 ? "The value without its bill" : `Value without its bill ${i + 1}`}
                          </Link>
                        ))}
                      </div>
                    )}
                  </AlertDescription>
                </div>
              </Alert>
            )}
            {act.error && (
              <Alert variant="destructive" data-testid="action-error"><ShieldAlert /><div><AlertTitle>That did not work</AlertTitle><AlertDescription>{act.error.message}</AlertDescription></div></Alert>
            )}
            {okMsg && <Alert variant="success" data-testid="close-ok"><AlertDescription>{okMsg}</AlertDescription></Alert>}

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Sites · {r.label}</CardTitle>
                <CardDescription>Completeness counts approved items only. Open a site's issues to drill into each finding.</CardDescription>
              </CardHeader>
              <CardContent>
                {r.sites.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">No sites in your scope.</p> : (
                  <div className="overflow-x-auto">
                    <Table data-testid="close-sites">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Site</TableHead>
                          <TableHead className="min-w-[160px]">Completeness</TableHead>
                          <TableHead className="text-right">Approved</TableHead>
                          <TableHead className="text-right">Submitted</TableHead>
                          <TableHead className="text-right">Returned</TableHead>
                          <TableHead className="text-right">Open</TableHead>
                          <TableHead>Issues</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {r.sites.map((s) => (
                          <TableRow key={s.plantId} data-testid={`close-site-${s.siteCode}`} className={cn(s.blockers > 0 && "bg-rose-50/50")}>
                            <TableCell><div className="font-medium text-slate-900">{s.siteCode}</div><div className="text-xs text-slate-500">{s.siteName}</div></TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2"><Progress value={s.completenessPct} className="w-24" /><span className="text-xs tabular-nums">{s.completenessPct}%</span></div>
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{s.approved}/{s.tasks}</TableCell>
                            <TableCell className="text-right tabular-nums">{s.submitted}</TableCell>
                            <TableCell className="text-right tabular-nums">{s.returned}</TableCell>
                            <TableCell className="text-right tabular-nums">{s.open}</TableCell>
                            <TableCell>
                              {(s.anomalyBlocks ?? 0) > 0 && (
                                <Link href="/review?chip=blocked" className="mb-1 inline-flex" data-testid="close-site-flagged">
                                  <Badge className="border-rose-200 bg-rose-50 text-rose-800">{cm("siteFlagged", { n: s.anomalyBlocks ?? 0 })}</Badge>
                                </Link>
                              )}
                              <Link href={`/quality?month=${r.month.slice(0, 7)}&plantId=${s.plantId}&state=OPEN`} className="flex flex-wrap gap-1">
                                {(s.evidenceMissing ?? 0) > 0 && <Badge className="border-rose-200 bg-rose-50 text-rose-800" data-testid="close-site-no-bill">{s.evidenceMissing === 1 ? cm("siteNoBillOne") : cm("siteNoBill", { n: s.evidenceMissing ?? 0 })}</Badge>}
                                {s.blockers - (s.anomalyBlocks ?? 0) - (s.evidenceMissing ?? 0) > 0 && <Badge className="border-rose-200 bg-rose-50 text-rose-800">{s.blockers - (s.anomalyBlocks ?? 0) - (s.evidenceMissing ?? 0)} blocker{s.blockers - (s.anomalyBlocks ?? 0) - (s.evidenceMissing ?? 0) > 1 ? "s" : ""}</Badge>}
                                {(s.missingFeeds ?? []).map((f) => <Badge key={f} className="border-rose-200 bg-rose-50 text-rose-800">{cm("missingFeed", { what: f })}</Badge>)}
                                {s.warnings > 0 && <Badge className="border-amber-200 bg-amber-50 text-amber-900">{s.warnings} warning{s.warnings > 1 ? "s" : ""}</Badge>}
                                {s.info > 0 && <Badge className="border-sky-200 bg-sky-50 text-sky-800">{s.info} info</Badge>}
                                {(s.state ? s.state === "CLEAN" : !s.blockers && !s.warnings && !s.info) && <span className="text-xs text-emerald-700">{cm("clean")}</span>}
                                {s.state === "WAITING" && !s.warnings && !s.info && <span className="text-xs text-slate-600" data-testid="close-site-waiting">{cm("waiting", { n: s.tasks - s.approved })}</span>}
                              </Link>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </DataState>
    </div>
  );
}
