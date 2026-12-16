import { expect, test } from "@playwright/test";
import { USERS, signIn, watchErrors } from "../helpers";

// One period control in the header, kept in the address, no second FY picker on any page.

const header = (page: import("@playwright/test").Page) => page.locator("header").getByTestId("period-control");

test("year pages share the header period and keep it in the address", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);

  for (const path of ["/scope3", "/brsr", "/frameworks", "/calculations", "/value-chain", "/dashboard"]) {
    await page.goto(path);
    await expect(header(page)).toBeVisible();
    // Exactly one financial-year picker on the screen: the header's.
    await expect(page.getByRole("combobox", { name: "Financial year" })).toHaveCount(1);
  }

  await page.goto("/scope3");
  const fy = header(page).getByRole("combobox", { name: "Financial year" });
  const before = (await fy.textContent())?.trim();
  await fy.click();
  const other = page.getByRole("option").filter({ hasNotText: before ?? "" }).first();
  const chosen = (await other.textContent())!.trim();
  await other.click();
  await expect(page).toHaveURL(new RegExp(`fy=${chosen.replace("FY ", "").replace("-", "-")}`));
  await expect(fy).toHaveText(chosen);

  // The choice follows to the next page, and the address carries it so the link can be shared.
  await page.getByTestId("stage-nav").getByRole("link", { name: "Report" }).click();
  await expect(page).toHaveURL(/\/brsr\?.*fy=/);
  await expect(header(page).getByRole("combobox", { name: "Financial year" })).toHaveText(chosen);

  // A shared link opens on the period it names.
  const link = page.url();
  const fresh = await page.context().newPage();
  await fresh.goto(link);
  await expect(header(fresh).getByRole("combobox", { name: "Financial year" })).toHaveText(chosen);

  expect(errors).toEqual([]);
});

test("month pages show a month; pages without a period show no control", async ({ page }) => {
  await signIn(page, USERS.lead);
  await page.goto("/close");
  await expect(header(page).getByRole("combobox", { name: "Month" })).toBeVisible();
  await page.goto("/factors");
  await expect(page.getByTestId("period-control")).toHaveCount(0);
});

test("comparison pages say what they compare with, defaulting to the year before", async ({ page }) => {
  await signIn(page, USERS.lead);
  await page.goto("/dashboard");
  const fy = (await header(page).getByRole("combobox", { name: "Financial year" }).textContent())!.trim();
  const start = Number(fy.slice(3, 7));
  const prev = `FY ${start - 1}-${String(start % 100).padStart(2, "0")}`;
  await expect(page.getByTestId("compare-with")).toContainText("Compare with");
  await expect(page.getByRole("combobox", { name: "Compare with" })).toHaveText(prev);
  // the older KPI row, or the board paper (WS5) when ff_board_v2 is on
  await expect(page.getByText(new RegExp(`^(Headline KPIs|Board paper) · ${fy} vs ${prev}$`))).toBeVisible();
});

test("the Overview keeps the large month cards and no second strip", async ({ page }) => {
  await signIn(page, USERS.lead);
  await page.goto("/");
  await expect(page.getByTestId("year-strip-large")).toBeVisible();
  await expect(page.getByTestId("year-strip")).toHaveCount(0);
});
