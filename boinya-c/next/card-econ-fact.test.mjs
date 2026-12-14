/* card-econ-fact-h1: стабильность факта в Экономике + отсутствие late apply. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const clients = fs.readFileSync(path.join(here, "clients.js"), "utf8");
const coef = fs.readFileSync(path.join(here, "coef-interest.js"), "utf8");

test("seedCardRawFromLiveQuiet_ больше не вызывает apply при coefTouched/priceDirty", () => {
  const fnStart = clients.indexOf("async function seedCardRawFromLiveQuiet_");
  assert.ok(fnStart >= 0);
  const fnEnd = clients.indexOf("\n  function applyCardPpQuoteLocal_", fnStart);
  assert.ok(fnEnd > fnStart);
  const body = clients.slice(fnStart, fnEnd);
  assert.doesNotMatch(body, /coefTouched\s*\|\|\s*card\.priceDirty/);
  assert.doesNotMatch(body, /applyCardPpQuoteLocal_\(\{\}\)/);
  assert.match(body, /card-econ-fact-h1/);
  assert.match(body, /_econSheetOpen/);
  assert.match(body, /seqAtStart/);
});

test("econ\(\) PP: заморозка без markDirty и без paint после листа", () => {
  const fnStart = clients.indexOf("async function econ()");
  assert.ok(fnStart >= 0);
  const fnChunk = clients.slice(fnStart, fnStart + 2500);
  assert.match(fnChunk, /card\._econSheetOpen\s*=\s*true/);
  assert.match(fnChunk, /card-econ-fact-h1/);
  assert.match(fnChunk, /frozenFact/);
  assert.doesNotMatch(fnChunk, /markCardPriceDirty_\(\)/);
  /* после openSheet Экономики не должно быть paint() в PP-ветке */
  const ppBranch = fnChunk.split("sh().openSheet")[1] || "";
  const beforeReturn = ppBranch.slice(0, ppBranch.indexOf("return;"));
  assert.doesNotMatch(beforeReturn, /\bpaint\(\)/);
});

test("apply/refresh/paint блокируются при _econSheetOpen", () => {
  assert.match(clients, /if \(card\._econSheetOpen && !opts\.forceEcon\)/);
  assert.match(clients, /if \(card\._econSheetOpen\) return;/);
});

test("шкала: html без ярлыков интереса", () => {
  assert.match(coef, /card-econ-fact-h1/);
  assert.match(coef, /aboveRub/);
  assert.match(coef, /needNextRub/);
  assert.match(coef, /Сверх текущей ступени/);
  assert.match(coef, /До следующей/);
  const htmlFn = coef.slice(coef.indexOf("function html("), coef.indexOf("function shortChip_"));
  assert.doesNotMatch(htmlFn, /высокий интерес|без интереса/);
});
