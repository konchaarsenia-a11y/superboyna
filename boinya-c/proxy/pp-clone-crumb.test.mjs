/**
 * t722: при копировании корзины ПП → заказ сохраняем crumbKind/sources/ratio.
 * Баг: clonePpBasketD1_ в worker.js оставлял только cat/main/sub/value.
 */
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ppCloneRowWithQty_, resolvePpPerDeliverySuggest_ } from "./pp-per-delivery.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerSrc = fs.readFileSync(path.join(here, "worker.js"), "utf8");

const crumbMix = {
  cat: "crumb",
  main: "КРОШКА",
  name: "КРОШКА",
  sub: "",
  value: 100,
  val: 100,
  crumbKind: "mix4:dress",
  sources: [
    { cat: "dressura", name: "ЛЁГКОЕ", main: "ЛЁГКОЕ", sub: "", value: 25 },
    { cat: "dressura", name: "СЕРДЦЕ", main: "СЕРДЦЕ", sub: "", value: 25 },
    { cat: "dressura", name: "РУБЕЦ Т", main: "РУБЕЦ Т", sub: "", value: 25 },
    { cat: "dressura", name: "ПОЧКИ", main: "ПОЧКИ", sub: "", value: 25 }
  ],
  ratio: [25, 25, 25, 25]
};

test("t722: ppCloneRowWithQty_ переносит crumbKind/sources/ratio", () => {
  const row = ppCloneRowWithQty_(crumbMix, 100);
  assert.equal(row.cat, "crumb");
  assert.equal(row.crumbKind, "mix4:dress");
  assert.equal(row.sources.length, 4);
  assert.deepEqual(row.ratio, [25, 25, 25, 25]);
  assert.equal(row.value, 100);
  assert.equal(row.sources[0].name, "ЛЁГКОЕ");
});

test("t722: suggest N1 auto сохраняет состав крошки", () => {
  const r = resolvePpPerDeliverySuggest_({
    basket: [crumbMix],
    basket2: [],
    slot: 1,
    deliveriesN: 1
  });
  assert.equal(r.proposed.length, 1);
  assert.equal(r.proposed[0].crumbKind, "mix4:dress");
  assert.equal(r.proposed[0].sources.length, 4);
  assert.deepEqual(r.proposed[0].ratio, [25, 25, 25, 25]);
});

test("t722: suggest N2 auto-split сохраняет crumb meta в обоих слотах", () => {
  const r = resolvePpPerDeliverySuggest_({
    basket: [crumbMix],
    basket2: [],
    slot: 1,
    deliveriesN: 2,
    ppManualDist: false
  });
  assert.ok(r.delivery1.length >= 1);
  assert.ok(r.delivery2.length >= 1);
  assert.equal(r.delivery1[0].crumbKind, "mix4:dress");
  assert.equal(r.delivery2[0].crumbKind, "mix4:dress");
  assert.equal(r.delivery1[0].sources.length, 4);
  assert.equal(r.delivery2[0].sources.length, 4);
});

test("t722: worker clonePpBasketD1_ использует ppCloneRowWithQty_", () => {
  assert.match(workerSrc, /t722/);
  assert.match(workerSrc, /ppCloneRowWithQty_/);
  const cloneFn = workerSrc.match(/function clonePpBasketD1_[\s\S]*?\n\}/);
  assert.ok(cloneFn, "clonePpBasketD1_ found");
  assert.match(cloneFn[0], /ppCloneRowWithQty_/);
  assert.match(cloneFn[0], /crumbKind|t722/);
});
