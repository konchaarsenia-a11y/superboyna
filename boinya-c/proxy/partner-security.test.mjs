/**
 * partner-sec: авторизация записей partner*, лимиты корзины, дедуп заказа,
 * deferredId в partnerOrders, заказ только при access.status=active.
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

function extractConstAssign_(src, name) {
  const needle = "const " + name + " =";
  const start = src.indexOf(needle);
  if (start < 0) throw new Error("const " + name + " not found");
  let i = start + needle.length;
  while (i < src.length && /\s/.test(src[i])) i++;
  const open = src[i];
  if (open !== "[" && open !== "{") {
    const semi = src.indexOf(";", i);
    return src.slice(start, semi + 1);
  }
  const close = open === "[" ? "]" : "}";
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === open) depth++;
    else if (src[i] === close) {
      depth--;
      if (depth === 0) {
        const semi = src.indexOf(";", i);
        return src.slice(start, (semi >= 0 ? semi : i) + 1);
      }
    }
  }
  throw new Error("unclosed " + name);
}

const BOT_TOKEN = "123456:TEST_fake_bot_token_for_hmac";
const OWNER = "650923866";
const HELPER = "827494606";
const PARTNER = "693478633";
const MANAGER = "333";
const COURIER = "555";
const now = Math.floor(Date.now() / 1000);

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

function initFor(id, name, username) {
  return signInitData({ id: Number(id), first_name: name || "U", username: username || "" }, BOT_TOKEN, now);
}

const LIST = {
  people: [
    { telegramId: MANAGER, role: "manager", status: "active", name: "Менеджер" },
    { telegramId: COURIER, role: "courier", status: "active", name: "Курьер" }
  ]
};

const ADMIN = {
  status: "success",
  networks: [{ id: "net_varka", name: "Varka", active: true }],
  points: [{ id: "pt_varka_repina_4", networkId: "net_varka", name: "Varka Репина 4", active: true, paidConsent: "accepted" }],
  access: [
    { id: "pa_p", telegramId: PARTNER, username: "regular_partner", role: "partner", status: "active", networkId: "net_varka", pointIds: ["pt_varka_repina_4"] },
    { id: "pa_pending", telegramId: "700001", username: "pending_partner", role: "partner", status: "pending", networkId: "net_varka", pointIds: ["pt_varka_repina_4"] }
  ]
};

const a0 = workerSrc.indexOf("/* ===================== AUTH / ROLES");
const a1 = workerSrc.indexOf("/* =================== /AUTH =================== */");
if (a0 < 0 || a1 < 0) throw new Error("AUTH block markers not found");

const innerCalls = [];
const sbAuth = {
  console, Date, Math, JSON, Object, String, Array, Number, RegExp, Map, Promise, Error,
  URLSearchParams, TextEncoder, TextDecoder, Uint8Array, btoa, atob,
  crypto: webcrypto,
  PARTNER_CANON_OWNER_TIDS: [],
  PARTNER_CANON_OWNER_USERS: [],
  getSnapRaw_: async (_env, key) => {
    if (key === "listAccess") return JSON.parse(JSON.stringify(LIST));
    if (key === "partnerListAdmin") return JSON.parse(JSON.stringify(ADMIN));
    return null;
  },
  putSnap_: async () => {},
  gasProxy_: async () => ({ status: "success", role: "none", access: "none" }),
  sheetsEdgeOff_: () => true,
  handleActionInner_: async (a, p) => {
    innerCalls.push({ a, p: Object.assign({}, p) });
    return { status: "success", action: a, inner: true };
  }
};
vm.createContext(sbAuth);
vm.runInContext(
  [
    workerSrc.slice(a0, a1),
    extractFn_(workerSrc, "authApplyEnvConfig_"),
    "var _authEnforceFlag = true;",
    "var _ownerTelegramIdsCsv = \"\";",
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
    "this.__t = { handleAction_, signDesktopSession_ };"
  ].join("\n"),
  sbAuth
);

