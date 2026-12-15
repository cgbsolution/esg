import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { USERS, signIn, watchErrors } from "../helpers";

// WS2B: an ERP fuel file with a bad unit row gives a run summary and a rejected-row CSV,
// and its good rows land in the review queue as submitted entries from a connector.
// Mapping templates are previewed on a sample file before they are published.
// The seed has run one June file through "ERP fuel receipts (SFTP)": 5 rows accepted
// (Units 03, 04, 09), a receipt in gallons and one from unknown plant 1099 rejected.

const ERP = "ERP fuel receipts (SFTP)";
const csv = (rows: string[][]) => Buffer.from([["GRN No", "Plant", "Posting Date", "Material", "Quantity", "UoM", "Vendor"], ...rows].map((r) => r.join(",")).join("\n") + "\n");

test.describe.configure({ mode: "serial" });

async function openConnector(page: Page, name: string) {
  await page.goto("/connectors");
  const list = page.getByTestId("connector-list");
  await expect(list).toBeVisible();
  await list.locator(`tr[data-name="${name}"]`).getByRole("link", { name }).click();
  await page.waitForURL(/\/connectors\/[^/]+$/);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("an ERP file with a bad unit row: run summary, rejected rows, entries in review", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);
  await page.goto("/connectors");
  const list = page.getByTestId("connector-list");
  await expect(list.locator("tr[data-name]")).toHaveCount(3);
  await expect(list.locator(`tr[data-name="${ERP}"]`).locator('[data-status="PARTIAL"]')).toBeVisible();

  // The seeded run.
  await openConnector(page, ERP);
  const run = page.getByTestId("run-detail");
  await expect(run).toHaveAttribute("data-status", "PARTIAL");
  await expect(run.getByTestId("count-accepted")).toHaveText("5");
  await expect(run.getByTestId("count-rejected")).toHaveText("2");
  await expect(run.getByTestId("run-rows").locator('tr[data-status="REJECTED"]')).toHaveCount(2);
  await expect(run.getByTestId("run-filed").locator('tr[data-outcome="submitted"]')).toHaveCount(3);
  const [dl] = await Promise.all([page.waitForEvent("download"), run.getByTestId("download-rejected").click()]);
  expect(dl.suggestedFilename()).toMatch(/rejected.*\.csv$/);
  const text = readFileSync((await dl.path())!, "utf8");
  expect(text).toContain("Rejected because");
  expect(text).toContain("GAL");
  expect(text).toContain("1099");

  // A new file: two receipts at Unit 05, a tanker in kilolitres at Unit 06, and one in gallons.
  const grn = `${Date.now() % 1_000_000}`;
  await page.getByTestId("upload-input").setInputFiles({
    name: "GRN_e2e.csv", mimeType: "text/csv",
    buffer: csv([[`${grn}1`, "1005", "03.06.2026", "HSD", "1600", "LTR", "SAMPLE"], [`${grn}2`, "1005", "19.06.2026", "HSD", "1450", "LTR", "SAMPLE"],
      [`${grn}3`, "1006", "10.06.2026", "HSD", "3.1", "KL", "SAMPLE"], [`${grn}4`, "1007", "12.06.2026", "HSD", "400", "GAL", "SAMPLE"]]),
  });
  await expect(page).toHaveURL(/\?run=/, { timeout: 30_000 });
  await expect(run).toHaveAttribute("data-status", "PARTIAL", { timeout: 60_000 });
  await expect(run.getByTestId("count-read")).toHaveText("4");
  await expect(run.getByTestId("count-rejected")).toHaveText("1");
  await expect(run.getByTestId("run-reasons")).toContainText("Unit cannot be converted");
  await expect(run.getByTestId("row-4")).toHaveAttribute("data-status", "REJECTED");
  await expect(run.getByTestId("row-4")).toContainText("GAL");
  await expect(run.getByTestId("filed-KTW-S05-DG_DIESEL_L")).toHaveAttribute("data-outcome", /submitted|updated|unchanged/);
  await expect(run.getByTestId("filed-KTW-S06-DG_DIESEL_L")).toContainText("3,100");

  // The review queue: from a connector, with where it came from.
  await page.goto("/review");
  await expect(page.getByTestId("review-table")).toBeVisible();
  await page.getByTestId("chip-connector").click();
  const rows = page.locator('[data-testid^="review-row-"]');
  expect(await rows.count()).toBeGreaterThanOrEqual(5);
  for (const r of await rows.all()) await expect(r.getByTestId("badge-connector")).toBeVisible();
  const s05 = page.locator('[data-testid="review-row-DG_DIESEL_L-2026-06"][data-site="KTW-S05"]');
  await s05.getByTestId("review-link").click();
  const panel = page.getByTestId("review-panel");
  await expect(panel.getByTestId("connector-source")).toContainText(ERP);
  await expect(panel.getByTestId("panel-approve")).toBeEnabled();  // a connector's entry is not the reviewer's own
  expect(errors).toEqual([]);
});

