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

test("markers in orders/payload/worker h1+h2+h3+h4+h5", () => {
  assert.match(ordersSrc, /addr-from-card-h1/);
  assert.match(ordersSrc, /addr-from-card-h3/);
  assert.match(ordersSrc, /nick-suggest-card-h5/);
  assert.match(workerSrc, /nick-suggest-card-h6/);
  assert.match(ordersSrc, /nickPickGuard/);
  assert.match(ordersSrc, /mergeSuggestPool_/);
  assert.match(ordersSrc, /isStaleClientField_/);
  assert.match(ordersSrc, /listPartners/);
  assert.match(ordersSrc, /listSubscriptions/);
  {
    const syncAt = ordersSrc.indexOf("function syncProfiles");
    const sync = ordersSrc.slice(syncAt, syncAt + 1100);
    assert.match(sync, /listSubscriptions/);
    assert.match(sync, /listPartners/);
    assert.match(sync, /listClientProfiles/);
    assert.doesNotMatch(sync, /listD1Clients/);
  }
  assert.match(ordersSrc, /suggestLockedNick/);
  assert.match(ordersSrc, /bindSuggestNoBlur_/);
  assert.match(ordersSrc, /liveCardsFromSources/);
  assert.match(ordersSrc, /applyCardContact/);
  assert.match(workerSrc, /addr-from-card-h3/);
  assert.match(workerSrc, /nick-suggest-card-h5/);
  assert.match(workerSrc, /addr-from-card-h2/);
  assert.match(workerSrc, /function streetsMatchForCard_/);
  assert.match(workerSrc, /function mergeClientAddressFull_/);
  assert.match(workerSrc, /if \(!isEditSave\)/);
  assert.match(workerSrc, /streetChanged/);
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
test("addr-from-card-h2/h3: другая улица — части карточки не смешивать", () => {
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
  assert.equal(ctx.streetsMatchForCard_(stateAddrOther(), "Сурганова 57Б"), false);
});

function stateAddrOther() {
  return "ул. Другая 9 (частный дом)";
}

/** (2) h3: ул. Тестовая 5 ≡ Тестовая, 5 */
test("addr-from-card-h3: нормализация ул./запятых/точек", () => {
  const ctx = workerAddrCtx();
  assert.equal(ctx.streetsMatchForCard_("ул. Тестовая 5", "Тестовая, 5"), true);
  assert.equal(ctx.streetsMatchForCard_("улица Тестовая 5", "Тестовая 5"), true);
  assert.equal(ctx.streetsMatchForCard_("пр. Независимости 10", "проспект Независимости, 10"), true);
  assert.equal(ctx.streetsMatchForCard_("ул. Тестовая 5", "ул. Другая 5"), false);
  assert.equal(
    ctx.streetKeyForCardMatch_("ул. Тестовая 5"),
    ctx.streetKeyForCardMatch_("Тестовая, 5")
  );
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

/** (1) h3: смена улицы — без подъезда/этажа/кв. со старой */
test("addr-from-card-h3: смена улицы не тащит п./эт./кв. старой", () => {
  const ctx = workerAddrCtx();
  const mixed = ctx.mergeClientAddressFull_(
    "Сурганова 57Б · п.3 · эт.7 · кв.12",
    "ул. Лесная 3 (частный дом)",
    "",
    "",
    "",
    ""
  );
  assert.equal(mixed, "ул. Лесная 3 (частный дом)");
  assert.doesNotMatch(mixed, /п\.3|эт\.7|кв\.12/);
  const withNewParts = ctx.mergeClientAddressFull_(
    "Сурганова 57Б · п.3 · эт.7 · кв.12",
    "Лесная 3",
    "1",
    "",
    "2",
    ""
  );
  assert.match(withNewParts, /Лесная 3/);
  assert.match(withNewParts, /п\.1/);
  assert.match(withNewParts, /кв\.2/);
  assert.doesNotMatch(withNewParts, /п\.3|эт\.7|кв\.12/);
});

/** nick-suggest-card-h4: ПП/БП + партнёры + profiles(main); без D1 clients/АФК/p_id/ZZZ */
test("nick-suggest-card-h4: profiles как main + ПП/БП/партнёры; D1 clients нет", () => {
  const live = pay.liveCardsFromSources(
    [
      { nick: "profile_retail", address: "A 1", source: "retail" },
      { nick: "dup_pp", address: "старый", source: "pp" },
      { nick: "ZZZ_prof", source: "retail" }
    ],
    [
      { nick: "sub_pp", address: "B 2", sheet: "ПП" },
      { nick: "dup_pp", address: "свежий ПП", sheet: "ПП", phone: "+375" },
      { nick: "sub_bp", address: "C 3", sheet: "БП" },
      { nick: "sub_afk", address: "D 4", sheet: "АФК" },
      { nick: "ZZZ_pp_skip", address: "X", sheet: "ПП" }
    ],
    eng,
    {
      clients: [
        { nick: "fkdo", address: "Сурганова 1 · кв.3" },
        { nick: "order_only_auto", address: "Авто из заказа" }
      ],
      partners: [
        { name: "fundogs.club", active: true, address: "Партнёр 1" },
        { name: "NAN_clinic", active: true },
        { name: "dead_partner", active: false },
        { id: "p_ab12cd34", name: "Варка Цвирко", active: true },
        { id: "p_onlyid", name: "", active: true },
        { id: "p_ghost", name: "p_ghost", active: true }
      ]
    }
  );
  assert.equal(!!live.SUB_PP, true);
  assert.equal(!!live.SUB_BP, true);
  assert.equal(!!live.SUB_AFK, false, "АФК не в подсказках");
  assert.equal(!!live.PROFILE_RETAIL, true, "listClientProfiles как main");
  assert.equal(!!live.FKDO, false, "D1 clients не источник (не было на main)");
  assert.equal(!!live.ORDER_ONLY_AUTO, false);
  assert.equal(live.DUP_PP.phone, "+375", "дубль: карточка ПП важнее stale profile");
  assert.equal(!!live["FUNDOGS.CLUB"], true);
  assert.equal(!!live.NAN_CLINIC, true);
  assert.equal(!!live["ВАРКА ЦВИРКО"], true);
  assert.equal(!!live.P_AB12CD34, false, "служебный p_* не в подсказках");
  assert.equal(!!live.P_ONLYID, false);
  assert.equal(!!live.P_GHOST, false);
  assert.equal(!!live.ZZZ_PP_SKIP, false);
  assert.equal(!!live.ZZZ_PROF, false);
  assert.equal(!!live.DEAD_PARTNER, false);
  assert.equal(pay.isSuggestCardSub_({ sheet: "ПП" }), true);
  assert.equal(pay.isSuggestCardSub_({ sheet: "АФК" }), false);
  assert.equal(pay.isPartnerServiceId_("p_ab12cd34"), true);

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
  assert.equal(suggestFromLive(live, "fkdo").length, 0);
  assert.equal(suggestFromLive(live, "profile_retail").length, 1);
  assert.equal(suggestFromLive(live, "fundogs").length, 1);
  assert.equal(suggestFromLive(live, "sub_afk").length, 0);
});

/** nick-suggest-card-h4: ник только в D1 clients (не в profiles) → не в подсказках */
test("nick-suggest-card-h4: ник только в D1 clients не в подсказках", () => {
  const live = pay.liveCardsFromSources(
    [{ nick: "in_profiles", source: "retail" }],
    [{ nick: "real_pp", sheet: "ПП", address: "Ул. 1" }],
    eng,
    {
      clients: [{ nick: "fkdo", address: "из заказа", fromD1: true }],
      partners: []
    }
  );
  assert.equal(!!live.FKDO, false);
  assert.equal(!!live.IN_PROFILES, true);
  assert.equal(!!live.REAL_PP, true);
});

/** nick-suggest-card-h5: ник нет в snap, есть в localStorage-истории → в подсказках */
test("nick-suggest-card-h5: локальная история дополняет stale profiles", () => {
  const live = pay.liveCardsFromSources(
    [{ nick: "old_snap_only", source: "retail" }],
    [{ nick: "sub_pp", sheet: "ПП" }],
    eng,
    { partners: [] }
  );
  const mem = {
    FKDO: { nick: "fkdo", address: "Сурганова 1", updatedAt: Date.now() },
    SIDALIONA: { nick: "sidaliona", phone: "+375" },
    ZZZ_SKIP: { nick: "ZZZ_skip" },
    P_AB12: { nick: "p_ab12cd34" },
    SUB_PP: { nick: "sub_pp", address: "устарел" }
  };
  const pool = pay.mergeSuggestPool_(live, mem);
  assert.equal(!!pool.FKDO, true, "история телефона");
  assert.equal(!!pool.SIDALIONA, true);
  assert.equal(!!pool.OLD_SNAP_ONLY, true);
  assert.equal(!!pool.SUB_PP, true);
  assert.equal(pool.SUB_PP.sheet || pool.SUB_PP.orderType || "", "ПП", "live ПП важнее mem");
  assert.equal(!!pool.ZZZ_SKIP, false);
  assert.equal(!!pool.P_AB12CD34, false);
  assert.equal(!!pool.P_AB12, false);
  const scored = Object.keys(pool)
    .map(function (k) {
      return pool[k];
    })
    .filter(function (p) {
      return p && eng.scoreClientNick(p.nick, "fkd") > 0;
    });
  assert.equal(scored.length, 1);
  assert.equal(scored[0].nick, "fkdo");
});

/** nick-suggest-card-h6: ZZZ_ в середине ника — скрыть */
test("nick-suggest-card-h6: ЕВГЕНИЯ ZZZ_BACK и ZZZ_ в любом месте скрыты", () => {
  assert.equal(pay.isTestNick_("ЕВГЕНИЯ ZZZ_BACK"), true);
  assert.equal(pay.isTestNick_("МАРИЯ ZZZ_REALMV"), true);
  assert.equal(pay.isTestNick_("евгения zzz_back"), true);
  assert.equal(pay.isTestNick_("ZZZ_preview"), true);
  assert.equal(pay.isTestNick_("es_furman"), false);
  assert.equal(pay.isTestNick_("fkdo"), false);

  const live = pay.liveCardsFromSources(
    [{ nick: "ЕВГЕНИЯ ZZZ_BACK", source: "retail" }],
    [],
    eng,
    { partners: [] }
  );
  assert.equal(!!live["ЕВГЕНИЯ ZZZ_BACK"], false);
  const pool = pay.mergeSuggestPool_(live, {
    EVG: { nick: "ЕВГЕНИЯ ZZZ_BACK" },
    MAR: { nick: "МАРИЯ ZZZ_REALMV" },
    OK: { nick: "es_furman" }
  });
  assert.equal(!!pool.EVG, false);
  assert.equal(!!pool["ЕВГЕНИЯ ZZZ_BACK"], false);
  assert.equal(!!pool["МАРИЯ ZZZ_REALMV"], false);
  assert.equal(!!pool.OK || !!pool.ES_FURMAN, true);
});

/** nick-suggest-card-h5: stale change от заменённого поля / во время pick не пишется */
test("nick-suggest-card-h5: isStaleClientField_ + pick закрывает список", () => {
  assert.equal(pay.isStaleClientField_(null), true);
  assert.equal(pay.isStaleClientField_({ isConnected: false }), true);
  assert.equal(pay.isStaleClientField_({ isConnected: true }), false);

  assert.match(ordersSrc, /nickPickGuard\s*=\s*true/);
  const pickAt = ordersSrc.indexOf('if (act === "pick-client")');
  const pickBlock = ordersSrc.slice(pickAt, pickAt + 1600);
  assert.match(pickBlock, /nickPickGuard\s*=\s*true/);
  assert.match(pickBlock, /suggestLockedNick\s*=\s*String\(state\.client/);
  assert.match(pickBlock, /suggest\s*=\s*\[\s*\]/);
  assert.match(pickBlock, /finally\s*\{[\s\S]*nickPickGuard\s*=\s*false/);

  const readAt = ordersSrc.indexOf("function readField");
  const read = ordersSrc.slice(readAt, readAt + 900);
  assert.match(read, /nickPickGuard/);
  assert.match(read, /isStaleClientField_/);
  assert.match(read, /if \(nickPickGuard\) return;/);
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
test("nick-suggest-card-h2/h5: после pick-client список закрыт (suggestLockedNick)", () => {
  assert.match(ordersSrc, /suggestLockedNick/);
  const pickAt = ordersSrc.indexOf('if (act === "pick-client")');
  const pickBlock = ordersSrc.slice(pickAt, pickAt + 2000);
  assert.match(pickBlock, /suggestLockedNick\s*=\s*String\(state\.client/);
  assert.match(pickBlock, /suggest\s*=\s*\[\s*\]/);
  assert.match(pickBlock, /paintSuggest\(\)/);
  assert.match(pickBlock, /nickPickGuard/);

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

test("scheduleSuggest фильтрует по liveCards + local mem (h5)", () => {
  const sched = ordersSrc.slice(
    ordersSrc.indexOf("function scheduleSuggest"),
    ordersSrc.indexOf("function scheduleSuggest") + 1100
  );
  assert.match(sched, /mergeSuggestPool_/);
  assert.match(sched, /loadMemory\(\)/);
  assert.doesNotMatch(sched, /if \(!liveCards\)/);
});

test("addr-from-card-h3: первый тап — pointerdown/mousedown preventDefault", () => {
  assert.match(ordersSrc, /function bindSuggestNoBlur_/);
  const bindAt = ordersSrc.indexOf("function bindSuggestNoBlur_");
  const bind = ordersSrc.slice(bindAt, bindAt + 700);
  assert.match(bind, /pointerdown/);
  assert.match(bind, /mousedown/);
  assert.match(bind, /preventDefault/);
  assert.match(ordersSrc, /bindSuggestNoBlur_\(box\)/);
});
