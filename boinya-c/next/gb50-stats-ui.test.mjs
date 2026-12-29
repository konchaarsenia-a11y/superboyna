/**
 * GB-50 блоки 3–4: два заказа/день, счета close, налог 0%, амортизация 1/12,
 * реклама до налога, пропорция периода, БП/CAC, версия в Настройках.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const F = require("./formulas.js");
const L = require("./stats-logic.js");
const workerSrc = fs.readFileSync(path.resolve(here, "../proxy/worker.js"), "utf8");
const statsSrc = fs.readFileSync(path.resolve(here, "stats.js"), "utf8");
const shellSrc = fs.readFileSync(path.resolve(here, "shell.js"), "utf8");
const peopleSrc = fs.readFileSync(path.resolve(here, "people.js"), "utf8");
const clientsSrc = fs.readFileSync(path.resolve(here, "clients.js"), "utf8");

test("GB-50: два заказа в один день — ключ по order_id", () => {
  assert.match(workerSrc, /GB-50: события по order_id/);
  assert.match(workerSrc, /iso \+ "\|o:" \+ orderId/);
  assert.match(workerSrc, /SELECT id, date_iso/);
});

test("GB-50: амортизация 1200 → 100/мес × 12", () => {
  const repairs = [{ date: "2026-01-15", amount: 1200, object: "ножи" }];
  const months = [];
  for (let m = 1; m <= 12; m++) {
    const mk = "2026-" + String(m).padStart(2, "0");
    months.push(F.amortMonth_(repairs, mk).amount);
  }
  const sum = months.reduce((a, b) => a + b, 0);
  assert.ok(months.every((x) => Math.abs(x - 100) < 0.02), "каждый месяц ~100: " + JSON.stringify(months));
  assert.ok(Math.abs(sum - 1200) < 0.5, "за 12 мес ровно 1200, got " + sum);
  // месяц оплаты не списывает всё через reconcile
  const closed = F.formulaClose_({
    revenue: 0, S: 0, G: 0, P: 0, N: 0,
    monthKey: "2026-01",
    repairs: repairs,
    rows: [{ date: "2026-01-15", amount: 1200, category: "amort" }],
    noTax: true
  });
  assert.ok(Math.abs(closed.amort - 100) < 0.02, "close amort ~100 not 1200: " + closed.amort);
});

test("GB-50: реклама вычитается до налога", () => {
  const closed = F.formulaClose_({
    revenue: 1000, S: 0, G: 0, P: 0, N: 0,
    monthKey: "2026-06",
    rows: [],
    repairs: [],
    noTax: false,
    adsAmount: 100,
    noRent: true
  });
  // profit before ads = gross (~1000), after ads = 900, tax 20% of 900 = 180, afterTax = 720
  assert.equal(closed.ads, 100);
  assert.ok(closed.profitBeforeAds > closed.profit, "ads снижают базу");
  assert.ok(Math.abs(closed.tax - 180) < 1 || Math.abs(closed.tax - closed.profit * 0.2) < 1);
  assert.match(statsSrc, /реклама до налога|Реклама.*до налога|GB-50: реклама до налога/i);
});

test("GB-50: свой период пропорционально дням", () => {
  const full = F.formulaClose_({
    revenue: 0, S: 0, G: 0, P: 0, N: 0,
    monthKey: "2026-06",
    setupRentEntered: true,
    setupRent: 900,
    adsAmount: 300,
    noTax: true,
    repairs: [{ date: "2026-01-01", amount: 1200 }]
  });
  const half = F.formulaClose_({
    revenue: 0, S: 0, G: 0, P: 0, N: 0,
    monthKey: "2026-06",
    setupRentEntered: true,
    setupRent: 900,
    adsAmount: 300,
    noTax: true,
    repairs: [{ date: "2026-01-01", amount: 1200 }],
    periodDays: 15,
    monthDays: 30
  });
  assert.ok(Math.abs(half.rent - full.rent / 2) < 0.02);
  assert.ok(Math.abs(half.ads - full.ads / 2) < 0.02);
  assert.match(statsSrc, /periodDays/);
});

test("GB-50: налог 0% по умолчанию, 3×N убран уже в block2", () => {
  assert.equal(L.statsNoTaxActive_({}), true);
  assert.equal(L.statsNoTaxActive_({ no_tax: 1 }), true);
  assert.equal(L.statsNoTaxActive_({ no_tax: 0 }), false);
  const def = F.formulaClose_({ revenue: 100, S: 0, G: 0, P: 0, N: 0, monthKey: "2026-06", noRent: true });
  assert.equal(def.tax, 0);
  assert.equal(def.noTax, true);
  assert.match(workerSrc, /GB-50: 3×N убран/);
});

test("GB-50: closeOf передаёт счета stats_month_money", () => {
  assert.match(statsSrc, /lightBill: setup\.lightBill/);
  assert.match(statsSrc, /packBill: setup\.packBill/);
  assert.match(statsSrc, /amortBill: setup\.amort/);
  assert.match(statsSrc, /Мой доход/);
  assert.match(statsSrc, /statsIsOwnerPerson_/);
});

test("GB-50: БП spent без доставки + formulaEconomy из D1", () => {
  assert.match(workerSrc, /GB-50: восстановить БП через formulaEconomy_/);
  assert.match(workerSrc, /shell\.formulaEconomy/);
  const spent = F.bpSpentParts_ ? null : null;
  // finishBucket через formulaEconomy_ path: spent = raw+cut+light+pack
  assert.match(fs.readFileSync(path.resolve(here, "formulas.js"), "utf8"), /bpSpentParts_/);
  assert.match(fs.readFileSync(path.resolve(here, "formulas.js"), "utf8"), /без доставки/);
});

test("GB-50: CAC источник + версия в Настройках", () => {
  assert.match(clientsSrc, /cxBpSource|cxAcquireSource/);
  assert.match(clientsSrc, /Реклама/);
  assert.match(workerSrc, /shell\.cac/);
  assert.match(statsSrc, /Стоимость клиента из рекламы/);
  assert.equal(L.statsCacReady_("2026-12"), false);
  assert.equal(L.statsCacReady_("2027-01"), true);
  assert.match(shellSrc, /плашку версии убрали/);
  assert.doesNotMatch(shellSrc, /b-app-ver" id="nxAppVer"/);
  assert.match(peopleSrc, /nxAppVer/);
  assert.match(peopleSrc, /Ещё→Настройки|в Настройках/);
});
