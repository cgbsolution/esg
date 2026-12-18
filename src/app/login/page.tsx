import type { Metadata } from "next";
import { BrandMark } from "@/components/shell/brand";
import { apiBase, safePath } from "@/lib/server/api";
import { SignInForm, type DemoAccount } from "./form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in" };

// Listed by the API only when it runs as a local demonstration or a demo deployment, and only for
// demonstration companies. `all` lists every person instead of one per role.
async function demoAccounts(all = false): Promise<DemoAccount[]> {
  try {
    const r = await fetch(`${apiBase()}/api/auth/demo-accounts${all ? "?all=1" : ""}`, { cache: "no-store", signal: AbortSignal.timeout(4_000) });
    const b = r.ok ? await r.json() : [];
    return Array.isArray(b) ? b : [];
  } catch {
    return [];
  }
}

const TRAIL = [
  ["Bill or meter reading", "entered by the site, with the document attached"],
  ["Second pair of eyes", "approved by someone other than the person who entered it"],
  ["Emission factor", "fixed to a published version"],
  ["Calculated figure", "reproducible from the locked records"],
  ["BRSR Core disclosure", "open to the assessor, line by line"],
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const [{ error, next }, accounts, everyone] = await Promise.all([searchParams, demoAccounts(), demoAccounts(true)]);
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(380px,40%)]">
      <main className="flex flex-col px-5 py-7 sm:px-10 lg:px-16">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="text-[17px] font-bold tracking-[-0.01em]">ESG Portal</span>
        </div>
        <div className="my-auto w-full max-w-[640px] py-12">
          <h1 className="text-[34px] font-bold leading-[1.1] tracking-[-0.025em] sm:text-[42px]">Sign in</h1>
          <p className="mt-2 text-[15px] text-slate-600">Sustainability data, calculations and disclosures in one place.</p>
          <SignInForm accounts={accounts} everyone={everyone} next={safePath(next)} errorCode={error} />
        </div>
      </main>
      <aside className="hidden flex-col justify-center bg-primary-900 px-12 text-white lg:flex xl:px-16" aria-label="How a figure is built">
        <p className="max-w-[18ch] text-[28px] font-bold leading-[1.15] tracking-[-0.02em]">Every reported figure, traced back to its bill.</p>
        <ol className="mt-10">
          {TRAIL.map(([a, b], i) => (
            <li key={a} className="relative flex gap-5 pb-8 last:pb-0">
              {i < TRAIL.length - 1 && <span className="absolute bottom-0 left-[6px] top-3 w-0.5 bg-primary-400" aria-hidden />}
              <span className={i === TRAIL.length - 1 ? "relative mt-1 h-3.5 w-3.5 shrink-0 bg-amber-300" : "relative mt-1 h-3.5 w-3.5 shrink-0 rounded-full bg-primary-100"} aria-hidden />
              <span>
                <span className="block font-semibold leading-snug">{a}</span>
                <span className="mt-0.5 block max-w-[34ch] text-sm leading-relaxed text-primary-200">{b}</span>
              </span>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
