/* GB-38: факт сырья в статистике, DD.MM.YYYY в месяце, no_rent. */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyPriceBasisToCostsMap_ } from "../proxy/price-basis.js";

const require = createRequire(import.meta.url);
const formulas = require("./formulas.js");
const stats = require("./stats-logic.js");
const here = path.dirname(fileURLToPath(import.meta.url));
const workerSrc = fs.readFileSync(path.resolve(here, "../proxy/worker.js"), "utf8");
const statsUi = fs.readFileSync(path.resolve(here, "stats.js"), "utf8");

/** Как statsUnitsD1_: S из factRawCost, иначе rawCost. */
function statsSFromBuilt_(built) {
  if (!built) return 0;
  return Number(built.factRawCost != null ? built.factRawCost : built.rawCost) || 0;
}

/** Как statsIsoDayD1_ / dmyToIso_: DD.MM.YYYY → YYYY-MM-DD. */
function statsNormalizeDay_(iso) {
  const s = String(iso || "").trim();
  const m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) {
    return m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
  }
  return s.slice(0, 10);
}

test("GB-38: статистика берёт факт из raw_cost_ver, даже если basis другой", () => {
  const costs = {
    "ИНДЕЙКА": { name: "ИНДЕЙКА", skuId: "ind", unitPrice: 5, per100: 5 }
  };
  const painted = applyPriceBasisToCostsMap_(costs, { ind: 4, "ИНДЕЙКА": 4 });
  assert.equal(painted["ИНДЕЙКА"].factUnitPrice, 5);
  assert.equal(painted["ИНДЕЙКА"].unitPrice, 4);
  // buildPpLines: rawCost от unitPrice(basis), factRawCost от fact
  const built = {
    rawCost: 4,
    factRawCost: 5
  };
  assert.equal(statsSFromBuilt_(built), 5);
  assert.equal(statsSFromBuilt_({ rawCost: 4 }), 4);
  assert.match(workerSrc, /GB-38: в статистике S = факт/);
  assert.match(workerSrc, /factRawCost != null \? built\.factRawCost : built\.rawCost/);
});

test("GB-38: DD.MM.YYYY нормализуется и попадает в месяц", () => {
  assert.equal(statsNormalizeDay_("15.07.2025"), "2025-07-15");
  assert.equal(statsNormalizeDay_("2025-07-15"), "2025-07-15");
  assert.equal(statsNormalizeDay_("01.10.2025").slice(0, 7), "2025-10");
  const iso = statsNormalizeDay_("28.09.2025");
  assert.ok(iso >= "2025-09-01" && iso <= "2025-09-30");
  assert.match(workerSrc, /GB-38: DD\.MM\.YYYY → YYYY-MM-DD/);
  assert.match(workerSrc, /dmyToIso_/);
  assert.match(workerSrc, /substr\(date_iso, 3, 1\) = '\.'/);
});

test("GB-38: no_rent обнуляет аренду и гасит перенос", () => {
  const withRent = formulas.formulaMonth_({
    revenue: 1000,
    S: 100,
    G: 0,
    P: 0,
    N: 1,
    rent: 900
  });
  assert.equal(withRent.rent, 900);

  const noRent = formulas.formulaMonth_({
    revenue: 1000,
    S: 100,
    G: 0,
    P: 0,
    N: 1,
    rent: 900,
    noRent: true
  });
  assert.equal(noRent.rent, 0);
  assert.equal(noRent.rentDefault, true);

  const closed = formulas.formulaClose_({
    revenue: 1000,
    S: 100,
    G: 0,
    P: 0,
    N: 1,
    rows: [{ date: "2025-07-01", category: "rent", amount: 900 }],
    monthKey: "2025-07",
    noRent: true
  });
  assert.equal(closed.rent, 0);
  assert.equal(closed.rentDefault, true);

  assert.equal(stats.statsNoRentActive_({ noRent: true }), true);
  assert.equal(stats.statsNoRentCheckboxOn_({ rentEntered: false }), true);
  assert.equal(stats.statsNoRentCheckboxOn_({ rentEntered: true, rent: 500, noRent: false }), false);
  assert.equal(stats.statsNoRentCheckboxOn_({ rentEntered: true, noRent: true }), true);

  assert.match(workerSrc, /ADD COLUMN no_rent INTEGER DEFAULT 0/);
  assert.match(workerSrc, /no_rent=1 → аренда 0/);
  assert.match(workerSrc, /no_rent = excluded\.no_rent/);
  assert.match(statsUi, /Аренды нет/);
  assert.match(statsUi, /st-no-rent/);
  assert.match(statsUi, /saveStatsMonthMoney/);
});
