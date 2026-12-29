/**
 * GB-50 блок 2: доставки order_id, ЗП курьера по уникальным поездкам,
 * cutter без 3×N, fact.wage из начислений, закрытие недели со staff gaps.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerSrc = fs.readFileSync(path.resolve(here, "../proxy/worker.js"), "utf8");
const weekSrc = fs.readFileSync(path.resolve(here, "week.js"), "utf8");
const peopleSrc = fs.readFileSync(path.resolve(here, "people.js"), "utf8");
const prodSrc = fs.readFileSync(path.resolve(here, "production.js"), "utf8");
const schemaSrc = fs.readFileSync(path.resolve(here, "../proxy/schema.sql"), "utf8");

function extractFn(src, name) {
  const re = new RegExp(
    "(function\\s+" + name + "\\s*\\([^)]*\\)\\s*\\{[\\s\\S]*?\\n\\})",
    "m"
  );
  const m = src.match(re);
  assert.ok(m, "function " + name);
  return m[1];
}

test("GB-50 п.1: setDelivered пишет одну строку с order_id, не цикл по алиасам", () => {
  assert.match(workerSrc, /async function ensureDeliveriesSchema_/);
  assert.match(workerSrc, /ALTER TABLE deliveries ADD COLUMN order_id/);
  assert.match(schemaSrc, /order_id TEXT NOT NULL DEFAULT ''/);
  assert.match(workerSrc, /GB-50: одна строка на заказ/);
  assert.match(prodSrc, /body\.orderId = String\(client\.orderId \|\| client\.id\)/);
  // больше нет цикла INSERT по всем aliases в setDelivered_
  const start = workerSrc.indexOf("async function setDelivered_");
  const end = workerSrc.indexOf("async function setAssemblyFlag_", start);
  const body = workerSrc.slice(start, end);
  assert.doesNotMatch(body, /for \(var ai = 0; ai < aliases\.length/);
  assert.match(body, /order_id/);
  assert.match(workerSrc, /applyDeliveryFlagsToClients_/);
});

test("GB-50 п.2: ЗП курьера по уникальным поездкам (дата+order_id / дата+клиент)", () => {
  assert.match(workerSrc, /function countUniqueDeliveryTrips_/);
  assert.match(workerSrc, /GB-50: 4 BYN за уникальную поездку/);
  assert.doesNotMatch(
    workerSrc.slice(
      workerSrc.indexOf("async function buildStatsStaffWagesD1_"),
      workerSrc.indexOf("async function buildStatsFromD1_")
    ),
    /SELECT COUNT\(\*\) AS n FROM deliveries/
  );

  const sandbox = {
    normalizeMatchKey_: function (raw) {
      return String(raw || "")
        .replace(/\s+/g, " ")
        .trim()
        .toUpperCase();
    }
  };
  vm.runInNewContext(
    extractFn(workerSrc, "countUniqueDeliveryTrips_") +
      "; this.countUniqueDeliveryTrips_ = countUniqueDeliveryTrips_;",
    sandbox
  );
  const rows = [
    { date_iso: "2026-12-01", match_key: "AAA", order_id: "o1" },
    { date_iso: "2026-12-01", match_key: "AAA_LEGACY", order_id: "o1" },
    { date_iso: "2026-12-01", match_key: "BBB", order_id: "" },
    { date_iso: "2026-12-01", match_key: "bbb", order_id: "" },
    { date_iso: "2026-12-02", match_key: "AAA", order_id: "o1" }
  ];
  assert.equal(sandbox.countUniqueDeliveryTrips_(rows), 3);
});

test("GB-50 п.3: cutterDayWage_ без 3×N", () => {
  const fn = extractFn(workerSrc, "cutterDayWage_");
  assert.match(fn, /GB-50: 3×N убран/);
  assert.doesNotMatch(fn, /3 \* n|3 \* \(Number\(N\)/);
  const sandbox = {};
  vm.runInNewContext(fn + "; this.cutterDayWage_ = cutterDayWage_;", sandbox);
  assert.equal(sandbox.cutterDayWage_(300, 6, 2), 10.5);
  assert.equal(sandbox.cutterDayWage_(300, 6, 0), 10.5);
  assert.equal(sandbox.cutterDayWage_(0, 4, 10), 2);
});

test("GB-50 п.4: fact.wage = staffCost (реальные начисления), не parts.pack", () => {
  const start = workerSrc.indexOf("async function buildStatsFromD1_");
  const end = workerSrc.indexOf("async function cutoverGetStats_", start);
  const body = workerSrc.slice(start, end);
  assert.match(body, /GB-50: fact\.wage = реальные начисления/);
  assert.match(body, /wage: shell\.staffCost/);
  assert.doesNotMatch(body, /wage: statsKopeckD1_\(parts\.cost - parts\.S - parts\.pack\)/);
});

test("GB-50 п.5: закрытие недели — getWeekStaffGaps + UI выбора + красные дни у ЗП", () => {
  assert.match(workerSrc, /async function getWeekStaffGaps_/);
  assert.match(workerSrc, /getWeekStaffGaps/);
  assert.match(weekSrc, /ensureWeekStaffAssigned_/);
  assert.match(weekSrc, /getWeekStaffGaps/);
  assert.match(weekSrc, /saveCuttingCutter|saveAssemblyAssembler/);
  assert.match(peopleSrc, /staffGaps/);
  assert.match(peopleSrc, /getWeekStaffGaps/);
  assert.match(peopleSrc, /b-danger/);
});
