import { expect, test, type Page } from "@playwright/test";
import { USERS, signIn, watchErrors } from "../helpers";

// WS3 acceptance, in the browser.
// 1. The seeded FY 2025-26 Cat 1 purchase register is spend-only per line. The admin has sent
//    three suppliers' own factors for approval. The lead approves them (impact shown), a final
//    run is then refused, a restatement run with a reason goes through, Cat 1's supplier-specific
//    share rises and its DQI falls, and both the earlier run and the restatement verify.
// 2. A new version of a supplier factor shows its impact before it is saved, and once approved
//    it waits for a restatement run.
// Both flows change the demo data, so they run in order.

test.describe.configure({ mode: "serial" });

const FY = "2025-26";
const SUPPLIERS = ["SUP_VCP_002_C1", "SUP_VCP_037_C1", "SUP_VCP_076_C1"];

async function cat1(page: Page): Promise<{ supplier: number; dqi: number; lines: number }> {
  await page.goto(`/scope3/category/1?fy=${FY}`);
  await expect(page.getByTestId("s3-cat-title")).toContainText("Cat 1");
  const share = page.getByTestId("s3-cat-method").getByTestId("share-SUPPLIER_SPECIFIC");
  await expect(share).toBeVisible();
  const supplier = Number(await share.getAttribute("data-share"));
  const dqi = Number(await page.getByTestId("s3-cat-dqi").getAttribute("data-score"));
  const lines = await page.getByTestId("s3-line").count();
  return { supplier, dqi, lines };
}

async function openLibraryFactor(page: Page, code: string) {
  await page.goto("/factors");
  await expect(page.getByTestId("tab-library")).toHaveAttribute("data-state", "active");
  await page.getByTestId("lib-search").fill(code);
  await page.getByTestId("lib-search").press("Enter");
  const row = page.getByTestId(`lib-row-${code}`).first();
  await expect(row).toBeVisible();
  await row.getByTestId("lib-open").click();
  await page.waitForURL(/\/factors\/library\/[^/]+$/);
  await expect(page.getByTestId("factor-title")).toContainText(code);
}

async function restate(page: Page, reason: string) {
  await page.goto("/calculations");
  await expect(page.getByTestId("restatement-banner")).toBeVisible();
  // A final run is refused while a change waits for restatement.
  await page.getByTestId("calc-run").click();
  await expect(page.getByTestId("action-error")).toContainText("restatement");
  await page.getByTestId("calc-restate").click();
  const dlg = page.getByTestId("restate-dialog");
  await expect(dlg.getByTestId("restate-confirm")).toBeDisabled();
  await dlg.getByTestId("restate-reason").fill(reason);
  await dlg.getByTestId("restate-confirm").click();
  await expect(page.getByTestId("calc-run-done")).toContainText("Restatement run finished", { timeout: 120_000 });
  await expect(page.getByTestId("restatement-banner")).toHaveCount(0);
}

