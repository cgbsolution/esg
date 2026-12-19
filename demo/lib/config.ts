// Settings for the walkthrough tooling. Read from demo/.env.demo (git-ignored), then the real
// environment, which wins. Nothing secret is ever printed or written to an output file.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

export const DEMO_DIR = resolve(import.meta.dirname, "..");
export const WEB_DIR = resolve(DEMO_DIR, "..");
export const OUT = join(DEMO_DIR, "out");
export const ASSETS = join(DEMO_DIR, "assets");

/** The video frame. The page is recorded in the top FRAME.h - FRAME.band pixels; the captions sit in the band
 *  below it (demo/assemble.ts), so a caption never covers the UI being shown. */
export const FRAME = { w: 1920, h: 1080, band: 120 } as const;
export const PAGE_H = FRAME.h - FRAME.band;
/** The page is drawn at this many video pixels per page pixel, so its text is large enough to read in a video window. */
export const PAGE_SCALE = 1.25;

function loadEnvFile(file: string): void {
  if (!existsSync(file)) return;
  for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[k] === undefined) process.env[k] = v;
  }
}
loadEnvFile(join(DEMO_DIR, ".env.demo"));

const env = (k: string, d = "") => (process.env[k] ?? "").trim() || d;

/** First ffmpeg/ffprobe found: the env var, PATH, then the winget install folder on Windows. */
function tool(name: "ffmpeg" | "ffprobe"): string {
  const set = env(name === "ffmpeg" ? "FFMPEG_PATH" : "FFPROBE_PATH");
  if (set) return set;
  if (spawnSync(name, ["-version"], { stdio: "ignore" }).status === 0) return name;
  const la = process.env.LOCALAPPDATA;
  if (la) {
    const base = join(la, "Microsoft", "WinGet", "Packages");
    if (existsSync(base)) {
      for (const pkg of readdir(base).filter((d) => d.startsWith("Gyan.FFmpeg"))) {
        for (const build of readdir(join(base, pkg))) {
          const exe = join(base, pkg, build, "bin", `${name}.exe`);
          if (existsSync(exe)) return exe;
        }
      }
    }
  }
  return name;
}

function readdir(d: string): string[] {
  try {
    return readdirSync(d);
  } catch {
    return [];
  }
}

export const cfg = {
  baseUrl: env("DEMO_BASE_URL", "http://localhost:3051").replace(/\/+$/, ""),
  apiDir: resolve(env("DEMO_API_DIR", resolve(WEB_DIR, "..", "api"))),
  python: env("DEMO_PYTHON", "python"),
  databaseUrl: env("ESG_DATABASE_URL"),
  dataDir: env("ESG_DATA_DIR"),
  pgContainer: env("DEMO_PG_CONTAINER"),
  snapshot: resolve(env("DEMO_SNAPSHOT", join(OUT, "state", "demo-base.dump"))),
  companyName: env("DEMO_COMPANY_NAME", "Kaveri Threadworks Ltd"),
  clientName: env("DEMO_CLIENT_NAME"),
  contactLine: env("DEMO_CONTACT_LINE"),
  musicFile: env("DEMO_MUSIC_FILE"),
  tts: {
    provider: env("DEMO_TTS_PROVIDER", "google") as "google" | "azure" | "elevenlabs" | "none",
    voice: env("DEMO_TTS_VOICE"),
    rate: Number(env("DEMO_TTS_RATE", "0.9")),
  },
  ffmpeg: tool("ffmpeg"),
  ffprobe: tool("ffprobe"),
  headed: env("DEMO_HEADED") === "1",
};

/** The database name and host of ESG_DATABASE_URL, refusing anything not on this machine. */
export function localDb(): { host: string; port: string; name: string; user: string } {
  if (!cfg.databaseUrl) throw new Error("ESG_DATABASE_URL is not set (demo/.env.demo).");
  const u = new URL(cfg.databaseUrl.replace(/^postgresql\+asyncpg:/, "postgresql:"));
  if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(u.hostname)) {
    throw new Error(`The demo database must be on this machine; ESG_DATABASE_URL points at ${u.hostname}.`);
  }
  return { host: u.hostname, port: u.port || "5432", name: u.pathname.replace(/^\//, ""), user: decodeURIComponent(u.username) };
}

/** Environment for the API's Python scripts: only what they need, and never DEMO_MODE off a local copy. */
export function pyEnv(): NodeJS.ProcessEnv {
  return { ...process.env, ESG_ENV: "local", PYTHONPATH: cfg.apiDir, PYTHONIOENCODING: "utf-8" };
}

export function log(msg: string): void {
  const t = new Date().toLocaleTimeString("en-IN", { hour12: false });
  console.log(`[${t}] ${msg}`);
}
