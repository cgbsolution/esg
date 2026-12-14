// Signs in through the real page as every demo role and walks that role's menu.
//   node e2e/tools/signin-check.mjs [out-dir]
// Exits 1 if a sign-in fails, a page errors, or the browser logs an error.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const out = process.argv[2];
const base = process.env.E2E_BASE_URL ?? "http://localhost:3021";
const pw = /^PASSWORD = "([^"]+)"/m.exec(readFileSync(new URL("../../../api/seed/esg_demo/generate.py", import.meta.url), "utf8"))[1];
const api = process.env.ESG_API_URL ?? "http://127.0.0.1:8021";
const res = await (await fetch(`${api}/api/auth/demo-accounts`)).json();
const accounts = Array.isArray(res) ? res : res.accounts;
if (out) mkdirSync(out, { recursive: true });

const b = await chromium.launch();
let failed = 0;
for (const a of accounts) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(`${new URL(page.url()).pathname}: ${m.text().slice(0, Number(process.env.LOG_CHARS ?? 200))}`));
  await page.goto(`${base}/login`, { waitUntil: "networkidle", timeout: 120_000 });
  if (out && a === accounts[0]) await page.screenshot({ path: join(out, "login.png") });
  await page.getByLabel(/email/i).first().fill(a.email);
  await page.locator('input[type="password"]').fill(pw);
  await page.getByRole("button", { name: /^sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60_000 }).catch(() => errors.push("still on the sign-in page"));
  await page.waitForLoadState("networkidle", { timeout: 60_000 }).catch(() => undefined);
  await page.locator("header nav a").first().waitFor({ timeout: 60_000 }).catch(() => errors.push("the menu never appeared"));
  const visited = new Set();
  const links = async () => page.locator("header a[href^='/'], nav a[href^='/']").evaluateAll((l) => [...new Set(l.map((x) => new URL(x.href).pathname))]);
  const queue = await links();
  while (queue.length) {
    const p = queue.shift();
    if (visited.has(p)) continue;
    visited.add(p);
    await page.goto(base + p, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForLoadState("networkidle", { timeout: 60_000 }).catch(() => undefined);
    await page.locator("header nav a").first().waitFor({ timeout: 60_000 }).catch(() => errors.push(`${p}: no menu`));
    await page.waitForFunction(() => !document.querySelector('[data-testid="esg-loading"]'), null, { timeout: 60_000 }).catch(() => errors.push(`${p}: still loading after a minute`));
    if (await page.locator('[data-testid="no-access"], [data-testid="esg-error"]').count()) errors.push(`${p}: in the menu but does not open`);
    queue.push(...(await links()).filter((x) => !visited.has(x)));
  }
  if (!visited.size) errors.push("no page was opened");
  console.log(`${errors.length ? "FAIL" : "ok  "} ${a.role}: ${visited.size} pages${errors.length ? `\n      ${errors.join("\n      ")}` : ""}`);
  failed += errors.length;
  await ctx.close();
}
await b.close();
process.exit(failed ? 1 : 0);
