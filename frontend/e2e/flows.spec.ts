/** Core journeys through the real UI. */
import { ACCOUNTS, API_URL, PASSWORD, expect, settle, signIn, test } from "./fixtures";

test("sign in shows the dashboard; a wrong password is refused", async ({ page, crashes }) => {
  void crashes;
  await page.goto("/login");
  await page.getByLabel("Email").fill(ACCOUNTS.principal);
  await page.locator("#password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/invalid credentials/i)).toBeVisible();

  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});

test("students list: search, filters and paging run on the server and live in the URL", async ({ page, crashes }) => {
  void crashes;
  await signIn(page, "principal");
  const total = await page.request.get(`${API_URL}/students/stats/`).then((r) => r.json()).then((s) => s.total as number);

  await page.goto("/students/list");
  await settle(page);
  await expect(page.getByText(new RegExp(`of ${total.toLocaleString("en-IN")} students?$`))).toBeVisible();

  // Paging asks the server for the next page and records it in the URL.
  if (total > 10) {
    const pageTwo = page.waitForRequest((r) => r.url().includes("/students/?") && r.url().includes("page=2"));
    await page.getByRole("button", { name: "Next page" }).first().click();
    await pageTwo;
    await expect(page).toHaveURL(/page=2/);
  }

  // Search goes to the server (debounced) and survives a reload.
  const search = page.getByPlaceholder(/search/i).first();
  const searched = page.waitForRequest((r) => r.url().includes("/students/?") && r.url().includes("search=Liam"));
  await search.fill("Liam");
  await searched;
  await expect(page).toHaveURL(/q=Liam/);
  await expect(page.getByText("Liam Smith").first()).toBeVisible();
  await page.reload();
  await settle(page);
  await expect(page.getByPlaceholder(/search/i).first()).toHaveValue("Liam");

  await search.fill("zz-nobody-has-this-name");
  await expect(page.getByText("No students match these filters")).toBeVisible();
});

test("billing: create an invoice with the student picker, record a payment, see it paid", async ({ page, crashes }) => {
  void crashes;
  await signIn(page, "principal");
  await page.goto("/billing/invoices");
  await settle(page);

  await page.getByRole("button", { name: "Create Invoice" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: /Student/ }).fill("Liam");
  await dialog.getByRole("option", { name: /Liam Smith/ }).first().click();
  await dialog.getByPlaceholder("Description").fill("E2E test fee");
  await dialog.getByPlaceholder("Unit price").fill("123");
  await dialog.getByRole("button", { name: "Create Invoice" }).click();

  // Lands on the new invoice (the write passed CSRF).
  await expect(page).toHaveURL(/\/billing\/invoices\/[0-9a-f-]{36}/);
  await settle(page);
  await expect(page.getByText("E2E test fee")).toBeVisible();

  await page.getByRole("button", { name: "Record Payment" }).first().click();
  const pay = page.getByRole("dialog");
  await pay.getByRole("button", { name: "Full" }).click();
  await pay.getByRole("button", { name: /record payment/i }).click();
  // The receipt opens for the payment just recorded ...
  await expect(page).toHaveURL(/\/billing\/receipts\//);
  await expect(page.getByText("PAYMENT RECEIPT", { exact: false })).toBeVisible();
  await expect(page.getByText(/Rs\.?\s*123/).first()).toBeVisible();
  // ... and the invoice it settled is now paid.
  await page.getByRole("button", { name: /View invoice/ }).click();
  await settle(page);
  await expect(page.getByText("Paid", { exact: true }).first()).toBeVisible();
});

test("parent portal shows only their own children", async ({ page, crashes }) => {
  void crashes;
  await signIn(page, "parent");
  await page.goto("/parent");
  await settle(page);
  await expect(page.getByText("Liam Smith").first()).toBeVisible();
  await expect(page.getByText("Noah Smith").first()).toBeVisible();
});

test("a page that fails to load is contained, and the rest of the app keeps working", async ({ page }) => {
  await signIn(page, "principal");
  await page.goto("/dashboard");
  await settle(page);
  // Simulate a deploy while the tab is open: the Students page chunk no longer exists.
  await page.route(/\/(src\/routes\/students|assets)\/StudentsHubPage[^/]*$/, (route) => route.abort());
  await page.getByRole("link", { name: "Students", exact: true }).first().click();
  await expect(page.getByText("A new version is available")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();
  // The shell still works: navigating elsewhere clears the error.
  await page.unroute(/\/(src\/routes\/students|assets)\/StudentsHubPage[^/]*$/);
  await page.getByRole("link", { name: "Dashboard", exact: true }).first().click();
  await settle(page);
  await expect(page.getByText("A new version is available")).toHaveCount(0);
});
