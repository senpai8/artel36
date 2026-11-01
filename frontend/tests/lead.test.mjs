import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validateLead,
  errorMessage,
  consentVersion,
} from "../src/lib/lead.mjs";
import { productionOrigin } from "../src/lib/site.mjs";
const valid = {
  name: "Тест",
  phone: "+79990000000",
  message: "",
  consent: true,
};
test("contract boundaries and independent consent", () => {
  assert.deepEqual(validateLead(valid), {});
  for (const name of ["", "А", "А".repeat(81), "  "])
    assert.ok(validateLead({ ...valid, name }).name);
  assert.deepEqual(
    validateLead({ ...valid, name: "А".repeat(80), message: "я".repeat(1000) }),
    {},
  );
  assert.ok(validateLead({ ...valid, message: "я".repeat(1001) }).message);
  for (const phone of [
    "abc1234",
    "1234567890123456",
    "1".repeat(7) + " ".repeat(18),
    "-------",
    "123456",
    "+".repeat(25),
    "1234567<script>",
  ])
    assert.ok(validateLead({ ...valid, phone }).phone);
  assert.deepEqual(validateLead({ ...valid, phone: "+7 (999) 000-00-00" }), {});
  for (const phone of ["1234567", "123456789012345", "123456789012345" + " ".repeat(9)])
    assert.deepEqual(validateLead({ ...valid, phone }), {});
  assert.ok(validateLead({ ...valid, consent: false }).consent);
  assert.equal(consentVersion, "v1");
});
test("all API failures yield a safe error, never success", () => {
  for (const code of [200, 204, 400, 403, 404, 415, 422, 429, 500, 503]) {
    assert.equal(typeof errorMessage(code), "string");
    assert.doesNotMatch(errorMessage(code), /сохранён|успешно|SQL|exception/i);
  }
});
test("canonical origin is opt-in and rejects placeholders and insecure URLs", () => {
  assert.equal(productionOrigin(""), undefined);
  for (const origin of [
    "http://artel36.ru",
    "https://localhost",
    "https://127.0.0.1",
    "https://example.com",
    "https://artel36.test",
    "https://artel36.ru/path",
    "https://user:pass@artel36.ru",
    "https://artel36.ru/?secret=1",
  ])
    assert.throws(() => productionOrigin(origin));
  // Syntactic fixture only; this is not a claimed production domain.
  assert.equal(productionOrigin("https://artel36.ru/"), "https://artel36.ru");
});

test('Unicode codepoints, PHP trim and control-character parity', () => {
  for (const name of ['😀😀', '😀'.repeat(80), ' АБ ', '\u00a0\u00a0'])
    assert.deepEqual(validateLead({ ...valid, name }), {}, JSON.stringify(name));
  for (const name of ['😀', '😀'.repeat(81), ' '.repeat(79) + 'АБ', 'А\u0000Б', 'А\tБ', 'А\nБ', 'А\x7fБ', '\ud800Б'])
    assert.ok(validateLead({ ...valid, name }).name, JSON.stringify(name));
  for (const message of ['😀'.repeat(1000), 'строка\n\tещё\r\n', '\x01\x7f', '\u00a0'])
    assert.deepEqual(validateLead({ ...valid, message }), {});
  for (const message of ['😀'.repeat(1001), 'я'.repeat(1001), 'a\0b', '\udfff'])
    assert.ok(validateLead({ ...valid, message }).message);
  for (const phone of ['1234567', '123456789012345', '+(123) 456-789012345    '])
    assert.deepEqual(validateLead({ ...valid, phone }), {}, phone);
  for (const phone of ['123456', '1234567890123456', '1234567' + ' '.repeat(18), '123\t4567', '1234567\n', '123\r4567', '123\x7f4567', '123\u00a04567', '123\ufeff4567', '１２３４５６７'])
    assert.ok(validateLead({ ...valid, phone }).phone, JSON.stringify(phone));
});
