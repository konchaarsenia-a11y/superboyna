/**
 * addr-from-card-h1/h2 + nick-suggest-card-h1/h2
 * — адрес нового заказа из свежей карточки (не из старого заказа/mem)
 * — подсказки ника только с живой карточкой (+ clients + партнёры)
 * — h2: enrich только NEW + совпадение улицы; закрытие подсказок после pick
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { createContext, runInContext } from "node:vm";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const dir = path.dirname(fileURLToPath(import.meta.url));
const pay = require("./order-payload.js");
const eng = require("./order-engine.js");
const ordersSrc = fs.readFileSync(path.join(dir, "orders.js"), "utf8");
const workerSrc = fs.readFileSync(path.join(dir, "../proxy/worker.js"), "utf8");

function extractFn(src, name) {
  const re = new RegExp("(async\\s+)?function\\s+" + name + "\\s*\\(");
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

function workerAddrCtx() {
  const ctx = createContext({
    console,
    Object,
    String,
    Array,
    JSON,
    RegExp,
    Number,
    Math,
    parseAddress_: function (line) {
      const raw = String(line || "").trim();
      const out = { street: "", entrance: "", floor: "", flat: "" };
      if (!raw) return out;
      raw.split(/\s*·\s*/).forEach(function (bit) {
        const s = String(bit || "").trim();
        if (/^(подъезд|п\.)/i.test(s) && !out.entrance) {
          out.entrance = s.replace(/^(подъезд|п\.)\s*/i, "").trim();
        } else if (/^(этаж|эт\.)/i.test(s) && !out.floor) {
          out.floor = s.replace(/^(этаж|эт\.)\s*/i, "").trim();
        } else if (/^(квартира|кв\.?)/i.test(s) && !out.flat) {
          out.flat = s.replace(/^(квартира|кв\.?)\s*/i, "").trim();
        } else if (s) {
          out.street = out.street ? out.street + " · " + s : s;
        }
      });
      return out;
    },
    composeAddress_: function (street, entrance, floor, flat) {
      const parts = [];
      if (street) parts.push(street);
      if (entrance) parts.push("п." + entrance);
      if (floor) parts.push("эт." + floor);
      if (flat) parts.push("кв." + flat);
      return parts.join(" · ");
    }
  });
  runInContext(extractFn(workerSrc, "streetKeyForCardMatch_"), ctx);
  runInContext(extractFn(workerSrc, "streetsMatchForCard_"), ctx);
  runInContext(extractFn(workerSrc, "mergeClientAddressFull_"), ctx);
  runInContext(extractFn(workerSrc, "cardAddrPartsFromHit_"), ctx);
  return ctx;
}

test("markers in orders/payload/worker h1+h2", () => {
  assert.match(ordersSrc, /addr-from-card-h1/);
  assert.match(ordersSrc, /nick-suggest-card-h2/);
  assert.match(ordersSrc, /listD1Clients/);
  assert.match(ordersSrc, /listPartners/);
  assert.match(ordersSrc, /suggestLockedNick/);
  assert.match(ordersSrc, /liveCardsFromSources/);
  assert.match(ordersSrc, /applyCardContact/);
  assert.match(workerSrc, /addr-from-card-h2/);
  assert.match(workerSrc, /nick-suggest-card-h2/);
  assert.match(workerSrc, /function streetsMatchForCard_/);
  assert.match(workerSrc, /function mergeClientAddressFull_/);
  assert.match(workerSrc, /function listD1Clients_/);
  assert.match(workerSrc, /if \(!isEditSave\)/);
});

test("addr-from-card-h1: старый заказ без подъезда/этажа → карточка дополнена → новый заказ", () => {
  const state = {
    address: "Сурганова 57Б",
    entrance: "",
    doorCode: "",
    floor: "",
    flat: "12",
    phone: "",
    dogNames: { 1: "", 2: "" }
  };
  const card = {
    address: "Сурганова 57Б · п.2 · эт.5 · кв.12",
    entrance: "2",
    floor: "5",
    flat: "12",
    doorCode: "99К",
    phone: "+37529"
  };
  const filled = pay.fillEmptyContact(state, card, eng);
  assert.equal(filled, true);
  assert.equal(state.entrance, "2", "подъезд с карточки");
  assert.equal(state.floor, "5", "этаж с карточки");
  assert.equal(state.flat, "12", "квартира сохранена");
  assert.equal(state.doorCode, "99К");
  assert.equal(state.phone, "+37529");

  const book = pay.buildSaveBookingParams(
    {
      orderType: "pp",
      client: "zzz_test_addr",
      address: state.address,
      entrance: state.entrance,
      doorCode: state.doorCode,
      floor: state.floor,
      flat: state.flat,
      deliveryDate: "2026-11-30",
      baskets: { 1: [{ cat: "chew", main: "ТРАХЕЯ", name: "ТРАХЕЯ", sub: "", value: 1 }], 2: [] },
      notes: [],
      dogNames: { 1: "Бим", 2: "" },
      dogCount: 1
    },
    eng,
    "Понедельник"
  );
  assert.equal(book.entrance, "2");
  assert.equal(book.floor, "5");
  assert.equal(book.flat, "12");
  assert.equal(
    pay.showAddress(
      {
        address: book.address,
        entrance: book.entrance,
        doorCode: book.doorCode,
        floor: book.floor,
        flat: book.flat
      },
      eng
    ),
    "Сурганова 57Б · п.2 · домофон 99К · эт.5 · кв.12"
  );
});

