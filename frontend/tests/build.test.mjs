import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const html = read("../dist/index.html");
const products = JSON.parse(read("../../contracts/products.json"));
test("static semantic HTML contains all contract products and usable local assets", () => {
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.match(html, /<html lang="ru"/);
  assert.equal((html.match(/class="product-card/g) || []).length, 8);
  for (const p of products)
    for (const content of [p.name, p.tagline, p.flavor, p.ingredients, p.slug])
      assert.ok(html.includes(content), content);
  for (const [, src] of html.matchAll(
    /(?:src|href)="(\/(?:images|_astro|favicon)[^"]+)"/g,
  ))
    assert.ok(existsSync(path.join(import.meta.dirname, "../dist", src)), src);
  for (const product of products) assert.ok(html.includes(`src="${product.image}"`));
  assert.match(html, /src="\/images\/hero.webp"/);
  assert.match(html, /property="og:image" content="\/images\/og-artel36.webp"/);
  assert.match(html, /property="og:image:width" content="1733"/);
  assert.match(html, /property="og:image:height" content="908"/);
  const schema = JSON.parse(
    html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1],
  );
  assert.equal(
    schema["@graph"].find((x) => x["@type"] === "ItemList").itemListElement
      .length,
    8,
  );
  assert.doesNotMatch(
    JSON.stringify(schema),
    /AggregateRating|Offer|price|foundingDate/,
  );
});
test("all anchors resolve and no empty actions or remote CDN assets exist", () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((x) => x[1]));
  for (const [, id] of html.matchAll(/href="\/?#([^"]+)"/g))
    assert.ok(ids.has(id), id);
  assert.doesNotMatch(html, /href="#"|fonts\.googleapis|cdn\.|localStorage/);
});
test("legal pages, 404 and preview-safe discovery files exist", () => {
  const titles = [];
  for (const route of ["privacy", "consent", "terms"]) {
    const doc = read(`../dist/${route}/index.html`);
    assert.equal((doc.match(/<h1\b/g) || []).length, 1);
    assert.match(doc, /Черновик/);
    assert.match(doc, /Публичная отправка закрыта/);
    titles.push(doc.match(/<title>(.*?)<\/title>/)[1]);
  }
  assert.equal(new Set(titles).size, 3);
  assert.ok(existsSync(new URL("../dist/404.html", import.meta.url)));
  assert.match(read("../dist/robots.txt"), /Disallow: \//);
  assert.doesNotMatch(read("../dist/sitemap.xml"), /localhost|example\.com/);
  assert.doesNotMatch(html, /<link rel="canonical"/);
});

test("catalog includes responsive WebP candidates and original fallbacks", () => {
  for (const product of products) {
    const tag = [...html.matchAll(/<img\b[^>]*>/g)].map(match => match[0])
      .find(tag => tag.includes(`src="${product.image}"`));
    assert.ok(tag, product.slug);
    assert.ok(tag.includes('sizes="'), product.slug);
    assert.match(tag, /loading="lazy"/);
    const candidates = tag.match(/srcset="([^"]+)"/)[1].split(", ");
    const originalWidth = ["doktor-arteli", "okhotnichi-nochi"].includes(product.slug) ? 960 : 1122;
    assert.deepEqual(candidates, [
      ...[320, 480, 640].map(width => `/images/products/responsive/${product.slug}-${width}.webp ${width}w`),
      `${product.image} ${originalWidth}w`,
    ]);
    for (const candidate of candidates) {
      const file = candidate.split(" ")[0];
      const data = readFileSync(path.join(import.meta.dirname, "../dist", file));
      assert.equal(data.toString("ascii", 0, 4), "RIFF", file);
      assert.equal(data.toString("ascii", 8, 12), "WEBP", file);
    }
  }
});
