// Put the walkthrough together: title cards, the recorded scenes, the narration, captions and chapters.
//
//   node demo/assemble.ts                 both cuts
//   node demo/assemble.ts --cut short     one of them (full | short)
//
// Reads demo/out/video/timings.json (demo/record.ts) and demo/out/audio/manifest.json (demo/tts.ts).
// Each recorded scene (1920 x 960 of page) is stacked over a 120-pixel caption band, where its captions are set
// as they were timed while recording: a caption never covers the UI. The full cut plays every scene and beat; the
// short cut leaves out the scenes and beats marked `short: false` in script.yaml (a beat left out is cut from its
// scene's recording, with its narration).
// Writes demo/out/esg-portal-demo.mp4 (+ captions.srt, chapters.txt, state/assembly.json) and
// demo/out/esg-portal-demo-short.mp4 (+ captions-short.srt, chapters-short.txt, state/assembly-short.json).
// Cards use the product's own type (Hanken Grotesk, from the app's dependencies) and its pine brand colour.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { FRAME, OUT, PAGE_H, WEB_DIR, cfg, log } from "./lib/config.ts";
import { cutOf, loadScript, type Cut, type Script } from "./lib/script.ts";
import type { SceneTiming } from "./record.ts";
import { seconds as mediaSeconds, type AudioManifest } from "./tts.ts";

const W = FRAME.w, H = FRAME.h, FPS = 30;
const PINE = { 50: "#eef5f2", 200: "#b4d2c7", 300: "#85b5a4", 700: "#164c40", 800: "#103b32", 900: "#0b2c25" };
const BRAND_HEX = "0x164c40";
const SCENE_FADE = 0.2;
const PERSONA_CARD = 0.6;
const CLOSING_LEAD = 0.6, CLOSING_TAIL = 2.0;

const WORK = join(OUT, "work");

/** Where each cut is written. */
export const CUT_FILES: Record<Cut, { video: string; srt: string; chapters: string; state: string }> = {
  full: { video: join(OUT, "esg-portal-demo.mp4"), srt: join(OUT, "captions.srt"), chapters: join(OUT, "chapters.txt"), state: join(OUT, "state", "assembly.json") },
  short: { video: join(OUT, "esg-portal-demo-short.mp4"), srt: join(OUT, "captions-short.srt"), chapters: join(OUT, "chapters-short.txt"), state: join(OUT, "state", "assembly-short.json") },
};

export type Segment = { kind: "intro" | "persona" | "scene" | "closing" | "outro"; file: string; seconds: number; start: number; slug?: string; title?: string; beats?: number[] };
export type Assembly = { cut: Cut; seconds: number; segments: Segment[]; voice: { file: string; start: number; seconds: number; scene: string; n: number; text: string }[]; music: boolean };

