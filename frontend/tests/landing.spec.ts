import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import products from "../../contracts/products.json" with { type: "json" };

async function fill(page: import("@playwright/test").Page) {
  await page.locator("#name").fill("Тест");
  await page.locator("#phone").fill("+79990000000");
  await page.locator("#consent").check();
}
test.beforeEach(async ({ page }) => {
  await test.step("navigate to the landing page", async () => {
    expect((await page.goto("/"))?.status()).toBe(200);
  });
});
test("eight contract products, anchor navigation, FAQ and legal routes", async ({
  page,
}) => {
  await expect(page.locator(".product-card")).toHaveCount(8);
  for (const p of products)
    await expect(page.locator(`#${p.slug}`)).toContainText(p.name);
  await page.getByRole("link", { name: "Смотреть ассортимент" }).click();
  await expect(page).toHaveURL(/#catalog$/);
  await page.getByText("Это настоящий магазин?", { exact: true }).click();
  await expect(page.locator("#faq details").first()).toHaveAttribute(
    "open",
    "",
  );
  for (const route of ["privacy", "consent", "terms"]) {
    await page.goto(`/${route}/`);
    await expect(page.locator("h1")).toHaveCount(1);
  }
  expect((await page.goto("/not-a-real-page/"))?.status()).toBe(404);
});
test("mobile menu keyboard, Escape, link close and responsive reset", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const toggle = page.getByRole("button", { name: /Меню/ });
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await page
    .locator("#navigation")
    .getByRole("link", { name: "Ассортимент" })
    .click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator("#navigation")).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator("#navigation")).toBeHidden();
});
test("all cards transfer their exact slug and consent is unchecked", async ({
  page,
}) => {
  await expect(page.locator("#consent")).not.toBeChecked();
  for (const p of products) {
    await page.locator(`[data-product="${p.slug}"]`).click();
    await expect(page.locator("#product")).toHaveValue(p.slug);
    await expect(page.locator("#product")).toBeFocused();
    // Finish the previous CTA's real smooth scroll before scrolling back to a card.
    // Keep normal motion and Playwright's stable/receives-events click checks.
    await test.step(`finish contact scroll for ${p.slug}`, async () => {
      // Keep the existing geometry assertion and 5 s budget. Capture enough data
      // to distinguish an unfinished animation from viewport/layout drift in QA.
      const samples: unknown[] = [];
      try {
        await expect.poll(async () => {
          const sample = await page.evaluate(() => {
            const root = document.documentElement;
            const contact = document.querySelector("#contact")!;
            const padding = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
            const top = contact.getBoundingClientRect().top;
            const target = Math.min(top + scrollY - padding, root.scrollHeight - innerHeight);
            return {
              elapsed: performance.now(), scrollY, contactTop: top, padding, target,
              error: Math.abs(scrollY - Math.max(0, target)),
              scrollHeight: root.scrollHeight, clientHeight: root.clientHeight, innerHeight,
              visualViewport: window.visualViewport ? {
                height: window.visualViewport.height, offsetTop: window.visualViewport.offsetTop,
                scale: window.visualViewport.scale,
              } : null,
              activeId: document.activeElement?.id,
              motion: matchMedia("(prefers-reduced-motion: reduce)").matches ? "reduce" : "normal",
            };
          });
          samples.push(sample);
          return sample.error;
        }).toBeLessThanOrEqual(1);
      } catch (error) {
        await test.info().attach(`contact-scroll-${p.slug}`, {
          body: JSON.stringify({ slug: p.slug, samples }, null, 2),
          contentType: "application/json",
        });
        throw error;
      }
    });
  }
});
test("validation prevents requests", async ({ page }) => {
  let requests = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/v1/leads")) requests++;
  });
  await page.getByRole("button", { name: "Отправить вопрос" }).click();
  await expect(page.locator("#name")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#consent-error")).not.toBeEmpty();
  expect(requests).toBe(0);
});
test("POST contract, double-click prevention and genuine 201 acknowledgement", async ({
  page,
}) => {
  let count = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/api/v1/leads", async (route) => {
    count++;
    expect(route.request().method()).toBe("POST");
    expect(route.request().headers()["content-type"]).toBe("application/json");
    expect(route.request().postDataJSON()).toEqual({
      name: "Тест",
      phone: "+79990000000",
      product_slug: "doktor-arteli",
      message: "",
      consent: true,
      consent_version: "v1",
      website: "",
    });
    await gate;
    await route.fulfill({
      status: 201,
      json: {
        id: "test-only-id",
        status: "accepted",
        message: "Заявка сохранена",
      },
    });
  });
  await page.locator('[data-product="doktor-arteli"]').click();
  await fill(page);
  await page.getByRole("button", { name: "Отправить вопрос" }).click();
  await expect(page.locator(".submit-button")).toBeDisabled();
  await page.locator("#lead-form").dispatchEvent("submit");
  await expect.poll(() => count).toBe(1);
  release();
  await expect(page.locator("#form-status")).toHaveAttribute(
    "data-state",
    "success",
  );
  await expect(page.locator("#consent")).not.toBeChecked();
  await expect(page.locator("#name")).toHaveValue("");
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  expect(page.url()).not.toContain("7999");
});
for (const code of [200, 204, 400, 403, 404, 415, 422, 429, 500, 503])
  test(`HTTP ${code} never becomes success`, async ({ page }) => {
    await page.route("**/api/v1/leads", (r) =>
      r.fulfill({
        status: code,
        ...(code === 204
          ? {}
          : {
              json: {
                code: "VALIDATION_ERROR",
                fields: { phone: "invalid" },
                status: "accepted",
                id: "not-success",
              },
            }),
      }),
    );
    await fill(page);
    await page.getByRole("button", { name: "Отправить вопрос" }).click();
    await expect(page.locator("#form-status")).toHaveAttribute(
      "data-state",
      "error",
    );
    await expect(page.locator(".submit-button")).toBeEnabled();
    await expect(page.locator("#name")).toHaveValue("Тест");
    if (code === 422)
      await expect(page.locator("#phone")).toHaveAttribute(
        "aria-invalid",
        "true",
      );
  });
