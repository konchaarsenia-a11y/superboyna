/**
 * wrangler-json-h1: unit на parseWrangler — JSON + хвост npm warn.
 * Зеркало функции из scripts/chew-batch-avg-live.mjs (и twin live/dry).
 */
import test from "node:test";
import assert from "node:assert/strict";

function parseWrangler(text) {
  // wrangler-json-h1: JSON от первой [/{ до парной скобки — хвост npm warn не ломает parse
  const raw = String(text || "");
  const at = raw.search(/[\[{]/);
  if (at < 0) throw new Error("wrangler: нет json");
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = at; i < raw.length; i++) {
    const ch = raw[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      continue;
    }
    if (ch === "[" || ch === "{") depth++;
    else if (ch === "]" || ch === "}") {
      depth--;
      if (depth === 0) return JSON.parse(raw.slice(at, i + 1));
    }
  }
  throw new Error("wrangler: json не закрыт");
}

test("wrangler-json-h1: array JSON + npm warn trailer", () => {
  const payload = [{ results: [{ n: 1 }], success: true }];
  const text =
    JSON.stringify(payload) +
    "\nnpm warn deprecated node-domexception@1.0.0: Use your platform's native DOMException instead\n";
  assert.deepEqual(parseWrangler(text), payload);
});

test("wrangler-json-h1: object JSON + npm warn trailer", () => {
  const payload = { results: [], success: true };
  const text =
    "prefix noise\n" +
    JSON.stringify(payload) +
    "\nnpm warn deprecated node-domexception@1.0.0: Use your platform's native DOMException instead\n";
  assert.deepEqual(parseWrangler(text), payload);
});

test("wrangler-json-h1: brackets inside string do not end JSON early", () => {
  const payload = [{ results: [{ note: "a ] b { c" }], success: true }];
  const text = JSON.stringify(payload) + "\nnpm warn deprecated foo\n";
  assert.deepEqual(parseWrangler(text), payload);
});
