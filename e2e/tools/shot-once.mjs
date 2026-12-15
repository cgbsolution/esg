// node e2e/tools/shot-once.mjs <out-dir> <email> <path> [<path>...]  (screenshots of a few pages)
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const [out, email, ...paths] = process.argv.slice(2);
const base = process.env.E2E_BASE_URL ?? "http://localhost:3031";
const pw = /^PASSWORD = "([^"]+)"/m.exec(readFileSync(new URL("../../../api/seed/esg_demo/generate.py", import.meta.url), "utf8"))[1];
const b = await chromium.launch();
const page = await (await b.newContext({ viewport: { width: Number(process.env.W ?? 1440), height: 900 } })).newPage();
await page.goto(`${base}/login`);
await page.getByLabel("Email").fill(email);
await page.locator('input[type="password"]').fill(pw);
await page.getByRole("button", { name: /^sign in/i }).click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"));
for (const p of paths) {
  await page.goto(`${base}${p}`, { waitUntil: "networkidle" });
  if (process.env.LOCALE) await page.evaluate((l) => { localStorage.setItem("esg.locale", l); }, process.env.LOCALE), await page.reload({ waitUntil: "networkidle" });
  await page.screenshot({ path: join(out, p.replace(/[^a-z0-9]+/gi, "_") + ".png"), fullPage: process.env.FULL === "1" });
}
await b.close();
