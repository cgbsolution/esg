"use client";

import { useState } from "react";
import { AlertTriangle, BellOff, CheckCircle2, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SpLangSwitch, SpTopBar, useSpText } from "@/components/esg/supplier-ui";
import { sp, SpError } from "@/lib/esg/supplier";

export function StopReminders({ c, e, s }: { c: string; e: string; s: string }) {
  const { t, locale, choose } = useSpText();
  const [state, setState] = useState<"ask" | "busy" | "done" | "bad" | "error">(c && e && s ? "ask" : "bad");

  const stop = async () => {
    setState("busy");
    try {
      await sp("/reminders", { method: "POST", json: { c, e, s, off: true }, quiet401: true });
      setState("done");
    } catch (err) {
      setState((err as SpError).status === 404 ? "bad" : "error");
    }
  };

  return (
    <main className="mx-auto max-w-md px-4 py-6 sm:py-10" data-testid="sp-reminders-page">
      <SpTopBar title={t("remindersTitle")} right={<SpLangSwitch locale={locale} onChange={(l) => void choose(l, false)} label={t("language")} />} />
      <div className="mt-6">
        {(state === "ask" || state === "busy" || state === "error") && (
          <Card>
            <CardContent className="space-y-4 pt-6">
              <p className="flex items-start gap-3 text-sm text-slate-700">
                <BellOff className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" aria-hidden /> {t("remindersAsk")}
              </p>
              <Button size="lg" className="w-full" disabled={state === "busy"} onClick={() => void stop()} data-testid="sp-stop-reminders">
                {state === "busy" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {t("stopReminders")}
              </Button>
              {state === "error" && <p className="text-sm text-rose-700">{t("failed")}</p>}
            </CardContent>
          </Card>
        )}
        {state === "done" && (
          <Alert variant="success" size="lg" data-testid="sp-reminders-stopped">
            <CheckCircle2 />
            <AlertDescription>{t("remindersStopped")}</AlertDescription>
          </Alert>
        )}
        {state === "bad" && (
          <Alert variant="warning" size="lg">
            <AlertTriangle />
            <AlertDescription>{t("badLink")}</AlertDescription>
          </Alert>
        )}
      </div>
    </main>
  );
}
