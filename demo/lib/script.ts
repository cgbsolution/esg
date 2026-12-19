// The walkthrough as data (demo/script.yaml) and how its narration is spoken (demo/lexicon.json).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { DEMO_DIR } from "./config.ts";

/** How an action finds its element. One of testid, css, text or role; the rest narrow it down. */
export type Target = {
  testid?: string; css?: string; text?: string; role?: string; name?: string;
  exact?: boolean; nth?: number; last?: boolean; within?: Target; has_text?: string;
  /** Point at the element this many levels above the one found (its card, for a figure). */
  up?: number;
};
export type Action = Record<string, any>;
/** short: false leaves the beat out of the short cut (its scene still plays). */
export type Beat = { say: string; caption?: string; do?: Action[]; gap?: number; short?: boolean };
/** short: false leaves the whole scene out of the short cut. */
export type Scene = {
  slug: string; title: string; persona?: string; who?: [string, string]; url?: string; ready?: Target;
  beats: Beat[]; hold?: number; adapted?: string[]; short?: boolean;
};
export type Cut = "full" | "short";

/** The scenes of a cut, each with the indexes of the beats it keeps. */
export function cutOf(s: Script, cut: Cut): { scene: Scene; beats: number[] }[] {
  return s.scenes
    .filter((sc) => cut === "full" || sc.short !== false)
    .map((sc) => ({ scene: sc, beats: sc.beats.map((b, i) => (cut === "full" || b.short !== false ? i : -1)).filter((i) => i >= 0) }))
    .filter((x) => x.beats.length > 0);
}
export type Card = { title?: string; subtitle?: string; say?: string; seconds?: number };
export type Script = { product: string; intro: Card; closing: Card & { steps?: [string, string][]; short_say?: string }; outro: Card; scenes: Scene[] };

export function loadScript(): Script {
  const s = parse(readFileSync(join(DEMO_DIR, "script.yaml"), "utf8")) as Script;
  const seen = new Set<string>();
  for (const sc of s.scenes) {
    if (!/^[a-z0-9-]+$/.test(sc.slug) || seen.has(sc.slug)) throw new Error(`Bad or repeated scene slug: ${sc.slug}`);
    seen.add(sc.slug);
    if (/\b(step|scene)\s*\d|^\d/i.test(sc.title)) throw new Error(`Scene titles never carry numbers: "${sc.title}"`);
    for (const b of sc.beats) {
      if (!b.say?.trim()) throw new Error(`A beat of ${sc.slug} has nothing to say`);
      if (b.caption && /^\s*(step\s*)?\d+[.)]\s/i.test(b.caption)) throw new Error(`Captions never carry step numbers: "${b.caption}"`);
    }
  }
  return s;
}

// ── numbers, Indian style ─────────────────────────────────────────────────────
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
  "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function below100(n: number): string {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
}
function below1000(n: number, and: boolean): string {
  const h = Math.floor(n / 100), r = n % 100;
  if (!h) return (and && r ? "and " : "") + below100(r);
  return `${ONES[h]} hundred` + (r ? ` and ${below100(r)}` : "");
}

/** 334082 -> "three lakh thirty-four thousand and eighty-two". Crore, lakh, thousand, as spoken in India. */
export function indianWords(n: number): string {
  if (!Number.isFinite(n) || n < 0 || n >= 1e11) return String(n);
  if (n === 0) return "zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7), lakh = Math.floor((n % 1e7) / 1e5), thousand = Math.floor((n % 1e5) / 1e3), rest = n % 1e3;
  if (crore) parts.push(`${crore >= 100 ? indianWords(crore) : below100(crore)} crore`);
  if (lakh) parts.push(`${below100(lakh)} lakh`);
  if (thousand) parts.push(`${below100(thousand)} thousand`);
  if (rest) parts.push(below1000(rest, parts.length > 0));
  return parts.join(" ");
}

function decimalWords(s: string): string {
  const [i, f] = s.split(".");
  const whole = indianWords(Number(i.replace(/,/g, "")));
  return f ? `${whole} point ${[...f].map((d) => ONES[Number(d)]).join(" ")}` : whole;
}

type Lexicon = { say: [string, string][] };
let lex: Lexicon | null = null;

/** What the voice is given: the lexicon applied, then numbers written out the Indian way. */
export function spoken(text: string): string {
  lex ??= JSON.parse(readFileSync(join(DEMO_DIR, "lexicon.json"), "utf8")) as Lexicon;
  let t = text;
  for (const [from, to] of lex.say) t = t.replace(new RegExp(from, "g"), to);
  // 3,82,400 or 1,92,000.5 (Indian grouping), and plain numbers of four digits or more.
  t = t.replace(/\b\d{1,2}(?:,\d{2})*,\d{3}(?:\.\d+)?\b/g, (m) => decimalWords(m));
  t = t.replace(/\b\d{4,}(?:\.\d+)?\b/g, (m) => (/^(19|20)\d{2}$/.test(m) ? m : decimalWords(m)));
  return t.replace(/\s+/g, " ").trim();
}
