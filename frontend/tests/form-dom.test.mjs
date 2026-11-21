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
test("malformed 201, HTML fallback and network loss leave an unknown result", async () => {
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
    assert.equal($("#form-status").dataset.state, "unknown");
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

test('form preserves Unicode and whitespace and rejects controls before fetch', async () => {
  const { w, $, complete, submit, settle } = setup();
  try {
    complete();
    assert.equal($('#name').hasAttribute('maxlength'), false);
    assert.equal($('#message').hasAttribute('maxlength'), false);
    $('#name').value = '😀'.repeat(80);
    $('#message').value = '😀'.repeat(1000);
    let calls = 0;
    w.fetch = async (_url, options) => {
      calls++;
      const body = JSON.parse(options.body);
      assert.equal(Array.from(body.name).length, 80);
      assert.equal(Array.from(body.message).length, 1000);
      return new Response('{}', { status: 422 });
    };
    submit(); await settle();
    assert.equal(calls, 1);
    assert.equal($('#form-status').dataset.state, 'error');
    for (const [field, value] of [['name', 'А\x01Б'], ['phone', '123\t4567'], ['message', 'a\0b']]) {
      complete(); $('#message').value = ''; $(`#${field}`).value = value;
      submit(); await settle();
      assert.equal(calls, 1);
      assert.equal($(`#${field}`).getAttribute('aria-invalid'), 'true');
    }
    complete(); $('#name').value = '  АБ  '; $('#message').value = '  Вопрос  ';
    w.fetch = async (_url, options) => {
      const body = JSON.parse(options.body);
      assert.equal(body.name, '  АБ  ');
      assert.equal(body.message, '  Вопрос  ');
      return new Response('{}', { status: 422 });
    };
    submit(); await settle();
    assert.equal($('#form-status').dataset.state, 'error');
  } finally { await w.happyDOM.close(); }
});

test('connection loss after possible commit is unknown; retry requires a new submit', async () => {
  const { w, $, complete, submit, settle } = setup();
  try {
    complete();
    let calls = 0;
    w.fetch = async () => { calls++; throw new Error('connection lost after possible commit'); };
    submit(); await settle();
    assert.equal($('#form-status').dataset.state, 'unknown');
    assert.match($('#form-status').textContent, /Результат отправки неизвестен/);
    assert.match($('.submit-button').textContent, /возможен дубль/);
    assert.equal($('#name').value, 'Тест');
    assert.equal($('#consent').checked, true);
    await settle(); assert.equal(calls, 1);
    w.fetch = async () => { calls++; return new Response(JSON.stringify({ id: 'manual-retry', status: 'accepted' }), { status: 201 }); };
    submit(); await settle();
    assert.equal(calls, 2);
    assert.equal($('#form-status').dataset.state, 'success');
  } finally { await w.happyDOM.close(); }
});

test('real timers: 22.25s acknowledgement succeeds; 30s timeout remains unknown', { timeout: 40000 }, async () => {
  await Promise.all(['slow', 'timeout'].map(async mode => {
    const { w, $, complete, submit, settle } = setup();
    let slowTimer;
    try {
      complete();
      let calls = 0;
      let finish;
      const finished = new Promise(resolve => { finish = resolve; });
      w.fetch = async (_url, options) => {
        calls++;
        if (mode === 'slow') {
          await new Promise(resolve => { slowTimer = setTimeout(resolve, 22250); });
          finish();
          return new Response(JSON.stringify({ id: 'slow-test', status: 'accepted' }), { status: 201 });
        }
        return new Promise((_resolve, reject) => {
          options.signal.addEventListener('abort', () => { reject(new Error('Aborted')); finish(); }, { once: true });
        });
      };
      const start = performance.now();
      submit(); submit();
      assert.equal(calls, 1);
      assert.equal($('.submit-button').disabled, true);
      await finished; await settle();
      assert.ok(performance.now() - start >= (mode === 'slow' ? 22000 : 29500));
      assert.equal($('#form-status').dataset.state, mode === 'slow' ? 'success' : 'unknown');
      assert.equal($('.submit-button').disabled, false);
      assert.equal($('#lead-form').hasAttribute('aria-busy'), false);
      assert.equal(calls, 1);
      if (mode === 'timeout') {
        assert.equal($('#phone').value, '+79990000000');
        assert.match($('#form-status').textContent, /мог сохранить/);
      }
    } finally { clearTimeout(slowTimer); await w.happyDOM.close(); }
  }));
});
