// Drive the real application through the walkthrough and record each scene at 1920x1080.
//
//   node demo/record.ts [--only <slug,...>]
//
// Needs the app running in demo mode (DEMO_BASE_URL) and demo/out/audio/manifest.json (demo/tts.ts):
// every beat lasts at least as long as its narration. People are switched through the demo-mode
// endpoint between scenes, off camera; no sign-in page and no password is ever recorded.
// The page is recorded at 1920 x (1080 - caption band); the captions are timed here and drawn in the band
// by demo/assemble.ts. Before each scene (off camera) the language and remembered period are cleared, so
// every scene starts in English on its own month.
// Output: demo/out/video/<slug>.mp4 (no sound) and demo/out/video/timings.json.

import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type BrowserContext, type CDPSession, type Locator, type Page } from "playwright";
import { ASSETS, DEMO_DIR, FRAME, OUT, PAGE_H, cfg, log } from "./lib/config.ts";
import { loadScript, type Action, type Scene, type Target } from "./lib/script.ts";
import type { AudioManifest } from "./tts.ts";

const FPS = 30;
/** Seconds of quiet after each narration line, to let the screen be read. */
const BEAT_GAP = 1.2;
const W = FRAME.w, H = PAGE_H;

/** marks: when each beat began; captions: when each caption was set (seconds into the scene's recording). */
export type SceneTiming = { slug: string; file: string; seconds: number; marks: number[]; captions: { t: number; text: string }[]; switchMs: number | null; persona?: string };

/** Frames from Chromium's screencast, laid at a constant 30 fps and encoded as they come. */
class Screencast {
  private ff!: ChildProcess;
  private cdp!: CDPSession;
  private last: Buffer | null = null;
  private written = 0;
  private t0 = 0;
  private closed = false;
  private page: Page;
  private file: string;
  constructor(page: Page, file: string) {
    this.page = page;
    this.file = file;
  }

  async start(): Promise<void> {
    this.ff = spawn(cfg.ffmpeg, ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", "-r", String(FPS), this.file], { stdio: ["pipe", "ignore", "inherit"] });
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on("Page.screencastFrame", (f: { data: string; sessionId: number }) => {
      this.frame(Buffer.from(f.data, "base64"));
      this.cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => undefined);
    });
    this.t0 = performance.now();
    await this.begin();
    // The first frame arrives within a few milliseconds of starting.
    for (let i = 0; i < 50 && !this.last; i++) await new Promise((r) => setTimeout(r, 20));
  }

  private begin() {
    return this.cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  }

  /** After a full page load the screencast can stall; starting it again keeps frames coming. */
  async kick(): Promise<void> {
    await this.cdp.send("Page.stopScreencast").catch(() => undefined);
    await this.begin();
  }

  now(): number {
    return (performance.now() - this.t0) / 1000;
  }

  private fill(upTo: number) {
    if (!this.last || this.closed) return;
    while (this.written < upTo) {
      this.ff.stdin!.write(this.last);
      this.written++;
    }
  }

  private frame(buf: Buffer) {
    this.fill(Math.floor(this.now() * FPS));
    this.last = buf;
  }

  async stop(): Promise<number> {
    this.fill(Math.floor(this.now() * FPS) + 1);
    this.closed = true;
    await this.cdp.send("Page.stopScreencast").catch(() => undefined);
    await this.cdp.detach().catch(() => undefined);
    const done = new Promise<number>((res) => this.ff.on("close", (c) => res(c ?? 0)));
    this.ff.stdin!.end();
    if ((await done) !== 0) throw new Error(`ffmpeg failed writing ${this.file}`);
    return this.written / FPS;
  }
}

const sleep = (s: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, s * 1000)));

function withClean(url: string): string {
  const u = new URL(url, cfg.baseUrl);
  u.searchParams.set("clean", "1");
  return u.toString();
}

