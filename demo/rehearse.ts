// Rehearse the Unit 01 thread against the freshly reset demo, without recording, and check that the portal says
// what the walkthrough says it does. The run then resets again, so the recording starts clean.
//
//   node demo/rehearse.ts
//
// 1. Oct 2026: Unit 01's grid electricity is blocked, and the checker's panel names the units on its own bill.
//    The value the contributor types in the walkthrough must be exactly that.
// 2. The checker returns it and the contributor sends the bill's value again (through the app's own endpoints,
//    as the screens do).
// 3. Nov 2026: the seed's bill for Unit 01 is uploaded on the Bills page. Passes when the units read equal the
//    units printed on the bill, the meter check names Unit 01 (KTW-S01), the bill covers Nov 2026 in full, and
//    every caption of the bill scene that quotes the units quotes these.
// 4. Confirmed, then uploaded again: refused as a duplicate.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { billFacts, syncSeedBills } from "./lib/bill.ts";
import { ASSETS, OUT, cfg, log } from "./lib/config.ts";
import { loadScript, type Action } from "./lib/script.ts";
import { openBrowser, switchTo } from "./record.ts";

export type Rehearsal = {
  ok: boolean; octEntered: string; octBill: string; typed: string; units: string; billUnits: string; sure: string; meter: string;
  checks: string; months: string; confirmed: string; duplicate: string; problems: string[];
};

const digits = (s: string) => s.replace(/[^\d.]/g, "");

/** Every action of a scene, flattened. */
function actions(slug: string): Action[] {
  const sc = loadScript().scenes.find((s) => s.slug === slug);
  if (!sc) throw new Error(`script.yaml has no scene "${slug}"`);
  return sc.beats.flatMap((b) => b.do ?? []);
}

