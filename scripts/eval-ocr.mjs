// pnpm eval:ocr  (or npm run eval:ocr): field accuracy of bill reading on the golden set.
// Runs the API's evaluator with the API's own Python. Offline (mock provider) unless
// you pass --provider anthropic, which needs ANTHROPIC_API_KEY and is billed.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const api = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "api");
const candidates = [join(api, ".venv", "Scripts", "python.exe"), join(api, ".venv", "bin", "python"), "python3", "python"];
const python = candidates.find((p) => !p.includes(".venv") || existsSync(p));
const r = spawnSync(python, ["-m", "scripts.eval_ocr", ...process.argv.slice(2)], { cwd: api, stdio: "inherit", env: { ...process.env, PYTHONUTF8: "1" } });
process.exit(r.status ?? 1);
