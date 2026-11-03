import { test, expect } from "@playwright/test";

// Own context only: no redundant JavaScript page/navigation in beforeEach.
test("no-JS navigation/content survives and form cannot leak via GET", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 375, height: 812 },
  });
  const page = await context.newPage();
  await page.goto(baseURL!);
  await expect(page.locator("#navigation")).toBeVisible();
  await expect(page.locator(".product-card")).toHaveCount(8);
  await expect(page.locator(".submit-button")).toBeDisabled();
  await context.close();
});
