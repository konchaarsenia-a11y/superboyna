/**
 * price-basis-interest-h1: факт vs себес в цене; интерес от факта.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  applyPriceBasisToCostsMap_,
  dualCostLine_,
  seedPriceBasisMissing_
} from "../proxy/price-basis.js";

const require = createRequire(import.meta.url);
const Interest = require("./coef-interest.js");
const PriceLogic = require("./price-logic.js");

test("seed: missing basis starts equal to fact", () => {
  const factual = { "ИНДЕЙКА": 4.2, sku_ind: 4.2 };
  const existing = { "ИНДЕЙКА": 4.2 };
  const miss = seedPriceBasisMissing_(factual, existing);
  assert.equal(miss.length, 1);
  assert.equal(miss[0].key, "sku_ind");
  assert.equal(miss[0].cost, 4.2);
});

test("applyPriceBasis: unitPrice = basis, factUnitPrice = факт", () => {
  const costs = {
    "ИНДЕЙКА": { name: "ИНДЕЙКА", skuId: "ind", unitPrice: 5, per100: 5 }
  };
  const painted = applyPriceBasisToCostsMap_(costs, { ind: 4, "ИНДЕЙКА": 4 });
  assert.equal(painted["ИНДЕЙКА"].factUnitPrice, 5);
  assert.equal(painted["ИНДЕЙКА"].unitPrice, 4);
  assert.equal(painted["ИНДЕЙКА"].per100, 4);
});

test("без basis: unitPrice не меняется, fact = unit", () => {
  const costs = {
    X: { name: "X", unitPrice: 3.3, per100: 3.3 }
  };
  const painted = applyPriceBasisToCostsMap_(costs, {});
  assert.equal(painted.X.unitPrice, 3.3);
  assert.equal(painted.X.factUnitPrice, 3.3);
});

test("dualCostLine формат", () => {
  assert.match(dualCostLine_(5, 4), /факт 5/);
  assert.match(dualCostLine_(5, 4), /в цене 4/);
});

test("сохранение факта не меняет клиентскую цену (quote от basis)", () => {
  const P = PriceLogic;
  const list = [{ name: "ИНДЕЙКА", cat: "dressura", val: 100 }];
  /* себес в цене 4 → цена; факт 5 не участвует в quote total */
  const qBefore = P.quotePp({
    scheme: "RAW26",
    coef: 2.6,
    deliveriesN: 2,
    costSum: 4,
    factCostSum: 4,
    list: list,
    packagesByn: 0
  });
  const qAfter = P.quotePp({
    scheme: "RAW26",
    coef: 2.6,
    deliveriesN: 2,
    costSum: 4,
    factCostSum: 5,
    list: list,
    packagesByn: 0
  });
  assert.equal(qBefore.total, qAfter.total);
  assert.equal(qAfter.fact.rawCost, 5);
  assert.equal(qAfter.fact.priceBasisRawCost, 4);
});

test("Перенести в цену меняет costSum → меняет цену", () => {
  const P = PriceLogic;
  const list = [{ name: "ИНДЕЙКА", cat: "dressura", val: 100 }];
  const before = P.quotePp({
    scheme: "RAW26",
    coef: 2.6,
    deliveriesN: 2,
    costSum: 4,
    factCostSum: 5,
    list: list,
    packagesByn: 0
  });
  const after = P.quotePp({
    scheme: "RAW26",
    coef: 2.6,
    deliveriesN: 2,
    costSum: 5,
    factCostSum: 5,
    list: list,
    packagesByn: 0
  });
  assert.notEqual(before.total, after.total);
});

test("recalcPpFactCostSum читает factUnitPrice", () => {
  const P = PriceLogic;
  const res = {
    lines: [
      { name: "ИНДЕЙКА", sub: "", val: 100, unitPrice: 4, factUnitPrice: 5, piece: false }
    ]
  };
  const list = [{ name: "ИНДЕЙКА", cat: "dressura", val: 100 }];
  assert.equal(P.recalcPpCostSum(res, list), 4);
  assert.equal(P.recalcPpFactCostSum(res, list), 5);
});

test("метка интереса от фактического себеса", () => {
  /* оборот 70, факт-себес 56 → 20% = без интереса */
  const a = Interest.analyze(70, 56);
  assert.equal(a.current, "meh");
  const chip = Interest.shortChip_(70, 56, (s) => String(s));
  assert.match(chip, /без интереса/);
  assert.match(chip, /data-tier="meh"/);
  /* если бы считали от price-basis ниже — tier другой; факт 40 при обороте 70 → ~43% high */
  const fromFact = Interest.analyze(70, 40);
  assert.equal(fromFact.current, "high");
});
