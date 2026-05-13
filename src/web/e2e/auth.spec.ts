// E2E placeholder for PHASE-06 dev-login round-trip.
// Skipped by default because the Go backend is not running in CI yet.
// Toggle by setting `PLAYWRIGHT_E2E_AUTH=1` and starting the local stack.
import { expect, test } from "@playwright/test";

const ENABLED = process.env.PLAYWRIGHT_E2E_AUTH === "1";

test.describe("Auth flow (dev-login)", () => {
  test.skip(!ENABLED, "Set PLAYWRIGHT_E2E_AUTH=1 with backend running.");

  test("dev-login redirects to /home", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill("tester@example.com");
    await page.getByRole("button", { name: /Sign in \(dev\)/i }).click();
    await expect(page).toHaveURL(/\/home$/);
  });

  test("logout clears the session and redirects to /sign-in", async ({ page }) => {
    await page.goto("/home");
    await page.getByRole("button", { name: /Sign out/i }).click();
    await expect(page).toHaveURL(/\/sign-in/);
  });
});