const T = sbAuth.__t;
const ENV = {
  DB: {},
  TELEGRAM_BOT_TOKEN: BOT_TOKEN,
  OWNER_TELEGRAM_IDS: OWNER,
  PARTNER_OWNER_TIDS: HELPER,
  PARTNER_OWNER_USERNAMES: "one_more_person_228"
};

function last() {
  return innerCalls[innerCalls.length - 1];
}

const WRITE_ACTIONS = [
  "partnerWipeOrderHistories",
  "partnerSaveNetwork",
  "partnerSavePoint",
  "partnerDeletePoint",
  "partnerSetPointConsent",
  "partnerSaveAccess",
  "partnerRevokeAccess",
  "partnerSetNotifyRecipients",
  "partnerSetOrderStatus",
  "partnerSetOrderSlot",
  "partnerMigrateVarkaConsent",
  "partnerVarkaBroadcast",
  "partnerSubmitOrder",
  "partnerAcceptAccess",
  "partnerSuggestPartner"
];

test("unsigned partner writes are rejected and do not use body telegramId", async () => {
  innerCalls.length = 0;
  for (const action of WRITE_ACTIONS) {
    const r = await T.handleAction_(action, { telegramId: OWNER, username: "arseniyhotko" }, ENV);
    assert.equal(r.status, "error", action);
    assert.equal(r.message, "auth_required", action);
  }
  assert.equal(innerCalls.length, 0);
});

test("partnerCalcPrice stays public; partnerAccessRequestCreate still needs a signature", async () => {
  const price = await T.handleAction_("partnerCalcPrice", { basket: "[]" }, ENV);
  assert.equal(price.inner, true);
  assert.match(workerSrc, /partnerAccessRequestCreate[\s\S]{0,400}auth_required/);
});

test("Boyne Partners admin writes accept initData, tgLogin and desktopSession", async () => {
  innerCalls.length = 0;
  let r = await T.handleAction_("partnerSaveNetwork", { initData: initFor(OWNER, "Арсений"), telegramId: "1", name: "Сеть" }, ENV);
  assert.equal(r.inner, true);
  assert.equal(last().p.telegramId, OWNER);
  assert.equal(last().p._authVerified, "1");

  const widget = signLoginWidget({ id: Number(MANAGER), first_name: "М" }, BOT_TOKEN, now);
  r = await T.handleAction_("partnerSavePoint", { tgLogin: widget, telegramId: OWNER, name: "Точка", networkId: "net_varka" }, ENV);
  assert.equal(r.inner, true);
  assert.equal(last().p.telegramId, MANAGER);

  const sess = await T.signDesktopSession_(OWNER, ENV);
  r = await T.handleAction_("partnerSetOrderSlot", { desktopSession: sess, telegramId: HELPER, id: "po1", deliverDateIso: "2026-12-23" }, ENV);
  assert.equal(r.inner, true);
  assert.equal(last().p.telegramId, OWNER);
});

test("partner cannot run admin writes; courier can set slot from Tasks", async () => {
  innerCalls.length = 0;
  const denied = await T.handleAction_(
    "partnerSaveNetwork",
    { initData: initFor(PARTNER, "Партнёр", "regular_partner"), name: "X" },
    ENV
  );
  assert.equal(denied.message, "forbidden");
  assert.equal(innerCalls.length, 0);

  const slot = await T.handleAction_(
    "partnerSetOrderSlot",
    { initData: initFor(COURIER, "Курьер"), id: "po1", deliverDateIso: "2026-12-23" },
    ENV
  );
  assert.equal(slot.inner, true);
  assert.equal(last().p.telegramId, COURIER);
});

test("partner mutations stamp identity from the signature only", async () => {
  innerCalls.length = 0;
  const r = await T.handleAction_(
    "partnerSubmitOrder",
    { initData: initFor(PARTNER, "Партнёр", "regular_partner"), telegramId: OWNER, username: "arseniyhotko", locationId: "pt_varka_repina_4" },
    ENV
  );
  assert.equal(r.inner, true);
  assert.equal(last().p.telegramId, PARTNER);
  assert.equal(last().p.username, "regular_partner");
});