function ff(args: string[], what: string): string {
  const r = spawnSync(cfg.ffmpeg, ["-hide_banner", "-y", ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`ffmpeg (${what}) failed:\n${(r.stderr || "").split("\n").slice(-25).join("\n")}`);
  return r.stderr || "";
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ── cards ─────────────────────────────────────────────────────────────────────
// Inlined: a page set from a string cannot load file:// fonts.
const FONT = `data:font/woff2;base64,${readFileSync(join(WEB_DIR, "node_modules", "@fontsource-variable", "hanken-grotesk", "files", "hanken-grotesk-latin-wght-normal.woff2")).toString("base64")}`;

function mark(size: number): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="4" fill="${PINE[700]}" stroke="rgba(255,255,255,.28)" stroke-width=".6"/>
    <path d="M8 8.5h9.5a4 4 0 0 1 0 8h-3a4 4 0 0 0 0 8H24" fill="none" stroke="#b4d2c7" stroke-width="2.2"/>
    <circle cx="8" cy="8.5" r="2.6" fill="#fff"/><circle cx="16" cy="16.5" r="2.6" fill="#fff"/>
    <rect x="21.6" y="22" width="5" height="5" fill="#dfbb55"/></svg>`;
}

function page(body: string, bg: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @font-face { font-family: "Hanken Grotesk Variable"; src: url("${FONT}") format("woff2"); font-weight: 100 900; }
    html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: ${bg}; }
    body { font-family: "Hanken Grotesk Variable", sans-serif; -webkit-font-smoothing: antialiased; color: #fff; position: relative; }
  </style></head><body>${body}</body></html>`;
}

function introCard(s: Script): string {
  const client = cfg.clientName ? `<div style="font-size:36px;font-weight:500;margin-top:64px;color:#fff;opacity:.92">${esc(cfg.clientName)}</div>` : "";
  return page(`
    <div style="position:absolute;left:220px;right:220px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center">
      <div style="display:flex;align-items:center;gap:34px">${mark(112)}
        <div style="font-size:120px;font-weight:650;letter-spacing:-.02em;line-height:1">${esc(s.intro.title ?? s.product)}</div></div>
      <div style="font-size:48px;font-weight:450;color:${PINE[200]};margin-top:36px">${esc(s.intro.subtitle ?? "")}</div>
      ${client}
    </div>
    <div style="position:absolute;left:220px;right:220px;bottom:70px;font-size:24px;color:${PINE[300]};line-height:1.45">
      ${esc(cfg.companyName)} is a fictional company. Every person, site and figure shown is sample data.
    </div>`, PINE[700]);
}

function personaCard(who: [string, string]): string {
  return page(`
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
      <div style="font-size:76px;font-weight:620;letter-spacing:-.015em">${esc(who[0])}</div>
      <div style="font-size:42px;font-weight:450;color:${PINE[200]};margin-top:18px">${esc(who[1])}</div>
    </div>`, PINE[700]);
}

function closingCard(s: Script): string {
  const steps = (s.closing.steps ?? []).map(([t, d]) => `
    <div style="flex:1;display:flex;flex-direction:column;align-items:center;text-align:center;padding:0 14px">
      <div style="width:30px;height:30px;border-radius:50%;background:${PINE[700]};box-shadow:0 0 0 8px ${PINE[50]};position:relative;z-index:1"></div>
      <div style="font-size:34px;font-weight:620;color:${PINE[900]};margin-top:42px;line-height:1.2">${esc(t)}</div>
      <div style="font-size:24px;color:#475569;margin-top:14px;line-height:1.35">${esc(d)}</div>
    </div>`).join("");
  return page(`
    <div style="position:absolute;left:150px;right:150px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center">
      <div style="font-size:72px;font-weight:650;color:${PINE[900]};letter-spacing:-.02em;text-align:center">${esc(s.closing.title ?? "")}</div>
      <div style="position:relative;display:flex;margin-top:110px">
        <div style="position:absolute;left:10%;right:10%;top:14px;height:3px;background:${PINE[200]}"></div>${steps}
      </div>
    </div>`, "#f4f6f5");
}

function outroCard(s: Script): string {
  const contact = cfg.contactLine ? `<div style="font-size:38px;color:${PINE[200]};margin-top:44px">${esc(cfg.contactLine)}</div>` : "";
  return page(`
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 200px">
      <div style="font-size:80px;font-weight:620;letter-spacing:-.02em;line-height:1.15;text-wrap:balance;max-width:1300px">${esc(s.outro.title ?? "")}</div>
      ${contact}
      <div style="display:flex;align-items:center;gap:18px;margin-top:90px">${mark(56)}
        <div style="font-size:40px;font-weight:620">${esc(s.product)}</div></div>
    </div>`, PINE[700]);
}

/** The band under the page: the beat's caption, or the empty band. */
function bandCard(text: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @font-face { font-family: "Hanken Grotesk Variable"; src: url("${FONT}") format("woff2"); font-weight: 100 900; }
    html, body { margin: 0; width: ${W}px; height: ${FRAME.band}px; overflow: hidden; background: ${PINE[900]}; }
    body { font-family: "Hanken Grotesk Variable", sans-serif; -webkit-font-smoothing: antialiased; color: #fff; display: flex;
      align-items: center; justify-content: center; box-sizing: border-box; border-top: 3px solid ${PINE[700]}; padding: 0 120px; }
    div { font-size: 34px; font-weight: 600; line-height: 1.25; letter-spacing: -.005em; text-align: center; text-wrap: balance;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  </style></head><body><div>${esc(text)}</div></body></html>`;
}

/** One PNG per distinct caption (and the empty band), in the product's type. */
async function renderBands(texts: Set<string>): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ viewport: { width: W, height: FRAME.band }, deviceScaleFactor: 1 });
    let i = 0;
    for (const text of ["", ...[...texts].filter(Boolean)]) {
      if (out.has(text)) continue;
      await p.setContent(bandCard(text), { waitUntil: "load" });
      await p.evaluate(() => document.fonts.ready);
      const fits = await p.evaluate(() => { const d = document.querySelector("div")!; return d.scrollHeight <= d.clientHeight + 1; });
      if (!fits) throw new Error(`Caption too long for the band (two lines at most): "${text}"`);
      const file = join(WORK, `band-${String(i++).padStart(3, "0")}.png`);
      await p.screenshot({ path: file });
      out.set(text, file);
    }
  } finally {
    await browser.close();
  }
  return out;
}

async function renderCards(s: Script, personas: Map<string, [string, string]>): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const shot = async (name: string, html: string) => {
      await p.setContent(html, { waitUntil: "load" });
      await p.evaluate(() => document.fonts.ready);
      const ok = await p.evaluate(() => document.fonts.check('600 40px "Hanken Grotesk Variable"'));
      if (!ok) throw new Error("The product font (Hanken Grotesk) did not load for the cards; run npm ci in web/.");
      const file = join(WORK, `card-${name}.png`);
      await p.screenshot({ path: file });
      out.set(name, file);
    };
    await shot("intro", introCard(s));
    await shot("closing", closingCard(s));
    await shot("outro", outroCard(s));
    for (const [k, who] of personas) await shot(`persona-${k}`, personaCard(who));
  } finally {
    await browser.close();
  }
  return out;
}

// ── video segments ────────────────────────────────────────────────────────────
const enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", "-r", String(FPS), "-an"];

function stillClip(png: string, secs: number, file: string, fades: string[]): void {
  ff(["-loop", "1", "-framerate", String(FPS), "-i", png, "-t", secs.toFixed(3), "-vf", ["format=yuv420p", ...fades].join(","), ...enc, file], `card ${png}`);
}

/** The recorded page over its caption band, for the whole scene. Made once and shared by both cuts. */
function composite(t: SceneTiming, bands: Map<string, string>, file: string): void {
  const events = [...(t.captions ?? [])].sort((a, b) => a.t - b.t);
  const steps: { png: string; d: number }[] = [];
  let at = 0, text = "";
  for (const e of events) {
    const until = Math.min(Math.max(e.t, at), t.seconds);
    if (until > at) steps.push({ png: bands.get(text)!, d: until - at });
    at = until;
    text = e.text;
  }
  if (t.seconds > at) steps.push({ png: bands.get(text)!, d: t.seconds - at });
  const list = join(WORK, `band-${t.slug}.txt`);
  const q = (f: string) => `file '${f.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`;
  writeFileSync(list, [...steps.flatMap((x) => [q(x.png), `duration ${x.d.toFixed(3)}`]), q(steps[steps.length - 1].png)].join("\n"), "utf8");
  ff(["-i", t.file, "-f", "concat", "-safe", "0", "-i", list, "-filter_complex",
    `[0:v]scale=${W}:${PAGE_H},setsar=1,format=yuv420p[p];[1:v]fps=${FPS},scale=${W}:${FRAME.band},setsar=1,format=yuv420p[b];[p][b]vstack=inputs=2[v]`,
    "-map", "[v]", "-t", t.seconds.toFixed(3), ...enc, file], `band ${t.slug}`);
}

/** The parts of a scene a cut keeps: one range per run of kept beats, in seconds of the recording. */
function ranges(t: SceneTiming, nBeats: number, keep: number[]): { a: number; b: number; beats: number[] }[] {
  const out: { a: number; b: number; beats: number[] }[] = [];
  for (const i of keep) {
    const a = i === 0 ? 0 : t.marks[i], b = i === nBeats - 1 ? t.seconds : t.marks[i + 1];
    const last = out[out.length - 1];
    if (last && Math.abs(last.b - a) < 1e-6) { last.b = b; last.beats.push(i); }
    else out.push({ a, b, beats: [i] });
  }
  return out;
}

function sceneClip(src: string, parts: { a: number; b: number }[], file: string): number {
  const secs = parts.reduce((x, p) => x + p.b - p.a, 0);
  const fades = `fade=t=in:st=0:d=${SCENE_FADE}:color=${BRAND_HEX},fade=t=out:st=${(secs - SCENE_FADE).toFixed(3)}:d=${SCENE_FADE}:color=${BRAND_HEX}`;
  const legs = parts.map((p, i) => `[0:v]trim=start=${p.a.toFixed(3)}:end=${p.b.toFixed(3)},setpts=PTS-STARTPTS[s${i}]`);
  const join_ = parts.length > 1 ? `${parts.map((_, i) => `[s${i}]`).join("")}concat=n=${parts.length}:v=1:a=0,${fades}[v]` : `[s0]${fades}[v]`;
  ff(["-i", src, "-filter_complex", [...legs, join_].join(";"), "-map", "[v]", ...enc, file], `scene ${src}`);
  return secs;
}

// ── captions ──────────────────────────────────────────────────────────────────
function chunks(text: string, max = 84): string[] {
  const parts = text.replace(/\s+/g, " ").trim().split(/(?<=[.?!:,;])\s+/);
  const out: string[] = [];
  let cur = "";
  for (const p of parts) {
    if (cur && (cur + " " + p).length > max) { out.push(cur); cur = p; }
    else cur = cur ? `${cur} ${p}` : p;
  }
  if (cur) out.push(cur);
  return out.flatMap((c) => {
    if (c.length <= max * 1.3) return [c];
    const w = c.split(" "), half = Math.ceil(w.length / 2);
    return [w.slice(0, half).join(" "), w.slice(half).join(" ")];
  });
}

const ts = (s: number) => {
  const ms = Math.round(s * 1000), h = Math.floor(ms / 3.6e6), m = Math.floor((ms % 3.6e6) / 6e4), sec = Math.floor((ms % 6e4) / 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`;
};
const chapterTs = (s: number) => {
  const t = Math.floor(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};

function srt(voice: Assembly["voice"]): string {
  const out: string[] = [];
  let i = 1;
  for (const v of voice) {
    const cs = chunks(v.text);
    const total = cs.reduce((a, c) => a + c.length, 0);
    let t = v.start;
    for (const c of cs) {
      const d = (v.seconds * c.length) / total;
      out.push(String(i++), `${ts(t)} --> ${ts(t + d - 0.04)}`, c, "");
      t += d;
    }
  }
  return out.join("\n");
}

// ── audio ─────────────────────────────────────────────────────────────────────
function loudnorm(input: string, output: string, target: number, extra: string[] = []): void {
  const pass1 = ff(["-i", input, ...extra, "-af", `loudnorm=I=${target}:TP=-1.5:LRA=11:print_format=json`, "-f", "null", "-"], "loudness measure");
  const j = JSON.parse(pass1.slice(pass1.lastIndexOf("{"), pass1.lastIndexOf("}") + 1));
  const af = `loudnorm=I=${target}:TP=-1.5:LRA=11:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`;
  ff(["-i", input, ...extra, "-af", af, "-ar", "48000", "-ac", "2", output], "loudness normalise");
}

function voiceTrack(voice: Assembly["voice"], total: number, file: string, dir: string): void {
  const inputs = voice.flatMap((v) => ["-i", v.file]);
  const legs = voice.map((v, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=mono,adelay=${Math.round(v.start * 1000)}:all=1[v${i}]`);
  const mix = `${voice.map((_, i) => `[v${i}]`).join("")}amix=inputs=${voice.length}:normalize=0:dropout_transition=0,apad,atrim=0:${total.toFixed(3)}[out]`;
  writeFileSync(join(dir, "voice.filter"), [...legs, mix].join(";\n"), "utf8");
  const raw = join(dir, "voice-raw.wav");
  ff([...inputs, "-/filter_complex", join(dir, "voice.filter"), "-map", "[out]", "-ar", "48000", "-ac", "1", raw], "voice mix");
  loudnorm(raw, file, -16);
}

function withMusic(voiceFile: string, total: number, file: string, dir: string): boolean {
  if (!cfg.musicFile) return false;
  if (!existsSync(cfg.musicFile)) throw new Error(`DEMO_MUSIC_FILE not found: ${cfg.musicFile}`);
  const bed = join(dir, "music.wav");
  const looped = join(dir, "music-looped.wav");
  ff(["-stream_loop", "-1", "-i", cfg.musicFile, "-t", total.toFixed(3), "-af", `afade=t=in:d=2,afade=t=out:st=${Math.max(0, total - 4).toFixed(3)}:d=4`, "-ar", "48000", "-ac", "2", looped], "music loop");
  loudnorm(looped, bed, -28);
  ff(["-i", voiceFile, "-i", bed, "-filter_complex", "[0:a][1:a]amix=inputs=2:normalize=0:duration=first[out]", "-map", "[out]", "-ar", "48000", "-ac", "2", file], "music mix");
  return true;
}

// ── the whole thing ───────────────────────────────────────────────────────────
export async function assemble(cuts: Cut[] = ["full", "short"]): Promise<Assembly[]> {
  const script = loadScript();
  const timings = JSON.parse(readFileSync(join(OUT, "video", "timings.json"), "utf8")) as SceneTiming[];
  const audio = JSON.parse(readFileSync(join(OUT, "audio", "manifest.json"), "utf8")) as AudioManifest;
  const clip = (scene: string, n: number) => audio.clips.find((c) => c.scene === scene && c.n === n);
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });

  const plans = new Map(cuts.map((c) => [c, cutOf(script, c)]));
  const used = new Map<string, SceneTiming>();
  for (const plan of plans.values()) {
    for (const { scene } of plan) {
      const t = timings.find((x) => x.slug === scene.slug);
      if (!t || !existsSync(t.file)) throw new Error(`Scene "${scene.slug}" has not been recorded yet (npm run demo:record:screen).`);
      if (t.marks.length !== scene.beats.length) throw new Error(`Scene "${scene.slug}" was recorded with ${t.marks.length} beats; script.yaml has ${scene.beats.length}. Record it again.`);
      used.set(scene.slug, t);
    }
  }
  const personas = new Map<string, [string, string]>();
  for (const sc of script.scenes) if (sc.persona && sc.who) personas.set(sc.persona, sc.who);
  log("assemble: cards and caption bands");
  const cards = await renderCards(script, personas);
  const bands = await renderBands(new Set([...used.values()].flatMap((t) => (t.captions ?? []).map((c) => c.text))));
  const composites = new Map<string, string>();
  for (const [slug, t] of used) {
    const f = join(WORK, `composite-${slug}.mp4`);
    composite(t, bands, f);
    composites.set(slug, f);
  }

  const out: Assembly[] = [];
  for (const cut of cuts) out.push(await assembleCut(script, cut, plans.get(cut)!, used, composites, cards, clip, audio.silent));
  return out;
}

