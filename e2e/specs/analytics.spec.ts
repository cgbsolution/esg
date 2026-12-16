import { expect, test, type Page } from "@playwright/test";
import { USERS, signIn, watchErrors } from "../helpers";

// WS8 acceptance, in the browser.
// 1. The abatement cost curve runs cheapest first, and a new project lands on it.
// 2. A scenario with no project and no change keeps every year at the base run's figure; one with
//    a project saves, recomputes to the same hash, goes into the board pack and compares side by side.
// 3. Copilot answers "Why did Scope 2 at S05 rise" from look-ups, citing the run hash and the records,
//    with nothing taken out.
// 4. Peer benchmarks stay out of the menu until a cited figure exists.
// The flows add data, so they run in order.

test.describe.configure({ mode: "serial" });
// The other worker's connector upload can hold the API for a while; first loads wait longer.
const FIRST_LOAD = { timeout: 60_000 };

async function costs(page: Page): Promise<number[]> {
  const bars = page.getByTestId("macc-bar");
  await expect(bars.first()).toBeVisible(FIRST_LOAD);
  return (await bars.evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-cost")))));
}

test("cost curve runs cheapest first and takes a new project", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);
  await page.goto("/analytics/macc");
  await expect(page.getByTestId("page-nav").getByRole("link", { name: "Abatement cost curve" })).toHaveAttribute("aria-current", "page", FIRST_LOAD);
  const before = await costs(page);
  expect(before.length).toBeGreaterThan(3);
  expect([...before].sort((a, b) => a - b)).toEqual(before);
  await expect(page.getByTestId("macc-count")).toHaveText(String(before.length));

  await page.getByTestId("project-add").click();
  await page.getByTestId("p-name").fill("E2E compressed-air leak programme");
  await page.getByTestId("p-annualAbatement").fill("40");
  await page.getByTestId("p-capexInr").fill("600000");
  await page.getByTestId("p-opexDeltaInr").fill("-20000");
  await page.getByTestId("p-save").click();
  await expect(page.getByTestId("macc-count")).toHaveText(String(before.length + 1));
  const after = await costs(page);
  expect([...after].sort((a, b) => a - b)).toEqual(after);
  await expect(page.getByTestId("project-row").filter({ hasText: "E2E compressed-air leak programme" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a scenario with nothing switched on is the base run; a saved one reproduces and compares", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);
  await page.goto("/analytics/scenarios");
  await expect(page.getByTestId("scenario-row").first()).toBeVisible(FIRST_LOAD);
  await page.getByTestId("scenario-new").click();
  const builder = page.getByTestId("scenario-builder");
  await expect(builder.getByTestId("sc-preview-hash")).toBeVisible(FIRST_LOAD);

  // Zero projects, zero growth, a flat grid: every year equals the base year.
  const rows = builder.getByTestId("scenario-year");
  await expect(rows.first()).toBeVisible();
  const s12 = await rows.evaluateAll((els) => els.map((e) => e.querySelector('[data-series="S12_LB"]')?.textContent));
  expect(s12.length).toBeGreaterThan(3);
  expect(new Set(s12).size).toBe(1);
  const zeroHash = await builder.getByTestId("sc-preview-hash").textContent();

  await builder.locator('[data-testid="sc-project"][data-code="P-001"]').click();
  await expect(builder.getByTestId("sc-preview-hash")).not.toHaveText(zeroHash ?? "");
  await builder.getByTestId("sc-name").fill("E2E solar only");
  await builder.getByTestId("sc-save").click();
  await page.waitForURL(/\/analytics\/scenarios\/[^/]+$/);
  await expect(page.getByTestId("scenario-reproduced")).toHaveAttribute("data-ok", "yes");
  await expect(page.getByTestId("scenario-run-hash")).toHaveText(/^[0-9a-f]{12}$/);
  const pack = page.getByTestId("scenario-boardpack");
  await expect(pack).toHaveAttribute("aria-checked", "false");
  await pack.click();
  await expect(pack).toHaveAttribute("aria-checked", "true");
  await page.reload();
  await expect(page.getByTestId("scenario-boardpack")).toHaveAttribute("aria-checked", "true");

  await page.goto("/analytics/scenarios");
  await page.getByTestId("scenario-row").filter({ hasText: "E2E solar only" }).getByTestId("scenario-pick").click();
  await page.getByTestId("scenario-row").filter({ hasText: "Approved plan to 2030" }).getByTestId("scenario-pick").click();
  await page.getByTestId("scenario-compare").click();
  await expect(page.getByTestId("compare-col")).toHaveCount(2);
  await expect(page.getByTestId("compare-table")).toContainText("Recomputes to the same hash");
  await expect(page.getByTestId("compare-table").getByText("No", { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Copilot cites the run hash and the records for a Scope 2 rise", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);
  await page.goto("/copilot");
  const first = page.getByTestId("copilot-suggestion").first();
  await expect(first).toContainText("S05", FIRST_LOAD);
  await first.click();
  const turn = page.getByTestId("copilot-turn").first();
  await expect(turn).toBeVisible({ timeout: 30_000 });
  await expect(turn.getByTestId("copilot-answer")).toContainText("KTW-S05");
  await expect(turn.locator('[data-testid="copilot-cite"][data-kind="run"]').first()).toBeVisible();
  await expect(turn.locator('[data-testid="copilot-cite"][data-kind="record"]').first()).toBeVisible();
  await expect(turn.getByTestId("copilot-unverified")).toHaveCount(0);

  await page.getByTestId("copilot-input").fill("How many of our suppliers are still on spend-based figures?");
  await page.getByTestId("copilot-ask").click();
  await expect(page.getByTestId("copilot-turn")).toHaveCount(2, { timeout: 30_000 });
  await expect(page.getByTestId("copilot-conversations").locator("li").first()).toContainText("2 questions");

  const result = turn.locator('[data-testid="copilot-cite"][data-kind="result"]').first();
  await result.click();
  await page.waitForURL(/\/lineage\//);
  expect(errors).toEqual([]);
});

test("peer benchmarks appear in the menu once a cited figure exists", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.admin);
  await page.goto("/benchmarks");
  await expect(page.getByText("No cited benchmark yet")).toBeVisible(FIRST_LOAD);
  await expect(page.getByTestId("page-nav").getByRole("link", { name: "Peer benchmarks" })).toHaveCount(0);

  await page.getByTestId("bench-add").click();
  await page.getByRole("combobox", { name: "Metric" }).click();
  await page.getByRole("option", { name: "Scope 1 emissions", exact: true }).click();
  await page.getByTestId("b-value").fill("1234.5");
  await page.getByTestId("b-periodLabel").fill("FY 2024-25");
  await page.getByTestId("b-peerSet").fill("Example set: listed apparel makers filing BRSR, for this test only");
  await page.getByTestId("b-publisher").fill("Example Publisher");
  await page.getByTestId("b-title").fill("Example benchmark report for tests");
  await page.getByTestId("b-locator").fill("Table 1");
  await page.getByTestId("b-save").click();

  await expect(page.getByTestId("bench-row")).toHaveCount(1);
  await expect(page.getByTestId("bench-citation")).toContainText("Example Publisher");
  await expect(page.getByTestId("bench-unchecked")).toBeVisible();
  // The person who entered it cannot also check it against the source.
  await expect(page.getByTestId("bench-check")).toHaveCount(0);
  await expect(page.getByTestId("page-nav").getByRole("link", { name: "Peer benchmarks" })).toBeVisible();
  expect(errors).toEqual([]);
});
