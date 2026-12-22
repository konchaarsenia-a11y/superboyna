/**
 * maintenance-mode 2026-12-22
 * Флаг partnerMaintenance: выкл — как раньше; вкл — partner* и бот @GOODBOY_LG
 * закрыты для всех, кроме owner all с подписью (или from.id в вебхуке).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createHmac, createHash, webcrypto } from "node:crypto";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const workerSrc = fs.readFileSync(path.join(root, "boinya-c/proxy/worker.js"), "utf8");
const varkaSrc = fs.readFileSync(path.join(root, "varka/app.html"), "utf8");
const partnersSrc = fs.readFileSync(path.join(root, "boinya-c/next/partners.js"), "utf8");

function extractFn_(src, name) {
  let start = src.indexOf("async function " + name + "(");
  if (start < 0) start = src.indexOf("function " + name + "(");
  if (start < 0) throw new Error("fn " + name + " not found");
  let i = src.indexOf("{", src.indexOf(")", start));
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error("unterminated " + name);
}

const BOT_TOKEN = "123456:TEST_fake_bot_token_for_hmac";
const OWNER = "650923866";
const HELPER = "827494606";
const PARTNER = "693478633";
const STAFF = "333444555";
const now = Math.floor(Date.now() / 1000);
const IMAGE = "https://konchaarsenia-a11y.github.io/superboyna/varka/assets/maintenance.jpg";
const CAPTION = "Ведутся технические работы.\nПо любым вопросам писать @one_more_person_228";
const MARKUP = {
  inline_keyboard: [[{ text: "Написать @one_more_person_228", url: "https://t.me/one_more_person_228" }]]
};

function signInitData(user, token, authDate) {
  const fields = {
    auth_date: String(authDate),
    query_id: "AAHtest",
    user: JSON.stringify(user)
  };
  const dcs = Object.keys(fields).sort().map((k) => k + "=" + fields[k]).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret).update(dcs).digest("hex");
  const sp = new URLSearchParams(fields);
  sp.set("hash", hash);
  return sp.toString();
}

function signLoginWidget(user, token, authDate) {
  const fields = { auth_date: String(authDate), id: String(user.id) };
  if (user.first_name) fields.first_name = user.first_name;
  if (user.username) fields.username = user.username;
  const dcs = Object.keys(fields).sort().map((k) => k + "=" + fields[k]).join("\n");
  const secret = createHash("sha256").update(token).digest();
  const hash = createHmac("sha256", secret).update(dcs).digest("hex");
  const sp = new URLSearchParams();
  Object.keys(fields).forEach((k) => sp.append(k, fields[k]));
  sp.append("hash", hash);
  return sp.toString();
}

const a0 = workerSrc.indexOf("/* ===================== AUTH / ROLES");
const a1 = workerSrc.indexOf("/* =================== /AUTH =================== */");
if (a0 < 0 || a1 < 0) throw new Error("AUTH block markers not found");

const snaps = { partnerMaintenance: null };
const innerCalls = [];
const writes = [];
const fetches = [];
let photoFails = false;