test("a template is previewed on a sample file before it is published", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await signIn(page, USERS.admin);
  await page.goto("/connectors/templates");
  await expect(page.getByTestId("template-list")).toBeVisible();
  await expect(page.getByTestId("template-erp_fuel_grn")).toContainText("v1");
  await page.getByTestId("new-template").click();
  const dialog = page.getByTestId("new-template-dialog");
  await dialog.getByLabel("From").click();
  await page.getByRole("option", { name: "HRMS – workforce summary" }).click();
  await dialog.getByLabel("Name").fill(`HRMS test ${Date.now()}`);
  await dialog.getByTestId("create-template").click();
  await page.waitForURL(/\/connectors\/templates\/[^/]+$/);

  await expect(page.getByTestId("version-1")).toHaveAttribute("data-status", "DRAFT");
  await expect(page.getByTestId("publish-template")).toBeDisabled();
  await page.getByTestId("preview-input").setInputFiles({
    name: "hrms-sample.csv", mimeType: "text/csv",
    buffer: Buffer.from(["Location,As of,Measure,Value", "KTW-S01,2026-06-01,Permanent employees - female,310", "KTW-S01,2026-06-01,Training hours,1460",
      "KTW-S99,2026-06-01,Training hours,12", "KTW-S01,2026-06-01,New hires - female,18"].join("\n") + "\n"),
  });
  const result = page.getByTestId("preview-result");
  await expect(result).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("preview-row-3")).toHaveAttribute("data-status", "REJECTED");
  await expect(page.getByTestId("preview-row-3")).toContainText("KTW-S99");
  await expect(page.getByTestId("preview-row-4")).toHaveAttribute("data-status", "SKIPPED");
  await expect(page.getByTestId("preview-groups")).toContainText("KTW-S01");
  await expect(page.getByTestId("publish-template")).toBeEnabled();
  await page.getByTestId("publish-template").click();
  await expect(page.getByTestId("version-1")).toHaveAttribute("data-status", "PUBLISHED");

  // An edit starts version 2; version 1 stays as published until 2 is previewed and published.
  await page.getByTestId("aggregate").click();
  await page.getByRole("option", { name: "Take the latest" }).click();
  await expect(page.getByTestId("editing-note")).toContainText("Unsaved changes");
  await page.getByTestId("save-template").click();
  await expect(page.getByTestId("version-2")).toHaveAttribute("data-status", "DRAFT");
  await expect(page.getByTestId("version-1")).toHaveAttribute("data-status", "PUBLISHED");
  await expect(page.getByTestId("publish-template")).toBeDisabled();
  expect(errors).toEqual([]);
});

test("the meter webhook shows how to sign a push, and which secrets are set", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.admin);
  await openConnector(page, "Meter gateway (Unit 08 BMS)");
  await expect(page.getByTestId("webhook-url")).toContainText("/api/esg/connectors/hooks/");
  await expect(page.getByTestId("webhook-help")).toContainText("X-ESG-Signature");
  await expect(page.getByTestId("credentials")).toContainText("ESG_CONN_BMS_HMAC_HMAC");
  await expect(page.getByTestId("run-now")).toHaveCount(0);  // pushed, not fetched
  expect(errors).toEqual([]);
});
