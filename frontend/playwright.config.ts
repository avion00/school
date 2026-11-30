/**
 * Browser (end-to-end) tests: the real SPA against a real backend with demo data.
 *
 *   # 1. a backend with demo data (separate database; any port)
 *   cd backend && DATABASE_URL=sqlite:////tmp/e2e.sqlite3 python manage.py migrate
 *   python manage.py seed_demo && python manage.py seed_rich
 *   CORS_ALLOWED_ORIGINS=http://127.0.0.1:5199 CSRF_TRUSTED_ORIGINS=http://127.0.0.1:5199 \
 *     python manage.py runserver 127.0.0.1:8100
 *   # 2. the tests (start their own Vite server on :5199)
 *   cd frontend && E2E_API_URL=http://127.0.0.1:8100/api/v1 npm run e2e
 *
 * CI does the same (.github/workflows/frontend.yml, job "e2e").
 */
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 5199);
export const API_URL = process.env.E2E_API_URL ?? "http://127.0.0.1:8100/api/v1";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false, // tests share one demo database
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx vite --port ${port} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI,
    // These tests sign in against the server.
    env: { VITE_API_URL: API_URL, VITE_MOCK_AUTH: "false" },
    timeout: 120_000,
  },
});
