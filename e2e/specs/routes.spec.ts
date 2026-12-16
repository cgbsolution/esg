import { expect, test, type Browser, type Page } from "@playwright/test";
import { STAGES } from "../../src/components/shell/nav";
import { PASSWORD, USERS, watchErrors } from "../helpers";

// Every route, for both companies: each page in the menu, each of its tabs and
// one detail page of every kind linked from it must show seeded content. A test
// fails on a console error, an error panel, an empty state or an empty table,
// text that a translation left unfilled, "demo" wording, or the other company's
// names.

type Persona = { tenant: "KTW" | "PAGE"; role: "admin" | "assessor" | "contributor"; email: string; foreign: RegExp[] };

const PERSONAS: Persona[] = [
  { tenant: "KTW", role: "admin", email: USERS.admin, foreign: [/\bPAGE-S\d/] },
  { tenant: "PAGE", role: "admin", email: USERS.pageAdmin, foreign: [/kaveri/i, /\bKTW-S\d/] },
  { tenant: "KTW", role: "assessor", email: "assessor@northgate-assurance.demo", foreign: [/\bPAGE-S\d/] },
  { tenant: "PAGE", role: "assessor", email: "assessor.page@northgate-assurance.demo", foreign: [/kaveri/i, /\bKTW-S\d/] },
  { tenant: "KTW", role: "contributor", email: USERS.contributor, foreign: [/\bPAGE-S\d/] },
  { tenant: "PAGE", role: "contributor", email: "contributor.co@page.demo", foreign: [/kaveri/i, /\bKTW-S\d/] },
];

/** Text no customer should see from the product itself. Seeded fictional names keep their "(demo)"
 *  marker on purpose: the data is synthetic until the company's own replaces it. */
const BANNED: [RegExp, string][] = [
  [/demo seed/i, "demo-seed text"],
  [/(?<![-\w])DEMO(?![-\w])/, "a DEMO label"],
  [/\bdemo (scenario|instance|link|projects?|peers?|data|SafeOps360)\b/i, "demo wording in the product"],
  [/\bundefined\b/, "undefined"],
  [/\bNaN\b/, "NaN"],
  [/\{[a-zA-Z]\w*\}/, "an unfilled {placeholder}"],
];

/** Detail routes, found by following the first matching link on a page. */
const DETAIL = [
  /^\/analytics\/scenarios\/[^/]+$/, /^\/connectors\/templates\/[^/]+$/, /^\/connectors\/(?!templates$)[^/]+$/, /^\/factors\/library\/[^/]+$/,
  /^\/frameworks\/[^/]+$/, /^\/intake\/(?!admin$)[^/]+$/, /^\/lineage\/[^/]+$/, /^\/missions\/[^/]+$/, /^\/quality\/[^/]+$/,
  /^\/records\/[^/]+$/, /^\/restatements\/[^/]+$/, /^\/review\/[^/]+$/, /^\/safeops360\/incidents\/[^/]+$/, /^\/scope3\/batches\/[^/]+$/,
  /^\/scope3\/category\/[^/]+$/, /^\/social\/[^/]+$/, /^\/tasks\/[^/]+$/,
  /^\/value-chain\/campaigns\/[^/]+$/, /^\/value-chain\/supplier-answers\/[^/]+$/,
  /^\/value-chain\/(?!disclosures$|campaigns$|supplier-answers$|questionnaires$|higg$)[^/]+$/,
];

/** Empty states that are the right answer for seeded data, with the reason. Keep this list short. */
const ALLOWED_EMPTY: { where: RegExp; title: RegExp; role?: Persona["role"]; why: string }[] = [
  { where: /^\/tasks$/, title: /^No tasks for this month/, role: "admin",
    why: "My entries lists the signed-in person's own tasks and an admin has none; the contributor run checks the page with content" },
  { where: /^\/value-chain\/disclosures$/, title: /^No customers recorded for this year/,
    why: "customers at 2% or more of sales are business input (TODO: the company's customer concentration); the seed does not invent them" },
  { where: /^\/dashboard\/plant$/, title: /^No open issues/, why: "the site has nothing open in the year shown, and the page says so" },
  { where: /^\/benchmarks$/, title: /^No cited benchmark yet/,
    why: "WS8: a peer figure is shown only with its publisher and citation; the page stays out of the menu until one is entered" },
];

function routes(p: Persona): string[] {
  const pages = STAGES.flatMap((s) => s.pages);
  const mine = p.role === "assessor"
    ? pages.filter((x) => x.perm === "ESG.ASSURE")
    : p.role === "contributor"
      ? pages.filter((x) => x.perm === "ESG.ENTER")
      : pages.filter((x) => x.perm !== "ESG.ASSURE");
  const hrefs = [...new Set(mine.map((x) => x.href))];
  return p.role === "admin" ? [...hrefs, "/settings", "/connectors/templates"] : hrefs;
}

