import { test } from "node:test";
import assert from "node:assert/strict";
function luminance(hex) {
  const c = hex
    .match(/[0-9a-f]{2}/gi)
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
}
test("design-system text/background pairs meet WCAG AA 4.5:1", () => {
  for (const [fg, bg] of [
    ["252526", "f6f0e5"],
    ["5c625b", "f6f0e5"],
    ["762b32", "f6f0e5"],
    ["f6f0e5", "762b32"],
    ["c69b63", "203a32"],
    ["d1d7cc", "203a32"],
    ["5c625b", "eae2d4"],
    ["762b32", "eae2d4"],
    ["6b6b62", "fffdf8"],
  ]) {
    const l = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
    const ratio = (l[0] + 0.05) / (l[1] + 0.05);
    assert.ok(ratio >= 4.5, `${fg} on ${bg}: ${ratio}`);
  }
});
