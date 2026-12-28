/* GB-41: getStats из D1 без GAS, no_tax, реальные ЗП сотрудников. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const formulas = require("./formulas.js");
const stats = require("./stats-logic.js");
const here = path.dirname(fileURLToPath(import.meta.url));
const workerSrc = fs.readFileSync(path.resolve(here, "../proxy/worker.js"), "utf8");
const statsUi = fs.readFileSync(path.resolve(here, "stats.js"), "utf8");

test("GB-41 п.1: cutoverGetStats_ считает месяц из D1 без GAS / stats_snap_missing", () => {
  assert.match(workerSrc, /GB-41: getStats только из D1/);
  assert.match(workerSrc, /async function buildStatsFromD1_/);
  assert.match(workerSrc, /async function cutoverGetStats_/);
  const cutFn = workerSrc.match(/async function cutoverGetStats_\([\s\S]*?^\/\*\* Универсальный D1\+SWR/m);
  assert.ok(cutFn, "cutoverGetStats_ body");
  assert.doesNotMatch(cutFn[0], /gasProxy_\("getStats"/);
  assert.doesNotMatch(cutFn[0], /stats_snap_missing/);
  assert.match(cutFn[0], /buildStatsFromD1_/);
  assert.match(workerSrc, /buildStatsFormulaD1_/);
  assert.match(workerSrc, /fromGas: false/);
});

test("GB-41 п.2: no_tax=0 → 20%, no_tax=1 → налог 0 и «не облагается»", () => {
  const taxed = formulas.formulaClose_({
    revenue: 1000,
    S: 100,
    G: 0,
    P: 0,
    N: 1,
    rows: [],
    monthKey: "2026-12",
    noRent: true,
    noTax: false
  });
  assert.ok(taxed.profit > 0);
  assert.equal(taxed.taxRate, 0.2);
  assert.equal(taxed.tax, Math.round(taxed.profit * 0.2 * 100) / 100);
  assert.equal(taxed.afterTax, Math.round((taxed.profit - taxed.tax) * 100) / 100);
  assert.equal(taxed.noTax, false);

  const free = formulas.formulaClose_({
    revenue: 1000,
    S: 100,
    G: 0,
    P: 0,
    N: 1,
    rows: [],
    monthKey: "2026-12",
    noRent: true,
    noTax: true
  });
  assert.equal(free.noTax, true);
  assert.equal(free.taxRate, 0);
  assert.equal(free.tax, 0);
  assert.equal(free.afterTax, free.profit);
  assert.equal(free.taxLabel, "не облагается");

  assert.equal(stats.statsNoTaxActive_({ noTax: true }), true);
  assert.equal(stats.statsNoTaxActive_({ no_tax: 1 }), true);
  assert.equal(stats.statsNoTaxActive_({ noTax: false }), false);

  assert.match(workerSrc, /ADD COLUMN no_tax INTEGER DEFAULT 0/);
  assert.match(workerSrc, /no_tax = excluded\.no_tax/);
  assert.match(workerSrc, /noTax: noTax/);
  assert.match(statsUi, /Без налога/);
  assert.match(statsUi, /st-no-tax/);
  assert.match(statsUi, /не облагается/);
  assert.match(statsUi, /saveNoTax|noTax:/);
});

test("GB-41 п.3: реальные ЗП > 0 без слотов «не выбран»", () => {
  assert.match(workerSrc, /async function buildStatsStaffWagesD1_/);
  assert.match(workerSrc, /cutting_day_wage|listCuttingWages_/);
  assert.match(workerSrc, /assembly_day_wage|role === "assembly"/);
  assert.match(workerSrc, /nDel \* 4|courierPay/);
  assert.match(workerSrc, /wage > 0/);
  assert.match(statsUi, /periodRes\.staff/);
  assert.match(statsUi, /Number\(s\.wage\) > 0/);
  // hot-fix: заголовок «Зарплата» теперь с кнопкой ? (helpBtn("st-wage"))
  const staffCard = statsUi.match(/<p class="b-lbl" style="margin-top:0">Зарплата ' \+ helpBtn\("st-wage"\)[\s\S]*?<\/article>/);
  assert.ok(staffCard);
  assert.doesNotMatch(staffCard[0], /Нарезчик-сборщик/);
  assert.doesNotMatch(staffCard[0], /"не выбран"/);
  assert.doesNotMatch(staffCard[0], /line\("Курьер"/);
  assert.match(staffCard[0], /periodRes\.staff|staffList/);
});
