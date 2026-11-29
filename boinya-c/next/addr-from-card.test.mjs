/**
 * addr-from-card-h1 + nick-suggest-card-h1
 * — адрес нового заказа из свежей карточки (не из старого заказа/mem)
 * — подсказки ника только с живой карточкой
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

test("markers in orders/payload/worker", () => {
  assert.match(ordersSrc, /addr-from-card-h1/);
  assert.match(ordersSrc, /nick-suggest-card-h1/);
  assert.match(ordersSrc, /liveCardsFromSources/);
  assert.match(ordersSrc, /applyCardContact/);
  assert.match(ordersSrc, /listSubscriptions/);
  assert.match(workerSrc, /addr-from-card-h1/);
  assert.match(workerSrc, /nick-suggest-card-h1/);
  assert.match(workerSrc, /function cardAddrPartsFromHit_/);
  assert.match(workerSrc, /cardEntrance/);
});

test("addr-from-card-h1: старый заказ без подъезда/этажа → карточка дополнена → новый заказ", () => {
  // mem / старый заказ: только квартира
  const state = {
    address: "Сурганова 57Б",
    entrance: "",
    doorCode: "",
    floor: "",
    flat: "12",
    phone: "",
    dogNames: { 1: "", 2: "" }
  };
  // карточка недавно дополнена подъездом и этажом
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

test("nick-suggest-card-h1: ник без карточки не в подсказках, с карточкой — да", () => {
  const memGhost = {
    nick: "old_typo_nick",
    address: "Где-то 1",
    flat: "5"
  };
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

  const hitsGood = suggestFromLive(live, "good");
  assert.equal(hitsGood.length, 1);
  assert.equal(hitsGood[0].nick, "good_client");
  assert.equal(hitsGood[0].entrance, "2");
  assert.equal(hitsGood[0].floor, "5");

  const hitsGhost = suggestFromLive(live, "old_typo");
  assert.equal(hitsGhost.length, 0);

  // mem сам по себе больше не источник (как в scheduleSuggest)
  const onlyMem = null;
  assert.deepEqual(suggestFromLive(onlyMem, memGhost.nick), []);
});

test("worker cardAddrPartsFromHit_ + orderFormContact fields", () => {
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
  runInContext(extractFn(workerSrc, "cardAddrPartsFromHit_"), ctx);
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
    ordersSrc.slice(ordersSrc.indexOf("function scheduleSuggest"), ordersSrc.indexOf("function scheduleSuggest") + 800),
    /loadMemory\(\)/
  );
});