function locate(page: Page, t: Target | string): Locator {
  const tg: Target = typeof t === "string" ? { testid: t } : t;
  const root: Page | Locator = tg.within ? locate(page, tg.within) : page;
  let l: Locator;
  if (tg.testid) l = root.getByTestId(tg.testid);
  else if (tg.css) l = root.locator(tg.css);
  else if (tg.role) l = root.getByRole(tg.role as any, tg.name ? { name: tg.name, exact: tg.exact ?? false } : {});
  else if (tg.text) l = root.getByText(tg.text, { exact: tg.exact ?? false });
  else throw new Error(`Target has nothing to find by: ${JSON.stringify(t)}`);
  if (tg.has_text) l = l.filter({ hasText: tg.has_text });
  return tg.last ? l.last() : l.nth(tg.nth ?? 0);
}

const describe = (t: Target | string) => (typeof t === "string" ? `testid=${t}` : JSON.stringify(t));

class Runner {
  rec: Screencast | null = null;
  /** The beat's caption, put back after a page load (a new page starts with a fresh overlay). */
  caption = "";
  /** Every caption change while recording, for the band drawn by assemble.ts. */
  captions: { t: number; text: string }[] = [];
  page: Page;
  scene: Scene;
  constructor(page: Page, scene: Scene) {
    this.page = page;
    this.scene = scene;
  }

  async find(t: Target | string, timeout = 20_000): Promise<Locator> {
    const l = locate(this.page, t);
    try {
      await l.waitFor({ state: "visible", timeout });
    } catch {
      throw new Error(`[${this.scene.slug}] not found on screen: ${describe(t)}`);
    }
    return l;
  }

  async rect(l: Locator) {
    const b = await l.boundingBox();
    if (!b) throw new Error(`[${this.scene.slug}] element has no box`);
    return b;
  }

  async reveal(l: Locator) {
    await l.evaluate((el) => (window as any).__demo.reveal(el));
  }

  async point(l: Locator, pause = 0.15) {
    await this.reveal(l);
    const b = await this.rect(l);
    const x = b.x + Math.min(b.width / 2, Math.max(14, b.width * 0.35)), y = b.y + b.height / 2;
    await this.page.evaluate(([x, y]) => (window as any).__demo.moveTo(x, y), [x, y]);
    await sleep(pause);
  }

  async overlay<T = void>(fn: string, ...args: unknown[]): Promise<T> {
    return this.page.evaluate(([fn, args]) => (window as any).__demo[fn as string](...(args as unknown[])), [fn, args] as const) as Promise<T>;
  }

  setCaption(text: string) {
    this.caption = text;
    if (this.rec) this.captions.push({ t: +this.rec.now().toFixed(3), text });
  }

