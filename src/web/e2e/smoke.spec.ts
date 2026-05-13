import { expect, test } from "@playwright/test";

test.describe("PHASE-02 smoke", () => {
  test("home page renders the brand headline", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("PrivateLevelUp v2");
    await expect(page.getByText("PHASE-01")).toBeVisible();
  });

  test("security headers are set", async ({ request }) => {
    const res = await request.get("/");
    expect(res.status()).toBe(200);
    const headers = res.headers();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
  });
});
