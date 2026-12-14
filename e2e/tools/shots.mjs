// Screenshots of any set of pages as any role, for looking at the design.
//   node e2e/tools/shots.mjs <out-dir> <email|-> <desktop|mobile> <path> [path...]
import { chromium, devices } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [out, email, form, ...paths] = process.argv.slice(2);
const base = process.env.E2E_BASE_URL ?? "http://localhost:3021";
// The demo password lives in one place: the seed script.
const pw = /^PASSWORD = "([^"]+)"/m.exec(readFileSync(new URL("../../../api/seed/esg_demo/generate.py", import.meta.url), "utf8"))[1];
mkdirSync(out, { recursive: true });

const b = await chromium.launch();
const ctx = await b.newContext(form === "mobile" ? devices["Pixel 5"] : { viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("pageerror", e.message));
page.on("console", (m) => m.type() === "error" && console.log("console", m.text().slice(0, 300)));
if (email !== "-") {
  const r = await ctx.request.post(`${base}/api/session/login`, { data: { email, password: pw } });
  if (!r.ok()) throw new Error(`sign-in failed: ${r.status()} ${await r.text()}`);
}
for (const p of paths) {
  await page.goto(base + p, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.waitForLoadState("networkidle", { timeout: 60_000 }).catch(() => undefined);
  await page.waitForFunction(() => !document.querySelector('[data-testid="esg-loading"]'), null, { timeout: 60_000 }).catch(() => console.log("still loading", p));
  await page.waitForTimeout(400);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const name = `${form}-${p === "/" ? "home" : p.replace(/^\//, "").replace(/[^\w-]+/g, "_")}.png`;
  await page.screenshot({ path: join(out, name), fullPage: true });
  console.log(name, page.url().replace(base, ""), over > 1 ? `OVERFLOWS by ${over}px` : "");
}
await b.close();