  async settle() {
    await this.page.waitForLoadState("domcontentloaded");
    await this.page.waitForFunction(() => !document.querySelector('[data-testid="esg-loading"]'), null, { timeout: 30_000 }).catch(() => undefined);
    await this.page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => undefined);
    await this.overlay("ensure");
    if (this.caption) await this.overlay("caption", this.caption);
  }

  async act(a: Action): Promise<void> {
    const [kind, arg] = Object.entries(a)[0] as [string, any];
    const p = this.page;
    switch (kind) {
      case "pause": return sleep(Number(arg));
      case "goto": {
        await p.goto(withClean(arg), { waitUntil: "domcontentloaded" });
        await this.settle();
        await this.rec?.kick();
        return;
      }
      case "wait": { await this.find(arg, 60_000); return this.settle(); }
      case "waitgone": {
        await locate(p, arg).waitFor({ state: "hidden", timeout: 60_000 });
        return;
      }
      case "settle": return this.settle();
      case "move": return this.point(await this.find(arg));
      case "hover": {
        const l = await this.find(arg);
        await this.point(l);
        await l.hover();
        return;
      }
      case "click": {
        const tg = arg.target ?? arg;
        const l = await this.find(tg);
        await this.point(l, 0.12);
        await this.overlay("click");
        await l.click({ noWaitAfter: true });
        if (arg.then !== false) await this.settle();
        return;
      }
      case "type": {
        const l = await this.find(arg.into);
        await this.point(l, 0.1);
        await this.overlay("click");
        await l.click();
        if (arg.clear) await l.fill("");
        await p.keyboard.type(String(arg.text), { delay: arg.delay ?? 48 });
        return;
      }
      case "upload": {
        if (arg.via) {
          const v = await this.find(arg.via);
          await this.point(v, 0.2);
          await this.overlay("click");
        }
        const file = join(ASSETS, arg.file);
        if (!existsSync(file)) throw new Error(`[${this.scene.slug}] sample file missing: demo/assets/${arg.file}`);
        await locate(p, arg.into).setInputFiles(file);
        return;
      }
      case "download": {
        const l = await this.find(arg);
        await this.point(l, 0.12);
        await this.overlay("click");
        const dl = p.waitForEvent("download", { timeout: 60_000 });
        await l.click({ noWaitAfter: true });
        await (await dl).cancel().catch(() => undefined);
        return;
      }
      case "highlight": {
        const tg = arg.target ?? arg;
        const l = await this.find(tg);
        await this.reveal(l);
        await this.overlay("highlight", await this.rect(l), arg.pad ?? 8);
        await sleep(arg.hold ?? 0.35);
        return;
      }
      case "unhighlight": return this.overlay("highlight", null);
      case "zoom": {
        const l = await this.find(arg.target ?? arg);
        await this.reveal(l);
        await this.overlay("highlight", null);
        await this.overlay("zoom", await this.rect(l), arg.scale ?? 1.4);
        if (arg.spot !== false) await this.overlay("highlight", await this.rect(l), arg.pad ?? 6);
        return;
      }
      case "unzoom": {
        await this.overlay("highlight", null);
        return this.overlay("unzoom");
      }
      case "scroll": {
        if (typeof arg === "object" && "by" in arg) return this.overlay("scrollBy", arg.by, arg.ms ?? 800);
        return this.reveal(await this.find(arg));
      }
      case "press": return p.keyboard.press(String(arg));
      case "select": {
        const trigger = await this.find(arg.trigger);
        await this.point(trigger, 0.1);
        await this.overlay("click");
        await trigger.click();
        const opt = await this.find({ role: "option", name: String(arg.option) });
        await this.point(opt, 0.15);
        await this.overlay("click");
        await opt.click();
        return this.settle();
      }
      case "expect": {
        const l = await this.find(arg.target);
        const want = String(arg.text);
        for (let i = 0; i < 60; i++) {
          const got = (await l.innerText().catch(() => "")) || (await l.inputValue().catch(() => ""));
          if (got.includes(want)) return;
          await sleep(0.5);
        }
        throw new Error(`[${this.scene.slug}] expected "${want}" in ${describe(arg.target)}`);
      }
      case "caption": this.setCaption(String(arg ?? "")); return this.overlay("caption", this.caption);
      default: throw new Error(`[${this.scene.slug}] unknown action "${kind}"`);
    }
  }
}

/** Off camera, before a scene: back to English and no remembered period, whatever the scene before chose. */
async function fresh(page: Page): Promise<void> {
  if (!page.url().startsWith(cfg.baseUrl)) return;
  await page.evaluate(() => {
    try { localStorage.removeItem("esg.locale"); sessionStorage.removeItem("esg.period"); } catch { /* storage unavailable */ }
  }).catch(() => undefined);
}

export async function switchTo(page: Page, persona: string): Promise<number> {
  const t = performance.now();
  const r = await page.request.post(`${cfg.baseUrl}/api/demo/switch-role`, { data: { persona } });
  if (!r.ok()) {
    throw new Error(`Switching to ${persona} answered ${r.status()}. Is the app running with DEMO_MODE=true (and DEPLOYMENT_KIND=demo under next start), ` +
      "and is the company prepared as a demonstration company (npm run demo:reset)?");
  }
  return Math.round(performance.now() - t);
}

export async function openBrowser(): Promise<{ browser: Browser; ctx: BrowserContext; page: Page }> {
  const browser = await chromium.launch({ headless: !cfg.headed, args: ["--force-color-profile=srgb", "--hide-scrollbars", "--disable-lcd-text", "--font-render-hinting=none"] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, colorScheme: "light", acceptDownloads: true, locale: "en-IN", timezoneId: "Asia/Kolkata" });
  await ctx.addInitScript({ path: join(DEMO_DIR, "overlay.js") });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30_000);
  return { browser, ctx, page };
}