export async function rehearse(): Promise<Rehearsal> {
  const problems: string[] = [];
  const bills = syncSeedBills();
  const billFile = actions("bill-upload").map((a) => a.upload?.file).find(Boolean) as string | undefined;
  if (!billFile) throw new Error("The bill-upload scene uploads no file.");
  if (!bills.includes(billFile)) problems.push(`the bill-upload scene uploads ${billFile}, but the seed wrote ${bills.join(", ")}`);
  const facts = billFacts(join(ASSETS, billFile));
  const typed = String(actions("correction").find((a) => a.type?.into?.testid === "value-input")?.type?.text ?? "");

  const { browser, page } = await openBrowser();
  const api = async (method: "GET" | "POST", path: string, data?: unknown) => {
    const r = method === "GET" ? await page.request.get(`${cfg.baseUrl}/api/esg${path}`) : await page.request.post(`${cfg.baseUrl}/api/esg${path}`, { data });
    if (!r.ok()) throw new Error(`${method} ${path} answered ${r.status()}: ${(await r.text()).slice(0, 200)}`);
    return r.json() as Promise<any>;
  };
  const text = async (id: string) => ((await page.getByTestId(id).first().innerText().catch(() => "")) || "").replace(/\s+/g, " ").trim();
  let octEntered = "", octBill = "", units = "", sure = "", meter = "", checks = "", months = "", confirmed = "", duplicate = "";
  try {
    // 1-2. the October value, its bill, the return and the corrected value
    await switchTo(page, "checker_s01");
    const queue = await api("GET", "/review?state=SUBMITTED");
    const items: any[] = queue.items ?? queue.rows ?? queue;
    const oct = items.find((x) => x.metricCode === "ELEC_GRID_KWH" && String(x.periodMonth ?? x.month).startsWith("2026-10") && (x.siteCode ?? x.site) === "KTW-S01");
    if (!oct) throw new Error("Unit 01's Oct 2026 grid electricity is not waiting in Suresh Gowda's review queue.");
    const taskId = oct.taskId ?? oct.id;
    const panel = await api("GET", `/review/${taskId}`);
    octEntered = `${panel.record?.value ?? oct.value} ${panel.record?.unit ?? oct.unit}`;
    const mismatch = [...(panel.anomalies ?? []), ...(oct.flags ?? [])].find((f: any) => f.rule === "EVIDENCE_VALUE_MISMATCH");
    octBill = /bill says ([\d,]+(?:\.\d+)?) kWh/.exec(mismatch?.explanation ?? "")?.[1] ?? "";
    if (!octBill) problems.push("the checker's panel does not say what Unit 01's October bill says");
    if (digits(typed) !== digits(octBill)) problems.push(`the walkthrough types ${typed}, but the October bill says ${octBill} kWh`);
    await api("POST", `/review/${taskId}/return`, { comment: "Rehearsal: please re-enter the units from the bill." });
    await switchTo(page, "contributor_s01");
    await api("POST", `/tasks/${taskId}/submit`, { value: Number(digits(typed || octBill)), unit: "kWh" });

    // 3. the November bill, read on the Bills page
    await page.goto(`${cfg.baseUrl}/intake?clean=1`, { waitUntil: "domcontentloaded" });
    await page.getByTestId("intake-site").waitFor({ timeout: 60_000 });
    await page.getByTestId("intake-file").setInputFiles(join(ASSETS, billFile));
    const row = page.locator('[data-testid="intake-uploads"] li').first();
    await row.waitFor({ timeout: 60_000 });
    for (let i = 0; i < 90; i++) {
      const s = await row.getAttribute("data-state");
      if (s && s !== "uploading" && s !== "reading") break;
      await page.waitForTimeout(1000);
    }
    const state = await row.getAttribute("data-state");
    if (state !== "done") throw new Error(`the bill's upload ended as "${state}": ${(await row.innerText()).replace(/\s+/g, " ")}`);
    await row.getByRole("link").first().click();
    await page.getByTestId("doc-fields").waitFor({ timeout: 90_000 });
    units = await page.getByTestId("input-unitsKwh").inputValue();
    sure = (await text("field-unitsKwh")).match(/\d+% sure/)?.[0] ?? (await text("field-unitsKwh"));
    meter = await text("check-METER_KNOWN");
    checks = await text("doc-checks");
    months = await text("doc-months");

    // 4. confirmed, then the same bill again
    await page.getByTestId("confirm").click();
    await page.getByTestId("confirm-results").waitFor({ timeout: 60_000 });
    confirmed = await text("confirm-results");
    await page.goto(`${cfg.baseUrl}/intake?clean=1`, { waitUntil: "domcontentloaded" });
    await page.getByTestId("intake-site").waitFor({ timeout: 60_000 });
    await page.getByTestId("intake-file").setInputFiles(join(ASSETS, billFile));
    const again = page.locator('[data-testid="intake-uploads"] li').first();
    await again.waitFor({ timeout: 60_000 });
    for (let i = 0; i < 60 && (await again.getAttribute("data-state")) !== "duplicate"; i++) await page.waitForTimeout(500);
    duplicate = `${await again.getAttribute("data-state")}: ${(await again.innerText()).replace(/\s+/g, " ")}`;
  } finally {
    await browser.close();
  }
  if (digits(units) !== digits(facts.units)) problems.push(`units consumed read as "${units}", but the bill says ${facts.units}`);
  if (!/is the meter of KTW-S01/.test(meter)) problems.push(`meter check: "${meter || checks}"`);
  if (!/Nov 2026/.test(months) || !/30\s*\/\s*30|30 of 30/.test(months)) problems.push(`months: "${months}"`);
  if (!/^duplicate/.test(duplicate)) problems.push(`second upload: "${duplicate}"`);
  for (const b of loadScript().scenes.find((s) => s.slug === "bill-upload")?.beats ?? []) {
    const quoted = /([\d,]+) kWh/.exec(b.caption ?? "")?.[1];
    if (quoted && digits(quoted) !== digits(facts.units)) problems.push(`caption "${b.caption}" quotes ${quoted} kWh; the bill says ${facts.units}`);
  }
  const r: Rehearsal = { ok: problems.length === 0, octEntered, octBill, typed, units, billUnits: facts.units, sure, meter, checks, months, confirmed, duplicate, problems };
  mkdirSync(join(OUT, "state"), { recursive: true });
  writeFileSync(join(OUT, "state", "rehearsal.json"), JSON.stringify(r, null, 2), "utf8");
  log(r.ok ? `rehearsal passed: Oct bill ${octBill} kWh; Nov bill read as ${units} kWh (${sure}), meter check names Unit 01, Nov 2026 covered, second upload refused`
    : `rehearsal FAILED: ${problems.join("; ")}`);
  return r;
}

if (import.meta.main) {
  const r = await rehearse();
  if (!r.ok) process.exit(1);
}
