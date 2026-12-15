import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import products from "../../contracts/products.json" with { type: "json" };

const form = "https://forms.yandex.ru/u/6b05e10cc45c0736402a1e65";
const bot = "https://t.me/artel_36bot";
const origin = "https://survey-preview.invalid";

test("static external survey, blocked frame fallback and no PHP requests", async ({ context, page }, info) => {
  const dir = mkdtempSync(join(process.cwd(), ".astro", "artel-survey-"));
  try {
    execFileSync(process.execPath, ["node_modules/astro/bin/astro.mjs", "build", "--outDir", dir], {
      env: { ...process.env, PUBLIC_FEEDBACK_MODE: "yandex-form", PUBLIC_SITE_URL: "",
        PUBLIC_YANDEX_FORM_URL: form, PUBLIC_TELEGRAM_BOT_URL: bot },
    });
    const unexpected: string[] = [];
    const frames: string[] = [];
    // Serve only the built files. Block the actual iframe before any outbound traffic.
    await context.route("**/*", async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (req.method() === "GET" && url.origin === origin &&
          /^\/(?:$|_astro\/|images\/|favicon\.svg$)/.test(url.pathname)) {
        await route.fulfill({ path: join(dir, url.pathname === "/" ? "index.html" : url.pathname) });
        return;
      }
      if (req.method() === "GET" && req.isNavigationRequest() && req.url() === form + "?iframe=1")
        frames.push(req.url());
      else unexpected.push(req.method() + " " + req.url());
      await route.abort();
    });
    expect(readFileSync(join(dir, "index.html"), "utf8")).not.toContain("data-netlify");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(origin);
    await expect(page.locator("form")).toHaveCount(0);
    for (const product of products) {
      const card = page.locator('[data-product="' + product.slug + '"]');
      await expect(card).toHaveAttribute("href", "#contact");
      await card.click();
      await expect(page).toHaveURL(origin + "/#contact");
      await expect(page.locator("#contact")).toBeInViewport();
    }
    const iframe = page.locator("iframe");
    await expect(iframe).toHaveAttribute("title", /Яндекс Форма/);
    await expect(iframe).toHaveAttribute("src", form + "?iframe=1");
    await iframe.scrollIntoViewIfNeeded();
    await expect.poll(() => frames.length).toBeGreaterThan(0);
    for (const [name, url] of [["Открыть форму в новой вкладке", form], ["Открыть Telegram-бота", bot]]) {
      const link = page.getByRole("link", { name });
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute("href", url);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    for (const width of [320, 375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const rect = await iframe.boundingBox();
      expect(rect!.x).toBeGreaterThanOrEqual(0);
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(width);
      const path = info.outputPath("fallback-" + width + ".png");
      // Fit the section below the sticky header before capturing it.
      const contact = page.locator("#contact");
      const height = await contact.evaluate(el => Math.ceil(el.getBoundingClientRect().height));
      await page.setViewportSize({ width, height: height + 160 });
      await contact.evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
      await contact.screenshot({ path, scale: "css" });
      await info.attach("iframe unavailable " + width, { path, contentType: "image/png" });
    }
    expect(unexpected).toEqual([]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
