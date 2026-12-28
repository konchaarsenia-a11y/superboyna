import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const C = require("./coef-interest.js");
const here = path.dirname(fileURLToPath(import.meta.url));

test("вариант 2: ступени и разницы в рублях, месяц не ×N", () => {
  // оборот 70, себес 56 → чистыми 14 (20%) = meh (≥15)
  const a = C.analyze(70, 56);
  assert.equal(a.clean, 14);
  assert.equal(a.pct, 20);
  assert.equal(a.current, "meh");
  assert.equal(a.goalRub, 21);
  const byId = Object.fromEntries(a.tiers.map((t) => [t.id, t]));
  assert.match(byId.high.gapLabel, /не хватает 14/);
  assert.match(byId.good.gapLabel, /не хватает 7/);
  assert.match(byId.meh.gapLabel, /сверху 3/);
  assert.match(byId.bad.gapLabel, /сверху 14/);
  assert.match(byId.loss.gapLabel, /не в минусе/);
  assert.equal(byId.meh.current, true);
  /* card-econ-fact-h1: плюс сверх текущей / нехватка до следующей. */
  assert.equal(a.aboveRub, 3.5); // 14 - 10.5 (15% of 70)
  assert.equal(a.abovePct, 5);
  assert.equal(a.nextPct, 30);
  assert.equal(a.needNextRub, 7); // 21 - 14
  assert.equal(a.needNextPct, 10);
});

test("себес из fact: 7.60×N, без fracCost", () => {
  const cost = C.monthVariableCost_({
    rawCost: 25,
    recoverByn: 15,
    deliveriesN: 2,
    packagesByn: 2,
    fracCostByn: 1
  });
  // hot-fix: 25+15+15.20+2 = 57.20 (7.60×2; fracCost не входит)
  assert.equal(cost, 57.2);
  const withDel = C.monthVariableCost_({
    rawCost: 25,
    recoverByn: 15,
    deliveriesN: 2,
    deliveryByn: 15.2,
    packagesByn: 2,
    fracCost: 9
  });
  assert.equal(withDel, 57.2);
});

test("убыточно ниже нуля", () => {
  const a = C.analyze(50, 60);
  assert.equal(a.current, "loss");
  assert.match(a.tiers.find((t) => t.id === "loss").gapLabel, /в минусе 10/);
});

test("card-econ-fact-h1: html без ярлыков интереса, с плюс/минус к ступеням", () => {
  const h = C.html(70, 56, (s) => String(s));
  assert.doesNotMatch(h, /интерес/i);
  assert.doesNotMatch(h, /высокий интерес|без интереса|интересно|невыгодно|убыточно/);
  assert.match(h, /Маржа за месяц/);
  assert.match(h, /Сверх текущей ступени: \+3\.5 р \(5%\)/);
  assert.match(h, /До следующей \(≥30%\): ещё 7 р \(10%\)/);
  assert.match(h, /nx-coef-interest/);
  assert.match(h, /data-tier="meh"/);
});

test("card-econ-fact-h1: shortChip без слов интерес", () => {
  const chip = C.shortChip_(70, 56, (s) => String(s));
  assert.doesNotMatch(chip, /интерес/i);
  assert.match(chip, /20%/);
  assert.match(chip, /data-tier="meh"/);
});