async function settle(page: Page) {
  await expect(page.locator("#content")).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
  await expect(page.locator('#content [data-testid="esg-loading"]')).toHaveCount(0, { timeout: 45_000 });
  await page.waitForTimeout(250);
}

function excerpt(text: string, re: RegExp): string {
  const m = re.exec(text);
  if (!m) return "";
  return text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\s+/g, " ").trim();
}

async function check(page: Page, where: string, p: Persona, problems: string[]) {
  const body = await page.locator("body").innerText();
  for (const [re, what] of BANNED) if (re.test(body)) problems.push(`${where}: ${what} — “${excerpt(body, re)}”`);
  for (const re of p.foreign) if (re.test(body)) problems.push(`${where}: another company's name — “${excerpt(body, re)}”`);

  for (const e of await page.locator('#content [data-testid="esg-error"]:visible').allInnerTexts()) {
    problems.push(`${where}: error panel — ${e.replace(/\s+/g, " ").slice(0, 160)}`);
  }
  for (const e of await page.locator('#content [data-testid="esg-empty"]:visible').allInnerTexts()) {
    const title = e.split("\n")[0];
    if (!ALLOWED_EMPTY.some((a) => a.where.test(where) && a.title.test(title) && (!a.role || a.role === p.role))) problems.push(`${where}: empty state — ${e.replace(/\s+/g, " ").slice(0, 160)}`);
  }
  const tables = await page.locator("#content table:visible").evaluateAll((ts) => ts.map((t) => {
    const rows = Array.from(t.querySelectorAll("tbody tr"));
    const real = rows.filter((r) => !(r.children.length === 1 && (r.children[0] as HTMLTableCellElement).colSpan > 1));
    const near = t.closest("[data-testid]")?.getAttribute("data-testid") ?? "";
    const head = Array.from(t.querySelectorAll("thead th")).map((h) => (h.textContent ?? "").trim()).filter(Boolean).slice(0, 3).join(" | ");
    return { rows: real.length, near, head };
  }));
  for (const t of tables) if (t.rows === 0) problems.push(`${where}: empty table [${t.near}] (${t.head})`);
}

async function signedIn(browser: Browser, p: Persona): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(p.email);
  await page.locator('input[type="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: /^sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60_000 });
  return page;
}

// Read-only, so the pages can be shared out across workers.
test.describe.configure({ mode: "parallel" });

for (const p of PERSONAS) {
  test.describe(`${p.tenant} ${p.role}`, () => {
    let state: Awaited<ReturnType<import("@playwright/test").BrowserContext["storageState"]>>;
    const seen = new Set<number>();

    test.beforeAll(async ({ browser }) => {
      const page = await signedIn(browser, p);
      await expect(page.locator("#content")).toBeVisible({ timeout: 60_000 });
      state = await page.context().storageState();
      await page.context().close();
    });

    for (const href of routes(p)) {
      test(href, async ({ browser }) => {
        const ctx = await browser.newContext({ storageState: state });
        const page = await ctx.newPage();
        const errors = watchErrors(page);
        const problems: string[] = [];

        const resp = await page.goto(href);
        expect(resp?.status(), `${href} answers`).toBeLessThan(400);
        await settle(page);
        expect(new URL(page.url()).pathname, `${href} is not redirected away`).toBe(href);
        await check(page, href, p, problems);

        // every tab on the page
        const tabs = page.locator("#content [role=tablist]").first().locator("[role=tab]");
        const n = await tabs.count();
        for (let i = 0; i < n; i++) {
          const tab = tabs.nth(i);
          const name = ((await tab.textContent()) ?? `tab ${i + 1}`).replace(/\s+/g, " ").trim();
          if ((await tab.getAttribute("aria-selected")) !== "true") {
            await tab.click();
            await settle(page);
          }
          await check(page, `${href} › ${name}`, p, problems);
        }

        // one detail page of each kind linked from here
        const links = await page.locator("#content a[href^='/']").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
        for (const link of links) {
          const path = link.split(/[?#]/)[0];
          const k = DETAIL.findIndex((re) => re.test(path));
          if (k < 0 || seen.has(k)) continue;
          seen.add(k);
          const r = await page.goto(link);
          expect(r?.status(), `${link} answers`).toBeLessThan(400);
          await settle(page);
          await check(page, `${href} → ${path}`, p, problems);
          const dtabs = page.locator("#content [role=tablist]").first().locator("[role=tab]");
          const dn = await dtabs.count();
          for (let i = 0; i < dn; i++) {
            const tab = dtabs.nth(i);
            const name = ((await tab.textContent()) ?? `tab ${i + 1}`).replace(/\s+/g, " ").trim();
            if ((await tab.getAttribute("aria-selected")) !== "true") {
              await tab.click();
              await settle(page);
            }
            await check(page, `${path} › ${name}`, p, problems);
          }
        }

        await ctx.close();
        expect([...problems, ...errors], `${p.tenant} ${p.role} ${href}`).toEqual([]);
      });
    }
  });
}
