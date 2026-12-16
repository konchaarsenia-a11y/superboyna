/**
 * multi-day-cut-h1: стык недель → ближайший незакрытый слот; сумма объёмов за доп. дни.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const L = require("./week-logic.js");
const prodSrc = fs.readFileSync(path.join(here, "production.js"), "utf8");
const weekSrc = fs.readFileSync(path.join(here, "week-logic.js"), "utf8");

test("multi-day-cut-h1: на стыке недель Пн календаря → Будущая неделя", () => {
  const counts = [
    { day: "Понедельник", dateIso: "2026-12-07" },
    { day: "Воскресенье", dateIso: "2026-12-13" },
    { day: "Будущая неделя", dateIso: "2026-12-14" }
  ];
  // сегодня вс 13.12, завтра (offset 1) = 14.12 — слот «Будущая», не Пн 07.12
  const got = L.resolveCehSmartDay_({
    calendarName: "Понедельник",
    todayIso: "2026-12-13",
    targetIso: "2026-12-14",
    counts: counts
  });
  assert.equal(got, "Будущая неделя");
});

test("multi-day-cut-h1: forceSmartDay offset не ломаем — обычный вт остаётся Вторник", () => {
  const counts = [
    { day: "Понедельник", dateIso: "2026-12-07" },
    { day: "Вторник", dateIso: "2026-12-08" },
    { day: "Среда", dateIso: "2026-12-09" },
    { day: "Будущая неделя", dateIso: "2026-12-14" }
  ];
  const got = L.resolveCehSmartDay_({
    calendarName: "Вторник",
    todayIso: "2026-12-08",
    targetIso: "2026-12-09",
    counts: counts
  });
  assert.equal(got, "Среда");
});

test("multi-day-cut-h1: followingWeekDays_ после вт → ср+чт+…", () => {
  assert.deepEqual(L.followingWeekDays_("Вторник"), [
    "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье", "Будущая неделя"
  ]);
  assert.deepEqual(L.followingWeekDays_("Воскресенье"), ["Будущая неделя"]);
  assert.deepEqual(L.followingWeekDays_("Будущая неделя"), []);
});

test("multi-day-cut-h1: mergeCutItemsByName_ суммирует dry/raw", () => {
  const merged = L.mergeCutItemsByName_([
    [{ name: "Рубец", dry: 100, raw: 0.4, unit: "гр" }],
    [{ name: "Рубец", dry: 50, raw: 0.2, unit: "гр" }, { name: "Лёгкое", dry: 10, raw: 0.05, unit: "гр" }]
  ]);
  const rub = merged.find((x) => x.name === "Рубец");
  const leg = merged.find((x) => /лёгк/i.test(x.name) || /легк/i.test(x.name));
  assert.equal(rub.dry, 150);
  assert.ok(Math.abs(rub.raw - 0.6) < 1e-9);
  assert.equal(leg.dry, 10);
});

test("multi-day-cut-h1: mergeAsmClientsByName_ суммирует корзину", () => {
  const merged = L.mergeAsmClientsByName_([
    [{ name: "Клиент", bags: 1, basket: [{ name: "Рубец", val: 100 }] }],
    [{ name: "Клиент", bags: 2, basket: [{ name: "Рубец", val: 50 }, { name: "Лёгкое", val: 10 }] }]
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].bags, 3);
  const rub = merged[0].basket.find((g) => g.name === "Рубец");
  assert.equal(rub.val, 150);
});

test("multi-day-cut-h1: production.js wired (маркер + extra days + resolve)", () => {
  assert.match(prodSrc, /multi-day-cut-h1/);
  assert.match(prodSrc, /resolveCehSmartDay_/);
  assert.match(prodSrc, /pr-extra-day/);
  assert.match(prodSrc, /mergeCutItemsByName_/);
  assert.match(prodSrc, /mergeAsmClientsByName_/);
  assert.match(prodSrc, /getWeekDayCounts/);
  // forceSmartDay по-прежнему offset 1 для cut
  assert.match(prodSrc, /var offset = kind === "cut" \? 1 : 0/);
  assert.match(weekSrc, /function resolveCehSmartDay_/);
});

test("t722: +дни кнопка + мини-шит, без открытого ряда чекбоксов", () => {
  assert.match(prodSrc, /t722/);
  assert.match(prodSrc, /pr-extra-days-open/);
  assert.match(prodSrc, /pr-extra-days-done/);
  assert.match(prodSrc, /extraDaysButtonHtml/);
  assert.match(prodSrc, /extraDaysSheetHtml/);
  assert.match(prodSrc, /\+ дни/);
  assert.match(prodSrc, /Готово/);
  assert.match(prodSrc, /opsCutExtraDays/);
  assert.match(prodSrc, /opsAsmExtraDays/);
  // открытый ряд «Ещё дни (сумма объёма):» с чекбоксами убран; текст только в шите
  assert.doesNotMatch(prodSrc, /Ещё дни \(сумма объёма\):/);
  assert.match(prodSrc, /Ещё дни \(сумма объёма\)/);
  assert.match(prodSrc, /data-sheet="1"/);
  // width:auto — иначе .b-btn { width:100% } давит select
  assert.match(prodSrc, /b-btn--sm/);
  assert.match(prodSrc, /width:auto/);
});