test("addr-from-card-h1: applyCardContact перекрывает stale mem", () => {
  const state = {
    address: "Старая 1",
    entrance: "",
    floor: "",
    flat: "1",
    doorCode: "",
    phone: "111",
    dogNames: { 1: "", 2: "" }
  };
  pay.applyCardContact(
    state,
    {
      address: "Новая 9 · п.3 · эт.4 · кв.8",
      entrance: "3",
      floor: "4",
      flat: "8",
      doorCode: "A1",
      phone: "222"
    },
    eng
  );
  assert.equal(state.address, "Новая 9");
  assert.equal(state.entrance, "3");
  assert.equal(state.floor, "4");
  assert.equal(state.flat, "8");
  assert.equal(state.phone, "222");
});

/** (1) Worker: enrich только при создании нового заказа */
test("addr-from-card-h2: enrich только NEW — isEditSave блокирует", () => {
  const block = workerSrc.slice(
    workerSrc.indexOf("// addr-from-card-h2: части с карточки"),
    workerSrc.indexOf("// addr-from-card-h2: части с карточки") + 1200
  );
  assert.match(block, /if \(!isEditSave\)/);
  assert.match(block, /streetsMatchForCard_/);
  assert.match(workerSrc, /const isEditSave\s*=/);
  // isEditSave считается ДО блока enrich
  const isEditAt = workerSrc.indexOf("const isEditSave =\n    toBool_(params.isEdit)");
  const enrichAt = workerSrc.indexOf("// addr-from-card-h2: части с карточки");
  assert.ok(isEditAt > 0 && enrichAt > isEditAt, "isEditSave before enrich");
});

/** (2) Улица заказа ≠ улица карточки → части не подставлять */
test("addr-from-card-h2: другая улица — части карточки не смешивать", () => {
  const ctx = workerAddrCtx();
  assert.equal(ctx.streetsMatchForCard_("Сурганова 57Б", "Сурганова 57Б"), true);
  assert.equal(ctx.streetsMatchForCard_("Сурганова 57Б", "Сурганова 57б"), true);
  assert.equal(ctx.streetsMatchForCard_("", "Сурганова 57Б"), true, "пустой заказ — можно");
  assert.equal(
    ctx.streetsMatchForCard_("ул. Другая 9 (частный дом)", "Сурганова 57Б"),
    false,
    "другой адрес"
  );
  assert.equal(
    ctx.streetsMatchForCard_("Другая 9", "Сурганова 57Б · п.2 · эт.5 · кв.12"),
    false
  );

  // UI fillEmptyContact по-прежнему для пустых полей формы — серверный guard отдельно
  const state = {
    address: "ул. Другая 9 (частный дом)",
    entrance: "",
    floor: "",
    flat: "",
    doorCode: "",
    phone: "",
    dogNames: { 1: "", 2: "" }
  };
  // форма может добрать, но worker streetsMatch блокирует смешение в save
  assert.equal(ctx.streetsMatchForCard_(state.address, "Сурганова 57Б"), false);
});

test("addr-from-card-h2: mergeClientAddressFull_ не затирает кв. голой улицей", () => {
  const ctx = workerAddrCtx();
  const merged = ctx.mergeClientAddressFull_(
    "Сурганова 57Б · п.2 · эт.5 · кв.12",
    "Сурганова 57Б",
    "",
    "",
    "",
    ""
  );
  assert.match(merged, /кв\.12/);
  assert.match(merged, /п\.2/);
  const fromParts = ctx.mergeClientAddressFull_(
    "Сурганова 57Б · кв.12",
    "Сурганова 57Б",
    "2",
    "5",
    "",
    ""
  );
  assert.match(fromParts, /кв\.12/);
  assert.match(fromParts, /п\.2/);
  assert.match(fromParts, /эт\.5/);
});

