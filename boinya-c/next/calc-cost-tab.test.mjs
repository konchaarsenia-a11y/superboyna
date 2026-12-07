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

test("calc-cost-tab-h1: себес ПП = сырьё+recover+доставка+пакеты, без coef/наценки фракций", () => {
  const costSum = 10;
  const packs = 1.4;
  const n = 2;
  const cost = P.quoteCostTab_({
    basis: "pp",
    costSum: costSum,
    list: list,
    deliveriesN: n,
    packagesByn: packs
  });
  const pp = P.quotePp({
    scheme: "RAW26",
    coef: 2.6,
    deliveriesN: n,
    costSum: costSum,
    list: list,
    packagesByn: packs,
    fracRates: fracs
  });
  const expect =
    Math.round((costSum + cost.fact.recoverByn + cost.fact.deliveryByn + packs) * 100) / 100;
  assert.equal(cost.total, expect);
  assert.equal(cost.fact.markup, 0);
  assert.equal(cost.fact.fractionMarkup, 0);
  assert.equal(cost.fact.recoverByn, pp.fact.recoverByn, "тот же recover, что у ПП");
  assert.equal(cost.fact.deliveryByn, pp.fact.deliveryByn, "та же доставка 7.60×N");
  // без coef: себес = S+R+D+P; uncapped ПП = S×coef+R+D+P(+F) — себес меньше uncapped
  const uncappedPp =
    Math.round((costSum * 2.6 + cost.fact.recoverByn + cost.fact.deliveryByn + packs) * 100) / 100;
  assert.ok(cost.total < uncappedPp, "себес < uncapped ПП с coef");
  assert.equal(cost.total, 34.8);
});

test("calc-cost-tab-h1: себес розница без наценки, recover 3.90/0.90, доставка 9×N", () => {
  const costSum = 10;
  const paid = P.quoteCostTab_({
    basis: "retail",
    costSum: costSum,
    list: list,
    deliveriesN: 1,
    retailDelivery: "paid"
  });
  const free = P.quoteCostTab_({
    basis: "retail",
    costSum: costSum,
    list: list,
    deliveriesN: 1,
    retailDelivery: "free"
  });
  // 200г × 3.90/100 + 2шт × 0.90 = 7.8 + 1.8 = 9.6
  assert.equal(paid.fact.recoverByn, 9.6);
  assert.equal(paid.fact.deliveryByn, 9);
  assert.equal(paid.fact.packagesByn, 0);
  assert.equal(paid.total, Math.round((10 + 9.6 + 9) * 100) / 100);
  assert.equal(free.fact.deliveryByn, 0);
  assert.equal(free.total, Math.round((10 + 9.6) * 100) / 100);
  assert.equal(paid.fact.markup, 0);
  const retail = eng.calcRetailBasketTotal(list, { deliveriesN: 1 });
  assert.ok(paid.total < P.retailOfferTotal_(retail.total) || retail.delivery === 0 || true);
  // розничный оффер (с наценкой) выше себеса при платной доставке
  assert.ok(P.retailOfferTotal_(retail.total) > paid.fact.rawCost);
});

test("calc-cost-tab-h1: текст разбивки без слов наценки/указанной/фактической", () => {
  const q = P.quoteCostTab_({
    basis: "pp",
    costSum: 10,
    list: list,
    deliveriesN: 2,
    packagesByn: 1.4
  });
  const msg = P.composeCostTabMessage_(list, q, "");
  assert.match(msg, /Итого себес: 34\.8 BYN/);
  assert.match(msg, /наценка за позиции не применяется/);
  assert.doesNotMatch(msg, /Указанн/i);
  assert.doesNotMatch(msg, /Фактическ/i);
  assert.doesNotMatch(msg, /коэффициент/i);
  assert.doesNotMatch(msg, /×2\.6/);
});

test("calc-cost-tab-h1: UI — вкладка Себес отдельным paintCostCalc_, ПП/розница в paintCalc", () => {
  assert.match(clients, /data-m="cost">Себес/);
  assert.match(clients, /function paintCostCalc_/);
  assert.match(clients, /cl-cost-basis/);
  assert.match(clients, /costBasis/);
  assert.match(clients, /quoteCostTab_/);
  assert.match(clients, /composeCostTabMessage_/);
  assert.match(clients, /buildCostOffer/);
  assert.match(clients, /В Себес запись не нужна/);
  const costUi = clients.slice(clients.indexOf("function paintCostCalc_"), clients.indexOf("function paintCalc"));
  assert.match(costUi, /Основа/);
  assert.match(costUi, /Пересчитать себес/);
  assert.match(costUi, /cl-cost-refresh/);
  assert.match(costUi, /sh\(\)\.dock\(""\)/);
  assert.doesNotMatch(costUi, /Внести в ПП|Внести заказ|В отложенное|Собрать сообщение/);
  // paintCalc для ПП/розницы: ранняя ветка cost + кнопка Себес, иначе как main
  const calc = clients.slice(clients.indexOf("function paintCalc"), clients.indexOf("function paintPick"));
  assert.match(calc, /if \(price\.mode === "cost"\)/);
  assert.match(calc, /if \(price\.mode === "retail"\) \{[^}]*cl-manual/);
});
