/**
 * partner-afk-h1: вкладка АФК, фильтры точек, кнопки В АФК / Вернуть.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const partners = require("./partners-logic.js");
const worker = fs.readFileSync(path.resolve(import.meta.dirname, "../proxy/worker.js"), "utf8");
const partnersUi = fs.readFileSync(path.resolve(import.meta.dirname, "partners.js"), "utf8");
const varka = fs.readFileSync(path.resolve(import.meta.dirname, "../../varka/app.html"), "utf8");

test("partner-afk-h1: afk:true скрывает точку из общего списка", () => {
  const live = { id: "pt_varka_repina_4", name: "Varka Репина 4", active: true };
  const paused = { id: "pt_varka_repina_4", name: "Varka Репина 4", active: false, afk: true };
  const gone = { id: "pt_varka_test", name: "Varka Тест", active: false };
  assert.equal(partners.partnerPointIsAfk_(live), false);
  assert.equal(partners.partnerPointIsAfk_(paused), true);
  assert.equal(partners.partnerPointListVisible_(live), true);
  assert.equal(partners.partnerPointListVisible_(paused), false);
  assert.equal(partners.partnerPointListVisible_(gone), false);
  assert.equal(partners.partnerPointAfkVisible_(paused), true);
  assert.equal(partners.partnerPointAfkVisible_(live), false);
  assert.equal(partners.partnerPointAfkVisible_(gone), false);
});

test("partner-afk-h1: confirm предупреждает про открытый доступ", () => {
  const bare = partners.partnerAfkConfirmText_("Varka Цвирко 100", 0);
  assert.match(bare, /Varka Цвирко 100/);
  assert.match(bare, /АФК/);
  assert.equal(/открыт доступ/.test(bare), false);
  const warn = partners.partnerAfkConfirmText_("Varka Шевченко 1", 2);
  assert.match(warn, /открыт доступ \(2\)/);
  assert.match(warn, /Отозвать доступ/);
});

test("partner-afk-h1: UI вкладка АФК и действия", () => {
  assert.match(partnersUi, /partner-afk-h1/);
  assert.match(partnersUi, /\["orders", "points", "afk"\]/);
  assert.match(partnersUi, /data-act="ph-pt-afk"/);
  assert.match(partnersUi, /data-act="ph-pt-unafk"/);
  assert.match(partnersUi, /Вернуть из АФК/);
  assert.match(partnersUi, /afk: "yes"/);
  assert.match(partnersUi, /afk: "no"/);
  assert.match(partnersUi, /paintAfkList/);
});

test("partner-afk-h1: Worker хранит afk и не пускает заказ", () => {
  assert.match(worker, /partner-afk-h1/);
  assert.match(worker, /function partnerPointIsAfk_/);
  assert.match(worker, /function partnerPointInactive_/);
  const saveStart = worker.indexOf('if (/^partnerSavePoint$/i.test(a))');
  assert.ok(saveStart > 0);
  const saveChunk = worker.slice(saveStart, saveStart + 2800);
  assert.match(saveChunk, /afk: !!afk/);
  assert.match(saveChunk, /partnerFlagOn_\(params\.afk\)/);
  const mutStart = worker.indexOf("async function mutatePartnerD1_");
  const submitStart = worker.indexOf('if (/^partnerSubmitOrder$/i.test(a))', mutStart);
  const submitChunk = worker.slice(submitStart, submitStart + 9000);
  assert.match(submitChunk, /point_inactive/);
  assert.match(submitChunk, /partnerPointInactive_/);
});

test("partner-afk-h1: мини-апп не показывает АФК в выборе точек", () => {
  assert.match(varka, /partner-afk-h1/);
  assert.match(varka, /p\.afk === true/);
});
