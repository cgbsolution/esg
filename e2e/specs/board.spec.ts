import { expect, test } from "@playwright/test";
import { USERS, signIn, watchErrors } from "../helpers";

// WS5 acceptance, in the browser.
// 1. The board paper for the seed year says absolute up, intensity down; the activity and intensity
//    effects add up to the change; every tile shows its target or says it has none; the production
//    basis adds a site-mix effect; the board pack downloads and is listed with its hash.
// 2. An AI rewording that keeps every number is shown with its badge (the offline provider).
// 3. A plant head sees the same split for their own site.
// (A rewording with a made-up number is rejected in tests/esg/test_board_api.py, where the AI's
// answer can be replaced.)

test.describe.configure({ mode: "serial" });
const FIRST_LOAD = { timeout: 60_000 };
const FY = "FY 2025-26";

test("board paper: absolute up, intensity down, targets on every tile, pack downloads", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.exec);
  await page.goto(`/dashboard?fy=${encodeURIComponent(FY)}`);
  const narrative = page.getByTestId("board-narrative");
  await expect(narrative).toBeVisible(FIRST_LOAD);
  await expect(narrative).toHaveAttribute("data-shown", "TEMPLATE");
  const text = await page.getByTestId("narrative-text").innerText();
  expect(text).toMatch(/^Scope 1\+2 emissions rose [\d.]+ % to [\d,.]+ tCO2e in FY 2025-26, while intensity per ₹ crore of turnover fell [\d.]+ %\./);

  // activity + intensity = change (the table rows carry the unrounded-to-1dp values)
  const why = page.getByTestId("why-it-moved");
  await expect(why.getByTestId("waterfall")).toBeVisible();
  const act = Number(await why.getByTestId("effect-activity").locator("td").last().getAttribute("data-value"));
  const int = Number(await why.getByTestId("effect-intensity").locator("td").last().getAttribute("data-value"));
  expect(act).toBeGreaterThan(0);
  expect(int).toBeLessThan(0);
  const rows = why.getByTestId("effects-table").locator("tbody tr");
  const num = async (i: number) => Number((await rows.nth(i).locator("td").last().innerText()).replace(/[,+]/g, ""));
  const before = await num(0);
  const after = await num(3);
  expect(Math.abs(before + act + int - after)).toBeLessThanOrEqual(Math.abs(after - before) * 0.0001 + 0.1);

  // every tile has its target line: a status with the glide path, or "no target"
  for (const kpi of ["GHG_S12_LB_TCO2E", "ENERGY_TOTAL_GJ", "WATER_CONSUMPTION_KL", "WASTE_TOTAL_T", "GHG_S3_TOTAL", "RE_ELECTRICITY_PCT",
    "WATER_WITHDRAWAL_KL", "LTIFR", "WOMEN_PCT", "WAGE_COMPLIANCE_PCT"]) {
    const tile = page.getByTestId(`tile-${kpi}`).first();
    await expect(tile).toBeVisible();
    await expect(tile.getByTestId("tile-target").or(tile.getByTestId("target-none"))).toBeVisible();
  }
  await expect(page.getByTestId("tile-GHG_S12_LB_TCO2E").getByTestId("tile-target")).toContainText("Glide path FY 2025-26");
  await expect(page.getByTestId("tile-LTIFR")).toContainText(/\d\.\d\d per mn h/);
  await expect(page.getByTestId("water-sources").locator("[data-source]")).toHaveCount(4);

  // intensity per piece on the tiles
  await page.getByRole("combobox", { name: "Intensity shown on the tiles" }).click();
  await page.getByRole("option", { name: "Intensity per piece" }).click();
  await expect(page.getByTestId("tile-GHG_S12_LB_TCO2E").getByTestId("tile-intensity")).toHaveAttribute("data-variant", "PIECE");

  // by production, site by site: a site-mix effect appears
  await page.getByTestId("basis-toggle").locator('[data-basis="PRODUCTION"]').click();
  await expect(page.getByTestId("why-it-moved").getByTestId("effect-mix")).toBeVisible(FIRST_LOAD);

  // the pack
  const dl = page.waitForEvent("download");
  await page.getByTestId("pack-download").click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe("board-pack-FY2025-26.pdf");
  await expect(page.getByTestId("board-packs").locator("li")).not.toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a rewording that keeps every number is shown with its badge", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);
  await page.goto(`/dashboard?fy=${encodeURIComponent(FY)}`);
  const narrative = page.getByTestId("board-narrative");
  await expect(narrative).toBeVisible(FIRST_LOAD);
  await page.getByTestId("polish-button").click();
  await expect(narrative).toHaveAttribute("data-shown", "POLISHED");
  await expect(narrative).toContainText("AI-reworded, numbers checked");
  await expect(page.getByTestId("narrative-text")).toContainText("went up");
  expect(errors).toEqual([]);
});

test("a plant head sees the split for their own site", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, "planthead.s01@ktw.demo");
  await page.goto(`/dashboard/plant?fy=${encodeURIComponent(FY)}`);
  const card = page.getByTestId("site-why");
  await expect(card).toBeVisible(FIRST_LOAD);
  await expect(card.getByTestId("waterfall")).toBeVisible();
  await expect(card.getByTestId("effect-activity")).toBeVisible();
  await expect(card.getByTestId("effect-intensity")).toBeVisible();
  expect(errors).toEqual([]);
});
