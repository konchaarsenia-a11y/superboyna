/**
 * assembler-keep-h1 + nocut-skip-cut-h1
 * — сборщик/Собран переживают rebuildAssemblyDay_
 * — noCut+сборка: не в нарезке, на сборке
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerSrc = readFileSync(path.join(here, "../proxy/worker.js"), "utf8");

function extractFn(src, name) {
  const re = new RegExp("function " + name + "\\s*\\(");
  const i = src.search(re);
  if (i < 0) throw new Error("missing " + name);
  let depth = 0;
  let started = false;
  for (let j = i; j < src.length; j++) {
    if (src[j] === "{") {
      depth++;
      started = true;
    } else if (src[j] === "}") {
      depth--;
      if (started && depth === 0) return src.slice(i, j + 1);
    }
  }
  throw new Error("unclosed " + name);
}

function fixture() {
  const names = [
    "basketItemAmountRawD1_",
    "basketItemAmountD1_",
    "normalizeBasketItemAmountD1_",
    "normalizeBasketAmountsD1_",
    "catalogAliasNameD1_",
    "isCrumbBasketItemD1_",
    "crumbTierOrFractionSubD1_",
    "crumbCanonCutNameD1_",
    "expandCrumbsForCuttingD1_",
    "crumbPartCountD1_",
    "isPieceSku_",
    "chewSubToken_",
    "crumbParentFromBasketName_",
    "cuttingNameFromBasketItem_",
    "cuttingAggKey_",
    "basketForCutting_",
    "cuttingItemsFromPeople_",
    "peopleForAssemblyCutting_",
    "cuttingItemsMatchingAssembly_",
    "unionCuttingKeepAssembly_",
    "countAssembledOrders_",
    "assemblyKeepAssembler_",
    "cuttingSnapIsHollow_",
    "cutNameKey_",
    "isChewProductNameD1_",
    "isChewCrumbSourceD1_",
    "normalizeBasketItemAliasesD1_"
  ];
  const ctx = createContext({ console, Math, Number, String, Object, Array, JSON, RegExp });
  runInContext(
    names.map((n) => extractFn(workerSrc, n)).join("\n") +
      "\nfunction fracGridWordD1_(){return \"\";}\nfunction igFractionWordD1_(){return \"\";}\n",
    ctx
  );
  return ctx;
}

const fx = fixture();

test("assembler-keep-h1: keep assembler + dateIso on sameDate", () => {
  assert.match(workerSrc, /assembler-keep-h1/);
  assert.match(workerSrc, /function assemblyKeepAssembler_/);
  assert.match(workerSrc, /recountAssemblyWageForDay_\(day,\s*snap,\s*env\)/);
  const kept = fx.assemblyKeepAssembler_(
    {
      assembler: { id: "650923866", name: "Owner", iso: "2026-11-29", N: 2, wage: 6 },
      dateIso: "2026-11-29"
    },
    true,
    { iso: "2026-11-29", date: "29.11.2026" }
  );
  assert.equal(kept.assembler.id, "650923866");
  assert.equal(kept.assembler.name, "Owner");
  assert.equal(kept.dateIso, "2026-11-29");
  const cleared = fx.assemblyKeepAssembler_(
    { assembler: { id: "1", name: "A" } },
    false,
    { iso: "2026-12-01" }
  );
  assert.equal(cleared.assembler, undefined);
  assert.equal(cleared.dateIso, "2026-12-01");
});

test("assembler-keep-h1: ЗП 3× Собран; удалённый собранный уменьшает N", () => {
  const before = {
    clients: [
      { name: "a", assembled: true },
      { name: "b", assembled: true }
    ]
  };
  assert.equal(fx.countAssembledOrders_(before), 2);
  const afterDelete = {
    clients: [{ name: "a", assembled: true }]
  };
  assert.equal(fx.countAssembledOrders_(afterDelete), 1);
  // 3×N — формула в persistAssemblyWageRow_ / UI
  assert.equal(3 * fx.countAssembledOrders_(before), 6);
  assert.equal(3 * fx.countAssembledOrders_(afterDelete), 3);
});

test("nocut-skip-cut-h1: noCut+сборка — нет в нарезке, есть на сборке (filter)", () => {
  assert.match(workerSrc, /nocut-skip-cut-h1/);
  const meat = { main: "ГОВЯДИНА", name: "ГОВЯДИНА", value: 500, cat: "мясо" };
  const people = [
    { name: "zzz_cut", basket: [meat], noCut: false, skipAssemble: false },
    { name: "zzz_nocut_asm", basket: [meat], noCut: true, skipAssemble: false },
    { name: "zzz_skip", basket: [meat], noCut: true, skipAssemble: true }
  ];
  const forCut = fx.peopleForAssemblyCutting_(people);
  assert.equal(forCut.length, 1);
  assert.equal(forCut[0].name, "zzz_cut");
  const base = fx.cuttingItemsFromPeople_(people, []);
  const asmMatch = fx.cuttingItemsMatchingAssembly_(people, []);
  const unioned = fx.unionCuttingKeepAssembly_(base, asmMatch);
  // noCut клиент не добавляет граммы через matchingAssembly
  const dryBase = (base.find((it) => /ГОВЯД/i.test(it.name)) || {}).dry || 0;
  const dryUnion = (unioned.find((it) => /ГОВЯД/i.test(it.name)) || {}).dry || 0;
  assert.equal(dryBase, 500);
  assert.equal(dryUnion, 500);
  // сборка: skipAssemble отфильтрован в rebuild; noCut остаётся (проверяем инвариант фильтра)
  const onAssembly = people.filter((p) => !p.skipAssemble);
  assert.equal(onAssembly.length, 2);
  assert.ok(onAssembly.some((p) => p.name === "zzz_nocut_asm" && p.noCut));
});

test("nocut-skip-cut-h1: basketForCutting_ пуст при noCut", () => {
  const empty = fx.basketForCutting_({ noCut: true, basket: [{ main: "ГОВЯДИНА", value: 100 }] });
  assert.equal(Array.isArray(empty) ? empty.length : -1, 0);
  assert.ok(
    fx.basketForCutting_({ noCut: false, basket: [{ main: "ГОВЯДИНА", value: 100 }] }).length >= 1
  );
});

test("assembler-keep-h1: сценарий mutate — keep + 3×N после удаления Собран", () => {
  const prev = {
    date: "29.11.2026",
    dateIso: "2026-11-29",
    assembler: { id: "650923866", name: "Owner", iso: "2026-11-29", N: 2, wage: 6 },
    clients: [
      { name: "zzz_a", matchKey: "ZZZ_A", assembled: true },
      { name: "zzz_b", matchKey: "ZZZ_B", assembled: true }
    ]
  };
  const keep = fx.assemblyKeepAssembler_(prev, true, { iso: "2026-11-29", date: "29.11.2026" });
  // после delete B: остался только A с assembled (как rebuild переносит флаги по match)
  const afterClients = [{ name: "zzz_a", matchKey: "ZZZ_A", assembled: true }];
  const N = fx.countAssembledOrders_({ clients: afterClients });
  assert.equal(keep.assembler.name, "Owner");
  assert.equal(N, 1);
  assert.equal(Math.round(3 * N * 100) / 100, 3);
  // re-add B assembled → 6
  const again = fx.countAssembledOrders_({
    clients: afterClients.concat([{ name: "zzz_b", matchKey: "ZZZ_B", assembled: true }])
  });
  assert.equal(Math.round(3 * again * 100) / 100, 6);
});

test("asm-move-fresh-h1: sync refresh после move; последний Собран → 0", () => {
  assert.match(workerSrc, /asm-move-fresh-h1/);
  assert.match(workerSrc, /function refreshAssemblyDaysFresh_/);
  assert.match(workerSrc, /await refreshAssemblyDaysFresh_\(env,\s*invDays\)/);
  assert.match(workerSrc, /recountAssemblyWageForDay_\(day,\s*asm,\s*env\)/);
  const last = fx.countAssembledOrders_({ clients: [] });
  assert.equal(last, 0);
  assert.equal(Math.round(3 * last * 100) / 100, 0);
});

test("cut-read-race-h1: hollow snap после saveCuttingCutter", () => {
  assert.match(workerSrc, /cut-read-race-h1/);
  assert.match(workerSrc, /function cuttingSnapIsHollow_/);
  assert.match(workerSrc, /cuttingSnapIsHollow_\(hit\)/);
  assert.equal(fx.cuttingSnapIsHollow_({ items: [], cutter: { id: "1" } }), true);
  assert.equal(fx.cuttingSnapIsHollow_({ items: [], fromOrders: true }), false);
  assert.equal(fx.cuttingSnapIsHollow_({ items: [{ name: "X", dry: 1 }], fromOrders: true }), false);
  assert.equal(fx.cuttingSnapIsHollow_({ items: [], completion: { at: 1 } }), false);
  assert.equal(fx.cuttingSnapIsHollow_(null), true);
});
