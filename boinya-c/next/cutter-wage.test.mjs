import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ui = fs.readFileSync(path.resolve(here, "production.js"), "utf8");
const formulas = fs.readFileSync(path.resolve(here, "formulas.js"), "utf8");
const worker = fs.readFileSync(path.resolve(here, "../proxy/worker.js"), "utf8");
const gs = fs.readFileSync(path.resolve(here, "../../Code.gs"), "utf8");

const sandbox = { window: {} };
vm.runInNewContext(formulas, sandbox);
sandbox.window.BoinyaFormulas = sandbox.BoinyaFormulas;
vm.runInNewContext(ui, sandbox);
const prod = sandbox.window.BoinyaProduction;

test("кто режет спрашивается, пока на день никто не выбран", () => {
  assert.equal(prod.needCutterAsk_(null), true);
  assert.equal(prod.needCutterAsk_({ id: "", name: "" }), true);
  assert.equal(prod.needCutterAsk_({ id: "827", name: "Аня" }), false);
});

test("объёмы дня: граммы и штуки отдельно", () => {
  const vol = prod.cutVolumes_([
    { dry: 200, unit: "гр" },
    { dry: 4, unit: "шт" },
    { dry: 100, unit: "гр" }
  ]);
  assert.equal(vol.G, 300);
  assert.equal(vol.P, 4);
});

test("ЗП дня по канону и не в чистую прибыль", () => {
  assert.equal(prod.cutterWage_(300, 6, 2), 16.5);
  assert.equal(sandbox.BoinyaFormulas.formulaParts_({ G: 300, P: 6, N: 2 }).wage, 16.5);
  assert.ok(worker.includes("countsInProfit: false"));
  assert.ok(worker.includes("function listCuttingWages_"));
  assert.ok(worker.includes("CREATE TABLE IF NOT EXISTS cutting_day_wage"));
  assert.ok(gs.includes("function handleListCuttingWages"));
  assert.ok(gs.includes("ЗП_Нарезка"));
  assert.ok(ui.includes("Кто сегодня режет?"));
  const ask = ui.slice(ui.indexOf("title: \"Кто сегодня режет?\""));
  assert.equal(ask.slice(0, 500).includes("·"), false);
});

test("ceh-pack-h1.12: нарезка без 3×N, сборка только 3×N", () => {
  assert.equal(prod.cutOnlyWage_(300, 6), 10.5);
  assert.equal(prod.assemblyOnlyWage_(2), 6);
  assert.ok(/N\s*=\s*0/.test(ui));
  assert.ok(ui.includes("Кто сегодня собирает?"));
  assert.ok(worker.includes("assembly_day_wage"));
  assert.ok(worker.includes("saveAssemblyAssembler_"));
  assert.ok(!gs.includes("function handleStopCuttingSession"));
});

test("ceh-pack-h1.12b: ЗП сборщика по числу Собран, не deliveriesOfDay", () => {
  assert.equal(prod.assemblyOnlyWage_(2), 6);
  assert.equal(prod.assemblyOnlyWage_(1), 3);
  assert.ok(worker.includes("ceh-pack-h1.12b"));
  assert.ok(worker.includes("countAssembledOrders_"));
  assert.ok(worker.includes("recountAssemblyWageForDay_"));
  assert.ok(ui.includes("ceh-pack-h1.12b"));
  assert.equal(/async function deliveriesOfDay_/.test(ui), false);
  assert.equal(/action:\s*"saveAssemblyAssembler"[\s\S]{0,200}N:\s*String/.test(ui), false);
});