async function assembleCut(script: Script, cut: Cut, plan: ReturnType<typeof cutOf>, timings: Map<string, SceneTiming>, composites: Map<string, string>,
  cards: Map<string, string>, clip: (scene: string, n: number) => AudioManifest["clips"][number] | undefined, silentAudio: boolean): Promise<Assembly> {
  const files = CUT_FILES[cut];
  const dir = join(WORK, cut);
  mkdirSync(dir, { recursive: true });
  const plan2: { seg: Omit<Segment, "start" | "seconds">; make: (file: string) => number | void; parts?: { a: number; b: number; beats: number[] }[] }[] = [];
  const add = (seg: Omit<Segment, "start" | "seconds">, make: (file: string) => number | void, parts?: { a: number; b: number; beats: number[] }[]) => plan2.push({ seg, make, parts });

  const introS = script.intro.seconds ?? 5;
  add({ kind: "intro", file: join(dir, "00-intro.mp4"), title: "Introduction" }, (f) =>
    stillClip(cards.get("intro")!, introS, f, [`fade=t=in:st=0:d=0.6:color=black`, `fade=t=out:st=${introS - 0.25}:d=0.25:color=${BRAND_HEX}`]));
  let persona: string | null = null;
  plan.forEach(({ scene: sc, beats }, i) => {
    const id = String(i + 1).padStart(2, "0");
    const t = timings.get(sc.slug)!;
    if (sc.persona && sc.persona !== persona && sc.who) {
      add({ kind: "persona", file: join(dir, `${id}a-persona.mp4`), slug: sc.slug, title: sc.title }, (f) =>
        stillClip(cards.get(`persona-${sc.persona}`)!, PERSONA_CARD, f, []));
    }
    persona = sc.persona ?? persona;
    const parts = ranges(t, sc.beats.length, beats);
    add({ kind: "scene", file: join(dir, `${id}b-${sc.slug}.mp4`), slug: sc.slug, title: sc.title, beats }, (f) => sceneClip(composites.get(sc.slug)!, parts, f), parts);
  });
  // The short cut may close on its own, shorter line.
  const closingKey = cut === "short" && clip("closing-short", 0) ? "closing-short" : "closing";
  const closingClip = clip(closingKey, 0);
  const closingS = (closingClip?.seconds ?? 0) + CLOSING_LEAD + CLOSING_TAIL;
  add({ kind: "closing", file: join(dir, "90-closing.mp4"), title: script.closing.title }, (f) =>
    stillClip(cards.get("closing")!, closingS, f, [`fade=t=in:st=0:d=0.3:color=${BRAND_HEX}`, `fade=t=out:st=${closingS - 0.3}:d=0.3:color=${BRAND_HEX}`]));
  const outroS = script.outro.seconds ?? 6;
  add({ kind: "outro", file: join(dir, "99-outro.mp4"), title: "Close" }, (f) =>
    stillClip(cards.get("outro")!, outroS, f, [`fade=t=out:st=${outroS - 1}:d=1:color=black`]));

  log(`assemble ${cut}: ${plan2.length} segments`);
  const segments: Segment[] = [];
  const voice: Assembly["voice"] = [];
  let at = 0;
  for (const { seg, make, parts } of plan2) {
    make(seg.file);
    const secs = mediaSeconds(seg.file);
    segments.push({ ...seg, start: +at.toFixed(3), seconds: +secs.toFixed(3) });
    // Narration: each kept line where its beat begins in this cut; the closing line over the journey card.
    if (seg.kind === "scene" && parts) {
      const t = timings.get(seg.slug!)!;
      let off = 0;
      for (const p of parts) {
        for (const n of p.beats) {
          const c = clip(seg.slug!, n);
          if (c?.file) voice.push({ file: c.file, start: +(at + off + t.marks[n] - p.a).toFixed(3), seconds: c.seconds, scene: seg.slug!, n, text: c.text });
        }
        off += p.b - p.a;
      }
    }
    if (seg.kind === "closing" && closingClip?.file) {
      voice.push({ file: closingClip.file, start: +(at + CLOSING_LEAD).toFixed(3), seconds: closingClip.seconds, scene: closingKey, n: 0, text: closingClip.text });
    }
    at += secs;
  }
  const total = at;
  const silent = silentAudio || voice.length === 0;

  log(`assemble ${cut}: picture`);
  const concat = join(dir, "concat.txt");
  writeFileSync(concat, segments.map((s) => `file '${s.file.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"), "utf8");
  const picture = join(dir, "picture.mp4");
  ff(["-f", "concat", "-safe", "0", "-i", concat, "-c", "copy", picture], "concat");

  let sound = "";
  let music = false;
  if (!silent) {
    log(`assemble ${cut}: sound`);
    const v = join(dir, "voice.wav");
    voiceTrack(voice, total, v, dir);
    const mixed = join(dir, "mix.wav");
    music = withMusic(v, total, mixed, dir);
    sound = music ? mixed : v;
  }

  log(`assemble ${cut}: final encode`);
  ff([
    "-i", picture, ...(sound ? ["-i", sound] : ["-f", "lavfi", "-i", `anullsrc=r=48000:cl=stereo`]),
    "-map", "0:v", "-map", "1:a", "-t", total.toFixed(3),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-profile:v", "high", "-level", "4.1", "-r", String(FPS),
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", files.video,
  ], "final encode");

  writeFileSync(files.srt, srt(voice), "utf8");
  const chapters: string[] = [];
  for (const s of segments) {
    if (s.kind === "intro") chapters.push(`${chapterTs(0)} Introduction`);
    else if (s.kind === "persona" || (s.kind === "scene" && !chapters.some((c) => c.endsWith(` ${s.title}`)))) chapters.push(`${chapterTs(s.start)} ${s.title}`);
    else if (s.kind === "closing") chapters.push(`${chapterTs(s.start)} ${s.title}`);
  }
  writeFileSync(files.chapters, chapters.join("\n") + "\n", "utf8");

  const result: Assembly = { cut, seconds: +total.toFixed(3), segments, voice, music };
  mkdirSync(join(OUT, "state"), { recursive: true });
  writeFileSync(files.state, JSON.stringify(result, null, 2), "utf8");
  log(`assemble ${cut}: ${files.video} (${(total / 60).toFixed(2)} min)${silent ? ", silent cut with captions" : ""}`);
  return result;
}

if (import.meta.main) {
  const i = process.argv.indexOf("--cut");
  const want = i > 0 ? process.argv[i + 1] : "both";
  if (!["full", "short", "both"].includes(want)) throw new Error("--cut is full, short or both");
  await assemble(want === "both" ? ["full", "short"] : [want as Cut]);
}
