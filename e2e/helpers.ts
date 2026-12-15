import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";

// The demo password lives in the seed generator; read it rather than copy it.
export const PASSWORD = /^PASSWORD = "([^"]+)"/m.exec(readFileSync(join(__dirname, "..", "..", "api", "seed", "esg_demo", "generate.py"), "utf8"))![1];

export const USERS = {
  lead: "sustainability.lead@ktw.demo",
  admin: "esg.admin@ktw.demo",
  exec: "cfo@ktw.demo",
  checker: "checker.co@ktw.demo",
  contributor: "contributor.co@ktw.demo",
  procurement: "procurement.owner@ktw.demo",
  pageAdmin: "esg.admin@page.demo",
  pageLead: "sustainability.lead@page.demo",
};

/** Sign in through the real form and wait for the first portal page. */
export async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.locator('input[type="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: /^sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60_000 });
  await expect(page.locator("#content")).toBeVisible();
}

/** Collects page errors and console errors for the whole test. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`${new URL(page.url()).pathname}: ${m.text().slice(0, 300)}`);
  });
  return errors;
}
