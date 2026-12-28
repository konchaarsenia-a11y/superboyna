/* GB-44: Прайс/Себес — owner, D1 canon, costBasis, Минск, ГОВЯДИНА alias. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const appSrc = fs.readFileSync(path.resolve(here, "app.js"), "utf8");
const retailSrc = fs.readFileSync(path.resolve(here, "retail-admin.js"), "utf8");
const orderSrc = fs.readFileSync(path.resolve(here, "order-engine.js"), "utf8");
const workerSrc = fs.readFileSync(path.resolve(here, "../proxy/worker.js"), "utf8");
const canonSrc = fs.readFileSync(path.resolve(here, "../proxy/price-canon-v2.js"), "utf8");
const workflowSrc = fs.readFileSync(path.resolve(here, "../../.github/workflows/raw-kg-shrink.yml"), "utf8");
const eng = require("./order-engine.js");

test("GB-44 п.1: retailPriceScreen owner-only + save gate + worker owner_only без GAS", () => {
  assert.match(appSrc, /retailPriceScreen[\s\S]{0,80}roles:\s*"owner"/);
  assert.match(retailSrc, /isOwner\(\) \? '<button[^']*rp-save/);
  assert.match(retailSrc, /GB-44 п\.1/);
  assert.match(workerSrc, /owner_only[\s\S]{0,40}cutover: true[\s\S]{0,40}action: a/);
  assert.match(workerSrc, /фоновую запись saveRetailPrices в GAS убрали/);
  assert.doesNotMatch(
    workerSrc,
    /нет snap доступа — пусть GAS решит/
  );
});

test("GB-44 п.3/8: без showcase/frac патчей и без GAS getRetail", () => {
  assert.match(workerSrc, /GB-44 п\.3\/8/);
  const getFn = workerSrc.match(/async function getRetailPriceListD1_\([\s\S]*?^async function saveRetailPricesD1_/m);
  assert.ok(getFn);
  assert.doesNotMatch(getFn[0], /applyRetailShowcasePatchD1_/);
  assert.doesNotMatch(getFn[0], /applyFracGridPatchD1_/);
  assert.doesNotMatch(getFn[0], /gasProxy_\("getRetailPriceList"/);
  assert.match(retailSrc, /без устаревшего текста Deploy Code\.gs/);
  assert.match(retailSrc, /не звать loadRawCosts холостым/);
});

test("GB-44 п.4/15: factCost и retail cache по полному ключу", () => {
  assert.match(retailSrc, /factCostBySku_\[normSkuKey_\(rawKey\)\]/);
  assert.match(retailSrc, /нет себеса/);
  assert.match(retailSrc, /retailPriceBySku_\[full\] = p/);
  assert.match(retailSrc, /не занулять партии фракций/);
  assert.match(retailSrc, /batchesBySku/);
  assert.match(workerSrc, /batchesBySku: batchesBySku/);
});

test("GB-44 п.5/6: costBasis preserve + validation + fee=0 + force load", () => {
  assert.match(workerSrc, /GB-44 п\.5/);
  assert.match(workerSrc, /body\.costBasis = prev\.costBasis/);
  assert.match(workerSrc, /Некорректная цена/);
  assert.match(workerSrc, /Некорректная доставка/);
  assert.match(retailSrc, /load\(\{ force: true \}\)/);
  assert.match(retailSrc, /fee\/freeFrom = 0 показывать как 0/);
  assert.match(retailSrc, /freeFrom != null \? res\.delivery\.freeFrom/);
});

test("GB-44 п.7: addPricePosition без GAS + retailPrices sync", () => {
  const addFn = workerSrc.match(/async function addPricePosition_\([\s\S]*?^async function listOwnerExpenses_/m);
  assert.ok(addFn);
  assert.match(addFn[0], /GB-44 п\.7/);
  assert.doesNotMatch(addFn[0], /gasProxy_\("addPricePosition"/);
  assert.match(addFn[0], /retailPrices/);
  assert.match(addFn[0], /stageCNoteRetail_/);
});

test("GB-44 п.9/11/12: publish без _wkOk; costBasis init; minsk today", () => {
  assert.match(workerSrc, /GB-44 п\.9/);
  assert.doesNotMatch(
    workerSrc,
    /if \(a === "publishRetailFromCosts"\) \{\s*if \(!\(actor && \(actor\.isOwner/
  );
  assert.match(workerSrc, /GB-44 п\.11/);
  assert.match(workerSrc, /без costBasis — якорь от priceBasisMap/);
  assert.match(workerSrc, /retailItemsWithoutBareParents_/);
  assert.match(workerSrc, /function minskIsoToday_/);
  assert.match(canonSrc, /minskIsoTodayV2_/);
  assert.match(canonSrc, /не 9999-12-31/);
  const promoteFn = workerSrc.match(/async function promoteRawCostToPrice_\([\s\S]*?^async function /m);
  assert.ok(promoteFn);
  assert.match(promoteFn[0], /rawCostEffective_\([\s\S]{0,80}minskIsoToday_\(\)/);
  assert.match(promoteFn[0], /GB-44 п\.12/);
  assert.doesNotMatch(promoteFn[0], /rawCostEffective_\([^)]*9999-12-31/);
});

test("GB-44 п.13/14/16: дата Минск; shrink/yield; refreshQuiet", () => {
  assert.match(retailSrc, /function minskToday_/);
  assert.match(retailSrc, /GB-44 п\.13/);
  assert.match(workerSrc, /GB-44 п\.14/);
  assert.match(workerSrc, /shrink = Math\.round\(\(1 - shrinkPct \/ 100\)/);
  assert.match(retailSrc, /не сбрасывать несохранённый ввод/);
  assert.match(retailSrc, /a === feeEl \|\| a === freeEl/);
});

test("GB-44 rename: ГОВЯДИНА + алиас МЯСНЫЕ ЛОМТИКИ", () => {
  assert.match(canonSrc, /name: "ГОВЯДИНА"/);
  assert.match(canonSrc, /"МЯСНЫЕ ЛОМТИКИ"/);
  assert.match(workerSrc, /МЯСНЫЕ ЛОМТИКИ → ГОВЯДИНА/);
  assert.match(orderSrc, /"МЯСНЫЕ ЛОМТИКИ": "ГОВЯДИНА"/);
  assert.match(orderSrc, /"ГОВЯДИНА": "ГОВЯДИНА"/);
  assert.ok(eng && typeof eng.igAliasResolve === "function");
  assert.equal(eng.igAliasResolve("МЯСНЫЕ ЛОМТИКИ"), "ГОВЯДИНА");
  assert.equal(eng.igAliasResolve("ЛОМТИКИ"), "ГОВЯДИНА");
  assert.equal(eng.igAliasResolve("ГОВЯДИНА"), "ГОВЯДИНА");
});

test("GB-44 п.20: raw-kg-shrink dry + backup rotation", () => {
  assert.match(workflowSrc, /raw-kg-shrink-dry\.mjs/);
  assert.match(workflowSrc, /dry formula kg\+shrink \(no prod D1\)/);
  assert.doesNotMatch(workflowSrc, /node scripts\/raw-kg-shrink-live\.mjs/);
  assert.match(workerSrc, /function rotateSnapBackups_/);
  assert.match(workerSrc, /retailPricesBackup:latest/);
});
