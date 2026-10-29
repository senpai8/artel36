import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { Window } from "happy-dom";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const html = read("../dist/index.html").replace(
  /<script\b[^>]*>[\s\S]*?<\/script>/g,
  "",
);
const code = ts.transpileModule(
  read("../src/lib/lead.mjs").replaceAll("export ", "") +
    "\n" +
    read("../src/scripts/lead-form.ts").replace(/^import .*;\r?\n/, ""),
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
    },
  },
).outputText;
function setup(url = "http://localhost:4321/") {
  const w = new Window({
    url,
    settings: {
      disableCSSFileLoading: true,
      disableJavaScriptFileLoading: true,
      enableJavaScriptEvaluation: true,
    },
  });
  w.document.write(html);
  w.eval(code);
  const $ = (selector) => w.document.querySelector(selector);
  const complete = () => {
    $("#name").value = "Тест";
    $("#phone").value = "+79990000000";
    $("#consent").checked = true;
  };
  const submit = () =>
    $("#lead-form").dispatchEvent(
      new w.Event("submit", { bubbles: true, cancelable: true }),
    );
  const settle = async () => {
    for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r));
  };
  return { w, $, complete, submit, settle };
}
test("public gate and no consent prevent any request", async () => {
  for (const url of ["https://artel36.ru/", "http://localhost:4321/"]) {
    const { w, $, submit, settle } = setup(url);
    let calls = 0;
    w.fetch = async () => {
      calls++;
    };
    submit();
    await settle();
    assert.equal(calls, 0);
    assert.equal($(".submit-button").disabled, !url.includes("localhost"));
    assert.equal($("#consent").checked, false);
    await w.happyDOM.close();
  }
});
test("real form handler submits contract once, accepts only valid 201 and resets consent", async () => {
  const { w, $, complete, submit, settle } = setup();
  complete();
  $("#product").value = "doktor-arteli";
  let calls = 0;
  let release;
  w.fetch = async (url, options) => {
    calls++;
    assert.equal(url, "/api/v1/leads");
    assert.equal(options.method, "POST");
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.headers["Content-Type"], "application/json");
    assert.deepEqual(JSON.parse(options.body), {
      name: "Тест",
      phone: "+79990000000",
      product_slug: "doktor-arteli",
      message: "",
      consent: true,
      consent_version: "v1",
      website: "",
    });
    await new Promise((r) => (release = r));
    return new Response(JSON.stringify({ id: "test-id", status: "accepted" }), {
      status: 201,
    });
  };
  submit();
  submit();
  assert.equal(calls, 1);
  assert.equal($(".submit-button").disabled, true);
  assert.equal($("#lead-form").getAttribute("aria-busy"), "true");
  release();
  await settle();
  assert.equal($("#form-status").dataset.state, "success");
  assert.equal($("#name").value, "");
  assert.equal($("#consent").checked, false);
  assert.equal(w.localStorage.length, 0);
  assert.equal(w.location.search, "");
  await w.happyDOM.close();
});
for (const status of [200, 204, 400, 403, 404, 415, 422, 429, 500, 503])
  test(`DOM HTTP ${status}: preserves inputs and does not show success`, async () => {
    const { w, $, complete, submit, settle } = setup();
    complete();
    w.fetch = async () =>
      new Response(
        status === 204
          ? null
          : JSON.stringify({
              code: "VALIDATION_ERROR",
              fields: { phone: "invalid", unknown: "<script>secret</script>" },
            }),
        { status },
      );
    submit();
    await settle();
    assert.equal($("#form-status").dataset.state, "error");
    assert.equal($("#name").value, "Тест");
    assert.equal($(".submit-button").disabled, false);
    assert.doesNotMatch($("#form-status").textContent, /secret/);
    if (status === 422)
      assert.equal($("#phone").getAttribute("aria-invalid"), "true");
    await w.happyDOM.close();
  });
test("malformed 201, HTML fallback and network loss are errors", async () => {
  for (const mode of ["malformed", "missing-id", "network"]) {
    const { w, $, complete, submit, settle } = setup();
    complete();
    w.fetch = async () => {
      if (mode === "network") throw new Error("private details");
      return new Response(
        mode === "malformed"
          ? "<h1>Preview</h1>"
          : JSON.stringify({ status: "accepted" }),
        { status: 201 },
      );
    };
    submit();
    await settle();
    assert.equal($("#form-status").dataset.state, "error");
    assert.doesNotMatch($("#form-status").textContent, /private details/);
    assert.equal($(".submit-button").disabled, false);
    await w.happyDOM.close();
  }
});
test("all product links transfer only valid slugs; query cannot inject an option", async () => {
  const { w, $ } = setup("http://localhost:4321/?product=not-valid");
  assert.equal($("#product").value, "");
  $("#contact").scrollIntoView = () => {};
  for (const link of w.document.querySelectorAll("[data-product]")) {
    link.click();
    assert.equal($("#product").value, link.dataset.product);
    assert.equal(w.location.hash, "#contact");
  }
  await w.happyDOM.close();
});
