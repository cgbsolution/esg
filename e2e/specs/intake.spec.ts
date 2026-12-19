import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { USERS, signIn, watchErrors } from "../helpers";

// WS2A: a contributor uploads a BESCOM bill, the portal reads it into a draft with a
// confidence and a box for every field, splits the billing period across months, and the
// confirmed value lands in the review queue with the bill beside it. The seed has already
// read and confirmed the April bill for KTW-S08, so uploading it again is a duplicate.

const BILLS = join(__dirname, "..", "..", "..", "api", "tests", "fixtures", "bills");
const S08 = "contributor.s08@ktw.demo";

test.describe.configure({ mode: "serial" });

test("a bill becomes a checked draft, then a submitted value with its evidence", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await signIn(page, S08);
  await page.goto("/intake");
  await expect(page.getByTestId("pages-used")).toBeVisible();
  await expect(page.getByTestId("inbound-address")).toHaveCount(0); // email-in is not set up here, so a contributor is not offered it

  // The April bill is already in the portal: the upload is refused and points to it.
  await page.getByTestId("intake-file").setInputFiles(join(BILLS, "bescom-ht-2026-04.pdf"));
  const uploads = page.getByTestId("intake-uploads");
  await expect(uploads.locator('li[data-state="duplicate"]')).toBeVisible({ timeout: 30_000 });

  // The May bill is new.
  await page.getByTestId("intake-file").setInputFiles(join(BILLS, "bescom-ht-2026-05.pdf"));
  const done = uploads.locator('li[data-state="done"]');
  await expect(done).toBeVisible({ timeout: 60_000 });
  await done.getByRole("link").click();
  await page.waitForURL(/\/intake\/[^/]+$/);

  // Read: at least ten fields, each with its box on the page image.
  await expect(page.getByTestId("doc-fields")).toBeVisible({ timeout: 90_000 });
  expect(await page.locator('[data-testid^="field-"]').count()).toBeGreaterThanOrEqual(10);
  expect(await page.locator('[data-testid^="bbox-"]').count()).toBeGreaterThanOrEqual(10);
  await expect(page.getByTestId("bbox-unitsKwh")).toBeVisible();
  await expect(page.getByTestId("input-unitsKwh")).toHaveValue("3,30,150");

  // The period end was read with low confidence and must be ticked before confirming.
  const periodEnd = page.getByTestId("field-periodEnd");
  await expect(periodEnd).toHaveAttribute("data-low", "true");

  // 16 May to 15 Jun: with the April bill May is fully covered; June only for 15 of 30 days.
  await expect(page.getByTestId("month-2026-05")).toHaveAttribute("data-state", "complete");
  await expect(page.getByTestId("month-2026-06")).toHaveAttribute("data-state", "partial");
  await expect(page.getByTestId("check-SPLIT")).toBeVisible();

  // Confirming without checking the doubtful field is refused, inline.
  await page.getByTestId("confirm").click();
  await expect(page.getByTestId("confirm-error")).toBeVisible();

  await page.getByTestId("check-field-periodEnd").click();
  await page.getByTestId("confirm").click();
  const results = page.getByTestId("confirm-results");
  await expect(results).toBeVisible({ timeout: 30_000 });
  await expect(results.locator('[data-testid="result-ELEC_GRID_KWH|2026-05-01"]')).toHaveAttribute("data-status", "submitted");
  await expect(page.getByTestId("doc-status")).toBeVisible();

  // The list shows the bill as confirmed.
  await page.goto("/intake");
  const row = page.locator('[data-testid^="intake-row-"]').filter({ hasText: "bescom-ht-2026-05.pdf" });
  await expect(row).toHaveAttribute("data-status", "CONFIRMED");

  // The refused duplicate is the one expected 409; the browser logs it as a failed load.
  expect(errors.filter((e) => !e.includes("status of 409"))).toEqual([]);
});

test("the reviewer sees the bill, its boxes and its share of the month", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);
  await page.goto("/review");
  await expect(page.getByTestId("review-table")).toBeVisible();
  const row = page.locator('[data-testid="review-row-ELEC_GRID_KWH-2026-05"][data-site="KTW-S08"]');
  await expect(row).toBeVisible();
  await expect(row).toHaveAttribute("data-worst", "CLEAN");
  await row.getByTestId("review-link").click();
  const panel = page.getByTestId("review-panel");
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId("panel-value")).toContainText("3,29,520");
  const bills = panel.getByTestId("bill-documents");
  await expect(bills).toBeVisible();
  await expect(bills.getByTestId("bbox-unitsKwh").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("the administrator sees reading accuracy and the site meters", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.admin);
  await page.goto("/intake/admin");
  await expect(page.getByTestId("accuracy-fields")).toBeVisible();
  await page.getByTestId("tab-meters").click();
  await expect(page.getByTestId("meter-list")).toBeVisible();
  await expect(page.getByTestId("meter-HTB-58213")).toBeVisible();
  expect(errors).toEqual([]);
});
