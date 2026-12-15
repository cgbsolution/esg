"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, BellOff, BellRing, ChevronRight, MessageSquareWarning } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { SignOutButton, SpLangSwitch, SpStateBadge, SpTopBar, useSpText } from "@/components/esg/supplier-ui";
import { sp, useSp, type SpMe } from "@/lib/esg/supplier";

export function SupplierHome() {
  const { data, error, loading, reload, setData } = useSp<SpMe>("/me");
  const { t, locale, choose, dateLabel } = useSpText(data?.contact.locale);
  const [busy, setBusy] = useState(false);

  const toggleReminders = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const r = await sp<{ remindersOff: boolean }>("/me", { method: "PATCH", json: { remindersOff: !data.contact.remindersOff } });
      setData({ ...data, contact: { ...data.contact, remindersOff: r.remindersOff } });
    } catch {
      /* the toggle shows the stored value */
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-xl px-4 py-6 sm:py-10" data-testid="sp-home">
      <SpTopBar
        title={t("homeTitle")}
        sub={data ? [data.partnerName, data.contact.name].filter(Boolean).join(" · ") : null}
        right={<>
          <SpLangSwitch locale={locale} onChange={(l) => void choose(l)} label={t("language")} />
          <SignOutButton label={t("signOut")} />
        </>}
      />

      {loading && !data && (
        <div className="mt-6 space-y-3" aria-busy="true">{[0, 1].map((i) => <Skeleton key={i} className="h-28 w-full" />)}</div>
      )}

      {error && !data && (
        <Alert variant="destructive" className="mt-6">
          <AlertTriangle />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            {t("loadError")} <Button size="sm" variant="outline" onClick={() => void reload()}>{t("retry")}</Button>
          </AlertDescription>
        </Alert>
      )}

      {data && (
        <>
          <p className="mt-4 text-sm text-slate-600">{t("homeIntro", { company: data.company })}</p>
          <div className="mt-5 space-y-3" data-testid="sp-requests">
            {data.requests.length === 0 && (
              <Card><CardContent className="py-10 text-center text-sm text-slate-600">{t("noRequests")}</CardContent></Card>
            )}
            {data.requests.map((r) => {
              const pct = r.asked ? Math.round((r.answered / r.asked) * 100) : 0;
              const done = r.state === "SUBMITTED" || r.state === "ACCEPTED";
              return (
                <Link key={r.id} href={`/esg-supplier/q/${r.id}`} className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
                  data-testid="sp-request" data-id={r.id}>
                  <Card className="transition-colors hover:border-slate-500">
                    <CardContent className="space-y-3 pt-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">{t("forFy", { fy: r.fy })}</p>
                          {r.campaign && <p className="truncate text-sm text-slate-600">{r.campaign}</p>}
                        </div>
                        <SpStateBadge state={r.state} label={t(`st_${r.state}`)} />
                      </div>
                      {r.state === "RETURNED" && r.returnedFields > 0 && (
                        <p className="flex items-center gap-2 text-sm font-medium text-amber-900">
                          <MessageSquareWarning className="h-4 w-4" aria-hidden /> {t("returnedN", { n: r.returnedFields })}
                        </p>
                      )}
                      {!done && (
                        <div className="space-y-1">
                          <Progress value={pct} aria-label={t("progress", { done: r.answered, total: r.asked })} />
                          <p className="text-xs text-slate-600">{t("progress", { done: r.answered, total: r.asked })}</p>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-600">{r.dueDate ? t("dueOn", { date: dateLabel(r.dueDate) }) : ""}</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-primary-700">
                          {done ? t("view") : t("open")} <ChevronRight className="h-4 w-4" aria-hidden />
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-4 py-3 text-sm"
            data-testid="sp-reminders">
            <span className="flex items-center gap-2 text-slate-700">
              {data.contact.remindersOff ? <BellOff className="h-4 w-4" aria-hidden /> : <BellRing className="h-4 w-4" aria-hidden />}
              {data.contact.remindersOff ? t("remindersAreOff") : t("remindersAreOn")}
            </span>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void toggleReminders()}>
              {data.contact.remindersOff ? t("turnOn") : t("turnOff")}
            </Button>
          </div>
        </>
      )}
    </main>
  );
}