const sb = {
  console,
  Date,
  Math,
  JSON,
  Object,
  String,
  Array,
  Number,
  RegExp,
  Map,
  Promise,
  Error,
  URLSearchParams,
  TextEncoder,
  TextDecoder,
  Uint8Array,
  btoa,
  atob,
  crypto: webcrypto,
  Response,
  PARTNER_CANON_OWNER_TIDS: ["827494606"],
  PARTNER_CANON_OWNER_USERS: ["one_more_person_228"],
  VARKA_PAGES_BASE: "https://konchaarsenia-a11y.github.io/superboyna/varka",
  getSnapRaw_: async (_env, key) => {
    if (key === "partnerMaintenance") {
      return snaps.partnerMaintenance ? JSON.parse(JSON.stringify(snaps.partnerMaintenance)) : null;
    }
    return null;
  },
  putSnap_: async (_env, key) => { writes.push(key); },
  gasProxy_: async () => ({ status: "success", role: "none", access: "none" }),
  sheetsEdgeOff_: () => true,
  handleActionInner_: async (a) => {
    innerCalls.push(a);
    return {
      status: "success",
      action: a,
      inner: true,
      points: [{ id: "pt_secret", name: "Секретная точка" }],
      access: [{ telegramId: PARTNER, name: "Партнёр" }],
      totalByn: 42
    };
  },
  fetch: async (url, opts) => {
    const body = opts && opts.body ? JSON.parse(opts.body) : {};
    fetches.push({ url: String(url), body });
    const photo = String(url).indexOf("/sendPhoto") >= 0;
    if (photo && photoFails) {
      return { json: async () => ({ ok: false, description: "photo_failed" }) };
    }
    return { json: async () => ({ ok: true }) };
  }
};
vm.createContext(sb);
vm.runInContext(
  [
    workerSrc.slice(a0, a1),
    extractFn_(workerSrc, "authApplyEnvConfig_"),
    "var _authEnforceFlag = true;",
    workerSrc.match(/const AUTH_COST_ACTIONS_RE = .+/)[0],
    workerSrc.match(/const AUTH_ACTOR_AS_TID_RE = .+/)[0],
    extractFn_(workerSrc, "partnerNeedsVerifiedAuth_"),
    extractFn_(workerSrc, "partnerIsAdminWrite_"),
    extractFn_(workerSrc, "partnerAdminWriteOk_"),
    extractFn_(workerSrc, "handleAction_"),
    extractFn_(workerSrc, "stampVarkaAdminOwner_"),
    extractFn_(workerSrc, "partnerAdminRoleNorm_"),
    extractFn_(workerSrc, "partnerAdminRowOpen_"),
    extractFn_(workerSrc, "partnerAdminRowMatch_"),
    extractFn_(workerSrc, "partnerAdminIdsFromRows_"),
    extractFn_(workerSrc, "partnerAdminReadScope_"),
    extractFn_(workerSrc, "partnerAdminScopePayload_"),
    extractFn_(workerSrc, "getPartnerBotTokenWorker_"),
    extractFn_(workerSrc, "telegramSendPartnerBot_"),
    extractFn_(workerSrc, "telegramSendPartnerPhoto_"),
    extractFn_(workerSrc, "partnerMaintenanceBotReply_"),
    extractFn_(workerSrc, "partnerAnswerCallback_"),
    extractFn_(workerSrc, "partnerStartHasAccess_"),
    extractFn_(workerSrc, "handleGoodboyTelegramWebhook_"),
    "this.__t = { handleAction_, signDesktopSession_, handleGoodboyTelegramWebhook_ };"
  ].join("\n"),
  sb
);

const T = sb.__t;
const ENV = {
  DB: {},
  TELEGRAM_BOT_TOKEN: BOT_TOKEN,
  PARTNER_BOT_TOKEN: BOT_TOKEN,
  OWNER_TELEGRAM_IDS: OWNER,
  PARTNER_OWNER_TIDS: HELPER,
  PARTNER_OWNER_USERNAMES: "one_more_person_228"
};

function flagOn(extra) {
  snaps.partnerMaintenance = Object.assign({ on: true, allowOwners: true }, extra || {});
}
function resetIo() {
  innerCalls.length = 0;
  writes.length = 0;
  fetches.length = 0;
  photoFails = false;
}
function maintBody() {
  return {
    status: "maintenance",
    maintenance: true,
    message: "Ведутся технические работы",
    contactHandle: "@one_more_person_228",
    contactUrl: "https://t.me/one_more_person_228",
    imageUrl: IMAGE
  };
}
function initFor(id, name, username) {
  return signInitData({ id: Number(id), first_name: name || "U", username: username || "" }, BOT_TOKEN, now);
}
function leaked(res) {
  return JSON.stringify(res || {});
}
function hookReq(update) {
  return { headers: { get() { return ""; } }, json: async () => update };
}
function sent(kind) {
  return fetches.filter((f) => f.url.indexOf("/" + kind) >= 0);
}
function hasWebApp(list) {
  return list.some((f) => JSON.stringify(f.body).indexOf("web_app") >= 0);
}

test("image asset is the approved jpeg", () => {
  const file = path.join(root, "varka/assets/maintenance.jpg");
  const st = fs.statSync(file);
  assert.ok(st.size > 100000 && st.size < 400000);
  assert.equal(fs.readFileSync(file).slice(0, 3).toString("hex"), "ffd8ff");
});

test("flag missing or on !== true leaves partner API as before", async () => {
  snaps.partnerMaintenance = null;
  resetIo();
  let price = await T.handleAction_("partnerCalcPrice", { basket: "[]" }, ENV);
  assert.equal(price.inner, true);
  assert.equal(price.action, "partnerCalcPrice");
  const before = innerCalls.length;
  const denied = await T.handleAction_("partnerGetMe", { telegramId: PARTNER }, ENV);
  assert.equal(denied.message, "auth_required");
  assert.equal(innerCalls.length, before);

  snaps.partnerMaintenance = { on: false, allowOwners: true, msg: "Ведутся технические работы" };
  resetIo();
  price = await T.handleAction_("partnerCalcPrice", { basket: "[]" }, ENV);
  assert.equal(price.inner, true);
  snaps.partnerMaintenance = { on: "true", allowOwners: true };
  resetIo();
  price = await T.handleAction_("partnerCalcPrice", { basket: "[]" }, ENV);
  assert.equal(price.inner, true);
  assert.equal(price.status, "success");
});