test("X-Varka-Admin-Key path still stamps the canon owner for broadcast", async () => {
  innerCalls.length = 0;
  const r = await T.handleAction_("partnerVarkaBroadcast", { _varkaAdminAuth: "1" }, ENV);
  assert.equal(r.inner, true);
  assert.equal(last().p.telegramId, HELPER);
  assert.equal(last().p._authVerified, "1");
});

test("varka mini app has no hardcoded owner telegram ids", () => {
  assert.equal(/650923866|827494606/.test(varkaSrc), false);
  assert.match(varkaSrc, /serverOwnerFlag_\(acc\)/);
  assert.match(varkaSrc, /clientRequestId/);
});

test("worker owner lists are not hardcoded", () => {
  assert.match(workerSrc, /const AUTH_DEFAULT_OWNER_IDS = \[\]/);
  assert.match(workerSrc, /const PARTNER_CANON_OWNER_TIDS = \[\]/);
  assert.equal(/PARTNER_MAINT_OWNER_TIDS_/.test(workerSrc), false);
});

const basketBox = {};
vm.createContext(basketBox);
vm.runInContext(
  [
    extractConstAssign_(workerSrc, "PARTNER_TREAT_PP_MAP_"),
    extractConstAssign_(workerSrc, "PARTNER_VARKA_MIN_TREAT_GRAMS"),
    extractConstAssign_(workerSrc, "PARTNER_BASKET_MAX_LINES_"),
    extractConstAssign_(workerSrc, "PARTNER_TREAT_STEP_G_"),
    extractConstAssign_(workerSrc, "PARTNER_TREAT_MAX_G_"),
    extractConstAssign_(workerSrc, "PARTNER_TREAT_TOTAL_MAX_G_"),
    extractConstAssign_(workerSrc, "PARTNER_BOINYA_GRAM_STEP_"),
    extractConstAssign_(workerSrc, "PARTNER_COUPON_MAX_"),
    extractConstAssign_(workerSrc, "PARTNER_ORDER_DEDUP_MS_"),
    extractFn_(workerSrc, "partnerTreatMapForLine_"),
    extractFn_(workerSrc, "partnerBasketParse_"),
    extractFn_(workerSrc, "partnerLineQtyRaw_"),
    extractFn_(workerSrc, "partnerLineKind_"),
    extractFn_(workerSrc, "partnerValidateBasket_"),
    extractFn_(workerSrc, "partnerBasketFingerprint_"),
    extractFn_(workerSrc, "partnerFindRecentDupOrder_"),
    extractFn_(workerSrc, "partnerTreatGrams_"),
    extractFn_(workerSrc, "partnerMinTreatReject_")
  ].join("\n"),
  basketBox
);

test("basket validation rejects Infinity, huge qty and bad step", () => {
  const ok = basketBox.partnerValidateBasket_([{ id: "vr_t_heart", qty: 100 }], { requireNonEmpty: true });
  assert.equal(ok.ok, true);
  assert.equal(basketBox.partnerValidateBasket_([{ id: "vr_t_heart", qty: Infinity }]).message, "basket_bad_qty");
  assert.equal(basketBox.partnerValidateBasket_([{ id: "vr_t_heart", qty: 99999 }]).message, "basket_qty_limit");
  assert.equal(basketBox.partnerValidateBasket_([{ id: "vr_t_heart", qty: 75 }]).message, "basket_bad_step");
  assert.equal(basketBox.partnerValidateBasket_([{ id: "vr_t_heart", qty: 100.5 }]).message, "basket_bad_qty");
  const boinya = basketBox.partnerValidateBasket_([{ name: "СЕРДЦЕ", val: 105 }], { requireNonEmpty: true });
  assert.equal(boinya.ok, true);
  assert.equal(basketBox.partnerValidateBasket_([{ name: "СЕРДЦЕ", val: 7 }]).message, "basket_bad_step");
});

