/**
 * courier-mail-info-h1: данные почты из тегов note в карточке точки маршрута.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const pay = require("./order-payload.js");
const prodSrc = fs.readFileSync(path.join(here, "production.js"), "utf8");
const routeSrc = fs.readFileSync(path.join(here, "route-logic.js"), "utf8");

test("courier-mail-info-h1: евро — ФИО, отделение, телефон", () => {
  const note = pay.mailTags_({
    deliveryMethod: "euro",
    mailFio: "Иванов Иван",
    postOffice: "Неманская 67",
    mailPhone: "+375291112233"
  });
  const mail = pay.mailFromNote_(note);
  const lines = pay.mailInfoLines_(mail);
  assert.deepEqual(lines.map((x) => x.label), ["ФИО", "Отделение", "Телефон"]);
  assert.match(pay.mailInfoText_(mail), /Иванов Иван/);
  assert.match(pay.mailInfoText_(mail), /Неманская 67/);
});

test("courier-mail-info-h1: белпочта — полный набор полей", () => {
  const note = pay.mailTags_({
    deliveryMethod: "bel",
    mailFio: "Петрова",
    mailPhone: "29111",
    mailHome: "ул. Ленина 1",
    mailIndex: "220000",
    mailCity: "Минск",
    mailDistrict: "Центральный",
    mailRegion: "Минская"
  });
  const lines = pay.mailInfoLines_(pay.mailFromNote_(note));
  assert.deepEqual(lines.map((x) => x.label), [
    "ФИО", "Телефон", "Адрес", "Индекс", "Город", "Район", "Область"
  ]);
});

test("courier-mail-info-h1: другое — текст", () => {
  const note = pay.mailTags_({ deliveryMethod: "other", mailOther: "оставить у охраны" });
  const lines = pay.mailInfoLines_(pay.mailFromNote_(note));
  assert.equal(lines.length, 1);
  assert.equal(lines[0].value, "оставить у охраны");
  assert.equal(pay.mailMethodLabel_("other"), "Другое");
});

test("courier-mail-info-h1: stripMetaFromNote по-прежнему чистит теги, свободный текст остаётся", () => {
  const route = require("./route-logic.js");
  const note = "[ЕВРОПОЧТА] [ФИО:Тест] [ОТДЕЛЕНИЕ:А] [TEL:1] домофон 12";
  const cleaned = route.stripMetaFromNote(note);
  assert.equal(cleaned.includes("ЕВРОПОЧТА"), false);
  assert.equal(cleaned.includes("ФИО"), false);
  assert.match(cleaned, /домофон 12/);
});

test("courier-mail-info-h1: production.js блок + copy, askTrack не тронут", () => {
  assert.match(prodSrc, /courier-mail-info-h1/);
  assert.match(prodSrc, /mailStopBlockHtml_/);
  assert.match(prodSrc, /pr-mail-copy/);
  assert.match(prodSrc, /data-courier-mail-info/);
  assert.match(prodSrc, /isActiveMailDelivery_/);
  assert.match(prodSrc, /askTrackCode|toggleDelivered/);
  // stripMeta regex не расширяли ради UI
  assert.match(routeSrc, /function stripMetaFromNote/);
});

test("courier-mail-info-h1: курьер + старые теги — блока нет; европочта с тегами — есть", () => {
  const oldTags = pay.mailTags_({
    deliveryMethod: "euro",
    mailFio: "Старый",
    postOffice: "Неманская 67",
    mailPhone: "29111"
  });
  assert.equal(pay.mailFromNote_(oldTags).mailOn, true);
  /* courier-mail-info-h1: gate по stop.delivery, не по mailOn. */
  assert.equal(pay.isActiveMailDelivery_("courier"), false);
  assert.equal(pay.isActiveMailDelivery_(""), false);
  assert.equal(pay.isActiveMailDelivery_(null), false);
  assert.equal(pay.isActiveMailDelivery_("euro"), true);
  assert.equal(pay.isActiveMailDelivery_("bel"), true);
  assert.equal(pay.isActiveMailDelivery_("other"), true);
  // курьер: даже при mailOn из note — блок не рисуем
  function wouldShow(delivery, note) {
    if (!pay.isActiveMailDelivery_(delivery)) return false;
    const mail = pay.mailFromNote_(note);
    return !!(mail && mail.mailOn && pay.mailInfoLines_(mail).length);
  }
  assert.equal(wouldShow("courier", oldTags), false);
  assert.equal(wouldShow("", oldTags), false);
  assert.equal(wouldShow("euro", oldTags), true);
});
