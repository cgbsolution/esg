import { devices, expect, request as apiRequest, test, type Browser, type Page } from "@playwright/test";
import { PASSWORD, USERS, signIn, watchErrors } from "../helpers";

// WS7 acceptance: a campaign is created and launched; the supplier opens the
// emailed link on a phone, switches to Kannada and saves part of the answers;
// comes back later with a new link, submits with evidence and attestation; the
// answers reach the reviewer, who sends one back with a comment; the supplier
// sees the comment and submits again.
//
// Emails are held in the local outbox (nothing is sent on a demo), so the links
// are read from it as the ESG admin. Run against a throwaway copy of the demo
// database: the test adds a contact and a campaign.

const CATEGORY_LABEL: Record<string, string> = {
  FABRIC_MILL: "Fabric mill", YARN: "Yarn", ELASTIC_TRIMS: "Elastics & trims", PACKAGING: "Packaging", LOGISTICS: "Logistics",
};
const KANNADA = /[ಀ-೿]/;
const pdf = (text: string) => ({
  name: `${text.replace(/\W+/g, "-")}.pdf`, mimeType: "application/pdf",
  buffer: Buffer.from(`%PDF-1.4\n% ${text}\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`),
});

async function adminApi(baseURL: string) {
  const ctx = await apiRequest.newContext({ baseURL });
  const r = await ctx.post("/api/session/login", { data: { email: USERS.admin, password: PASSWORD } });
  expect(r.ok()).toBeTruthy();
  return ctx;
}

/** The sign-in link in the newest held email of this kind to this address, as a path on this site. */
async function linkFor(baseURL: string, to: string, template: string, after?: string): Promise<string> {
  const admin = await adminApi(baseURL);
  let path = "";
  await expect.poll(async () => {
    const list = await (await admin.get("/api/esg/admin/outbox?limit=200")).json();
    const m = list.messages.find((x: any) => x.to === to && x.template === template && x.id !== after);
    if (!m) return "";
    const body = (await (await admin.get(`/api/esg/admin/outbox/${m.id}`)).json()).body as string;
    const hit = /\/esg-supplier\/signin\?t=sl_[A-Za-z0-9_-]+/.exec(body);
    path = hit ? hit[0] : "";
    return path;
  }, { timeout: 20_000 }).not.toBe("");
  await admin.dispose();
  return path;
}

async function phone(browser: Browser, baseURL: string) {
  const ctx = await browser.newContext({ ...devices["Pixel 7"], baseURL });
  return { ctx, page: await ctx.newPage() };
}

async function saved(page: Page) {
  await expect(page.getByTestId("sp-save-state")).toHaveAttribute("data-state", "saved");
}

async function answer(page: Page, code: string, value: string) {
  await page.getByTestId(`sp-input-${code}`).fill(value);
}