test("maintenance on blocks a partner, a stranger, price quotes and unsigned owners", async () => {
  flagOn();
  resetIo();
  const partner = await T.handleAction_(
    "partnerGetMe",
    { initData: initFor(PARTNER, "Партнёр", "regular_partner"), telegramId: OWNER },
    ENV
  );
  assert.deepEqual(JSON.parse(JSON.stringify(partner)), maintBody());
  assert.equal(leaked(partner).includes("pt_secret"), false);
  assert.equal(leaked(partner).includes("693478633"), false);
  assert.equal(innerCalls.length, 0);
  assert.equal(writes.length, 0);

  const stranger = await T.handleAction_("partnerListAdmin", { telegramId: "424242" }, ENV);
  assert.deepEqual(JSON.parse(JSON.stringify(stranger)), maintBody());
  assert.equal(innerCalls.length, 0);

  const price = await T.handleAction_("partnerCalcPrice", { basket: "[{\"id\":\"vr_t_heart\"}]" }, ENV);
  assert.deepEqual(JSON.parse(JSON.stringify(price)), maintBody());
  assert.equal(price.totalByn, undefined);
  assert.equal(innerCalls.length, 0);

  const forged = await T.handleAction_("partnerSubmitOrder", { telegramId: OWNER, username: "arseniy" }, ENV);
  assert.deepEqual(JSON.parse(JSON.stringify(forged)), maintBody());
  assert.equal(writes.length, 0);
  assert.equal(innerCalls.length, 0);

  const staff = await T.handleAction_("partnerListMyOrders", { initData: initFor(STAFF, "Сотрудник") }, ENV);
  assert.equal(staff.status, "maintenance");
  assert.equal(innerCalls.length, 0);
});

test("signed owner all keeps access and partnerListAdmin reports maintenanceOn", async () => {
  flagOn();
  resetIo();
  const arseniy = await T.handleAction_("partnerListAdmin", { initData: initFor(OWNER, "Арсений", "arseniy") }, ENV);
  assert.equal(arseniy.status, "success");
  assert.equal(arseniy.maintenanceOn, true);
  assert.equal(arseniy.inner, true);
  assert.equal(arseniy.points[0].id, "pt_secret");
  assert.deepEqual(innerCalls, ["partnerListAdmin"]);

  resetIo();
  const widget = signLoginWidget({ id: Number(HELPER), first_name: "H", username: "one_more_person_228" }, BOT_TOKEN, now);
  const helper = await T.handleAction_("partnerListAdmin", { tgLogin: widget, telegramId: "1" }, ENV);
  assert.equal(helper.status, "success");
  assert.equal(helper.maintenanceOn, true);
  assert.deepEqual(innerCalls, ["partnerListAdmin"]);

  resetIo();
  const sess = await T.signDesktopSession_(OWNER, ENV);
  const desk = await T.handleAction_("partnerCalcPrice", { desktopSession: sess, basket: "[]" }, ENV);
  assert.equal(desk.status, "success");
  assert.equal(desk.inner, true);
  assert.equal(desk.maintenance, undefined);
  assert.deepEqual(innerCalls, ["partnerCalcPrice"]);

  resetIo();
  const stats = await T.handleAction_("getStats", { initData: initFor(OWNER, "Арсений") }, ENV);
  assert.equal(stats.inner, true);
  assert.equal(stats.status, "success");
});

test("allowOwners false blocks owner all as well", async () => {
  flagOn({ allowOwners: false });
  resetIo();
  const blocked = await T.handleAction_("partnerListAdmin", { initData: initFor(HELPER, "H", "one_more_person_228") }, ENV);
  assert.deepEqual(JSON.parse(JSON.stringify(blocked)), maintBody());
  assert.equal(innerCalls.length, 0);
  assert.equal(writes.length, 0);
  const price = await T.handleAction_("partnerCalcPrice", { initData: initFor(OWNER, "Арсений") }, ENV);
  assert.equal(price.status, "maintenance");
  assert.equal(innerCalls.length, 0);
});