/** (4) Источники liveCards: clients + partners; ZZZ исключить; orphan без карточки скрыт */
test("nick-suggest-card-h2: clients + partners в liveCards, ZZZ_* нет, ghost скрыт", () => {
  const live = pay.liveCardsFromSources(
    [{ nick: "profile_only", address: "A 1" }],
    [{ nick: "sub_only", address: "B 2", sheet: "ПП" }],
    eng,
    {
      clients: [
        { nick: "fkdo", address: "Сурганова 1 · кв.3" },
        { nick: "ZZZ_test_skip", address: "X" },
        { nick: "zzz_other", address: "Y" }
      ],
      partners: [
        { name: "fundogs.club", active: true, address: "Партнёр 1" },
        { name: "NAN_clinic", active: true },
        { name: "dead_partner", active: false },
        { id: "net_varka_point", name: "Varka Цвирко 100", active: true }
      ]
    }
  );
  assert.equal(!!live.FKDO, true);
  assert.equal(!!live["FUNDOGS.CLUB"], true);
  assert.equal(!!live.NAN_CLINIC, true);
  assert.equal(!!live["VARKA ЦВИРКО 100"], true);
  assert.equal(!!live.NET_VARKA_POINT, true);
  assert.equal(!!live.PROFILE_ONLY, true);
  assert.equal(!!live.SUB_ONLY, true);
  assert.equal(!!live.ZZZ_TEST_SKIP, false, "ZZZ_* исключены");
  assert.equal(!!live.ZZZ_OTHER, false);
  assert.equal(!!live.DEAD_PARTNER, false);
  assert.equal(!!live.OLD_TYPO_NICK, false);

  function suggestFromLive(liveMap, q) {
    if (!liveMap) return [];
    return Object.keys(liveMap)
      .map(function (k) {
        return liveMap[k];
      })
      .filter(function (p) {
        return p && p.nick && eng.scoreClientNick(p.nick, q) > 0;
      });
  }
  assert.equal(suggestFromLive(live, "fkdo").length, 1);
  assert.equal(suggestFromLive(live, "fundogs").length, 1);
  assert.equal(suggestFromLive(live, "old_typo").length, 0);
  assert.equal(pay.isTestNick_("ZZZ_preview"), true);
  assert.equal(pay.isTestNick_("fkdo"), false);
});

test("nick-suggest-card-h1: ник без карточки не в подсказках, с карточкой — да", () => {
  const live = pay.liveCardsFromSources(
    [],
    [
      {
        nick: "good_client",
        address: "Сурганова 57Б · п.2 · эт.5 · кв.12",
        entrance: "2",
        floor: "5",
        flat: "12",
        sheet: "ПП"
      }
    ],
    eng
  );
  assert.equal(!!live.GOOD_CLIENT, true);
  assert.equal(!!live.OLD_TYPO_NICK, false);
});

/** (5) После выбора подсказки список закрывается */
test("nick-suggest-card-h2: после pick-client список закрыт (suggestLockedNick)", () => {
  assert.match(ordersSrc, /suggestLockedNick/);
  const pickAt = ordersSrc.indexOf('if (act === "pick-client")');
  const pickBlock = ordersSrc.slice(pickAt, pickAt + 1200);
  assert.match(pickBlock, /suggestLockedNick\s*=\s*String\(state\.client/);
  assert.match(pickBlock, /suggest\s*=\s*\[\s*\]/);
  assert.match(pickBlock, /paintSuggest\(\)/);

  const schedAt = ordersSrc.indexOf("function scheduleSuggest");
  const sched = ordersSrc.slice(schedAt, schedAt + 900);
  assert.match(sched, /suggestLockedNick && q\.toUpperCase\(\) === suggestLockedNick/);
  assert.match(sched, /suggest = \[\];\s*\n\s*paintSuggest\(\);\s*\n\s*return;/);
});

test("worker cardAddrPartsFromHit_ + orderFormContact fields", () => {
  const ctx = workerAddrCtx();
  const parts = ctx.cardAddrPartsFromHit_({
    address: "Сурганова 57Б · п.2 · эт.5 · кв.12",
    entrance: "",
    floor: "",
    flat: ""
  });
  assert.equal(parts.street, "Сурганова 57Б");
  assert.equal(parts.entrance, "2");
  assert.equal(parts.floor, "5");
  assert.equal(parts.flat, "12");

  const structured = ctx.cardAddrPartsFromHit_({
    address: "Сурганова 57Б",
    entrance: "2",
    floor: "5",
    flat: "12",
    doorCode: "X"
  });
  assert.equal(structured.entrance, "2");
  assert.equal(structured.doorCode, "X");
});

test("scheduleSuggest фильтрует по liveCards", () => {
  assert.match(ordersSrc, /if \(!liveCards\)/);
  assert.match(ordersSrc, /Object\.keys\(liveCards\)/);
  assert.doesNotMatch(
    ordersSrc.slice(ordersSrc.indexOf("function scheduleSuggest"), ordersSrc.indexOf("function scheduleSuggest") + 900),
    /loadMemory\(\)/
  );
});
