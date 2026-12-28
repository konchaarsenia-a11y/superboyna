import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerSrc = fs.readFileSync(path.resolve(here, "../proxy/worker.js"), "utf8");
const engineSrc = fs.readFileSync(path.join(here, "order-engine.js"), "utf8");
const clientsSrc = fs.readFileSync(path.join(here, "clients.js"), "utf8");
const payloadSrc = fs.readFileSync(path.join(here, "order-payload.js"), "utf8");

function extractFn_(src, name) {
  let start = src.indexOf("async function " + name + "(");
  if (start < 0) start = src.indexOf("function " + name + "(");
  if (start < 0) throw new Error("fn " + name + " not found");
  let i = src.indexOf("{", src.indexOf(")", start));
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error("unterminated " + name);
}

test("ITEM 11: витрина 30.08 не затирает saved; fee isFinite", () => {
  const apply = extractFn_(engineSrc, "applyRetailPriceMapToUi_");
  assert.match(apply, /hot-fix: не затираем сохранённый прайс витриной 30.08/);
  assert.doesNotMatch(apply, /Витрина 30.08 поверх/);
  const retail = extractFn_(workerSrc, "calcPriceRetailD1_");
  assert.match(retail, /hot-fix: fee\/freeFrom=0 валидны/);
  assert.match(retail, /isFinite\(feeN\)/);
});

test("ITEM 13: Нет/+9/+15 и retailDeliveryFee в snapshot", () => {
  assert.match(clientsSrc, /data-v="plus15">\+15/);
  assert.match(clientsSrc, /retailDeliveryFee: priced\.mode === "plus15" \? 15/);
  assert.match(payloadSrc, /retailDeliveryFee: fee15 \? 15/);
  const quote = extractFn_(engineSrc, "retailQuote");
  assert.match(quote, /isFinite\(feeN\) \? feeN : PRICE_RETAIL_DELIVERY_BYN/);
  assert.match(engineSrc, /if \(feeN !== 15\) PRICE_RETAIL_DELIVERY_BYN = feeN/);
});

test("ITEM 11: fracGrid/gridPer100 — saved map first, hardcoded fallback", () => {
  const start = workerSrc.indexOf("function igNormD1_(");
  const end = workerSrc.indexOf("function retailLineCostD1_(");
  const wctx = {};
  vm.createContext(wctx);
  vm.runInContext(workerSrc.slice(start, end), wctx);
  assert.equal(wctx.fracGridPer100D1_("ЛЁГКОЕ", "Крупное", 100).cost, 11);
  assert.equal(wctx.fracGridPer100D1_("ЛЁГКОЕ", "Крупное", 100, { "ЛЁГКОЕ|Крупное": { per100: 99 } }).cost, 99);

  const engine = { applyRetailPriceMapToUi_: function () {}, retailLineCost: function () { return { cost: 0 }; } };
  const ctx = { BoinyaOrderEngine: engine, console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(here, "ig-labels.js"), "utf8"), ctx);
  const ig = ctx.BoinyaIgLabels;
  assert.equal(ig.gridPer100("ЛЁГКОЕ", "Крупное"), 11);
  ig.rememberPrices([{ key: "ЛЁГКОЕ|Крупное", kind: "per100", price: 99 }]);
  assert.equal(ig.gridPer100("ЛЁГКОЕ", "Крупное"), 99);
  ig.rememberPrices([]);
  assert.equal(ig.gridPer100("ЛЁГКОЕ", "Крупное"), 11);
});

test("ITEM 14: survey persist без circular и final ≠ week1", () => {
  const fn = extractFn_(workerSrc, "stageNSurvey_");
  assert.match(fn, /bp_survey_remind_sent/);
  assert.doesNotMatch(fn, /bp_survey_remind_" \+ dayKey/);
  assert.match(fn, /mapCopy/);
  assert.match(fn, /obj\.sentAt = nowDate\.toISOString\(\)/);
  assert.match(fn, /isFinal \? "survey_final"/);
  assert.match(fn, /\/final\/\.test\(kindRaw\)/);
});
