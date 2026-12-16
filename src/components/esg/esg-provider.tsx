"use client";

// Loads the caller's ESG context (/api/esg/me) once for every screen:
// company, permissions, site scope, AI on/off, locale default.

import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEsg } from "@/lib/esg/api";
import { setDisplayRules } from "@/lib/esg/format";
import { ErrorState, LoadingState } from "./ui";

export type EsgSite = { id: string; code: string; name: string; siteType: string; town: string; state: string; headcount: number | null };
export type DisplayRules = { tile: number; intensity: number; ltifr: number; percent: number; count: number; currency: number };
export type EsgMe = {
  companyName: string;
  shortName: string;
  logoUrl: string | null;
  cin: string | null;
  fyStartMonth: number;
  display: DisplayRules;
  flags: Record<string, boolean>;
  periods: { month: string; fy: string; status: string }[];
  currentMonth: string | null;
  currentFy: string | null;
  user: { id: string; name: string; email: string; role: string; plantId: string | null };
  permissions: string[];
  allSites: boolean;
  sites: EsgSite[];
  aiEnabled: boolean;
  aiProvider: string;
  defaultLocale: string;
  isAssessor: boolean;
  /** Pages with nothing to show yet; the menu leaves them out. */
  hiddenPages?: string[];
};

type Ctx = { me: EsgMe; has: (p: string) => boolean; flag: (code: string) => boolean; reload: () => void };
const EsgCtx = createContext<Ctx | null>(null);

export function EsgProvider({ children }: { children: ReactNode }) {
  const st = useEsg<EsgMe>("/me");
  if (st.loading && !st.data) return <div className="mx-auto max-w-[1440px] px-4 py-10 lg:px-8"><LoadingState rows={6} label="Loading the portal" /></div>;
  if (st.error) return <div className="mx-auto max-w-2xl px-4 py-16"><ErrorState error={st.error} onRetry={st.reload} title="The portal could not be loaded" /></div>;
  if (!st.data) return null;
  const me = st.data;
  setDisplayRules(me.display);
  return (
    <EsgCtx.Provider value={{ me, has: (p) => me.permissions.includes(p), flag: (c) => !!me.flags?.[c], reload: st.reload }}>
      <TooltipProvider delayDuration={150}>{children}</TooltipProvider>
    </EsgCtx.Provider>
  );
}

export function useEsgMe(): Ctx {
  const c = useContext(EsgCtx);
  if (!c) throw new Error("useEsgMe must be used inside <EsgProvider>");
  return c;
}

/** Renders children only when the user holds the permission; otherwise an access notice. */
export function RequirePerm({ perm, children }: { perm: string | string[]; children: ReactNode }) {
  const { has, me } = useEsgMe();
  const ok = Array.isArray(perm) ? perm.some(has) : has(perm);
  if (!ok) {
    return (
      <div className="measure py-10" data-testid="no-access" data-perm={Array.isArray(perm) ? perm.join(" ") : perm}>
        <h1 className="text-2xl font-semibold text-slate-900">Your role doesn&apos;t include this page</h1>
        <p className="mt-2 text-[15px] text-slate-600">You are signed in as {me.user.name}. An ESG admin can change what your role may open.</p>
        <p className="mt-5"><Link href="/" className="font-medium text-river-700 underline underline-offset-4">Go to your first page</Link></p>
      </div>
    );
  }
  return <>{children}</>;
}
