"use client";

// F1 — "My ESG tasks": the contributor's monthly inbox. One level of
// navigation: every row opens the entry screen /tasks/[id].

import Link from "next/link";
import { useMemo } from "react";
import { ChevronRight, MessageSquareWarning, Paperclip } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { StatusBadge } from "@/components/esg/ui";
import { LangSwitch, TDataState } from "@/components/esg/core";
import { useEsg } from "@/lib/esg/api";
import { usePeriod } from "@/lib/esg/period";
import { metricName, useEsgI18n } from "@/lib/esg/i18n";
import { cn } from "@/lib/utils";

export type TaskItem = {
  id: string; plantId: string; siteCode: string; siteName: string; periodMonth: string; periodLabel: string; metricCode: string;
  metricName: string; metricNameHi: string | null; metricNameKn: string | null; metricNameTa?: string | null; unit: string; category: string;
  evidenceRequired: boolean; sortOrder: number; dueDate: string; overdue?: boolean; status: string; lastComment: string | null;
  checkerName: string | null; draftEvidenceIds: string[]; draftValue: number | null; draftUnit: string | null;
  // a safety task is done on the Safety page (the month's return from the incident register, or the import)
  href?: string | null; safety?: { source: string; label: string; fromMonth: string };
};
type Summary = { month: string; label: string; total: number; done: number; returned: number; overdue?: number; pct: number; dueDate: string };
type TasksResp = { items: TaskItem[]; summary: Summary[] };

function pickDefaultMonth(summary: Summary[]): string {
  const pending = summary.find((s) => s.done < s.total);
  return (pending ?? summary[summary.length - 1])?.month ?? "";
}

export default function MyTasksPage() {
  return (
    <RequirePerm perm="ESG.ENTER">
      <MyTasks />
    </RequirePerm>
  );
}

function MyTasks() {
  const { me } = useEsgMe();
  const i18n = useEsgI18n(me.defaultLocale);
  const { t, locale, monthLabel, dateLabel, statusLabel } = i18n;
  const st = useEsg<TasksResp>("/tasks");
  // The month comes from the period control in the header.
  const { month } = usePeriod();
  const summary = st.data?.summary ?? [];
  const active = month ?? pickDefaultMonth(summary);
  const sum = summary.find((s) => s.month === active);
  const items = useMemo(() => (st.data?.items ?? []).filter((i) => i.periodMonth === active), [st.data, active]);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("myTasks")}
        description={t("myTasksDesc")}
        breadcrumbs={[{ label: t("myTasks") }]}
        action={<LangSwitch i18n={i18n} />}
      />
      <TDataState state={st} i18n={i18n} empty={(d) => d.items.length === 0} emptyTitle={t("noTasks")} emptyDesc={t("noTasksDesc")}>
        {() => (
          <>
            <Card>
              <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-slate-700">{t("month")}</span>
                  <span className="text-[15px] font-semibold text-slate-900" data-testid="task-month">{monthLabel(active)}</span>
                </div>
                {sum && (
                  <div className="flex-1 space-y-1.5" data-testid="task-summary">
                    <div className="flex flex-wrap justify-between gap-2 text-sm">
                      <span className="font-semibold text-slate-800" data-testid="task-progress-text">
                        {t("ofDone", { done: sum.done, total: sum.total })} · {sum.pct}%
                      </span>
                      <span className="text-slate-600">{t("dueOn", { date: dateLabel(sum.dueDate) })}</span>
                    </div>
                    <Progress value={sum.pct} aria-label={`${sum.pct}% ${t("done")}`} data-testid="task-progress" />
                    {(sum.returned > 0 || (sum.overdue ?? 0) > 0) && (
                      <p className="text-xs font-medium text-amber-800" data-testid="task-attention">
                        {[sum.returned > 0 ? t("returnedCount", { n: sum.returned }) : null,
                          (sum.overdue ?? 0) > 0 ? t("overdueCount", { n: sum.overdue ?? 0 }) : null].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {items.length === 0 ? (
              <Card className="border-dashed"><CardContent className="py-10 text-center text-sm text-slate-500">{t("noTasks")}</CardContent></Card>
            ) : (
              <>
                {/* phones: stacked cards */}
                <div className="space-y-2 sm:hidden" data-testid="task-list-mobile">
                  {items.map((it) => (
                    <Link key={it.id} href={it.href ?? `/tasks/${it.id}`} data-testid={`task-card-${it.metricCode}`}
                      className={cn("block rounded-lg border bg-white p-3 shadow-sm", it.status === "RETURNED" && "border-amber-300 bg-amber-50")}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900">{metricName(it, locale)}</p>
                          <p className={cn("text-xs text-slate-500", it.overdue && "font-medium text-red-700")}>
                            {it.unit} · {t("dueOn", { date: dateLabel(it.dueDate) })}{it.overdue ? ` · ${t("overdue")}` : ""}
                          </p>
                        </div>
                        <StatusBadge status={it.status} label={statusLabel(it.status)} />
                      </div>
                      {it.status === "RETURNED" && it.lastComment && (
                        <p className="mt-2 flex gap-1.5 text-xs text-amber-900"><MessageSquareWarning className="h-3.5 w-3.5 shrink-0" /> {it.lastComment}</p>
                      )}
                    </Link>
                  ))}
                </div>
                {/* tablet / desktop: table */}
                <Card className="hidden sm:block">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{sum ? monthLabel(sum.month) : ""}</CardTitle>
                    <CardDescription>{items[0]?.siteName}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Table data-testid="task-table">
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("item")}</TableHead>
                          <TableHead>{t("unit")}</TableHead>
                          <TableHead>{t("due")}</TableHead>
                          <TableHead>{t("status")}</TableHead>
                          <TableHead className="w-10" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {items.map((it) => (
                          <TableRow key={it.id} data-testid={`task-row-${it.metricCode}`} data-status={it.status}
                            className={cn(it.status === "RETURNED" && "bg-amber-50 hover:bg-amber-100")}>
                            <TableCell>
                              <Link href={it.href ?? `/tasks/${it.id}`} className="font-medium text-primary-700 hover:underline" data-testid={`task-link-${it.metricCode}`}>
                                {metricName(it, locale)}
                              </Link>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                                {it.evidenceRequired && (
                                  <Badge className="border-slate-200 bg-white text-slate-600"><Paperclip className="h-3 w-3" /> {t("required")}</Badge>
                                )}
                              </div>
                              {it.status === "RETURNED" && it.lastComment && (
                                <p className="mt-1 flex gap-1.5 text-xs text-amber-900" data-testid="returned-comment">
                                  <MessageSquareWarning className="h-3.5 w-3.5 shrink-0" />
                                  <span><span className="font-semibold">{t("checkerComment")}:</span> {it.lastComment}</span>
                                </p>
                              )}
                            </TableCell>
                            <TableCell className="text-slate-600">{it.unit}</TableCell>
                            <TableCell className="whitespace-nowrap text-slate-600">
                              {dateLabel(it.dueDate)}
                              {it.overdue && (
                                <Badge className="ml-2 border-red-200 bg-red-50 text-red-700" data-testid="overdue">{t("overdue")}</Badge>
                              )}
                            </TableCell>
                            <TableCell><StatusBadge status={it.status} label={statusLabel(it.status)} /></TableCell>
                            <TableCell>
                              <Link href={it.href ?? `/tasks/${it.id}`} aria-label={t("openItem")} className="text-slate-400 hover:text-primary-700">
                                <ChevronRight className="h-4 w-4" />
                              </Link>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </>
            )}
          </>
        )}
      </TDataState>
    </div>
  );
}
