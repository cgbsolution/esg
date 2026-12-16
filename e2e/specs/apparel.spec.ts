import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { USERS, signIn, watchErrors } from "../helpers";

// WS4 acceptance, in the browser.
// 1. The synthetic Higg FEM sample filed five facilities for review; importing it again changes
//    nothing; accepting a verified facility sets the supplier's Scope 3 and, the year being issued,
//    asks for a restatement.
// 2. A supplier product that is not on the uploaded ZDHC list is flagged, appears in the supplier's
//    findings and contradicts its "Yes" to MRSL conformance in the review of its answers.
// 3. A supplier wastewater result above the ZDHC limit fails and becomes a Wastewater finding.
// (Switching the apparel flag off, and every company boundary, are covered in tests/esg/test_apparel.py.)

test.describe.configure({ mode: "serial" });
const FIRST_LOAD = { timeout: 60_000 };

test("Higg FEM: five facilities wait for review, a re-import changes nothing, a verified one sets Scope 3", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.procurement);
  await page.goto("/value-chain/higg");
  await expect(page.getByTestId("higg-table")).toBeVisible(FIRST_LOAD);
  await expect(page.getByTestId("higg-row")).toHaveCount(5);
  await expect(page.getByTestId("higg-waiting")).toContainText("5");
  await expect(page.getByTestId("higg-verified")).toHaveCount(3);

  // the same export again: nothing new to review
  const dl = page.waitForEvent("download");
  await page.getByTestId("higg-sample").click();
  const sample = await dl;
  expect(sample.suggestedFilename()).toBe("higg-fem-sample.csv");
  await page.getByTestId("higg-file").setInputFiles({ name: sample.suggestedFilename(), mimeType: "text/csv", buffer: readFileSync(await sample.path()) });
  await page.getByTestId("higg-upload").click();
  await expect(page.getByTestId("higg-import-result")).toContainText("5 unchanged since the last import", FIRST_LOAD);
  await expect(page.getByTestId("higg-row")).toHaveCount(5);

  // accept the verified knit-fabric facility
  const row = page.locator('[data-testid="higg-row"][data-higg="HG-DEMO-10001"]');
  await row.getByTestId("higg-open").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Demo Knit Fabrics Unit 1");
  await expect(dialog).toContainText("Share of the facility's output for you: 40.0%");
  await dialog.getByTestId("higg-accept").click();
  await expect(dialog.getByTestId("higg-done")).toContainText("Supplier Scope 3 for FY 2025-26");
  await expect(dialog.getByTestId("higg-done")).toContainText("restatement");
  await expect(dialog.getByTestId("higg-accept")).toHaveCount(0);
  await dialog.getByTestId("higg-close").click();
  await expect(page.getByTestId("higg-row")).toHaveCount(4);

  // the facility map shows the share used
  await page.getByTestId("tab-higg-facilities").click();
  const fac = page.locator('[data-testid="higg-facility"][data-higg="HG-DEMO-10001"]');
  await expect(fac.getByTestId("higg-share")).toHaveValue("40");
  expect(errors).toEqual([]);
});

test("ZDHC: a product not on the list is flagged, becomes a finding and contradicts the MRSL answer", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);
  await page.goto("/chemistry");
  await page.getByTestId("tab-zdhc").click();
  await expect(page.getByTestId("zl-current")).toContainText("not a ZDHC Gateway export", FIRST_LOAD);
  await expect(page.locator('[data-testid="zdhc-limit"][data-parameter="COD"]')).toContainText("150");

  await page.getByTestId("tab-suppliers").click();
  const mill = page.locator('[data-testid="supplier-chem-row"][data-partner="VCP-001"]');
  await expect(mill).toBeVisible(FIRST_LOAD);
  await mill.getByTestId("supplier-chem-open").click();
  const detail = page.getByTestId("supplier-chem-detail");
  await expect(detail.locator('[data-testid="supplier-chem-line"][data-conformance="NOT_FOUND"]')).toContainText("Demo Fixing Agent FX-9");
  await expect(detail.getByTestId("not-found")).toHaveCount(1);
  await expect(detail.locator('[data-testid="supplier-finding"][data-source="ZDHC"]')).toContainText("Chemical management");

  // a new product for the yarn spinner, screened
  await page.locator('[data-testid="supplier-chem-row"][data-partner="VCP-036"]').getByTestId("supplier-chem-open").click();
  const yarn = page.getByTestId("supplier-chem-detail");
  await expect(yarn).toContainText("VCP-036");
  await yarn.getByTestId("sc-product").fill("Unlisted Levelling Agent LV-3");
  await yarn.getByTestId("sc-formulator").fill("Demo Speciality Chem (demo)");
  await yarn.getByTestId("sc-add").click();
  await expect(yarn.locator('[data-testid="supplier-chem-line"]', { hasText: "Unlisted Levelling Agent LV-3" })).toBeVisible();
  await yarn.getByTestId("supplier-screen").click();
  await expect(yarn.getByTestId("supplier-screen-result")).toContainText("1 finding");
  await expect(yarn.locator('[data-testid="supplier-chem-line"][data-conformance="NOT_FOUND"]')).toContainText("Unlisted Levelling Agent LV-3");

  // the wastewater test with COD above the limit
  await yarn.getByTestId("ww-date").fill("2025-10-02");
  await yarn.getByTestId("ww-lab").fill("Demo Environmental Lab (demo)");
  await yarn.getByTestId("ww-value-0").fill("210");
  await yarn.getByTestId("ww-save").click();
  await expect(yarn.getByTestId("supplier-ww-saved")).toContainText("Above the ZDHC limit: COD");
  await expect(yarn.locator('[data-testid="supplier-ww-row"][data-parameter="COD"][data-passed="0"]')).toBeVisible();
  await expect(yarn.locator('[data-testid="supplier-finding"][data-area="Wastewater"]')).toContainText("COD 210");

  // the reviewer of the yarn spinner's answers sees both contradictions
  await signIn(page, USERS.procurement);
  await page.goto("/value-chain/supplier-answers");
  const answers = page.locator('[data-testid="supplier-answer-row"][data-partner="VCP-036"]');
  await expect(answers).toBeVisible(FIRST_LOAD);
  await answers.getByRole("link").click();
  await expect(page.getByTestId("rv-MRSL_CONFORMANCE").locator('[data-rule="AUDIT_CONTRADICTION"]')).toContainText("ZDHC screening");
  await expect(page.getByTestId("rv-WASTEWATER_COMPLIANT").locator('[data-rule="AUDIT_CONTRADICTION"]')).toContainText("COD 210");
  expect(errors).toEqual([]);
});
