// Narration to speech, one audio file per beat, in an Indian English voice.
//
//   node demo/tts.ts            # writes demo/out/audio/<scene>/<n>.wav and demo/out/audio/manifest.json
//
// Providers (DEMO_TTS_PROVIDER): google (default; GOOGLE_TTS_API_KEY), azure (AZURE_SPEECH_KEY,
// AZURE_SPEECH_REGION), elevenlabs (ELEVENLABS_API_KEY, DEMO_ELEVENLABS_VOICE_ID). Audio is cached by
// a hash of provider, voice, rate and text, so a second run gives the same files and costs nothing.
// With DEEPGRAM_API_KEY set, every clip is transcribed back and compared with the script
// (demo/out/tts-check.md), to catch a voice that garbles a word or a number.
// With no key, nothing is invented: the narration is written to demo/out/narration.txt and the
// command fails naming the missing variable. It never falls back to a non-Indian voice.

import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { OUT, cfg, log } from "./lib/config.ts";
import { loadScript, spoken, type Script } from "./lib/script.ts";

export type Clip = { scene: string; n: number; text: string; spoken: string; file: string; seconds: number };
export type AudioManifest = { provider: string; voice: string; clips: Clip[]; silent: boolean };

const DEFAULT_VOICE = { google: "en-IN-Chirp3-HD-Sulafat", azure: "en-IN-NeerjaNeural", elevenlabs: "" } as const;
const RATE = 24000;

export class MissingKey extends Error {}

function need(name: string): string {
  const v = (process.env[name] ?? "").trim();
  if (!v) throw new MissingKey(`${name} is not set. Add it to demo/.env.demo (see .env.demo.example).`);
  return v;
}

function wav(pcm: Buffer, rate = RATE): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function google(text: string, voice: string): Promise<Buffer> {
  const key = need("GOOGLE_TTS_API_KEY");
  const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ input: { text }, voice: { languageCode: "en-IN", name: voice },
      audioConfig: { audioEncoding: "LINEAR16", sampleRateHertz: RATE, speakingRate: cfg.tts.rate } }),
  });
  if (!r.ok) throw new Error(`Google TTS answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return Buffer.from(((await r.json()) as { audioContent: string }).audioContent, "base64");
}

async function azure(text: string, voice: string): Promise<Buffer> {
  const key = need("AZURE_SPEECH_KEY"), region = need("AZURE_SPEECH_REGION");
  // A short pause at commas and a slightly slower pace read more naturally.
  const body = xml(text).replace(/,\s+/g, ', <break time="150ms"/>').replace(/([.?!])\s+/g, '$1 <break time="350ms"/>');
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-IN"><voice name="${voice}">` +
    `<prosody rate="-5%">${body}</prosody></voice></speak>`;
  const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: { "Ocp-Apim-Subscription-Key": key, "content-type": "application/ssml+xml", "X-Microsoft-OutputFormat": "riff-24khz-16bit-mono-pcm", "User-Agent": "esg-portal-demo" },
    body: ssml,
  });
  if (!r.ok) throw new Error(`Azure Speech answered ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

async function elevenlabs(text: string, voice: string): Promise<Buffer> {
  const key = need("ELEVENLABS_API_KEY");
  const id = voice || need("DEMO_ELEVENLABS_VOICE_ID");
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(id)}?output_format=pcm_24000`, {
    method: "POST", headers: { "xi-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ text, model_id: "eleven_multilingual_v2" }),
  });
  if (!r.ok) throw new Error(`ElevenLabs answered ${r.status}`);
  return wav(Buffer.from(await r.arrayBuffer()));
}

export function seconds(file: string): number {
  const r = spawnSync(cfg.ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file], { encoding: "utf8" });
  const s = Number(r.stdout.trim());
  if (!Number.isFinite(s)) throw new Error(`Cannot read the length of ${file}`);
  return s;
}

/** Spoken length guessed from the words, for the silent cut. */
const guess = (text: string) => Math.max(1.5, text.split(/\s+/).length / 2.45);

export function narrationText(s: Script): string {
  const out = [`${s.product} — walkthrough narration`, ""];
  if (s.intro.say) out.push("[Introduction]", s.intro.say, "");
  for (const sc of s.scenes) out.push(`[${sc.title}]`, ...sc.beats.map((b) => b.say.trim()), "");
  if (s.closing.say) out.push("[Close]", s.closing.say, "");
  if (s.closing.short_say) out.push("[Close, short cut]", s.closing.short_say, "");
  return out.join("\n");
}

type Line = { scene: string; n: number; text: string };
export function lines(s: Script): Line[] {
  const out: Line[] = [];
  if (s.intro.say) out.push({ scene: "intro", n: 0, text: s.intro.say });
  for (const sc of s.scenes) sc.beats.forEach((b, i) => out.push({ scene: sc.slug, n: i, text: b.say.trim() }));
  if (s.closing.say) out.push({ scene: "closing", n: 0, text: s.closing.say });
  if (s.closing.short_say) out.push({ scene: "closing-short", n: 0, text: s.closing.short_say });
  return out;
}