test("duplicate order is found by clientRequestId or point+basket within 60s", () => {
  const createdAt = new Date().toISOString();
  const orders = [{
    id: "po_old",
    locationId: "pt_varka_repina_4",
    basket: [{ id: "vr_t_heart", qty: 100 }],
    clientRequestId: "vr_abc",
    createdAt,
    status: "new"
  }];
  const fp = basketBox.partnerBasketFingerprint_(orders[0].basket);
  const byReq = basketBox.partnerFindRecentDupOrder_(orders, "pt_other", "x", "vr_abc", Date.now());
  assert.equal(byReq.id, "po_old");
  const byBasket = basketBox.partnerFindRecentDupOrder_(orders, "pt_varka_repina_4", fp, "", Date.now());
  assert.equal(byBasket.id, "po_old");
  const stale = basketBox.partnerFindRecentDupOrder_(orders, "pt_varka_repina_4", fp, "", Date.now() + 120000);
  assert.equal(stale, null);
});

function makeOrderSandbox() {
  const mem = {
    partnerListAdmin: JSON.parse(JSON.stringify(ADMIN)),
    partnerOrders: { status: "success", orders: [] },
    listDeferred: { status: "success", items: [] }
  };
  const sent = [];
  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Object,
    String,
    Array,
    Number,
    mem,
    sent,
    getSnapRaw_: async (_env, key) => (mem[key] ? JSON.parse(JSON.stringify(mem[key])) : null),
    putSnap_: async (_env, key, payload) => { mem[key] = JSON.parse(JSON.stringify(payload)); },
    stripRepairedTransfers_: (items) => items || [],
    ensurePartnerAdminSnap_: async () => mem.partnerListAdmin,
    partnerAdminSnapOk_: (admin) => !!(admin && admin.status === "success" && Array.isArray(admin.networks) && Array.isArray(admin.points)),
    partnerConsentRejectForPoint_: () => null,
    partnerQuoteTreatsByn_: async () => ({ status: "success", totalByn: 16, treatsByn: 12, deliveryByn: 4 }),
    isPartnerLiveTestUser_: () => false,
    isPartnerManualAccessUser_: () => false,
    isPartnerOwnerAllUser_: () => false,
    isPartnerCanonOwner_: () => false,
    isPartnerArseniy_: () => false,
    partnerIsExcludedPoint_: () => false,
    partnerNormUserWorker_: (raw) => String(raw || "").replace(/^@/, "").trim().toLowerCase(),
    partnerUid_: (p) => String(p || "po") + "_test",
    partnerDeferredIdWorker_: () => "df_test_1",
    telegramSendTextWorker_: async (_e, id, text) => {
      sent.push({ id: String(id), text: String(text) });
      return { ok: true };
    },
    authOwnerIds_: () => [OWNER]
  };
  vm.createContext(sandbox);
  vm.runInContext(
    [
      extractConstAssign_(workerSrc, "PARTNER_TREAT_PP_MAP_"),
      extractConstAssign_(workerSrc, "PARTNER_BASKET_MAX_LINES_"),
      extractConstAssign_(workerSrc, "PARTNER_TREAT_STEP_G_"),
      extractConstAssign_(workerSrc, "PARTNER_TREAT_MAX_G_"),
      extractConstAssign_(workerSrc, "PARTNER_TREAT_TOTAL_MAX_G_"),
      extractConstAssign_(workerSrc, "PARTNER_BOINYA_GRAM_STEP_"),
      extractConstAssign_(workerSrc, "PARTNER_COUPON_MAX_"),
      extractConstAssign_(workerSrc, "PARTNER_ORDER_DEDUP_MS_"),
      extractConstAssign_(workerSrc, "PARTNER_VARKA_MIN_TREAT_GRAMS"),
      extractConstAssign_(workerSrc, "PARTNER_LIVE_TEST_ENABLED"),
      extractConstAssign_(workerSrc, "PARTNER_MANUAL_ACCESS_POINTS"),
      extractFn_(workerSrc, "partnerTreatMapForLine_"),
      extractFn_(workerSrc, "partnerBasketParse_"),
      extractFn_(workerSrc, "partnerLineQtyRaw_"),
      extractFn_(workerSrc, "partnerLineKind_"),
      extractFn_(workerSrc, "partnerValidateBasket_"),
      extractFn_(workerSrc, "partnerBasketFingerprint_"),
      extractFn_(workerSrc, "partnerFindRecentDupOrder_"),
      extractFn_(workerSrc, "partnerTreatGrams_"),
      extractFn_(workerSrc, "partnerMinTreatReject_"),
      extractFn_(workerSrc, "partnerAccessStatus_"),
      extractFn_(workerSrc, "partnerMoney_"),
      extractFn_(workerSrc, "partnerFlagOn_"),
      extractFn_(workerSrc, "partnerFlagOff_"),
      extractFn_(workerSrc, "partnerPointIsAfk_"),
      extractFn_(workerSrc, "partnerPointInactive_"),
      extractFn_(workerSrc, "partnerInactivePointIds_"),
      extractFn_(workerSrc, "partnerEnqueueDeferredD1Worker_"),
      extractFn_(workerSrc, "partnerAlertDeferredFail_"),
      extractFn_(workerSrc, "mutatePartnerD1_")
    ].join("\n"),
    sandbox
  );
  return { sandbox, mem, sent };
}