export async function record(only?: string[]): Promise<SceneTiming[]> {
  const script = loadScript();
  const mf = join(OUT, "audio", "manifest.json");
  if (!existsSync(mf)) throw new Error("No narration yet: run  node demo/tts.ts  first.");
  const audio = JSON.parse(readFileSync(mf, "utf8")) as AudioManifest;
  const dur = (scene: string, n: number) => audio.clips.find((c) => c.scene === scene && c.n === n)?.seconds ?? 3;
  mkdirSync(join(OUT, "video"), { recursive: true });
  mkdirSync(join(OUT, "failures"), { recursive: true });
  const timingsFile = join(OUT, "video", "timings.json");
  // Timings are saved after every scene, so recording only some scenes keeps the others.
  const previous: SceneTiming[] = existsSync(timingsFile) && only ? JSON.parse(readFileSync(timingsFile, "utf8")) : [];
  const done = new Map<string, SceneTiming>(previous.map((p) => [p.slug, p]));
  const save = () => writeFileSync(timingsFile, JSON.stringify(script.scenes.map((s) => done.get(s.slug)).filter(Boolean), null, 2), "utf8");

  const { browser, page } = await openBrowser();
  const out: SceneTiming[] = [];
  let persona: string | null = null;
  try {
    for (const scene of script.scenes) {
      if (only && !only.includes(scene.slug)) {
        const keep = previous.find((p) => p.slug === scene.slug);
        if (keep) out.push(keep);
        continue;
      }
      const run = new Runner(page, scene);
      let switchMs: number | null = null;
      if (scene.persona && scene.persona !== persona) {
        switchMs = await switchTo(page, scene.persona);
        persona = scene.persona;
      }
      log(`scene ${scene.slug}${switchMs !== null ? ` (switched to ${persona} in ${switchMs} ms)` : ""}`);
      try {
        await fresh(page);
        if (scene.url) {
          await page.goto(withClean(scene.url), { waitUntil: "domcontentloaded" });
          await run.settle();
        }
        if (scene.ready) await run.find(scene.ready, 60_000);
        await run.settle();
        await run.overlay("highlight", null);
        await run.overlay("caption", "");
        await page.evaluate(() => window.scrollTo(0, 0));
        await sleep(0.4);

        const file = join(OUT, "video", `${scene.slug}.mp4`);
        const rec = new Screencast(page, file);
        run.rec = rec;
        await rec.start();
        await sleep(0.6);
        const marks: number[] = [];
        for (let i = 0; i < scene.beats.length; i++) {
          const beat = scene.beats[i];
          const t = rec.now();
          marks.push(+t.toFixed(3));
          run.setCaption(beat.caption ?? "");
          await run.overlay("caption", run.caption);
          for (const a of beat.do ?? []) await run.act(a);
          const until = t + dur(scene.slug, i) + (beat.gap ?? BEAT_GAP);
          while (rec.now() < until) await sleep(Math.min(0.1, until - rec.now()));
          const last = i === scene.beats.length - 1;
          if (!last) {
            await run.overlay("highlight", null);
            await run.overlay("unzoom");
          }
        }
        await sleep(scene.hold ?? 0.9);
        const seconds = await rec.stop();
        run.rec = null;
        await run.overlay("unzoom");
        await run.overlay("highlight", null);
        run.caption = "";
        await run.overlay("caption", "");
        const timing: SceneTiming = { slug: scene.slug, file, seconds: +seconds.toFixed(3), marks, captions: run.captions, switchMs, persona: persona ?? undefined };
        out.push(timing);
        done.set(scene.slug, timing);
        save();
        log(`  ${seconds.toFixed(1)} s, ${marks.length} beats`);
      } catch (e) {
        const shot = join(OUT, "failures", `${scene.slug}.png`);
        await page.screenshot({ path: shot }).catch(() => undefined);
        throw new Error(`${(e as Error).message}\n  scene: ${scene.title} (${scene.slug}); screenshot: ${shot}`);
      }
    }
  } finally {
    await browser.close();
  }
  save();
  return out;
}

if (import.meta.main) {
  const i = process.argv.indexOf("--only");
  await record(i > 0 ? process.argv[i + 1].split(",") : undefined);
}
