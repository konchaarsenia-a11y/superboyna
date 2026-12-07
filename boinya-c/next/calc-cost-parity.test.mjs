/**
 * calc-cost-tab-h1: ПП/розница на ветке = bit-identical с origin/main
 * (те же функции, что UI: quotePp + subscriptionOfferWithPacks_ + offerMessage;
 *  retail: calcRetailBasketTotal + retailOfferTotal_ + composeRetailClientMessage).
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const require = createRequire(import.meta.url);
const P = require("./price-logic.js");
const eng = require("./order-engine.js");

function loadMainPrice() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "boinya-main-price-"));
  const files = [
    "price-logic.js",
    "order-engine.js",
    "formulas.js",
    "crumb-scheme.js",
    "ig-labels.js",
    "basket-amount.js",
    "cut-frac.js"
  ];
  for (const f of files) {
    const src = path.join("boinya-c/next", f);
    try {
      const body = execFileSync("git", ["-C", repo, "show", "origin/main:" + src], { encoding: "utf8" });
      fs.writeFileSync(path.join(tmp, f), body);
    } catch (e) {
      /* optional deps */
    }
  }
  const req = createRequire(path.join(tmp, "entry.cjs"));
  return req("./price-logic.js");
}

const Pmain = loadMainPrice();
const engMain = (function () {
  const tmpEng = fs.mkdtempSync(path.join(os.tmpdir(), "boinya-main-eng-"));
  for (const f of ["order-engine.js", "formulas.js", "crumb-scheme.js", "ig-labels.js", "basket-amount.js", "cut-frac.js"]) {
    try {
      const body = execFileSync("git", ["-C", repo, "show", "origin/main:boinya-c/next/" + f], { encoding: "utf8" });
      fs.writeFileSync(path.join(tmpEng, f), body);
    } catch (e) {}
  }
  return createRequire(path.join(tmpEng, "entry.cjs"))("./order-engine.js");
})();

const note = "домофон 12";
const fracs = { slices: 0, strips: 1, large: 1, medium: 2, small: 3, extraSmall: 4 };

const CASES = [
  {
    id: "pp-n2-cap",
    list: [
      { cat: "dressura", main: "ЛЁГКОЕ", name: "ЛЁГКОЕ", sub: "Ломтики", val: 200, value: 200 },
      { cat: "chew", main: "РОГА", name: "РОГА", sub: "", val: 2, value: 2 }
    ],
    costSum: 10,
    n: 2,
    packs: 0,
    mode: "pp"
  },
  {
    id: "pp-n1",
    list: [{ cat: "dressura", main: "ЛЁГКОЕ", name: "ЛЁГКОЕ", sub: "Среднее", val: 50, value: 50 }],
    costSum: 2.12,
    n: 1,
    packs: 0,
    mode: "pp"
  },
  {
    id: "pp-n2-packs",
    list: [{ cat: "dressura", main: "ЛЁГКОЕ", name: "ЛЁГКОЕ", sub: "Ломтики", val: 200, value: 200 }],
    costSum: 8.5,
    n: 2,
    packs: 2.72,
    mode: "pp"
  },
  {
    id: "pp-n4",
    list: [
      { cat: "dressura", main: "ЛЁГКОЕ", name: "ЛЁГКОЕ", sub: "Полоски", val: 100, value: 100 },
      { cat: "chew", main: "СУСТАВ", name: "СУСТАВ", sub: "", val: 4, value: 4 }
    ],
    costSum: 12.4,
    n: 4,
    packs: 1.4,
    mode: "pp"
  },
  {
    id: "retail-paid",
    list: [
      { cat: "dressura", main: "ЛЁГКОЕ", name: "ЛЁГКОЕ", sub: "Ломтики", val: 200, value: 200 },
      { cat: "chew", main: "РОГА", name: "РОГА", sub: "", val: 2, value: 2 }
    ],
    n: 1,
    mode: "retail",
    retailDelivery: "paid"
  },
  {
    id: "retail-free",
    list: [
      { cat: "dressura", main: "ЛЁГКОЕ", name: "ЛЁГКОЕ", sub: "Ломтики", val: 400, value: 400 }
    ],
    n: 1,
    mode: "retail",
    retailDelivery: "free"
  }
];

