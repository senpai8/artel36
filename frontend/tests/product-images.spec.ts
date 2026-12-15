import { test, expect } from '@playwright/test';

// Fresh contexts prevent Chromium from reusing a larger cached candidate.
for (const [width, dpr] of [[320, 3], [375, 3], [768, 2], [960, 2], [1440, 1], [1440, 2]]) {
  test(`catalog responsive images at ${width}px, DPR ${dpr}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: dpr });
    try {
      const page = await context.newPage();
      await page.goto(baseURL!);
      const images = page.locator('.product-art img');
      await expect(images).toHaveCount(8);
      for (let i = 0; i < 8; i++) {
        const image = images.nth(i);
        await image.scrollIntoViewIfNeeded();
        await expect.poll(() => image.evaluate(img => {
          const el = img as HTMLImageElement;
          return el.complete && el.naturalWidth > 0;
        })).toBe(true);
        const info = await image.evaluate(async img => {
          const el = img as HTMLImageElement;
          const original = el.getAttribute('src')!;
          const selected = new URL(el.currentSrc).pathname;
          const candidates = el.srcset.split(',').map(value => value.trim().split(/\s+/));
          const candidate = candidates.find(([url]) => url === selected);
          const pixels = Number(candidate?.[1].slice(0, -1));
          const bitmap = await createImageBitmap(await (await fetch(el.currentSrc)).blob());
          const actual = bitmap.width;
          bitmap.close();
          return { original, selected, pixels, actual, cssWidth: el.clientWidth,
            maxWidth: Number(el.getAttribute('width')), sizes: el.sizes,
            transform: getComputedStyle(el).transform };
        });
        expect(info.sizes).toContain('294px');
        expect(info.actual).toBe(info.pixels);
        expect(info.pixels).toBeGreaterThanOrEqual(Math.min(info.maxWidth, Math.floor(info.cssWidth * dpr)));
        if (width === 1440 && dpr === 1) expect(info.selected).toMatch(/-320\.webp$/);
        if (width === 1440 && dpr === 2) expect(info.selected).toMatch(/-640\.webp$/);
        await image.hover();
        expect(await image.evaluate(el => getComputedStyle(el).transform)).toBe('none');
      }
    } finally {
      await context.close();
    }
  });
}
