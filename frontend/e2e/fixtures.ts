import { expect, test as base, type Page } from "@playwright/test";

export const API_URL = process.env.E2E_API_URL ?? "http://127.0.0.1:8100/api/v1";
export const PASSWORD = "Passw0rd!2024";

export const ACCOUNTS = {
  principal: "principal@demo.school",
  teacher: "teacher@demo.school",
  accountant: "accountant@demo.school",
  student: "student@demo.school",
  parent: "parent@demo.school",
} as const;
export type Role = keyof typeof ACCOUNTS;

/** Sign in through the API; the browser context shares the session cookies. */
export async function signIn(page: Page, role: Role) {
  const res = await page.request.post(`${API_URL}/auth/login/`, { data: { email: ACCOUNTS[role], password: PASSWORD } });
  expect(res.status(), `login as ${role}`).toBe(200);
}

/** GET from the API as the signed-in user (to find ids for detail pages). */
export async function apiGet<T>(page: Page, path: string, params: Record<string, string | number> = {}): Promise<T> {
  const res = await page.request.get(`${API_URL}${path}`, { params });
  expect(res.ok(), `GET ${path}`).toBeTruthy();
  return res.json() as Promise<T>;
}

/** Fails the test if the page throws, or a page-level error boundary shows. */
export const test = base.extend<{ crashes: string[] }>({
  crashes: async ({ page }, provide) => {
    const crashes: string[] = [];
    page.on("pageerror", (e) => crashes.push(`${page.url()}: ${e.message}`));
    await provide(crashes);
    expect(crashes, "uncaught errors in the page").toEqual([]);
  },
});

/** Wait for a lazily loaded page to render: its chunk is in and its first requests settled. */
export async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await expect(page.getByLabel("Loading page")).toHaveCount(0);
}

export async function expectNoErrorBoundary(page: Page) {
  await expect(page.getByText("Something went wrong on this page")).toHaveCount(0);
  await expect(page.getByText("A new version is available")).toHaveCount(0);
}

export { expect };
