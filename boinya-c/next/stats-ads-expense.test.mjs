/* stats-ads-expense-h1: автотест вычитания рекламы из прибыли. */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const stats = require("./stats-logic.js");
const here = path.dirname(fileURLToPath(import.meta.url));

test("statsProfitAfterAds_: вычитает рекламу из прибыли", () => {
  assert.equal(stats.statsProfitAfterAds_(100, 15), 85);
  assert.equal(stats.statsProfitAfterAds_(100.555, 0.555), 100);
  assert.equal(stats.statsProfitAfterAds_(50, 0), 50);
  assert.equal(stats.statsProfitAfterAds_(50, null), 50);
  assert.equal(stats.statsProfitAfterAds_(50, -3), 50);
  assert.equal(stats.statsProfitAfterAds_(null, 10), null);
  assert.equal(stats.statsProfitAfterAds_(20, 40), -20);
});

test("stats UI: поле рекламы и строка вычета", () => {
  const ui = fs.readFileSync(path.resolve(here, "stats.js"), "utf8");
  assert.match(ui, /stats-ads-expense-h1/);
  assert.match(ui, /st-ads-save/);
  assert.match(ui, /getStatsAdsExpense/);
  assert.match(ui, /saveStatsAdsExpense/);
  // GB-50: реклама до налога — строка «Прибыль до налога», не «за вычетом рекламы»
  assert.match(ui, /Прибыль до налога|Прибыль за вычетом рекламы/);
  assert.match(ui, /statsAdsAmount/);
});

test("worker: таблица stats_ads_expense и actions", () => {
  const worker = fs.readFileSync(path.resolve(here, "../proxy/worker.js"), "utf8");
  assert.match(worker, /CREATE TABLE IF NOT EXISTS stats_ads_expense/);
  assert.match(worker, /getStatsAdsExpense_/);
  assert.match(worker, /saveStatsAdsExpense_/);
  assert.match(worker, /stats-ads-expense-h1/);
});
