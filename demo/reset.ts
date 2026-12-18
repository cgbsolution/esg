// Put the demonstration company back to its starting point, ready to record.
//
//   node demo/reset.ts              restore the snapshot, migrate, clear uploads, prepare the demo company
//   node demo/reset.ts --snapshot   save the current database (and its evidence file list) as the starting point
//   node demo/reset.ts --features   switch every feature on for the demo company (npm run demo:features:on)
//
// Local databases only (ESG_DATABASE_URL must point at this machine). With DEMO_PG_CONTAINER set, the
// Postgres tools inside that Docker container are used; otherwise psql/pg_dump/pg_restore from PATH.

import { spawnSync, type SpawnSyncOptions } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { cfg, localDb, log, pyEnv } from "./lib/config.ts";

function run(cmd: string, args: string[], opts: SpawnSyncOptions = {}, what = cmd): void {
  const r = spawnSync(cmd, args, { stdio: "inherit", ...opts });
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${what} failed (exit ${r.status})`);
}

/** A Postgres client tool, in the container or from PATH, with the password from ESG_DATABASE_URL. */
function pg(tool: "psql" | "pg_dump" | "pg_restore", args: string[], io: { stdin?: number; stdout?: number } = {}, admin = false): void {
  const db = localDb();
  // Dropping and creating the database needs a role allowed to create databases (DEMO_PG_ADMIN_USER).
  const user = admin ? ((process.env.DEMO_PG_ADMIN_USER ?? "").trim() || db.user) : db.user;
  const pass = decodeURIComponent(new URL(cfg.databaseUrl.replace(/^postgresql\+asyncpg:/, "postgresql:")).password);
  const stdio: SpawnSyncOptions["stdio"] = [io.stdin ?? "ignore", io.stdout ?? "inherit", "inherit"];
  if (cfg.pgContainer) {
    run("docker", ["exec", "-i", "-e", "PGPASSWORD", cfg.pgContainer, tool, "-U", user, ...args], { stdio, env: { ...process.env, PGPASSWORD: pass } }, tool);
  } else {
    run(tool, ["-h", db.host, "-p", db.port, "-U", user, ...args], { stdio, env: { ...process.env, PGPASSWORD: pass } }, tool);
  }
}

function python(args: string[], what: string): void {
  run(cfg.python, args, { cwd: cfg.apiDir, env: pyEnv() }, what);
}

const evidenceDir = () => (process.env.ESG_EVIDENCE_DIR ?? "").trim() || (cfg.dataDir ? join(cfg.dataDir, "evidence") : "");
const baselineFile = () => `${cfg.snapshot}.files.json`;

function listFiles(root: string): string[] {
  if (!root || !existsSync(root)) return [];
  const out: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(root, p).replace(/\\/g, "/"));
    }
  };
  walk(root);
  return out.sort();
}

export function snapshot(): void {
  const db = localDb();
  mkdirSync(dirname(cfg.snapshot), { recursive: true });
  const fd = openSync(cfg.snapshot, "w");
  try {
    pg("pg_dump", ["-d", db.name, "-Fc", "--no-owner", "--no-privileges"], { stdout: fd });
  } finally {
    closeSync(fd);
  }
  writeFileSync(baselineFile(), JSON.stringify(listFiles(evidenceDir()), null, 1), "utf8");
  log(`snapshot of ${db.name} saved: ${cfg.snapshot} (${(statSync(cfg.snapshot).size / 1e6).toFixed(1)} MB)`);
}

/** Files uploaded since the snapshot (bills, photos, rendered pages) are removed so nothing is a duplicate. */
function clearUploads(): number {
  const root = evidenceDir();
  if (!root || !existsSync(baselineFile())) return 0;
  const keep = new Set(JSON.parse(readFileSync(baselineFile(), "utf8")) as string[]);
  let n = 0;
  for (const f of listFiles(root)) if (!keep.has(f)) { rmSync(join(root, f)); n++; }
  return n;
}

export function reset(): void {
  const db = localDb();
  if (!existsSync(cfg.snapshot)) {
    throw new Error(`No starting point at ${cfg.snapshot}. Seed a local database (see demo/README.md), then run  npm run demo:snapshot.`);
  }
  log(`reset: restoring ${db.name} from ${cfg.snapshot}`);
  pg("psql", ["-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-c", `DROP DATABASE IF EXISTS "${db.name}" WITH (FORCE)`], {}, true);
  pg("psql", ["-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-c", `CREATE DATABASE "${db.name}" OWNER "${db.user}"`], {}, true);
  const fd = openSync(cfg.snapshot, "r");
  try {
    pg("pg_restore", ["-d", db.name, "--no-owner", "--no-privileges", "--exit-on-error"], { stdin: fd });
  } finally {
    closeSync(fd);
  }
  python(["-m", "scripts.migrate"], "migrate");
  const removed = clearUploads();
  if (removed) log(`reset: removed ${removed} uploaded file(s) from the evidence store`);
  python(["-m", "scripts.demo_prepare", "--company-name", cfg.companyName], "demo_prepare");
  log("reset: done");
}

export function featuresOn(): void {
  python(["-m", "scripts.demo_features", "on"], "demo_features on");
}

if (import.meta.main) {
  const a = process.argv.slice(2);
  if (a.includes("--snapshot")) snapshot();
  else if (a.includes("--features")) featuresOn();
  else reset();
}