export async function makeAudio(opts: { silent?: boolean } = {}): Promise<AudioManifest> {
  const s = loadScript();
  mkdirSync(join(OUT, "audio", "cache"), { recursive: true });
  writeFileSync(join(OUT, "narration.txt"), narrationText(s), "utf8");
  const provider = opts.silent ? "none" : cfg.tts.provider;
  const voice = cfg.tts.voice || (provider === "none" ? "" : DEFAULT_VOICE[provider]);
  if (provider !== "none" && !(provider in DEFAULT_VOICE)) throw new Error(`DEMO_TTS_PROVIDER must be google, azure or elevenlabs, not ${provider}`);
  if (provider === "google" && !/^en-IN-/.test(voice)) throw new Error(`DEMO_TTS_VOICE must be an en-IN voice, not ${voice}`);
  if (provider === "azure" && !/^en-IN-/.test(voice)) throw new Error(`DEMO_TTS_VOICE must be an en-IN voice, not ${voice}`);
  const clips: Clip[] = [];
  for (const l of lines(s)) {
    const say = spoken(l.text);
    const dir = join(OUT, "audio", l.scene);
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${l.n}.wav`);
    if (provider === "none") {
      clips.push({ scene: l.scene, n: l.n, text: l.text, spoken: say, file: "", seconds: guess(say) });
      continue;
    }
    const hash = createHash("sha256").update(JSON.stringify([provider, voice, cfg.tts.rate, say])).digest("hex").slice(0, 24);
    const cached = join(OUT, "audio", "cache", `${hash}.wav`);
    if (!existsSync(cached)) {
      const audio = provider === "google" ? await google(say, voice) : provider === "azure" ? await azure(say, voice) : await elevenlabs(say, voice);
      writeFileSync(cached, audio);
      log(`voice: ${l.scene} #${l.n} (${say.length} characters)`);
    }
    copyFileSync(cached, file);
    clips.push({ scene: l.scene, n: l.n, text: l.text, spoken: say, file, seconds: seconds(file) });
  }
  const m: AudioManifest = { provider, voice, clips, silent: provider === "none" };
  writeFileSync(join(OUT, "audio", "manifest.json"), JSON.stringify(m, null, 2), "utf8");
  const total = clips.reduce((a, c) => a + c.seconds, 0);
  log(`narration: ${clips.length} clips, ${(total / 60).toFixed(1)} min, ${provider}${voice ? ` ${voice}` : ""}`);
  return m;
}

// ── checking what the voice said ──────────────────────────────────────────────
// Letters only, spacing ignored: "B R S R" and "brsr", "per cent" and "percent", "re-type" and "retype" all agree.
const letters = (t: string) => [...t.toLowerCase().replace(/[^a-z0-9]/g, "")];

/** Share of the script's letters found, in order, in the transcript (longest common subsequence). */
function match(expected: string, heard: string): number {
  const a = letters(expected), b = letters(heard);
  if (!a.length) return 1;
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return dp[a.length][b.length] / a.length;
}

export async function checkAudio(m: AudioManifest): Promise<{ checked: number; low: { scene: string; n: number; score: number }[] } | null> {
  const key = (process.env.DEEPGRAM_API_KEY ?? "").trim();
  if (!key || m.silent) return null;
  const rows = ["| Clip | Match | Heard |", "|---|---|---|"];
  const low: { scene: string; n: number; score: number }[] = [];
  const cache = join(OUT, "audio", "cache");
  for (const c of m.clips) {
    const tf = join(cache, `${createHash("sha256").update(readFileSync(c.file)).digest("hex").slice(0, 24)}.txt`);
    let heard = existsSync(tf) ? readFileSync(tf, "utf8") : "";
    if (!heard) {
      // A busy service answers 408, 429 or 5xx now and then: try each clip three times before giving up.
      let r: Response | null = null;
      for (let attempt = 1; attempt <= 3; attempt++) {
        r = await fetch("https://api.deepgram.com/v1/listen?model=nova-3&language=en-IN&numerals=false", {
          method: "POST", headers: { Authorization: `Token ${key}`, "content-type": "audio/wav" }, body: readFileSync(c.file),
        }).catch(() => null);
        if (r?.ok || (r && r.status !== 408 && r.status !== 429 && r.status < 500)) break;
        await new Promise((res) => setTimeout(res, 3000 * attempt));
      }
      if (!r?.ok) {
        const why = r ? `Deepgram answered ${r.status}` : "Deepgram could not be reached";
        // Never leave an earlier run's check in place as if it were this one.
        writeFileSync(join(OUT, "tts-check.md"), `# What the voice said\n\nNot checked in this run: ${why} (clip ${c.scene} #${c.n}).\n`, "utf8");
        log(`speech check skipped: ${why}`);
        return null;
      }
      heard = (await r.json() as any).results.channels[0].alternatives[0].transcript as string;
      writeFileSync(tf, heard, "utf8");
    }
    const score = match(c.spoken, heard);
    if (score < 0.9) low.push({ scene: c.scene, n: c.n, score });
    rows.push(`| ${c.scene} #${c.n} | ${(score * 100).toFixed(0)}% | ${heard.replace(/\|/g, "/")} |`);
  }
  writeFileSync(join(OUT, "tts-check.md"), `# What the voice said\n\nEach clip transcribed back (Deepgram nova-3, en-IN) and compared word by word with the script.\n\n${rows.join("\n")}\n`, "utf8");
  log(`speech check: ${m.clips.length} clips, ${low.length} below 90%`);
  return { checked: m.clips.length, low };
}

if (import.meta.main) {
  const m = await makeAudio().catch((e) => {
    if (e instanceof MissingKey) { console.error(`\n${e.message}\nNarration written to demo/out/narration.txt.`); process.exit(2); }
    throw e;
  });
  await checkAudio(m);
}
