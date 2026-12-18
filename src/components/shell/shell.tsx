"use client";

// The frame around every signed-in page: stages of the reporting year across
// the top, the reporting period on the right, and the pages of the current stage below.

import { ChevronDown, LogOut, Menu, SlidersHorizontal, X } from "lucide-react";
import * as DialogP from "@radix-ui/react-dialog";
import * as MenuP from "@radix-ui/react-dropdown-menu";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { useEsgMe } from "@/components/esg/esg-provider";
import { roleLabel } from "@/lib/esg/format";
import { useEsgI18n } from "@/lib/esg/i18n";
import { withoutPeriod } from "@/lib/esg/period";
import { cn } from "@/lib/utils";
import { BrandMark } from "./brand";
import { locate, stagesFor } from "./nav";
import { localiseStages } from "./nav-labels";
import { PeriodControl } from "./period-control";

// Demo mode's persona switcher exists only in a build made with NEXT_PUBLIC_DEMO_MODE=true. In every
// other build this is the constant null, so the switcher's code is not shipped at all.
const PersonaSwitcher = process.env.NEXT_PUBLIC_DEMO_MODE === "true" ? dynamic(() => import("@/components/demo/persona-switcher"), { ssr: false }) : null;

async function signOut() {
  await fetch("/api/session/logout", { method: "POST" }).catch(() => undefined);
  window.location.assign("/login");
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  // Pages read their filters from the address when they open, so a link to the
  // same page with other filters has to open it afresh. The period is not one of
  // them: pages follow it live, so changing it keeps the page and its state.
  const filters = withoutPeriod(useSearchParams().toString());
  const { me, has, flag, reload } = useEsgMe();
  const [open, setOpen] = useState(false);
  const { locale } = useEsgI18n(me.defaultLocale);
  // The navigation follows the language chosen on any screen, like the page content.
  const stages = localiseStages(stagesFor(has, me.aiEnabled, flag, me.hiddenPages), locale);
  const { stage, page } = locate(stages, path);
  const home = stages[0]?.home ?? "/";

  // Locking or reopening a month happens on another page, so the period list is
  // read again on arrival. This must run on arrival only: run on every render, it
  // would close the menu as it opens.
  const seen = useRef(path);
  useEffect(() => {
    if (seen.current === path) return;
    seen.current = path;
    setOpen(false);
    reload();
  }, [path, reload]);

  const subPages = stage && stage.pages.length > 1 ? stage.pages : [];

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[80] focus:rounded-md focus:bg-primary-900 focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
      <header data-shell-chrome className="sticky top-0 z-40 border-b border-slate-300 bg-white">
        <div className="mx-auto flex h-[60px] max-w-[1440px] items-stretch gap-4 px-4 lg:px-8">
          <button type="button" onClick={() => setOpen(true)} className="-ml-2 self-center rounded-md p-2 hover:bg-slate-100 xl:hidden" aria-label="Open menu" data-testid="menu-open">
            <Menu className="h-5 w-5" />
          </button>
          <Link href={home} className="flex min-w-0 items-center gap-2.5 xl:mr-6" data-testid="brand">
            {me.logoUrl ? <img src={me.logoUrl} alt="" className="h-8 w-8 shrink-0 rounded object-contain" /> : <BrandMark className="shrink-0" />}
            <span className="min-w-0 leading-tight">
              <span className="block text-[15px] font-bold tracking-[-0.01em]">ESG Portal</span>
              <span className="block truncate text-xs text-slate-500">{me.companyName}</span>
            </span>
          </Link>
          <nav aria-label="Main" className="hidden items-stretch gap-1 xl:flex" data-testid="stage-nav">
            {stages.map((s) => {
              const active = s.key === stage?.key;
              return (
                <Link key={s.key} href={s.home} aria-current={active ? "true" : undefined}
                  className={cn("flex items-center border-b-[3px] border-t-[3px] border-transparent px-3 text-[15px]", active ? "border-b-primary-700 font-semibold text-slate-900" : "font-medium text-slate-600 hover:text-slate-900")}>
                  {s.label}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <PeriodControl className="hidden md:flex" />
            <MenuP.Root>
              <MenuP.Trigger className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-slate-100" data-testid="user-menu">
                <span className="hidden leading-tight sm:block">
                  <span className="block text-sm font-semibold">{me.user.name}</span>
                  <span className="block text-xs text-slate-500">{roleLabel(me.user.role)}</span>
                </span>
                <span className="grid h-8 w-8 place-items-center rounded-md bg-slate-200 text-xs font-bold text-slate-700 sm:hidden" aria-hidden>
                  {me.user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("")}
                </span>
                <span className="sr-only sm:hidden">Account</span>
                <ChevronDown className="h-4 w-4 text-slate-500" />
              </MenuP.Trigger>
              <MenuP.Portal>
                <MenuP.Content align="end" sideOffset={6} className="z-[70] min-w-[232px] rounded-md border border-slate-300 bg-white p-1 shadow-pop animate-fade-in">
                  <p className="break-all px-3 py-2 text-[13px] text-slate-500">{me.user.email}</p>
                  {has("ESG.ADMIN") && (
                    <MenuP.Item asChild className="flex cursor-pointer items-center gap-2 rounded-sm px-3 py-2 text-sm outline-none data-[highlighted]:bg-primary-50">
                      <Link href="/settings"><SlidersHorizontal className="h-4 w-4" /> Settings</Link>
                    </MenuP.Item>
                  )}
                  <MenuP.Item onSelect={() => void signOut()} className="flex cursor-pointer items-center gap-2 rounded-sm px-3 py-2 text-sm outline-none data-[highlighted]:bg-primary-50" data-testid="sign-out">
                    <LogOut className="h-4 w-4" /> Sign out
                  </MenuP.Item>
                </MenuP.Content>
              </MenuP.Portal>
            </MenuP.Root>
          </div>
        </div>
      </header>

      <div data-shell-chrome className="border-b border-slate-300 bg-slate-100 px-4 py-2 empty:hidden md:hidden"><PeriodControl idPrefix="period-m" className="w-full" /></div>
      {subPages.length > 0 && (
        <div data-shell-chrome className="border-b border-slate-300 bg-slate-100">
          <div className="mx-auto flex min-h-[46px] max-w-[1440px] items-center gap-6 px-4 lg:px-8">
            <nav aria-label={stage?.label} className="-mx-2 flex min-w-0 flex-1 gap-1 overflow-x-auto py-1.5" data-testid="page-nav">
              {subPages.map((p) => {
                const active = p.href === page?.href;
                return (
                  <Link key={p.href} href={p.href} aria-current={active ? "page" : undefined}
                    className={cn("whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm", active ? "bg-primary-700 font-semibold text-white" : "font-medium text-slate-700 hover:bg-slate-200")}>
                    {p.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      <main id="content" className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-16 pt-7 lg:px-8"><Fragment key={filters}>{children}</Fragment></main>
      {PersonaSwitcher && <PersonaSwitcher />}

      <DialogP.Root open={open} onOpenChange={setOpen}>
        <DialogP.Portal>
          <DialogP.Overlay className="fixed inset-0 z-50 bg-primary-950/45 animate-fade-in" />
          <DialogP.Content className="fixed inset-y-0 left-0 z-50 w-[min(320px,88vw)] overflow-y-auto bg-white p-5 shadow-pop" data-testid="menu">
            <div className="mb-5 flex items-center justify-between">
              <DialogP.Title className="text-[15px] font-bold">ESG Portal</DialogP.Title>
              <DialogP.Close className="rounded-md p-1.5 hover:bg-slate-100" aria-label="Close menu"><X className="h-5 w-5" /></DialogP.Close>
            </div>
            <DialogP.Description className="sr-only">All pages you can open</DialogP.Description>
            <nav aria-label="All pages" className="space-y-5">
              {stages.map((s) => (
                <div key={s.key}>
                  {s.pages.length > 1 && <p className="mb-1 text-[13px] font-semibold text-slate-500">{s.label}</p>}
                  <ul>
                    {s.pages.map((p) => (
                      <li key={p.href}>
                        <Link href={p.href} onClick={() => setOpen(false)} aria-current={p.href === page?.href ? "page" : undefined}
                          className={cn("block border-l-[3px] py-2 pl-3 text-[15px]", p.href === page?.href ? "border-primary-700 font-semibold" : "border-slate-200 text-slate-700 hover:border-slate-500")}>
                          {p.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </DialogP.Content>
        </DialogP.Portal>
      </DialogP.Root>
    </div>
  );
}
