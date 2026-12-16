import { expect, test, type Page } from "@playwright/test";
import { USERS, signIn, watchErrors } from "../helpers";

// Accessibility (WS9): the review queue works from the keyboard, and severity chips meet WCAG AA
// contrast (4.5:1 for their small text), measured from the colours the browser actually renders.

/** Contrast of each rendered matching element's text against its own background, flattened onto the page.
 *  Copies hidden by the layout (the compact view's chips) are not what anyone reads, so they are skipped. */
async function contrasts(page: Page, selector: string): Promise<{ text: string; ratio: number }[]> {
  return page.locator(`${selector}:visible`).evaluateAll((els) => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 1;
    const cx = cv.getContext("2d", { willReadFrequently: true })!;
    const rgba = (c: string): number[] => {
      cx.clearRect(0, 0, 1, 1);
      cx.fillStyle = "#000";
      cx.fillStyle = c; // the canvas parses any CSS colour, oklch included
      cx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const over = (top: number[], under: number[]) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3]));
    const lum = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    return els.map((el) => {
      // background: this element's, over its ancestors', over white
      const layers: number[][] = [];
      for (let n: Element | null = el; n; n = n.parentElement) layers.push(rgba(getComputedStyle(n).backgroundColor));
      let bg = [255, 255, 255];
      for (const l of layers.reverse()) bg = over(l, bg);
      const fg = over(rgba(getComputedStyle(el).color), bg);
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      return { text: (el.textContent ?? "").trim(), ratio: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100 };
    });
  });
}

test("the review queue works from the keyboard", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, USERS.lead);
  await page.goto("/review");
  const links = page.getByTestId("review-link");
  await expect(links.nth(1)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("review-keys")).toContainText("Enter opens one");

  await links.first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(links.nth(1)).toBeFocused();
  await page.keyboard.press("j");
  await expect(links.nth(2)).toBeFocused();
  await page.keyboard.press("k");
  await page.keyboard.press("ArrowUp");
  await expect(links.first()).toBeFocused();

  // X selects the focused row (rows the person submitted themselves cannot be selected)
  const row = page.locator("tr[data-task-id]").filter({ has: page.locator('[data-testid="select-row"]:not([disabled])') }).first();
  await row.getByTestId("review-link").focus();
  await page.keyboard.press("x");
  await expect(row.getByTestId("select-row")).toHaveAttribute("data-state", "checked");
  await expect(page.getByTestId("bulk-bar")).toBeVisible();
  await page.keyboard.press("x");
  await expect(row.getByTestId("select-row")).toHaveAttribute("data-state", "unchecked");

  // Enter opens the item; Escape closes it again
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("panel-full")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("panel-full")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("severity chips meet WCAG AA contrast", async ({ page }) => {
  await signIn(page, USERS.lead);
  const measured: { where: string; text: string; ratio: number }[] = [];

  await page.goto("/review");
  await expect(page.locator('[data-testid="chip-block"]:visible').first()).toBeVisible({ timeout: 60_000 });
  for (const sel of ['[data-testid="chip-block"]', '[data-testid="chip-warn"]', '[data-testid="review-chips"] button']) {
    for (const c of await contrasts(page, sel)) measured.push({ where: `/review ${sel}`, ...c });
  }
  await page.goto("/quality");
  await page.getByTestId("tab-rules").click();
  await expect(page.getByTestId("dq-rules")).toBeVisible({ timeout: 60_000 });
  for (const c of await contrasts(page, '[data-testid="dq-rules"] tbody td:nth-child(2) > *')) measured.push({ where: "/quality rules", ...c });

  expect(measured.length).toBeGreaterThan(5);
  const low = measured.filter((m) => m.ratio < 4.5);
  expect(low, JSON.stringify(low)).toEqual([]);
});