test("supplier campaign: phone, Kannada, partial save, evidence, return and resubmit", async ({ page, browser }, info) => {
  test.setTimeout(300_000);
  const baseURL = String(info.project.use.baseURL ?? "http://localhost:3031");
  const errors = watchErrors(page);
  const stamp = Date.now().toString(36);
  const email = `e2e.${stamp}@supplier.example`;

  // ── the company: a contact for a partner not asked yet, then a campaign ──
  await signIn(page, USERS.lead);
  const partners = await (await page.request.get("/api/esg/value-chain/partners?flag=NOT_SENT")).json();
  const partner = partners.items[0];
  expect(partner, "a partner of this year with no questionnaire").toBeTruthy();

  await page.goto("/value-chain/campaigns");
  await page.getByTestId("tab-contacts").click();
  await page.getByTestId("add-contact").click();
  const dlg = page.getByRole("dialog");
  await dlg.getByRole("combobox", { name: "Partner" }).click();
  await page.getByRole("option", { name: partner.name, exact: true }).first().click();
  await dlg.getByLabel("Name").fill("Lakshmi Narayan");
  await dlg.getByLabel("Email").fill(email);
  await dlg.getByRole("button", { name: "Add contact" }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByText(email)).toBeVisible();

  await page.getByRole("tab", { name: /Campaigns/ }).click();
  await page.getByTestId("new-campaign").click();
  const due = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  await page.getByTestId("cam-name").fill(`E2E request ${stamp}`);
  await page.getByTestId("cam-due").fill(due);
  await page.getByRole("dialog").getByRole("combobox", { name: "Partners" }).click();
  await page.getByRole("option", { name: "All partners" }).click();
  await page.getByRole("dialog").getByRole("combobox", { name: "Category" }).click();
  await page.getByRole("option", { name: CATEGORY_LABEL[partner.category] ?? partner.category, exact: true }).click();
  await page.getByTestId("cam-preview-btn").click();
  await expect(page.getByTestId("cam-preview")).toContainText(partner.name);
  await page.getByTestId("cam-create").click();
  await page.waitForURL(/\/value-chain\/campaigns\/[^/]+$/);
  await page.getByTestId("cam-launch").click();
  await expect(page.getByTestId("cam-launched")).toContainText("1 new request");
  await expect(page.getByTestId("board-NOT_OPENED")).toContainText("1");

  // ── the supplier, on a phone: the invitation link, Kannada, part of the answers ──
  const invite = await linkFor(baseURL, email, "supplier.invite");
  let s = await phone(browser, baseURL);
  await s.page.goto(invite);
  await expect(s.page.getByTestId("sp-questionnaire")).toBeVisible();
  await expect(s.page.getByTestId("sp-section-title")).toHaveAttribute("data-code", "ENV");
  await s.page.getByTestId("sp-lang").click();
  await s.page.getByRole("option", { name: "ಕನ್ನಡ" }).click();
  await expect(s.page.getByTestId("sp-section-title")).toHaveText(KANNADA);
  await expect(s.page.getByTestId("sp-next")).toHaveText(KANNADA);
  await expect(s.page.getByTestId("sp-translation-note")).toBeVisible();
  await answer(s.page, "S1S2_TCO2E", "1234.5");
  await saved(s.page);
  await expect(s.page.getByTestId("sp-state")).toHaveAttribute("data-state", "IN_PROGRESS");
  await s.ctx.close();

  // ── later, on a new session: a fresh link from the sign-in page; the answer is still there ──
  s = await phone(browser, baseURL);
  await s.page.goto("/esg-supplier/signin");
  await s.page.getByTestId("sp-email").fill(email);
  await s.page.getByTestId("sp-send-link").click();
  await expect(s.page.getByTestId("sp-link-sent")).toBeVisible();
  const again = await linkFor(baseURL, email, "supplier.sign_in");
  await s.page.goto(again);
  await expect(s.page.getByTestId("sp-home")).toBeVisible();
  const mine = s.page.getByTestId("sp-request").first();
  await expect(mine.getByTestId("sp-state")).toHaveAttribute("data-state", "IN_PROGRESS");
  await expect(mine).toHaveText(KANNADA); // the language followed the contact
  await mine.click();
  await expect(s.page.getByTestId("sp-questionnaire")).toBeVisible();
  await expect(s.page.getByTestId("sp-next")).toHaveText(KANNADA);
  await expect(s.page.getByTestId("sp-input-S1S2_TCO2E")).toHaveValue("1234.5");
  // The used link does not work twice.
  const other = await phone(browser, baseURL);
  await other.page.goto(again);
  await expect(other.page.getByTestId("sp-notice")).toBeVisible();
  await other.ctx.close();

  // Energy and emissions, with the inventory as evidence.
  await s.page.getByTestId("sp-file-S1S2_TCO2E").setInputFiles(pdf(`GHG inventory ${stamp}`));
  await expect(s.page.getByTestId("sp-evidence-S1S2_TCO2E")).toBeVisible();
  await s.page.getByTestId("sp-no-S1S2_VERIFIED").click();
  await answer(s.page, "SHARE_OUTPUT_PCT", "40");
  await answer(s.page, "RENEWABLE_PCT", "12");
  await saved(s.page);
  await s.page.getByTestId("sp-next").click();
  // Water and waste.
  await expect(s.page.getByTestId("sp-section-title")).toHaveAttribute("data-code", "WATER");
  await answer(s.page, "WATER_KL", "5200");
  await s.page.getByTestId("sp-next").click();
  // Chemicals: no wet processing, so the wastewater question does not apply.
  await expect(s.page.getByTestId("sp-section-title")).toHaveAttribute("data-code", "CHEM");
  await s.page.getByTestId("sp-no-HAS_ETP").click();
  await expect(s.page.getByTestId("sp-q-WASTEWATER_COMPLIANT")).toHaveCount(0);
  await s.page.getByTestId("sp-no-MRSL_CONFORMANCE").click();
  await s.page.getByTestId("sp-detail-MRSL_CONFORMANCE").fill("Two dye auxiliaries are being replaced by conforming ones this quarter.");
  await s.page.getByTestId("sp-next").click();
  // Labour practices.
  await expect(s.page.getByTestId("sp-section-title")).toHaveAttribute("data-code", "LAB");
  await answer(s.page, "LTIFR", "0.8");
  await answer(s.page, "WOMEN_PCT", "46");
  await s.page.getByTestId("sp-yes-MIN_WAGE_ALL").click();
  await s.page.getByTestId("sp-yes-CHILD_FORCED_POLICY").click();
  await s.page.getByTestId("sp-file-CHILD_FORCED_POLICY").setInputFiles(pdf(`Labour policy ${stamp}`));
  await expect(s.page.getByTestId("sp-evidence-CHILD_FORCED_POLICY")).toBeVisible();
  await s.page.getByTestId("sp-yes-GRIEVANCE").click();
  await saved(s.page);
  await s.page.getByTestId("sp-to-summary").click();

  // Attest and submit.
  await expect(s.page.getByTestId("sp-all-ready")).toBeVisible();
  await s.page.getByTestId("sp-attest-name").fill("Lakshmi Narayan");
  await s.page.getByTestId("sp-attest-designation").fill("EHS Manager");
  await s.page.getByTestId("sp-attest-agree").click();
  await s.page.getByTestId("sp-submit").click();
  await expect(s.page.getByTestId("sp-submitted")).toBeVisible();
  await expect(s.page.getByTestId("sp-questionnaire")).toHaveAttribute("data-state", "SUBMITTED");

  // ── the reviewer sends the water figure back ──
  const comment = "Please give the figure from the borewell meter log, not the estimate.";
  await page.goto("/value-chain/supplier-answers");
  const row = page.locator(`[data-testid="supplier-answer-row"][data-partner="${partner.code}"]`);
  await expect(row).toBeVisible();
  await row.getByRole("link").click();
  await expect(page.getByTestId("rv-S1S2_TCO2E")).toContainText("1,234.5");
  await page.getByTestId("rv-back-WATER_KL").click();
  await page.getByTestId("rv-comment-WATER_KL").fill(comment);
  await page.getByTestId("rv-return").click();
  await expect(page.getByTestId("returned-ok")).toBeVisible();

  // ── the supplier sees the comment, changes the answer and submits again ──
  await s.page.goto("/esg-supplier/home");
  const req = s.page.getByTestId("sp-request").first();
  await expect(req.getByTestId("sp-state")).toHaveAttribute("data-state", "RETURNED");
  await req.click();
  await expect(s.page.getByTestId("sp-returned-banner")).toBeVisible();
  await expect(s.page.getByTestId("sp-section-title")).toHaveAttribute("data-code", "WATER");
  await expect(s.page.getByTestId("sp-returned-WATER_KL")).toContainText(comment);
  await answer(s.page, "WATER_KL", "5150");
  await saved(s.page);
  while (await s.page.getByTestId("sp-next").isVisible()) await s.page.getByTestId("sp-next").click();
  await s.page.getByTestId("sp-to-summary").click();
  await expect(s.page.getByTestId("sp-all-ready")).toBeVisible();
  await expect(s.page.getByTestId("sp-attest-name")).toHaveValue("Lakshmi Narayan");
  await s.page.getByTestId("sp-attest-agree").click();
  await s.page.getByTestId("sp-submit").click();
  await expect(s.page.getByTestId("sp-submitted")).toBeVisible();
  await s.ctx.close();

  await page.goto("/value-chain/supplier-answers");
  await expect(row).toContainText("Round 2");
  expect(errors).toEqual([]);
});