test("bot /start stays normal while the flag is off", async () => {
  snaps.partnerMaintenance = null;
  resetIo();
  const res = await T.handleGoodboyTelegramWebhook_(hookReq({
    message: { text: "/start", from: { id: Number(PARTNER), username: "regular_partner" }, chat: { id: Number(PARTNER) } }
  }), ENV, {});
  assert.equal(res.status, 200);
  assert.equal(sent("sendPhoto").length, 0);
  const msg = sent("sendMessage");
  assert.equal(msg.length, 1);
  assert.equal(msg[0].body.reply_markup.inline_keyboard[0][0].text, "Подключить точку");
  assert.ok(msg[0].body.reply_markup.inline_keyboard[0][0].web_app);
});

test("bot maintenance replies with a photo and never a mini-app button", async () => {
  flagOn();
  resetIo();
  await T.handleGoodboyTelegramWebhook_(hookReq({
    message: { text: "/start", from: { id: Number(PARTNER) }, chat: { id: 1001 } }
  }), ENV, {});
  assert.equal(sent("sendMessage").length, 0);
  const photo = sent("sendPhoto");
  assert.equal(photo.length, 1);
  assert.equal(photo[0].body.photo, IMAGE);
  assert.equal(photo[0].body.caption, CAPTION);
  assert.deepEqual(photo[0].body.reply_markup, MARKUP);
  assert.equal(hasWebApp(fetches), false);
  assert.equal(writes.length, 0);

  resetIo();
  await T.handleGoodboyTelegramWebhook_(hookReq({
    message: { text: "Когда привезут?", from: { id: 42 }, chat: { id: 42 } }
  }), ENV, {});
  assert.equal(sent("sendPhoto").length, 1);
  assert.equal(sent("sendPhoto")[0].body.caption, CAPTION);
  assert.equal(hasWebApp(fetches), false);

  resetIo();
  await T.handleGoodboyTelegramWebhook_(hookReq({
    callback_query: {
      id: "cb1",
      data: "vrc:paid:vp1",
      from: { id: Number(PARTNER) },
      message: { chat: { id: 1001 }, message_id: 9 }
    }
  }), ENV, {});
  assert.equal(sent("sendPhoto").length, 1);
  assert.equal(hasWebApp(fetches), false);
  assert.equal(writes.length, 0);
  assert.equal(sent("answerCallbackQuery").length, 1);

  photoFails = true;
  resetIo();
  photoFails = true;
  await T.handleGoodboyTelegramWebhook_(hookReq({
    edited_message: { text: "/start@GOODBOY_LG_BOT", from: { id: 7 }, chat: { id: 7 } }
  }), ENV, {});
  assert.equal(sent("sendPhoto").length, 1);
  const fallback = sent("sendMessage");
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].body.text, CAPTION);
  assert.deepEqual(fallback[0].body.reply_markup, MARKUP);
  assert.equal(hasWebApp(fetches), false);
});

test("owner from.id keeps the normal bot while allowOwners is on", async () => {
  flagOn();
  resetIo();
  await T.handleGoodboyTelegramWebhook_(hookReq({
    message: { text: "/start", from: { id: Number(HELPER), username: "one_more_person_228" }, chat: { id: Number(HELPER) } }
  }), ENV, {});
  assert.equal(sent("sendPhoto").length, 0);
  const open = sent("sendMessage");
  assert.equal(open.length, 1);
  assert.equal(open[0].body.reply_markup.inline_keyboard[0][0].text, "Открыть");
  assert.ok(open[0].body.reply_markup.inline_keyboard[0][0].web_app);
  assert.equal(String(open[0].body.reply_markup.inline_keyboard[0][0].web_app.url).indexOf("#request"), -1);

  resetIo();
  await T.handleGoodboyTelegramWebhook_(hookReq({
    message: { text: "/start", from: { id: Number(OWNER) }, chat: { id: Number(OWNER) } }
  }), ENV, {});
  assert.equal(sent("sendPhoto").length, 0);
  assert.equal(sent("sendMessage")[0].body.reply_markup.inline_keyboard[0][0].text, "Подключить точку");
  assert.ok(sent("sendMessage")[0].body.reply_markup.inline_keyboard[0][0].web_app);
});

test("allowOwners false replaces the owner /start button with the maintenance photo", async () => {
  flagOn({ allowOwners: false });
  resetIo();
  await T.handleGoodboyTelegramWebhook_(hookReq({
    message: { text: "/start", from: { id: Number(OWNER) }, chat: { id: Number(OWNER) } }
  }), ENV, {});
  assert.equal(sent("sendPhoto").length, 1);
  assert.equal(sent("sendPhoto")[0].body.caption, CAPTION);
  assert.equal(hasWebApp(fetches), false);
  assert.equal(sent("sendMessage").length, 0);
});

