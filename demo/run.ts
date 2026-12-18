// The whole walkthrough video in one command (npm run demo:record):
//
//   reset -> features on -> narration -> rehearse the Unit 01 thread -> reset again -> features on -> record
//   -> assemble both cuts (full and short) -> report
//
// The second reset is there because the rehearsal returns, corrects and uploads: the recording must start from the
// same clean state, or its bill would be refused as a duplicate. Without a voice key the run writes
// demo/out/narration.txt, records a captioned silent cut, and stops with exit code 2 naming the missing variable.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CUT_FILES, assemble } from "./assemble.ts";
import { OUT, cfg, log } from "./lib/config.ts";
import { record } from "./record.ts";
import { rehearse } from "./rehearse.ts";
import { writeReport } from "./report.ts";
import { featuresOn, reset } from "./reset.ts";
import { MissingKey, checkAudio, makeAudio } from "./tts.ts";

async function appUp(): Promise<void> {
  try {
    const r = await fetch(`${cfg.baseUrl}/api/demo/personas`);
    if (r.status === 404) throw new Error("the demo endpoints answer 404: start the app with DEMO_MODE=true (and DEPLOYMENT_KIND=demo under next start)");
  } catch (e) {
    throw new Error(`The app is not reachable at ${cfg.baseUrl}: ${(e as Error).message}`);
  }
}

const started = new Date();
const steps: { step: string; seconds: number }[] = [];
async function step<T>(name: string, fn: () => T | Promise<T>): Promise<T> {
  const t = performance.now();
  log(`── ${name}`);
  const r = await fn();
  steps.push({ step: name, seconds: +((performance.now() - t) / 1000).toFixed(1) });
  return r;
}

mkdirSync(join(OUT, "state"), { recursive: true });
await step("reset", reset);
await appUp();
await step("features on", featuresOn);
let missing: string | null = null;
const audio = await step("narration", async () => {
  try {
    const m = await makeAudio();
    await checkAudio(m);
    return m;
  } catch (e) {
    if (!(e instanceof MissingKey)) throw e;
    missing = e.message;
    log(`${e.message} Recording a silent, captioned cut instead.`);
    return makeAudio({ silent: true });
  }
});
const rehearsal = await step("rehearse the Unit 01 thread", rehearse);
if (!rehearsal.ok) {
  log(`rehearsal failed: ${rehearsal.problems.join("; ")}`);
  process.exit(1);
}
await step("reset again", reset);
await step("features on", featuresOn);
await step("record", () => record());
const asm = await step("assemble both cuts", () => assemble(["full", "short"]));
writeFileSync(join(OUT, "state", "run.json"), JSON.stringify({ started: started.toISOString(), finished: new Date().toISOString(), steps, silent: audio.silent, missing }, null, 2), "utf8");
await step("report", writeReport);
for (const a of asm) log(`done: ${CUT_FILES[a.cut].video} (${(a.seconds / 60).toFixed(2)} min)`);
if (missing) {
  console.error(`\n${missing}\nThe narration is in demo/out/narration.txt; the cut in demo/out is silent. Set the key in demo/.env.demo and run again.`);
  process.exit(2);
}
if (!asm.every((a) => existsSync(CUT_FILES[a.cut].video))) process.exit(1);