test("supplier-specific factors move Cat 1 method share and DQI through a restatement run", async ({ page }) => {
  test.setTimeout(420_000);
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);

  // The spend-only purchase register calculates.
  const before = await cat1(page);
  expect(before.lines).toBeGreaterThan(50);
  expect(before.dqi).toBeGreaterThan(0);

  // The three suppliers' factors wait for approval, with their impact.
  for (const code of SUPPLIERS) {
    await openLibraryFactor(page, code);
    await expect(page.getByTestId("factor-impact-card")).toContainText("Scope 3 total");
    await page.getByTestId("factor-approve").click();
    const dlg = page.getByTestId("decide-dialog");
    await expect(dlg.getByTestId("decide-impact-summary")).toBeVisible();
    await dlg.getByTestId("decide-note").fill("Supplier data checked against the questionnaire");
    await dlg.getByTestId("decide-confirm").click();
    await expect(page.getByTestId("factor-done")).toContainText("Approved", { timeout: 90_000 });
    await expect(page.getByTestId("factor-done")).toContainText("wait for a restatement run");
  }

  // The Scope 3 page says a restatement is needed; the figures have not moved yet.
  await page.goto(`/scope3?fy=${FY}`);
  await expect(page.getByTestId("restatement-banner")).toBeVisible();
  const still = await cat1(page);
  expect(still.supplier).toBe(before.supplier);

  await restate(page, "Supplier-specific factors approved for three Cat 1 suppliers");

  const after = await cat1(page);
  expect(after.supplier).toBeGreaterThan(before.supplier);
  expect(after.dqi).toBeLessThan(before.dqi);
  await page.getByTestId("s3-line-method").click();
  await page.getByRole("option", { name: "Supplier-specific" }).click();
  await expect(page.getByTestId("s3-line").first()).toHaveAttribute("data-method", "SUPPLIER_SPECIFIC");

  // Both the earlier run and the restatement reproduce their hashes.
  await page.goto("/calculations");
  const rows = page.getByTestId("calc-run-row");
  await expect(rows.first().getByTestId("calc-run-kind")).toHaveText("Restatement");
  await expect(rows.first().getByTestId("calc-run-title")).toContainText("Reason: Supplier-specific factors approved");
  for (const i of [0, 1]) {
    await rows.nth(i).getByTestId("verify-btn").click();
    await expect(rows.nth(i).getByTestId("verify-result")).toHaveAttribute("data-reproducible", "true", { timeout: 120_000 });
  }

  // The restated Cat 1 figure opens its lineage with the library factors and line items.
  await page.goto(`/scope3?fy=${FY}`);
  await page.getByTestId("s3-cat-1").locator('a[href^="/lineage/"]').first().click();
  await page.waitForURL(/\/lineage\//);
  await expect(page.getByTestId("lineage-library-factors")).toContainText("SUP_VCP_002_C1");
  await expect(page.getByTestId("lineage-s3-lines")).toBeVisible();

  expect(errors.filter((e) => !e.includes("409"))).toEqual([]);
});

test("a factor change shows its impact before it is saved and needs a restatement", async ({ browser }) => {
  test.setTimeout(300_000);
  const admin = await browser.newPage();
  const errors = watchErrors(admin);
  await signIn(admin, USERS.admin);
  await openLibraryFactor(admin, "SUP_VCP_002_C1");
  await admin.getByTestId("factor-new-version").click();
  const form = admin.getByTestId("factor-form");
  await form.getByTestId("ff-co2e").fill("0.009");
  await form.getByTestId("ff-preview").click();
  await expect(form.getByTestId("ff-impact-summary")).toContainText(/restate \d+ result/, { timeout: 90_000 });
  await form.getByTestId("ff-save").click();
  await admin.waitForURL(/\/factors\/library\/[^/]+$/);
  await expect(admin.getByTestId("factor-title")).toContainText("SUP_VCP_002_C1 v2");
  await admin.getByTestId("factor-submit").click();
  await expect(admin.getByTestId("factor-done")).toContainText("Sent for approval", { timeout: 90_000 });
  await expect(admin.getByTestId("factor-impact-card")).toContainText("Scope 3 total");
  const url = admin.url();
  expect(errors).toEqual([]);
  await admin.close();

  const lead = await browser.newPage();
  await signIn(lead, USERS.lead);
  await lead.goto(url);
  await lead.getByTestId("factor-approve").click();
  await lead.getByTestId("decide-dialog").getByTestId("decide-confirm").click();
  await expect(lead.getByTestId("factor-done")).toContainText("wait for a restatement run", { timeout: 90_000 });
  await expect(lead.getByTestId("factor-versions")).toContainText("v1");
  await restate(lead, "Supplier 002 revised its product footprint");
  await lead.close();
});

test("Scope 3 and the factor library fit a phone screen", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);
  for (const [path, testId] of [[`/scope3?fy=${FY}`, "s3-categories"], ["/factors", "lib-table"], [`/scope3/category/1?fy=${FY}`, "s3-lines"]] as const) {
    await page.goto(path);
    await expect(page.getByTestId(testId)).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `test-results/ws3-mobile-${testId}.png`, fullPage: false });
  }
  expect(errors).toEqual([]);
  await page.close();
});