test("pending access cannot submit an order; active can", async () => {
  const { sandbox } = makeOrderSandbox();
  const pending = await sandbox.mutatePartnerD1_("partnerSubmitOrder", {
    telegramId: "700001",
    username: "pending_partner",
    locationId: "pt_varka_repina_4",
    basket: [{ id: "vr_t_heart", qty: 100 }]
  }, { DB: true });
  assert.equal(pending.status, "error");

  const active = await sandbox.mutatePartnerD1_("partnerSubmitOrder", {
    telegramId: PARTNER,
    username: "regular_partner",
    locationId: "pt_varka_repina_4",
    basket: [{ id: "vr_t_heart", qty: 100 }],
    clientRequestId: "vr_1"
  }, { DB: true });
  assert.equal(active.status, "success");
  assert.equal(active.order.deferredId, "df_test_1");
});

test("submit persists deferredId in partnerOrders and dedups a retry", async () => {
  const { sandbox, mem } = makeOrderSandbox();
  const first = await sandbox.mutatePartnerD1_("partnerSubmitOrder", {
    telegramId: PARTNER,
    username: "regular_partner",
    locationId: "pt_varka_repina_4",
    basket: [{ id: "vr_t_heart", qty: 100 }],
    clientRequestId: "vr_dup"
  }, { DB: true });
  assert.equal(first.status, "success");
  const stored = (mem.partnerOrders.orders || []).find((o) => o.id === first.order.id);
  assert.equal(stored.deferredId, "df_test_1");
  const second = await sandbox.mutatePartnerD1_("partnerSubmitOrder", {
    telegramId: PARTNER,
    username: "regular_partner",
    locationId: ptId(),
    basket: [{ id: "vr_t_heart", qty: 100 }],
    clientRequestId: "vr_dup"
  }, { DB: true });
  assert.equal(second.duplicate, true);
  assert.equal(second.id, first.id);
  assert.equal((mem.partnerOrders.orders || []).length, 1);
});

function ptId() {
  return "pt_varka_repina_4";
}

test("enqueue failure alerts the owner and still keeps the order", async () => {
  const { sandbox, mem, sent } = makeOrderSandbox();
  sandbox.partnerEnqueueDeferredD1Worker_ = async () => {
    throw new Error("d1_down");
  };
  vm.runInContext(extractFn_(workerSrc, "mutatePartnerD1_"), sandbox);
  const made = await sandbox.mutatePartnerD1_("partnerSubmitOrder", {
    telegramId: PARTNER,
    username: "regular_partner",
    locationId: "pt_varka_repina_4",
    basket: [{ id: "vr_t_lung", qty: 100 }]
  }, { DB: true });
  assert.equal(made.status, "success");
  assert.equal(made.deferredId, "");
  assert.equal((mem.partnerOrders.orders || []).length, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].id, OWNER);
  assert.match(sent[0].text, /не встала в очередь/);
});
