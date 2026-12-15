import { test } from "node:test";
import assert from "node:assert/strict";
import { feedbackConfig } from "../src/lib/feedback.mjs";

const form = "https://forms.yandex.ru/u/6b05e10cc45c0736402a1e65";
const bot = "https://t.me/artel_36bot";
test("only the chosen mode and both approved URLs enable the survey", () => {
  assert.deepEqual(feedbackConfig("yandex-form", form, bot), {
    form, bot, embed: form + "?iframe=1",
  });
  for (const mode of [undefined, "", "disabled", "native-api", "yandex-form "])
    assert.equal(feedbackConfig(mode, form, bot), null);
});
test("reject missing values, other owners, lookalikes and URL payloads", () => {
  for (const url of [form, bot]) {
    for (const invalid of [undefined, "", url.replace("https:", "http:"),
      url.replace("https://", "https://user@"), url.replace(/\/(u\/)?[^/]+$/, "/other"),
      url.replace(/(\.ru|\.me)\//, "$1.invalid/"), url + "?name=test", url + "#fragment",
      url + "/..", url + "\n", "javascript:void(0)"]) {
      assert.equal(feedbackConfig("yandex-form", url === form ? invalid : form,
        url === bot ? invalid : bot), null, String(invalid));
    }
  }
});
