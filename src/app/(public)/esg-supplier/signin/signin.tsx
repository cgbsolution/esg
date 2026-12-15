"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Mail, MailCheck, Smartphone } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SpLangSwitch, SpTopBar, useSpText } from "@/components/esg/supplier-ui";
import { isSpLocale, sp, SpError } from "@/lib/esg/supplier";

type Consumed = { expiresAt: string; otpRequired: boolean; mobileHint: string | null; next: string | null; locale: string };

// A link works once. React runs effects twice in development, and a person may
// double-click: the same token is exchanged only once per page load.
const inflight = new Map<string, Promise<{ status: number; body: any }>>();
function exchange(token: string) {
  if (!inflight.has(token)) {
    inflight.set(token, fetch("/api/supplier-session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }), cache: "no-store",
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }), () => ({ status: 0, body: null })));
  }
  return inflight.get(token)!;
}

const landing = (next: string | null) => (next ? `/esg-supplier/q/${encodeURIComponent(next)}` : "/esg-supplier/home");

export function SupplierSignIn({ token, why }: { token: string | null; why: string | null }) {
  const { t, locale, choose } = useSpText();
  const [phase, setPhase] = useState<"checking" | "form" | "otp">(token ? "checking" : "form");
  const [notice, setNotice] = useState<"linkUsed" | "expired" | "signedOut" | null>(
    why === "expired" ? "expired" : why === "signedout" ? "signedOut" : null);
  const [consumed, setConsumed] = useState<Consumed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    if (!token) {
      // Already signed in on this device: straight to the requests.
      if (why !== "signedout") {
        sp("/me", { quiet401: true }).then(() => window.location.replace("/esg-supplier/home"), () => null);
      }
      return;
    }
    let live = true;
    exchange(token).then(({ status, body }) => {
      if (!live) return;
      // The token must not stay in the address bar or the history.
      window.history.replaceState(null, "", "/esg-supplier/signin");
      if (status === 200 && body) {
        if (isSpLocale(body.locale)) void choose(body.locale, false);
        if (body.otpRequired) {
          setConsumed(body);
          setPhase("otp");
        } else {
          window.location.replace(landing(body.next));
        }
        return;
      }
      setPhase("form");
      if (status === 410 || status === 404 || status === 422) setNotice("linkUsed");
      else setError(status === 429 ? t("tooMany") : status === 0 ? t("offline") : t("failed"));
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const requestLink = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await sp("/auth/request", { method: "POST", json: { email: email.trim() }, quiet401: true });
      setSent(true);
    } catch (e) {
      const s = (e as SpError).status;
      setError(s === 429 ? t("tooMany") : s === 0 ? t("offline") : t("failed"));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    setError(null);
    try {
      await sp("/auth/otp", { method: "POST", json: { code: code.trim() }, quiet401: true });
      window.location.replace(landing(consumed?.next ?? null));
    } catch (e) {
      const s = (e as SpError).status;
      if (s === 401) {
        setPhase("form");
        setNotice("expired");
      } else {
        setError(s === 429 ? t("tooMany") : s === 410 ? t("otpExpired") : s === 0 ? t("offline") : t("otpWrong"));
      }
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(null);
    try {
      await sp("/auth/otp/resend", { method: "POST", quiet401: true });
      setResent(true);
    } catch (e) {
      setError((e as SpError).status === 429 ? t("tooMany") : t("failed"));
    }
  };

  return (
    <main className="mx-auto max-w-md px-4 py-6 sm:py-10" data-testid="sp-signin">
      <SpTopBar title={t("portal")} right={<SpLangSwitch locale={locale} onChange={(l) => void choose(l, false)} label={t("language")} />} />

      {phase === "checking" && (
        <div className="flex items-center gap-3 py-12 text-slate-700" aria-busy="true" data-testid="sp-signing-in">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {t("signingIn")}
        </div>
      )}

      {phase === "otp" && (
        <Card className="mt-6">
          <CardContent className="space-y-4 pt-6">
            <div className="flex items-start gap-3">
              <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-primary-700" aria-hidden />
              <div>
                <h2 className="font-semibold text-slate-900">{t("otpTitle")}</h2>
                <p className="mt-1 text-sm text-slate-600">{t("otpHelp", { mobile: consumed?.mobileHint ?? "" })}</p>
              </div>
            </div>
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void verify(); }}>
              <Label htmlFor="sp-otp">{t("otpLabel")}</Label>
              <Input id="sp-otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="h-12 text-center text-lg tracking-[0.4em]" data-testid="sp-otp" />
              <Button type="submit" size="lg" className="w-full" disabled={busy || code.length !== 6} data-testid="sp-otp-submit">
                {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {t("continue")}
              </Button>
            </form>
            <Button variant="link" className="px-0" onClick={() => void resend()}>{t("resend")}</Button>
            {resent && <p className="text-sm text-emerald-800">{t("codeSent")}</p>}
          </CardContent>
        </Card>
      )}

      {phase === "form" && (
        <div className="mt-6 space-y-4">
          {notice && (
            <Alert variant={notice === "signedOut" ? "muted" : "warning"} data-testid="sp-notice">
              <AlertTriangle />
              <AlertDescription>
                {notice === "linkUsed" ? <>{t("linkUsed")} {t("linkUsedHelp")}</> : t(notice)}
              </AlertDescription>
            </Alert>
          )}
          {sent ? (
            <Alert variant="success" size="lg" data-testid="sp-link-sent">
              <MailCheck />
              <AlertDescription>{t("linkSent")}</AlertDescription>
            </Alert>
          ) : (
            <Card>
              <CardContent className="space-y-4 pt-6">
                <div className="flex items-start gap-3">
                  <Mail className="mt-0.5 h-5 w-5 shrink-0 text-primary-700" aria-hidden />
                  <div>
                    <h2 className="font-semibold text-slate-900">{t("signInTitle")}</h2>
                    <p className="mt-1 text-sm text-slate-600">{t("signInHelp")}</p>
                  </div>
                </div>
                <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void requestLink(); }}>
                  <Label htmlFor="sp-email">{t("emailLabel")}</Label>
                  <Input id="sp-email" type="email" inputMode="email" autoComplete="email" required value={email}
                    onChange={(e) => setEmail(e.target.value)} className="h-12" data-testid="sp-email" />
                  <Button type="submit" size="lg" className="w-full" disabled={busy || !email.trim()} data-testid="sp-send-link">
                    {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {t("sendLink")}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {error && (
        <Alert variant="destructive" className="mt-4" data-testid="sp-error">
          <AlertTriangle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </main>
  );
}
