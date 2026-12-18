// The walkthrough's bill is the seed's own: the sample company's November bill for Unit 01, written by the seed
// to <ESG_DATA_DIR>/demo-uploads (fictional issuer; its footer says it is a sample for a fictional company).
// Its meter is registered by the seed, so the portal's meter check passes. It is copied into demo/assets before
// every rehearsal and recording, so the walkthrough always uploads the bill that matches the database.

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ASSETS, cfg, log, pyEnv } from "./config.ts";

const SEED_BILL = /^electricity-bill-KTW-S01-\d{4}-\d{2}\.pdf$/;

/** Copy the seed's bills for the walkthrough into demo/assets; returns their names. */
export function syncSeedBills(): string[] {
  const dir = cfg.dataDir ? join(cfg.dataDir, "demo-uploads") : "";
  if (!dir || !existsSync(dir)) throw new Error(`No seed uploads at ${dir || "(ESG_DATA_DIR is not set)"}: seed the database first (demo/README.md).`);
  const names = readdirSync(dir).filter((n) => SEED_BILL.test(n)).sort();
  if (!names.length) throw new Error(`The seed wrote no Unit 01 electricity bill into ${dir}.`);
  for (const n of names) copyFileSync(join(dir, n), join(ASSETS, n));
  log(`bill: ${names.join(", ")} copied from the seed's uploads into demo/assets`);
  return names;
}

/** The text layer of a PDF's first page (pypdfium2, from the API's environment). */
export function pdfText(file: string): string {
  const r = spawnSync(cfg.python, ["-I", "-c", "import sys, pypdfium2 as p; print(p.PdfDocument(sys.argv[1])[0].get_textpage().get_text_range())", file],
    { encoding: "utf8", env: pyEnv() });
  if (r.status !== 0) throw new Error(`Could not read ${file}: ${(r.stderr || "").slice(-300)}`);
  return r.stdout;
}

/** What the bill itself says: consumer number, meter number, units and the billing period. */
export function billFacts(file: string): { consumerNo: string; meterNo: string; units: string; from: string; to: string } {
  const t = pdfText(file).replace(/\r/g, "");
  const grab = (re: RegExp, what: string) => {
    const m = re.exec(t);
    if (!m) throw new Error(`The bill ${file} has no ${what}.`);
    return m[1].trim();
  };
  const [from, to] = grab(/Billing Period\s+([\d-]+ to [\d-]+)/, "billing period").split(" to ");
  return {
    consumerNo: grab(/Consumer No\.\s+(\S+)/, "consumer number"),
    meterNo: grab(/Meter Sl\. No\.\s+(\S+)/, "meter number"),
    units: grab(/Units Consumed \(kWh\)\s+([\d,]+)/, "units consumed"),
    from, to,
  };
}
