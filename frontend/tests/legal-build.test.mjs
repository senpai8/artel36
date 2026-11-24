import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Window } from "happy-dom";

const routes = ["privacy", "consent", "terms"];
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
function parse(html) {
  const window = new Window({ settings: {
    disableCSSFileLoading: true,
    disableJavaScriptFileLoading: true,
    enableJavaScriptEvaluation: false,
  } });
  window.document.write(html);
  return window;
}

test("built legal documents have unique sections, working TOC and draft SEO", async () => {
  const titles = new Set();
  const descriptions = new Set();
  for (const route of routes) {
    const window = parse(read(`../dist/${route}/index.html`));
    try {
      const doc = window.document;
      const $ = selector => doc.querySelector(selector);
      assert.equal(doc.querySelectorAll("h1").length, 1);
      titles.add(doc.title);
      descriptions.add($('meta[name="description"]').content);
      assert.equal($('meta[name="robots"]').content, "noindex, follow");
      assert.equal($('meta[property="og:title"]').content, doc.title);
      assert.equal($('meta[property="og:description"]').content, $('meta[name="description"]').content);
      assert.match($('meta[property="og:image"]').content, /\/images\/og-artel36\.webp$/);
      assert.match($(".legal-alert").textContent, /Публичная отправка закрыта/);
      assert.equal($(".legal-meta time").getAttribute("datetime"), "2026-11-24");
      assert.match($(".legal-meta").textContent, /draft-2026-11-24/);
      assert.ok(doc.querySelectorAll(".legal-pending").length > 0);
      const sections = [...doc.querySelectorAll(".legal-body > section")];
      const links = [...doc.querySelectorAll(".legal-toc a")];
      assert.equal(links.length, sections.length);
      assert.equal(new Set(sections.map(section => section.getAttribute("aria-labelledby"))).size, sections.length);
      for (const link of links) {
        const heading = doc.getElementById(link.getAttribute("href").slice(1));
        assert.ok(heading, link.textContent);
        assert.equal(heading.tagName, "H2");
        assert.equal(heading.getAttribute("tabindex"), "-1");
      }
      assert.equal($('.legal-back').getAttribute("href"), "/");
      assert.deepEqual(
        [...doc.querySelectorAll(".legal-related a")].map(a => a.getAttribute("href")).sort(),
        routes.filter(value => value !== route).map(value => "/" + value + "/").sort(),
      );
      if (route === "privacy") assert.deepEqual(
        sections.map(section => section.getAttribute("aria-labelledby")),
        ["operator", "purposes", "data", "grounds", "processing", "third-parties",
          "security", "retention", "rights", "withdrawal", "contacts", "version"],
      );
    } finally {
      await window.happyDOM.close();
    }
  }
  assert.equal(titles.size, 3);
  assert.equal(descriptions.size, 3);
  for (const route of routes) assert.ok(!read("../dist/sitemap.xml").includes("/" + route + "/"));
});

test("static form keeps separate unchecked consent and has no Netlify Forms integration", async () => {
  const window = parse(read("../dist/index.html"));
  try {
    const doc = window.document;
    const form = doc.querySelector("#lead-form");
    const consent = form.querySelector("#consent");
    assert.equal(consent.type, "checkbox");
    assert.equal(consent.checked, false);
    assert.equal(consent.required, true);
    assert.equal(consent.disabled, true);
    for (const route of ["privacy", "consent"])
      assert.ok(form.querySelector('label[for="consent"] a[href="/' + route + '/"]'));
    assert.equal(form.hasAttribute("netlify"), false);
    assert.equal(form.hasAttribute("data-netlify"), false);
    assert.equal(form.querySelector('[name="form-name"]'), null);
    assert.equal(form.getAttribute("action"), null);
    for (const field of form.querySelectorAll("input, select, textarea, button"))
      assert.equal(field.disabled, true, field.id || field.tagName);
  } finally {
    await window.happyDOM.close();
  }
});

test("publish artifact excludes server files, environment files and QA outputs", () => {
  const root = new URL("../dist/", import.meta.url);
  function walk(directory, prefix = "") {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const relative = prefix + entry.name;
      assert.doesNotMatch(relative, /(^|\/)(backend|vendor|contracts|qa|test-results|playwright-report|node_modules)(\/|$)/i);
      assert.doesNotMatch(entry.name, /^\.env(?:\.|$)|\.(?:php|sql|sqlite|db|log|zip)$/i);
      assert.notEqual(entry.name, "netlify.toml.example");
      if (entry.isDirectory()) walk(new URL(entry.name + "/", directory), relative + "/");
    }
  }
  walk(root);
});
