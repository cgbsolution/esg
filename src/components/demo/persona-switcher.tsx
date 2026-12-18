"use client";

// Demo mode only (NEXT_PUBLIC_DEMO_MODE=true at build time; the shell leaves it out of every other
// build). A small pill at the bottom left shows who you are and switches to another of the demo
// company's people in one click, landing on that person's home page. The server refuses unless
// demo mode is on there too and the company is a demonstration company. Hidden with ?clean=1,
// which the walkthrough recorder uses.

import { Check, ChevronDown, ChevronUp, Loader2, Users } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type Persona = { persona: string; name: string; roleName: string; designation: string | null; landing: string };
type Listing = { company: string; current: string | null; personas: Persona[] };

export default function PersonaSwitcher() {
  // ?clean=1 hides the switcher for the rest of the tab's session, so in-app links keep it hidden.
  const asked = useSearchParams().get("clean") === "1";
  const [clean, setClean] = useState(asked);
  useEffect(() => {
    if (asked) sessionStorage.setItem("esg-demo-clean", "1");
    setClean(asked || sessionStorage.getItem("esg-demo-clean") === "1");
  }, [asked]);
  const [list, setList] = useState<Listing | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (clean) return;
    let live = true;
    fetch("/api/demo/personas", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => live && b && setList(b))
      .catch(() => undefined);
    return () => { live = false; };
  }, [clean]);

  if (clean || !list || list.personas.length === 0) return null;
  const me = list.personas.find((p) => p.persona === list.current);

  async function become(p: Persona) {
    setBusy(p.persona);
    setError(null);
    try {
      const r = await fetch("/api/demo/switch-role", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ persona: p.persona }) });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error();
      window.location.assign(b.to ?? "/");
    } catch {
      setError("Could not switch. Reload and try again.");
      setBusy(null);
    }
  }

  return (
    <div className="fixed bottom-4 left-4 z-40 w-[300px] max-w-[calc(100vw-2rem)] print:hidden" data-testid="persona-switcher">
      {open && (
        <div className="mb-2 max-h-[60vh] overflow-y-auto rounded-lg border border-slate-300 bg-white p-1.5 shadow-pop" role="menu" aria-label="Switch person">
          <p className="px-2.5 pb-1.5 pt-1 text-xs text-slate-600">Demo mode · {list.company} (fictional)</p>
          {list.personas.map((p) => {
            const current = p.persona === list.current;
            return (
              <button key={p.persona} type="button" role="menuitem" disabled={current || busy !== null} onClick={() => become(p)}
                data-testid={`persona-${p.persona}`}
                className={cn("flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-slate-100 disabled:cursor-default",
                  current && "bg-primary-50")}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{p.name}</span>
                  <span className="block truncate text-xs text-slate-600">{p.designation ?? p.roleName}</span>
                </span>
                {busy === p.persona ? <Loader2 className="h-4 w-4 animate-spin text-slate-500" /> : current ? <Check className="h-4 w-4 text-primary-700" /> : null}
              </button>
            );
          })}
          {error && <p className="px-2.5 py-1.5 text-xs text-red-700" role="alert">{error}</p>}
        </div>
      )}
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="persona-pill"
        className="flex items-center gap-2 rounded-full border border-slate-300 bg-white py-1.5 pl-2 pr-3 text-left shadow-pop hover:bg-slate-50">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-primary-700 text-white"><Users className="h-3.5 w-3.5" /></span>
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold leading-tight">{me?.name ?? "Demo mode"}</span>
          <span className="block truncate text-[11px] leading-tight text-slate-600">{me?.roleName ?? "Choose a person"}</span>
        </span>
        {open ? <ChevronDown className="h-4 w-4 text-slate-500" /> : <ChevronUp className="h-4 w-4 text-slate-500" />}
      </button>
    </div>
  );
}
