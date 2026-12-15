import { expect, test, type Page } from "@playwright/test";
import { USERS, signIn, watchErrors } from "../helpers";

// WS1: every submitted value is checked before a reviewer sees it. Blocked values lead the
// queue, explain themselves, and cannot be approved without a reason and a justification.
// The seed plants 382.4 kWh at KTW-S07 (MWh typed as kWh), 39,10,990 kWh at KTW-S05 and
// "DG set 0 h" at KTW-S09, all April 2026.

const row = (page: Page, metric: string, site: string) =>
  page.locator(`[data-testid="review-row-${metric}-2026-04"][data-site="${site}"]`);

async function openQueue(page: Page) {
  await page.goto("/review");
  await expect(page.getByTestId("review-table")).toBeVisible();
}

test("blocked values lead the queue and explain themselves", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);
  await openQueue(page);

  const rows = page.locator('[data-testid^="review-row-"]');
  await expect(rows.first()).toHaveAttribute("data-worst", "BLOCK");

  const s07 = row(page, "ELEC_GRID_KWH", "KTW-S07");
  await expect(s07).toHaveAttribute("data-worst", "BLOCK");
  await expect(s07.getByTestId("row-value")).toContainText("382.4");
  await expect(s07.getByTestId("chip-block")).toBeVisible();
  await expect(row(page, "ELEC_GRID_KWH", "KTW-S05")).toHaveAttribute("data-worst", "BLOCK");
  await expect(row(page, "DG_RUN_HOURS", "KTW-S09")).toHaveAttribute("data-worst", "BLOCK");

  // The side panel: the finding, its ×1000 fix, 13 months of history and the peer sites.
  await s07.getByTestId("review-link").click();
  const panel = page.getByTestId("review-panel");
  await expect(panel).toBeVisible();
  const oom = panel.getByTestId("flag-ORDER_OF_MAGNITUDE");
  await expect(oom).toHaveAttribute("data-severity", "BLOCK");
  await expect(oom).toContainText("382.4 kWh");
  await expect(oom.getByTestId("flag-suggestion")).toContainText("3,82,400");
  await expect(panel.getByTestId("sparkline")).toBeVisible();
  await expect(panel.getByTestId("peer-bars")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  // Filter chips.
  await page.getByTestId("chip-blocked").click();
  await expect(rows).toHaveCount(3);
  for (const r of await rows.all()) await expect(r).toHaveAttribute("data-worst", "BLOCK");
  await page.getByTestId("chip-warnings").click();
  for (const r of await rows.all()) await expect(r).toHaveAttribute("data-worst", "WARN");
  await page.getByTestId("chip-clean").click();
  expect(await rows.count()).toBeGreaterThan(0);
  for (const r of await rows.all()) await expect(r).toHaveAttribute("data-worst", "CLEAN");

  // Bulk approve is only for clean rows with evidence.
  await page.getByTestId("chip-all").click();
  await s07.getByTestId("select-row").click();
  await expect(page.getByTestId("bulk-bar")).toBeVisible();
  await expect(page.getByTestId("bulk-approve")).toBeDisabled();
  await expect(page.getByTestId("bulk-hint")).toBeVisible();
  await expect(page.getByTestId("bulk-return")).toBeEnabled();

  expect(errors).toEqual([]);
});

test("approving over a block needs a reason code and a written justification", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);
  await openQueue(page);

  // The API refuses too, not only the screen.
  const s05 = row(page, "ELEC_GRID_KWH", "KTW-S05");
  const s05Task = await s05.getAttribute("data-task-id");
  const bare = await page.request.post(`/api/esg/review/${s05Task}/approve`, { data: {} });
  expect(bare.status()).toBe(422);
  expect((await bare.json()).detail.code).toBe("JUSTIFICATION_REQUIRED");
  const thin = await page.request.post(`/api/esg/review/${s05Task}/approve`, { data: { reasonCode: "OTHER", justification: "too short" } });
  expect(thin.status()).toBe(422);

  const s09 = row(page, "DG_RUN_HOURS", "KTW-S09");
  const task = await s09.getAttribute("data-task-id");
  await s09.getByTestId("review-link").click();
  const panel = page.getByTestId("review-panel");
  await expect(panel.getByTestId("flag-ZERO_WHERE_HISTORY")).toBeVisible();
  await panel.getByTestId("panel-approve").click();

  const dialog = page.getByTestId("approve-dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByTestId("approve-confirm").click();
  await expect(dialog.getByTestId("approve-problem")).toBeVisible();

  await dialog.getByTestId("reason-PLANT_SHUTDOWN").click();
  await dialog.getByTestId("approve-justification").fill("Shut");
  await dialog.getByTestId("approve-confirm").click();
  await expect(dialog.getByTestId("approve-problem")).toBeVisible();

  const why = "DG set idle all April: grid supply was stable, log book checked with site.";
  await dialog.getByTestId("approve-justification").fill(why);
  await dialog.getByTestId("approve-confirm").click();
  await expect(dialog).toBeHidden();
  await expect(page.locator(`[data-task-id="${task}"]`)).toHaveCount(0);

  // The reason and justification travel with the record.
  const detail = await (await page.request.get(`/api/esg/review/${task}`)).json();
  expect(detail.record.approvalReasonCode).toBe("PLANT_SHUTDOWN");
  expect(detail.record.approvalJustification).toBe(why);
  expect(detail.anomalies.some((a: any) => a.rule === "ZERO_WHERE_HISTORY" && a.status === "OVERRIDDEN")).toBe(true);

  await page.goto(`/review/${task}`);
  await expect(page.getByTestId("approval-reason")).toContainText("Plant shutdown");
  await expect(page.getByTestId("approval-reason")).toContainText(why);
  await expect(page.getByTestId("flag-ZERO_WHERE_HISTORY").getByTestId("flag-overridden")).toBeVisible();

  expect(errors).toEqual([]);
});

test("data quality shows the flags on entries and the thresholds behind them", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);
  await page.goto("/quality");

  await page.getByTestId("tab-flags").click();
  await expect(page.getByTestId("anomaly-table")).toBeVisible();
  await expect(page.locator('[data-testid="an-row-ORDER_OF_MAGNITUDE"][data-site="KTW-S07"]')).toBeVisible();

  await page.getByTestId("tab-thresholds").click();
  await expect(page.getByTestId("threshold-table")).toBeVisible();
  await expect(page.locator('[data-testid^="th-row-"]')).toHaveCount(13);
  await page.getByTestId("th-edit-ZSCORE_HISTORY").click();
  await expect(page.getByTestId("threshold-dialog")).toBeVisible();
  await page.keyboard.press("Escape");

  expect(errors).toEqual([]);
});

test("each tenant sees only its own flagged values", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.pageLead);
  await openQueue(page);

  const s07 = row(page, "ELEC_GRID_KWH", "PAGE-S07");
  await expect(s07).toHaveAttribute("data-worst", "BLOCK");
  await expect(s07.getByTestId("row-value")).toContainText("390.3");
  await expect(page.locator('[data-site^="KTW-"]')).toHaveCount(0);

  expect(errors).toEqual([]);
});