test("mini app locks on a maintenance payload and hides the other screens", () => {
  assert.match(varkaSrc, /APP_VER = "3\.3\.70"/);
  assert.match(varkaSrc, /src="assets\/maintenance\.jpg"/);
  assert.match(varkaSrc, /openTelegramLink/);
  const els = {};
  function makeEl(id) {
    const e = {
      id,
      className: "",
      textContent: "",
      src: "",
      href: "",
      target: "",
      rel: "",
      style: { display: "" },
      onclick: null
    };
    e.classList = {
      toggle(name, on) {
        const set = new Set(String(e.className).split(/\s+/).filter(Boolean));
        if (on) set.add(name);
        else set.delete(name);
        e.className = Array.from(set).join(" ");
      }
    };
    els[id] = e;
    return e;
  }
  ["screenBoot", "screenLogin", "screenLocked", "screenPoints", "screenOrder", "screenMyOrders", "screenCabinet", "screenSuggest", "cartBar", "lockedImg", "lockedTitle", "lockedContact", "navTitle"].forEach(makeEl);
  els.screenOrder.className = "on";
  const body = { className: "has-nav has-cart show-back-order" };
  body.classList = {
    toggle(name, on) {
      const set = new Set(String(body.className).split(/\s+/).filter(Boolean));
      if (on) set.add(name);
      else set.delete(name);
      body.className = Array.from(set).join(" ");
    }
  };
  let opened = "";
  let prevented = false;
  const box = {
    console,
    document: {
      getElementById(id) { return els[id] || null; },
      querySelectorAll() { return []; },
      body
    },
    window: { Telegram: { WebApp: { openTelegramLink(url) { opened = url; } } } },
    state: { pointsPickMode: "", me: { name: "x" }, point: { id: "p" }, cart: { a: 1 } },
    clearSession_() { box.state.me = null; },
    updateCartButton_() {}
  };
  vm.createContext(box);
  vm.runInContext(
    [
      "var maintenanceLatched_ = false;",
      extractFn_(varkaSrc, "show"),
      extractFn_(varkaSrc, "paintLockedScreen_"),
      extractFn_(varkaSrc, "showLocked_"),
      extractFn_(varkaSrc, "noteMaintenance_"),
      "this.note = noteMaintenance_; this.show = show;"
    ].join("\n"),
    box
  );
  assert.equal(box.note({ status: "success", points: [{ id: "pt" }] }), false);
  assert.equal(els.screenOrder.className, "on");
  const hit = box.note({
    status: "maintenance",
    maintenance: true,
    message: "Ведутся технические работы",
    contactHandle: "@one_more_person_228",
    contactUrl: "https://t.me/one_more_person_228"
  });
  assert.equal(hit, true);
  assert.equal(els.screenLocked.className, "on");
  assert.equal(els.screenOrder.className, "");
  assert.equal(els.screenBoot.className, "");
  assert.equal(els.cartBar.style.display, "none");
  assert.equal(body.className.includes("has-nav"), false);
  assert.equal(body.className.includes("has-cart"), false);
  assert.equal(els.lockedImg.src, "assets/maintenance.jpg");
  assert.equal(els.lockedTitle.textContent, "Ведутся технические работы");
  assert.equal(els.lockedContact.href, "https://t.me/one_more_person_228");
  assert.equal(els.lockedContact.textContent, "По любым вопросам писать @one_more_person_228");
  assert.equal(els.lockedContact.target, "_blank");
  box.show("screenCabinet");
  assert.equal(els.screenLocked.className, "on");
  assert.equal(els.screenCabinet.className, "");
  els.lockedContact.onclick({ preventDefault() { prevented = true; } });
  assert.equal(opened, "https://t.me/one_more_person_228");
  assert.equal(prevented, true);
  assert.equal(box.state.me, null);
});

test("partners tab banner is present only when maintenanceOn is true", () => {
  assert.match(partnersSrc, /В Партнёрке включены техработы \(доступ только у владельца\)/);
  const slot = { innerHTML: "stale" };
  const box = {
    hub: null,
    document: { getElementById(id) { return id === "phMaintSlot" ? slot : null; } }
  };
  vm.createContext(box);
  vm.runInContext(extractFn_(partnersSrc, "paintMaintBanner_") + "\nthis.paint = paintMaintBanner_;", box);
  box.hub = { maintenanceOn: true, points: [{ id: "pt" }] };
  box.paint();
  assert.match(slot.innerHTML, /В Партнёрке включены техработы \(доступ только у владельца\)/);
  assert.match(slot.innerHTML, /id="phMaintBanner"/);
  box.hub = { status: "success" };
  box.paint();
  assert.equal(slot.innerHTML, "");
});
