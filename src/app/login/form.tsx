"use client";

import { AlertTriangle, Loader2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type DemoAccount = { email: string; name: string; role: string; does: string; company?: string };

const ERRORS: Record<string, string> = {
  expired: "Your session has ended. Sign in again to carry on where you were.",
  missing: "Enter your email and password.",
  wrong: "Email or password is incorrect.",
  wait: "Too many failed attempts. Wait a few minutes, then try again.",
  offline: "The ESG service cannot be reached. Check that the API is running, then try again.",
};

/** Accounts per company, in the order the companies first appear. */
function groups(accounts: DemoAccount[]): [string, DemoAccount[]][] {
  const by = new Map<string, DemoAccount[]>();
  for (const a of accounts) by.set(a.company ?? "", [...(by.get(a.company ?? "") ?? []), a]);
  return [...by.entries()];
}

export function SignInForm({ accounts, everyone = [], next, errorCode }: { accounts: DemoAccount[]; everyone?: DemoAccount[]; next: string | null; errorCode?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(errorCode ? ERRORS[errorCode] ?? null : null);
  const [notice, setNotice] = useState(errorCode === "expired");
  const pw = useRef<HTMLInputElement>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(false);
    try {
      const r = await fetch("/api/session/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, next }) });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(typeof b.detail === "string" ? b.detail : "Sign-in failed. Try again.");
      window.location.assign(b.to ?? "/");
    } catch (x) {
      setError(x instanceof TypeError ? "The portal cannot be reached. Check your connection, then try again." : (x as Error).message);
      setBusy(false);
      pw.current?.select();
    }
  }

  return (
    <>
      <form method="post" action="/api/session/login" onSubmit={submit} className="mt-8 max-w-[400px] space-y-5">
        {next && <input type="hidden" name="next" value={next} />}
        {error && <Alert variant={notice ? "info" : "destructive"} size="lg" data-testid="login-error"><AlertTriangle /><AlertDescription>{error}</AlertDescription></Alert>}
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 text-base" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required ref={pw} value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 text-base" />
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Sign in</Button>
      </form>

      {accounts.length > 0 && (
        <section className="mt-12" data-testid="demo-accounts">
          <h2 className="text-base font-bold">Demonstration roles</h2>
          <p className="mt-0.5 text-sm text-slate-600">Choose a role to fill in its email. The people are fictional, and so are the figures.</p>
          {groups(accounts).map(([company, list]) => (
          <div key={company} className="mt-5" data-testid="demo-company">
          {company && <h3 className="text-sm font-semibold text-slate-700">{company}</h3>}
          <ul className="mt-2 border-t-[1.5px] border-slate-900">
            {list.map((a) => (
              <li key={a.email} className="border-b border-slate-300">
                <button type="button" onClick={() => { setEmail(a.email); setError(null); pw.current?.focus(); }} aria-pressed={email === a.email}
                  className={cn("grid w-full gap-x-4 px-2 py-2.5 text-left hover:bg-white sm:grid-cols-[minmax(0,210px)_1fr]", email === a.email && "bg-white shadow-[inset_3px_0_0_#164c40]")}>
                  <span className="text-sm font-semibold leading-snug">{a.role.replace(/\s*\(.*\)$/, "")}</span>
                  <span className="text-sm leading-snug text-slate-600">{a.does}</span>
                </button>
              </li>
            ))}
          </ul>
          </div>
          ))}
          {everyone.length > 0 && (
            <details className="group mt-6" data-testid="demo-all-accounts">
              <summary className="cursor-pointer text-sm font-semibold text-primary-700 hover:underline">Every demo sign-in ({everyone.length})</summary>
              <p className="mt-1 text-sm text-slate-600">Each plant has a contributor who enters its data and a checker who approves it. All share one password; it is in the README.</p>
              {groups(everyone).map(([company, list]) => (
                <div key={company} className="mt-3">
                  {company && <h3 className="text-sm font-semibold text-slate-700">{company}</h3>}
                  <table className="mt-1 w-full text-left text-sm">
                    <thead><tr className="border-b-[1.5px] border-slate-900 text-xs text-slate-600"><th className="py-1.5 pr-3 font-semibold">Role</th><th className="py-1.5 pr-3 font-semibold">Name</th><th className="py-1.5 font-semibold">Email</th></tr></thead>
                    <tbody>
                      {list.map((a) => (
                        <tr key={a.email} className="border-b border-slate-300">
                          <td className="py-1.5 pr-3 align-top">{a.role.replace(/\s*\(.*\)$/, "")}<span className="block text-xs text-slate-500">{a.does}</span></td>
                          <td className="py-1.5 pr-3 align-top">{a.name}</td>
                          <td className="py-1.5 align-top">
                            <button type="button" className="text-left underline decoration-slate-400 underline-offset-2 hover:text-primary-700"
                              onClick={() => { setEmail(a.email); setError(null); pw.current?.focus(); }}>{a.email}</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </details>
          )}
        </section>
      )}
    </>
  );
}
