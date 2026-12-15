"use client";

// Strings for screens added in the gap-closure build. Each screen defines its own
// messages next to its code:
//
//   const M = defineMessages({ en: { title: "Review queue", n: "{n} waiting" }, hi: { title: "समीक्षा कतार" } });
//   const t = useMessages(M);  t("n", { n: 3 })
//
// English is required for every key; other languages fall back to English key by
// key. Contributor and supplier screens must give hi, kn and ta for every key
// (pass `complete: true` and the type checker enforces it).

import { useCallback } from "react";
import { fill, useEsgI18n, type EsgLocale } from "./i18n";

type Dict<K extends string> = Record<K, string>;
export type Messages<K extends string> = { en: Dict<K> } & Partial<Record<Exclude<EsgLocale, "en">, Partial<Dict<K>>>>;
export type CompleteMessages<K extends string> = Record<EsgLocale, Dict<K>>;

export function defineMessages<K extends string>(m: Messages<K>): Messages<K> {
  return m;
}

/** For screens people outside head office use: every language, every key. */
export function defineCompleteMessages<K extends string>(m: CompleteMessages<K>): Messages<K> {
  return m;
}

export function translate<K extends string>(m: Messages<K>, locale: EsgLocale, key: K, vars?: Record<string, string | number>): string {
  const s = (locale === "en" ? undefined : m[locale]?.[key]) ?? m.en[key];
  return vars ? fill(s, vars) : s;
}

/** `t(key, vars)` in the person's chosen language. */
export function useMessages<K extends string>(m: Messages<K>, defaultLocale?: string) {
  const { locale } = useEsgI18n(defaultLocale);
  return useCallback((key: K, vars?: Record<string, string | number>) => translate(m, locale, key, vars), [m, locale]);
}