test("network failure and malformed 201 remain unknown", async ({ page }) => {
  await page.route("**/api/v1/leads", (r) => r.abort());
  await fill(page);
  await page.locator(".submit-button").click();
  await expect(page.locator("#form-status")).toHaveAttribute(
    "data-state",
    "unknown",
  );
  await page.unroute("**/api/v1/leads");
  await page.route("**/api/v1/leads", (r) =>
    r.fulfill({
      status: 201,
      contentType: "text/html",
      body: "<h1>Preview</h1>",
    }),
  );
  await page.locator(".submit-button").click();
  await expect(page.locator("#form-status")).toHaveAttribute(
    "data-state",
    "unknown",
  );
});
for (const width of [320, 375, 768, 1024, 1440])
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        page.evaluate((expectedWidth) => ({
          noOverflow: document.documentElement.scrollWidth <= innerWidth,
          // Mobile visual viewport expansion must not hide horizontal overflow.
          fitsRequestedWidth: document.documentElement.scrollWidth <= expectedWidth,
        }), width),
      )
      .toEqual({ noOverflow: true, fitsRequestedWidth: true });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator(".hero-art img")).toHaveAttribute("src", "/images/hero.webp");
    await expect.poll(() => page.locator(".hero-art img").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    await test.step("capture hero at CSS pixel resolution", async () => {
      const path = test.info().outputPath(`hero-${width}.png`);
      await page.locator(".hero-art").screenshot({ path, scale: "css" });
      await test.info().attach("hero", { path, contentType: "image/png" });
    });
    for (const product of products) {
      const img = page.locator(`#${product.slug} .product-art img`);
      await img.scrollIntoViewIfNeeded();
      await expect(img).toHaveAttribute("src", product.image);
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    }
    await test.step("capture full page at CSS pixel resolution", async () => {
      // Put the sticky header at the top, not halfway down the full-page image.
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
      const path = test.info().outputPath(`landing-${width}.png`);
      await page.screenshot({ path, fullPage: true, scale: "css" });
      await test.info().attach("full page", { path, contentType: "image/png" });
    });
  });
test("WCAG A/AA automated scan", async ({ page }) => {
  // Disable only decorative entry transitions before contrast analysis.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const results = await test.step("axe WCAG 2 A/AA and 2.1 AA", () =>
    new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze(),
  );
  expect(results.violations).toEqual([]);
});
