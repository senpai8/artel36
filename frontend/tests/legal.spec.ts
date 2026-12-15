import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const documents = [
  { route: "privacy", title: "Политика обработки персональных данных", sections: 12 },
  { route: "consent", title: "Согласие на обработку персональных данных", sections: 5 },
  { route: "terms", title: "Условия использования", sections: 6 },
];
for (const entry of documents) {
  for (const width of [320, 375, 768, 1024, 1440]) {
    test(entry.route + " direct route and layout at " + width + "px", async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      expect((await page.goto("/" + entry.route + "/"))?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(entry.title);
      await expect(page.locator(".legal-body > section")).toHaveCount(entry.sections);
      await expect(page.locator(".legal-toc a")).toHaveCount(entry.sections);
      await expect(page.locator(".legal-alert")).toContainText("Публичная отправка закрыта");
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
      await expect.poll(() => page.evaluate(requestedWidth => ({
        noOverflow: document.documentElement.scrollWidth <= innerWidth,
        fitsRequestedWidth: document.documentElement.scrollWidth <= requestedWidth,
      }), width)).toEqual({ noOverflow: true, fitsRequestedWidth: true });
      await page.emulateMedia({ reducedMotion: "reduce" });
      const path = testInfo.outputPath(entry.route + "-" + width + ".png");
      await page.screenshot({ path, fullPage: true, scale: "css" });
      await testInfo.attach("legal-page", { path, contentType: "image/png" });
    });
  }
  test(entry.route + " keyboard TOC, WCAG and print", async ({ page }) => {
    expect((await page.goto("/" + entry.route + "/"))?.status()).toBe(200);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const first = page.locator(".legal-toc a").first();
    const target = await first.getAttribute("href");
    expect(target).toMatch(/^#[a-z-]+$/);
    await first.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(target!)).toBeFocused();
    await expect(page.locator(".legal-related a")).toHaveCount(2);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(results.violations).toEqual([]);
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("header")).toBeHidden();
    await expect(page.locator("footer")).toBeHidden();
    await expect(page.locator(".legal-toc")).toBeHidden();
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator(".legal-meta")).toBeVisible();
    await expect(page.locator(".legal-alert")).toBeVisible();
    await expect(page.locator(".legal-body > section").last()).toBeVisible();
  });
}

test("public hostname keeps gate closed even on scripted submit; no Forms request", async ({ page, baseURL }) => {
  if (!baseURL) throw new Error("A local QA baseURL is required");
  const publicOrigin = "https://artel36-preview.invalid";
  const writes: string[] = [];
  // Read the actual application from the local QA server under a reserved public
  // hostname. No Netlify deployment, external service or success stub is involved.
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== "GET") {
      writes.push(request.method() + " " + request.url());
      await route.abort();
    } else if (url.origin === publicOrigin) {
      const response = await route.fetch({ url: new URL(url.pathname + url.search, baseURL).href });
      await route.fulfill({ response });
    } else {
      await route.abort();
    }
  });
  expect((await page.goto(publicOrigin + "/"))?.status()).toBe(200);
  await expect(page.locator("#lead-form")).toBeHidden();
  await expect(page.locator("iframe")).toHaveCount(0);
  // A prevented synthetic event confirms that the real handler has initialized.
  // dispatchEvent does not invoke form.submit() or send a native navigation.
  await expect.poll(() => page.locator("#lead-form").evaluate(form =>
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  )).toBe(false);
  for (const selector of ["#name", "#phone", "#message", "#consent", ".submit-button"])
    await expect(page.locator(selector)).toBeDisabled();
  await expect(page.locator("#consent")).not.toBeChecked();
  await expect(page.locator('#feedback-closed a[href="/privacy/"]')).toBeVisible();
  await expect(page.locator('#feedback-closed a[href="/consent/"]')).toBeVisible();
  await expect(page.locator("#form-status")).toContainText("Публичная отправка закрыта");
  expect(await page.locator("#lead-form").evaluate(form => {
    const consent = form.querySelector<HTMLInputElement>("#consent")!;
    consent.checked = true; // Synthetic test only: cannot bypass the hostname gate.
    return form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  })).toBe(false);
  await expect(page.locator("form[netlify], form[data-netlify], input[name='form-name']")).toHaveCount(0);
  expect(writes).toEqual([]);
});
