"use client";

// F2 — checker inbox. One level of navigation: rows open /review/[id].

import Link from "next/link";
import { useState } from "react";
import { Bot, ChevronRight, Paperclip, UserCheck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { StatusBadge } from "@/components/esg/ui";
import { LangSwitch, TDataState } from "@/components/esg/core";
import { useEsg } from "@/lib/esg/api";
import { fmtNum } from "@/lib/esg/format";
import { metricName, useEsgI18n } from "@/lib/esg/i18n";
import type { TaskItem } from "../tasks/page";

export type ReviewItem = TaskItem & {
  value: number; valueUnit: string; normalisedValue: number; makerName: string | null; submittedAt: string | null;
  ownSubmission: boolean; aiAssisted: boolean; evidenceCount: number;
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
  const { t, locale, monthLabel, dateLabel, statusLabel } = i18n;
  const [state, setState] = useState("SUBMITTED");
  const st = useEsg<{ items: ReviewItem[]; count: number }>(`/review?state=${state}`);

  return (
    <div className="space-y-5">
      <PageHeader title={t("reviewQueue")} description={t("reviewQueueDesc")}
        breadcrumbs={[{ label: t("reviewQueue") }]} action={<LangSwitch i18n={i18n} />} />
      <Tabs value={state} onValueChange={setState}>
        <TabsList>
          <TabsTrigger value="SUBMITTED" data-testid="review-tab-submitted">{t("waiting")}</TabsTrigger>
          <TabsTrigger value="RETURNED" data-testid="review-tab-returned">{t("tabReturned")}</TabsTrigger>
          <TabsTrigger value="APPROVED" data-testid="review-tab-approved">{t("tabApproved")}</TabsTrigger>
        </TabsList>
      </Tabs>
      <TDataState state={st} i18n={i18n} empty={(d) => d.items.length === 0} emptyTitle={t("nothingToReview")} emptyDesc={t("nothingToReviewDesc")}>
        {(d) => (
          <>
            <div className="space-y-2 md:hidden">
              {d.items.map((it) => (
                <Link key={it.id} href={`/review/${it.id}`} className="block rounded-lg border bg-white p-3 shadow-sm" data-testid="review-card">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{metricName(it, locale)}</p>
                      <p className="text-xs text-slate-500">{it.siteCode} · {monthLabel(it.periodMonth)}</p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums">{fmtNum(it.value)} {it.valueUnit}</span>
                  </div>
                </Link>
              ))}
            </div>
            <Card className="hidden md:block">
              <CardContent className="pt-6">
                <Table data-testid="review-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("item")}</TableHead>
                      <TableHead>{t("site")}</TableHead>
                      <TableHead>{t("month")}</TableHead>
                      <TableHead className="text-right">{t("value")}</TableHead>
                      <TableHead>{t("submittedBy")}</TableHead>
                      <TableHead>{t("status")}</TableHead>
                      <TableHead className="w-8" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.items.map((it) => (
                      <TableRow key={it.id} data-testid={`review-row-${it.metricCode}-${it.periodMonth.slice(0, 7)}`} data-task-id={it.id}>
                        <TableCell>
                          <Link href={`/review/${it.id}`} className="font-medium text-primary-700 hover:underline" data-testid="review-link">{metricName(it, locale)}</Link>
                          <div className="mt-0.5 flex flex-wrap gap-1.5">
                            {it.evidenceCount > 0 && <Badge className="border-slate-200 bg-white text-slate-600"><Paperclip className="h-3 w-3" /> {it.evidenceCount}</Badge>}
                            {it.aiAssisted && <Badge className="border-violet-200 bg-violet-50 text-violet-800"><Bot className="h-3 w-3" /> {t("aiAssisted")}</Badge>}
                            {it.ownSubmission && <Badge className="border-amber-200 bg-amber-50 text-amber-900"><UserCheck className="h-3 w-3" /> {t("ownSubmission")}</Badge>}
                          </div>
                        </TableCell>
                        <TableCell className="text-slate-600">{it.siteCode}</TableCell>
                        <TableCell className="whitespace-nowrap text-slate-600">{monthLabel(it.periodMonth)}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtNum(it.value)} {it.valueUnit}</TableCell>
                        <TableCell className="text-slate-600">{it.makerName ?? "—"}<div className="text-xs text-slate-400">{dateLabel(it.submittedAt)}</div></TableCell>
                        <TableCell><StatusBadge status={it.status} label={statusLabel(it.status)} /></TableCell>
                        <TableCell><Link href={`/review/${it.id}`} aria-label={t("openItem")} className="text-slate-400 hover:text-primary-700"><ChevronRight className="h-4 w-4" /></Link></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </>
        )}
      </TDataState>
    </div>
  );
}
