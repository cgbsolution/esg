import { expect, test, type Page } from "@playwright/test";
import { USERS, signIn, watchErrors } from "../helpers";

// WS6 acceptance, in the browser.
// 1. HR fills a BRSR social form in its own language, saves a draft and submits it; a checker
//    approves the whole form. Only then does it count as approved.
// 2. An incident changed in the (demo) SafeOps360 for a locked month comes back on the next
//    sync as a restatement request any restatement approver can decide; the request names the
//    incident, its diff shows LTIFR moving, and the incident page shows the entries that count it.
// 3. BRSR shows the P3 tables as the BRSR lays them out (every figure opens its lineage) and
//    Section B's policy matrix from the register; the register takes a new policy.
// The flows change the demo data, so they run in order.

test.describe.configure({ mode: "serial" });

const HR = "hr.owner@ktw.demo";
const OPEN_FY = "2026-27";

async function pick(page: Page, testid: string, option: string | RegExp) {
  await page.getByTestId(testid).click();
  await page.getByRole("option", { name: option }).click();
}

test("a social form goes from draft to submitted to approved, in the filer's language", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await signIn(page, HR);
  await page.goto(`/social?fy=${OPEN_FY}`);
  await expect(page.getByTestId("forms-table")).toBeVisible();
  await pick(page, "lang-switch", "தமிழ்");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("சமூக மற்றும் நிர்வாகப் படிவங்கள்");
  await pick(page, "lang-switch", "English");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Social and governance forms");

  const row = page.getByTestId("form-row-P3E9");
  await expect(row).toHaveAttribute("data-status", "EMPTY");
  await row.getByTestId("form-link-P3E9").click();
  await page.waitForURL(/\/social\/P3E9/);
  const inputs = page.getByTestId("form-grid").locator('input[data-testid^="cell-"]');
  await expect(inputs.first()).toBeVisible();
  const n = await inputs.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) await inputs.nth(i).fill("3");
  await expect(page.getByTestId("form-save")).toBeEnabled();
  await page.getByTestId("form-save").click();
  await expect(page.locator('[data-status="DRAFT"]').first()).toBeVisible();
  await page.getByTestId("form-submit").click();
  await page.getByTestId("submit-dialog").getByTestId("submit-comment").fill("Appraisal records for the year.");
  await page.getByTestId("submit-confirm").click();
  await expect(page.getByTestId("form-waiting")).toBeVisible();
  // the person who filed it cannot also approve it
  await expect(page.getByTestId("form-approve")).toHaveCount(0);

  await signIn(page, USERS.checker);
  await page.goto(`/social/P3E9?fy=${OPEN_FY}`);
  await expect(page.getByTestId("form-waiting")).toBeVisible();
  await page.getByTestId("form-approve").click();
  await page.getByTestId("approve-confirm").click();
  // a blocking flag asks for a reason first
  const reason = page.getByTestId("approve-reason");
  if (await reason.isVisible().catch(() => false)) {
    await pick(page, "approve-reason-code", "Verified with site");
    await page.getByTestId("approve-justification").fill("Appraisal counts checked against the HR register.");
    await page.getByTestId("approve-confirm").click();
  }
  await expect(page.getByTestId("form-waiting")).toHaveCount(0);
  await expect(page.locator('[data-status="APPROVED"]').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("a SafeOps360 change to a locked month becomes a restatement naming the incident", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await signIn(page, USERS.admin);
  await page.goto("/safeops360");
  await expect(page.getByTestId("demo-controls")).toBeVisible();
  await pick(page, "demo-month", "Feb 2026");
  const mtc = page.getByTestId("demo-incidents").locator("tr[data-ref]").filter({ hasText: "Medical treatment" }).first();
  await expect(mtc).toBeVisible();
  const ref = (await mtc.getAttribute("data-ref"))!;
  await pick(page, `demo-category-${ref}`, "Lost-time injury");
  await expect(page.getByTestId(`demo-category-${ref}`)).toContainText("Lost-time injury");

  await signIn(page, USERS.lead);
  await page.goto("/safeops360");
  await page.getByTestId("sync-now").click();
  const groups = page.getByTestId("restatement-groups");
  await expect(groups).toContainText("Feb 2026", { timeout: 60_000 });
  await groups.locator("li").filter({ hasText: "Feb 2026" }).first().getByRole("link", { name: "Decide" }).click();
  await page.waitForURL(/\/restatements\/[^/]+$/);
  await expect(page.getByTestId("rs-approver")).toHaveText("Any restatement approver");
  await expect(page.getByTestId("rs-safeops360")).toBeVisible();
  await expect(page.getByTestId("rs-incidents")).toContainText(ref);
  await page.getByTestId("rs-approve").click();
  await page.getByTestId("rs-decision-confirm").click();
  await expect(page.getByTestId("rs-status")).toContainText(/approved/i, { timeout: 120_000 });
  // the recalculation moved LTIFR
  await expect(page.getByTestId("diff-results")).toContainText(/LTIFR|Lost time injury frequency/i);

  await page.goto(`/safeops360/incidents/${ref}`);
  await expect(page.getByTestId("incident-category")).toHaveAttribute("data-category", "LTI");
  await expect(page.getByTestId("incident-entries").locator("tr[data-current]").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("BRSR shows the P3 tables and Section B from collected data; the register takes a policy", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);
  await page.goto("/brsr?fy=2025-26");
  await page.getByTestId("tab-C").click();
  await page.getByTestId("principle-P3").click();
  const table = page.getByTestId("brsr-table-P3E1A");
  await expect(table).toBeVisible();
  await expect(table.getByTestId("lineage-link").first()).toBeVisible();
  await page.getByTestId("tab-B").click();
  const matrix = page.getByTestId("section-B-matrix");
  await expect(matrix).toBeVisible();
  await expect(matrix.locator('tr[data-row="1a"]')).toContainText("Yes");

  const name = `Supplier code of conduct (e2e ${Date.now()})`;
  await page.goto("/governance");
  await page.getByTestId("policy-add").click();
  const dlg = page.getByTestId("policy-dialog");
  await dlg.getByTestId("pol-name").fill(name);
  await dlg.getByTestId("pol-P2").click();
  await dlg.getByTestId("pol-P5").click();
  await dlg.getByTestId("pol-board").fill("2026-05-20");
  await dlg.getByTestId("pol-reason").fill("Approved at the May board meeting");
  await dlg.getByTestId("pol-save").click();
  await expect(page.getByTestId("policy-table")).toContainText(name);
  await page.getByTestId("tab-matrix").click();
  await expect(page.getByTestId("policy-matrix")).toBeVisible();
  expect(errors).toEqual([]);
});