/** Как offerFromCost_ при fact=0 (локальный путь UI Расчёта). */
function uiPpOffer(modP, modEng, c) {
  const quote = modP.quotePp({
    scheme: "RAW26",
    coef: 2.6,
    deliveriesN: c.n,
    costSum: c.costSum,
    list: c.list,
    packagesByn: c.packs,
    fracRates: fracs,
    note: note
  });
  const retail = modEng.calcRetailBasketTotal(c.list, { deliveriesN: c.n });
  const sub = modP.subscriptionOfferWithPacks_({
    fact: 0,
    factPacks: null,
    packagesByn: c.packs,
    quoteTotal: quote.total,
    retailTotal: retail.total,
    scheme: "RAW26"
  });
  const message = modP.offerMessage({
    scheme: "RAW26",
    mode: "pp",
    list: c.list,
    deliveriesN: c.n,
    note: note,
    retailTotal: retail.total,
    subTotal: sub,
    dogCount: 1,
    dogNames: { 1: "", 2: "" }
  });
  return {
    quoteTotal: quote.total,
    recover: quote.fact.recoverByn,
    delivery: quote.fact.deliveryByn,
    sub: sub,
    message: message,
    retailTotal: retail.total
  };
}

/** Как retailCalcChoice_ + retailOfferTotal_ + composeRetailClientMessage в UI. */
function uiRetailOffer(modP, modEng, c) {
  const auto = modEng.calcRetailBasketTotal(c.list || [], { deliveriesN: 1 });
  const mode = c.retailDelivery === "paid" || c.retailDelivery === "free"
    ? c.retailDelivery
    : (auto.delivery > 0 ? "paid" : "free");
  const quote = typeof modEng.retailQuote === "function"
    ? modEng.retailQuote(c.list || [], mode === "paid")
    : auto;
  const total = modP.retailOfferTotal_(quote.total);
  const message = modP.composeRetailClientMessage(c.list, total, note);
  return {
    goods: quote.goods,
    delivery: quote.delivery,
    total: total,
    message: message,
    mode: mode
  };
}

test("calc-cost-tab-h1: ПП/розница ветка ≡ origin/main на 6 составах (суммы+текст)", () => {
  for (const c of CASES) {
    if (c.mode === "pp") {
      const a = uiPpOffer(P, eng, c);
      const b = uiPpOffer(Pmain, engMain, c);
      assert.equal(a.quoteTotal, b.quoteTotal, c.id + " quoteTotal");
      assert.equal(a.recover, b.recover, c.id + " recover");
      assert.equal(a.delivery, b.delivery, c.id + " delivery");
      assert.equal(a.sub, b.sub, c.id + " sub");
      assert.equal(a.retailTotal, b.retailTotal, c.id + " retailTotal");
      assert.equal(a.message, b.message, c.id + " message");
    } else {
      const a = uiRetailOffer(P, eng, c);
      const b = uiRetailOffer(Pmain, engMain, c);
      assert.equal(a.goods, b.goods, c.id + " goods");
      assert.equal(a.delivery, b.delivery, c.id + " delivery");
      assert.equal(a.total, b.total, c.id + " total");
      assert.equal(a.message, b.message, c.id + " message");
    }
  }
});

test("calc-cost-tab-h1: quotePp/retailOffer на ветке не отличаются от main (прямые вызовы)", () => {
  const list = CASES[0].list;
  for (const n of [1, 2, 4]) {
    const opts = {
      scheme: "RAW26",
      coef: 2.6,
      deliveriesN: n,
      costSum: 10,
      list: list,
      packagesByn: n === 2 ? 1.4 : 0,
      fracTotal: 0
    };
    const a = P.quotePp(opts);
    const b = Pmain.quotePp(opts);
    assert.equal(a.total, b.total, "N=" + n + " total");
    assert.equal(a.fact.recoverByn, b.fact.recoverByn, "N=" + n + " recover");
    assert.equal(a.fact.deliveryByn, b.fact.deliveryByn, "N=" + n + " delivery");
  }
  const r = eng.calcRetailBasketTotal(list, { deliveriesN: 1 });
  const rm = engMain.calcRetailBasketTotal(list, { deliveriesN: 1 });
  assert.equal(r.total, rm.total);
  assert.equal(P.retailOfferTotal_(r.total), Pmain.retailOfferTotal_(rm.total));
});
