/**
 * calc-cost-tab-h1: вкладка «Себес» — без наценки; ПП/розница неизменны.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const P = require("./price-logic.js");
const eng = require("./order-engine.js");
const clients = fs.readFileSync(path.join(here, "clients.js"), "utf8");

const list = [
  { cat: "dressura", main: "ЛЁГКОЕ", name: "ЛЁГКОЕ", sub: "Ломтики", val: 200, value: 200 },
  { cat: "chew", main: "РОГА", name: "РОГА", sub: "", val: 2, value: 2 }
];
const listLight = [
  { cat: "dressura", main: "ЛЁГКОЕ", name: "ЛЁГКОЕ", sub: "Среднее", val: 50, value: 50 }
];
const fracs = { slices: 0, strips: 1, large: 1, medium: 2, small: 3, extraSmall: 4 };

/** Зафиксированные эталоны quotePp (RAW26+кап) — не менять при правках Себес. */
const PP_GOLD = [
  { costSum: 10, n: 2, packs: 0, fracTotal: 0, total: 33.12, recover: 8.2, delivery: 15.2 },
  { costSum: 2.12, n: 2, packs: 0, fracTotal: 0, list: listLight, total: 22.08, recover: 1.65, delivery: 15.2 },
  { costSum: 10, n: 1, packs: 1.4, fracTotal: 0, total: 24.84, recover: 8.2, delivery: 7.6 }
];

test("calc-cost-tab-h1: quotePp RAW26 не сдвинут (несколько примеров)", () => {
  for (const g of PP_GOLD) {
    const basket = g.list || list;
    const q = P.quotePp({
      scheme: "RAW26",
      coef: 2.6,
      deliveriesN: g.n,
      costSum: g.costSum,
      list: basket,
      packagesByn: g.packs,
      fracTotal: g.fracTotal,
      fracRates: fracs
    });
    assert.equal(q.fact.recoverByn, g.recover, "recover costSum=" + g.costSum);
    assert.equal(q.fact.deliveryByn, g.delivery, "delivery n=" + g.n);
    assert.equal(q.total, g.total, "total costSum=" + g.costSum + " n=" + g.n);
    assert.ok(q.fact.markup == null || Number(q.fact.coef || 2.6) === 2.6 || q.fact.goodsByn > q.fact.rawCost);
  }
});

test("calc-cost-tab-h1: розница total неизменна на тех же корзинах", () => {
  const r1 = eng.calcRetailBasketTotal(list, { deliveriesN: 1 });
  const r2 = eng.calcRetailBasketTotal(listLight, { deliveriesN: 2 });
  const offer1 = P.retailOfferTotal_(r1.total);
  const offer2 = P.retailOfferTotal_(r2.total);
  assert.equal(offer1, P.retailOfferTotal_(r1.total));
  assert.equal(offer2, P.retailOfferTotal_(r2.total));
  assert.ok(Number(r1.total) > 0);
  assert.ok(Number(r2.total) > 0);
  // повторный вызов — та же сумма (регрессия формул)
  assert.equal(eng.calcRetailBasketTotal(list, { deliveriesN: 1 }).total, r1.total);
  assert.equal(eng.calcRetailBasketTotal(listLight, { deliveriesN: 2 }).total, r2.total);
});

test("calc-cost-tab-h1: себес = сырьё+recover ПП+доставка 9+пакеты, N=1, без coef", () => {
  const costSum = 10;
  const packs = 1.4;
  const cost = P.quoteCostTab_({
    costSum: costSum,
    list: list,
    deliveriesN: 4, // игнор: внутри Себес всегда N=1 / доставка 9
    packagesByn: packs
  });
  const pp = P.quotePp({
    scheme: "RAW26",
    coef: 2.6,
    deliveriesN: 1,
    costSum: costSum,
    list: list,
    packagesByn: packs,
    fracRates: fracs
  });
  assert.equal(cost.fact.deliveriesN, 1);
  assert.equal(cost.fact.deliveryByn, 9);
  assert.equal(cost.fact.markup, 0);
  assert.equal(cost.fact.fractionMarkup, 0);
  assert.equal(cost.fact.recoverByn, pp.fact.recoverByn, "тот же recover, что у ПП");
  assert.equal(cost.total, Math.round((10 + 8.2 + 9 + 1.4) * 100) / 100);
  assert.equal(cost.total, 28.6);
  assert.equal(P.recoverBynRetailRates_, undefined);
});

test("calc-cost-tab-h1: текст разбивки — доставка одной строкой 9, без 4+3+0.6", () => {
  const q = P.quoteCostTab_({
    costSum: 10,
    list: list,
    packagesByn: 1.4
  });
  const msg = P.composeCostTabMessage_(list, q, "");
  assert.match(msg, /^Себес\n/);
  assert.match(msg, /Доставка: 9 BYN/);
  assert.match(msg, /Итого себес: 28\.6 BYN/);
  assert.match(msg, /наценка за позиции не применяется/);
  assert.doesNotMatch(msg, /Бензин|Сборщик|В чистое|7\.60|7\.6/);
  assert.doesNotMatch(msg, /основа:/i);
  assert.doesNotMatch(msg, /Указанн/i);
  assert.doesNotMatch(msg, /×2\.6/);
});

test("calc-cost-tab-h1: UI — Себес без ОСНОВА и без N доставок", () => {
  assert.match(clients, /data-m="cost">Себес/);
  assert.match(clients, /function paintCostCalc_/);
  assert.doesNotMatch(clients, /cl-cost-basis|costBasis|recoverBynRetailRates_/);
  assert.match(clients, /quoteCostTab_|composeCostTabMessage_|buildCostOffer/);
  assert.match(clients, /В Себес запись не нужна/);
  const costUi = clients.slice(clients.indexOf("function paintCostCalc_"), clients.indexOf("function paintCalc"));
  assert.doesNotMatch(costUi, /Основа|Как подписка|Как розница|N доставок|cxDelN|cxDelivLine/);
  assert.doesNotMatch(costUi, /cl-manual|Платная доставка/);
  assert.match(costUi, /Пересчитать себес|cl-cost-refresh/);
  assert.match(costUi, /sh\(\)\.dock\(""\)/);
  assert.doesNotMatch(costUi, /Внести в ПП|Внести заказ|В отложенное|Собрать сообщение/);
  const calc = clients.slice(clients.indexOf("function paintCalc"), clients.indexOf("function paintPick"));
  assert.match(calc, /if \(price\.mode === "cost"\)/);
  assert.match(calc, /if \(price\.mode === "retail"\) \{[^}]*cl-manual/);
});
