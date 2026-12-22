/**
 * partner-admin-role: partnerListAdmin / partnerListSuggestions.
 * Посторонний и партнёр — forbidden. Owner видит свои точки. Owner all — все.
 * Сотрудник Бойни с вкладкой «Партнёры» видит справочник целиком.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createHmac, webcrypto } from "node:crypto";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const workerSrc = fs.readFileSync(path.join(root, "boinya-c/proxy/worker.js"), "utf8");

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
const OWNER_ALL = "650923866";
const HELPER = "827494606";
const PARTNER = "693478633";
const SHOP_OWNER = "111";
const BOINYA_OWNER = "777";
const MANAGER = "333";
const ROLE_ALL = "444";
const COURIER = "555";
const STRANGER = "424242";
const now = Math.floor(Date.now() / 1000);

const ADMIN = {
  status: "success",
  networks: [
    { id: "net_a", name: "Сеть А", active: true },
    { id: "net_b", name: "Сеть Б", active: true }
  ],
  points: [
    { id: "pt_a", networkId: "net_a", name: "Точка А", active: true },
    { id: "pt_b", networkId: "net_b", name: "Точка Б", active: true }
  ],
  access: [
    { id: "pa_owner", telegramId: SHOP_OWNER, username: "shop_owner", name: "Хозяин", role: "owner", status: "active", networkId: "net_a", pointIds: ["pt_a"] },
    { id: "pa_staff", telegramId: "222", username: "shop_staff", name: "Сотрудник точки", role: "staff", status: "active", networkId: "net_a", pointIds: ["pt_a"] },
    { id: "pa_boinya", telegramId: BOINYA_OWNER, username: "second_owner", name: "Второй владелец", role: "owner", status: "active", networkId: "net_a", pointIds: ["pt_a"] },
    { id: "pa_partner", telegramId: PARTNER, username: "regular_partner", name: "Обычный партнёр", role: "partner", status: "active", networkId: "net_b", pointIds: ["pt_b"] }
  ],
  notifyCandidates: [{ telegramId: OWNER_ALL, name: "Арсений", username: "arseniyhotko" }],
  notifyRecipients: [{ telegramId: OWNER_ALL }]
};

const SUGGESTIONS = [
  { id: "s1", pointId: "pt_a", authorNick: "shop_owner", authorTid: SHOP_OWNER, contact: "owner-phone", status: "новое" },
  { id: "s2", pointId: "pt_b", authorNick: "regular_partner", authorTid: PARTNER, contact: "secret-phone", status: "новое" }
];

const LIST = {
  people: [
    { telegramId: BOINYA_OWNER, role: "owner", status: "active", name: "Второй владелец" },
    { telegramId: MANAGER, role: "manager", status: "active", name: "Менеджер" },
    { telegramId: ROLE_ALL, role: "all", status: "active", name: "Все рабочие" },
    { telegramId: COURIER, role: "courier", status: "active", name: "Курьер" }
  ]
};

function signInitData(user, token, authDate) {
  const fields = {
    auth_date: String(authDate),
    query_id: "AAHtest",
    user: JSON.stringify(user)
  };
  const dcs = Object.keys(fields)
    .sort()
    .map((k) => k + "=" + fields[k])
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret).update(dcs).digest("hex");
  const sp = new URLSearchParams(fields);
  sp.set("hash", hash);
  return sp.toString();
}

function initFor(id, name, username) {
  return signInitData({ id: Number(id), first_name: name || "U", username: username || "" }, BOT_TOKEN, now);
}

const a0 = workerSrc.indexOf("/* ===================== AUTH / ROLES");
const a1 = workerSrc.indexOf("/* =================== /AUTH =================== */");
if (a0 < 0 || a1 < 0) throw new Error("AUTH block markers not found");

const innerCalls = [];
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
  crypto: webcrypto,
  PARTNER_CANON_OWNER_TIDS: [],
  PARTNER_CANON_OWNER_USERS: [],
  getSnapRaw_: async (_env, key) => {
    if (key === "partnerListAdmin") return JSON.parse(JSON.stringify(ADMIN));
    if (key === "listAccess") return JSON.parse(JSON.stringify(LIST));
    if (key === "partnerSuggestions") return { suggestions: JSON.parse(JSON.stringify(SUGGESTIONS)) };
    return null;
  },
  putSnap_: async () => {},
  gasProxy_: async () => ({ status: "success", role: "none", access: "none" }),
  sheetsEdgeOff_: () => true,
  handleActionInner_: async (a) => {
    innerCalls.push(a);
    if (a === "partnerListAdmin") return JSON.parse(JSON.stringify(ADMIN));
    if (a === "partnerListSuggestions") {
      return { status: "success", suggestions: JSON.parse(JSON.stringify(SUGGESTIONS)), newCount: SUGGESTIONS.length };
    }
    if (a === "partnerGetMe" || a === "partnerListMyOrders" || a === "partnerCalcPrice") {
      return { status: "success", action: a, allowed: true, orders: [{ id: "o1" }], totalByn: 3 };
    }
    return { status: "success", action: a, inner: true };
  }
};
vm.createContext(sb);
vm.runInContext(
  [
    workerSrc.slice(a0, a1),
    extractFn_(workerSrc, "authApplyEnvConfig_"),
    "var _authEnforceFlag = true;",
    extractFn_(workerSrc, "partnerNeedsVerifiedAuth_"),
    extractFn_(workerSrc, "partnerIsAdminWrite_"),
    extractFn_(workerSrc, "partnerAdminWriteOk_"),
    extractFn_(workerSrc, "handleAction_"),
    extractFn_(workerSrc, "partnerAdminRoleNorm_"),
    extractFn_(workerSrc, "partnerAdminRowOpen_"),
    extractFn_(workerSrc, "partnerAdminRowMatch_"),
    extractFn_(workerSrc, "partnerAdminIdsFromRows_"),
    extractFn_(workerSrc, "partnerAdminReadScope_"),
    extractFn_(workerSrc, "partnerAdminScopePayload_"),
    extractFn_(workerSrc, "partnerSuggestNewCount_"),
    extractFn_(workerSrc, "partnerListSuggestionsWorker_"),
    "this.__t = { handleAction_, authInvalidateRole_, partnerListSuggestionsWorker_, partnerAdminScopePayload_ };"
  ].join("\n"),
  sb
);

const T = sb.__t;
const ENV = { DB: {}, TELEGRAM_BOT_TOKEN: BOT_TOKEN, OWNER_TELEGRAM_IDS: OWNER_ALL, PARTNER_OWNER_TIDS: HELPER, PARTNER_OWNER_USERNAMES: "one_more_person_228" };

function idsOf(list, key) {
  return (list || []).map((row) => String(row && row[key] || "")).filter(Boolean);
}

function leaked(res) {
  return JSON.stringify(res || {});
}

test("a stranger with a valid signature does not get the directory", async () => {
  T.authInvalidateRole_();
  const before = innerCalls.length;
  const r = await T.handleAction_("partnerListAdmin", { initData: initFor(STRANGER, "Чужой"), telegramId: OWNER_ALL }, ENV);
  assert.equal(r.status, "error");
  assert.equal(r.message, "forbidden");
  assert.equal(r.action, "partnerListAdmin");
  assert.equal(r.points, undefined);
  assert.equal(r.access, undefined);
  assert.equal(innerCalls.length, before);
  assert.equal(leaked(r).includes("693478633"), false);
  assert.equal(leaked(r).includes("Точка Б"), false);
});

test("a courier without the partners tab does not get the directory", async () => {
  T.authInvalidateRole_();
  const r = await T.handleAction_("partnerListAdmin", { initData: initFor(COURIER, "Курьер") }, ENV);
  assert.equal(r.message, "forbidden");
  assert.equal(r.access, undefined);
});

test("a regular partner is denied admin reads but keeps their own cabinet", async () => {
  T.authInvalidateRole_();
  const before = innerCalls.length;
  const admin = await T.handleAction_(
    "partnerListAdmin",
    { initData: initFor(PARTNER, "Партнёр", "regular_partner"), telegramId: OWNER_ALL },
    ENV
  );
  assert.equal(admin.message, "forbidden");
  assert.equal(admin.points, undefined);
  assert.equal(leaked(admin).includes("secret-phone"), false);
  assert.equal(leaked(admin).includes("Точка А"), false);
  assert.equal(innerCalls.length, before);

  const suggestions = await T.handleAction_(
    "partnerListSuggestions",
    { initData: initFor(PARTNER, "Партнёр", "regular_partner") },
    ENV
  );
  assert.equal(suggestions.message, "forbidden");
  assert.equal(suggestions.suggestions, undefined);
  assert.equal(leaked(suggestions).includes("secret-phone"), false);

  const me = await T.handleAction_("partnerGetMe", { initData: initFor(PARTNER, "Партнёр", "regular_partner") }, ENV);
  assert.equal(me.status, "success");
  assert.equal(me.action, "partnerGetMe");
  const orders = await T.handleAction_("partnerListMyOrders", { initData: initFor(PARTNER, "Партнёр", "regular_partner") }, ENV);
  assert.equal(orders.status, "success");
  assert.equal(orders.action, "partnerListMyOrders");
  const price = await T.handleAction_("partnerCalcPrice", { basket: "[]" }, ENV);
  assert.equal(price.status, "success");
  assert.equal(price.action, "partnerCalcPrice");
});

test("an owner sees only their points and the people on those points", async () => {
  T.authInvalidateRole_();
  const r = await T.handleAction_("partnerListAdmin", { initData: initFor(SHOP_OWNER, "Хозяин", "shop_owner") }, ENV);
  assert.equal(r.status, "success");
  assert.deepEqual(idsOf(r.points, "id"), ["pt_a"]);
  assert.deepEqual(idsOf(r.networks, "id"), ["net_a"]);
  assert.deepEqual(idsOf(r.access, "telegramId").sort(), ["111", "222", "777"]);
  assert.equal(leaked(r).includes("693478633"), false);
  assert.equal(leaked(r).includes("Точка Б"), false);
  assert.equal(leaked(r).includes("arseniyhotko"), false);
  assert.equal(r.notifyCandidates, undefined);
  assert.equal(r.notifyRecipients, undefined);

  const suggestions = await T.handleAction_(
    "partnerListSuggestions",
    { initData: initFor(SHOP_OWNER, "Хозяин", "shop_owner") },
    ENV
  );
  assert.equal(suggestions.status, "success");
  assert.deepEqual(idsOf(suggestions.suggestions, "id"), ["s1"]);
  assert.equal(leaked(suggestions).includes("secret-phone"), false);
});

test("a Boinya owner who is not owner-all also sees only their points", async () => {
  T.authInvalidateRole_();
  const r = await T.handleAction_("partnerListAdmin", { initData: initFor(BOINYA_OWNER, "Второй", "second_owner") }, ENV);
  assert.equal(r.status, "success");
  assert.deepEqual(idsOf(r.points, "id"), ["pt_a"]);
  assert.equal(leaked(r).includes("693478633"), false);
  assert.equal(leaked(r).includes("arseniyhotko"), false);
  const enriched = T.partnerAdminScopePayload_(
    "partnerListAdmin",
    {
      status: "success",
      points: [{ id: "pt_a", networkId: "net_a", name: "Точка А" }, { id: "pt_b", networkId: "net_b", name: "Точка Б" }],
      networks: [{ id: "net_a", name: "Сеть А" }, { id: "net_b", name: "Сеть Б" }],
      access: [{ telegramId: "693478633", pointIds: ["pt_b"], name: "Обычный партнёр" }],
      notifyRecipients: [{ telegramId: "650923866", name: "Арсений" }],
      notifyRecipientsLegacy: [{ telegramId: "650923866", name: "Арсений" }]
    },
    ["pt_a"]
  );
  assert.equal(enriched.notifyRecipients, undefined);
  assert.equal(enriched.notifyRecipientsLegacy, undefined);
  assert.equal(enriched.access.length, 0);
});

test("owner all sees every point and the access list", async () => {
  T.authInvalidateRole_();
  for (const id of [OWNER_ALL, HELPER]) {
    const r = await T.handleAction_("partnerListAdmin", { initData: initFor(id, "Owner") }, ENV);
    assert.equal(r.status, "success", id);
    assert.deepEqual(idsOf(r.points, "id"), ["pt_a", "pt_b"], id);
    assert.equal(idsOf(r.access, "telegramId").includes(PARTNER), true, id);
    assert.equal(leaked(r).includes("Точка Б"), true, id);
  }
});

test("Boinya staff with the partners tab see the whole directory", async () => {
  T.authInvalidateRole_();
  for (const id of [MANAGER, ROLE_ALL]) {
    const r = await T.handleAction_("partnerListAdmin", { initData: initFor(id, "Staff") }, ENV);
    assert.equal(r.status, "success", id);
    assert.deepEqual(idsOf(r.points, "id"), ["pt_a", "pt_b"], id);
    assert.equal(idsOf(r.access, "telegramId").includes(PARTNER), true, id);
  }
});

test("varka ignores a forbidden directory and does not treat it as a screen error", async () => {
  const html = fs.readFileSync(path.join(root, "varka/app.html"), "utf8");
  const fn = extractFn_(html, "checkIsBoynaOwner_");
  const calls = [];
  let applied = false;
  const box = {
    apiGet_: async (p) => {
      calls.push(p.action);
      if (p.action === "partnerListAdmin") return { status: "error", message: "forbidden" };
      return { status: "success", role: "partner", access: "active" };
    },
    isCanonOwnerUser_: () => false,
    isBoynaOwnerRole_: () => false,
    applyRemoteConfig_: () => {
      applied = true;
    },
    cachedBoynaOwner_: () => false
  };
  vm.createContext(box);
  vm.runInContext(fn + "\nthis.__check = checkIsBoynaOwner_;", box);
  const denied = await box.__check({ telegramId: "693478633", name: "Партнёр" });
  assert.equal(denied && denied.ok, false);
  assert.equal(applied, false);
  assert.deepEqual(calls, ["partnerListAdmin", "getMyAccess"]);

  box.apiGet_ = async (p) => {
    if (p.action === "partnerListAdmin") return { status: "success", points: [{ id: "pt_a" }] };
    return { status: "success", role: "owner" };
  };
  box.isCanonOwnerUser_ = () => true;
  const allowed = await box.__check({ telegramId: "650923866", name: "Арсений" });
  assert.equal(allowed.ok, true);
  assert.equal(applied, true);
});

test("suggestion list in the worker uses the same scope", async () => {
  T.authInvalidateRole_();
  await T.handleAction_("ping", {}, ENV);
  const partner = await T.partnerListSuggestionsWorker_(
    { telegramId: PARTNER, username: "regular_partner", _authVerified: "1" },
    ENV,
    {}
  );
  assert.equal(partner.message, "forbidden");
  assert.equal(leaked(partner).includes("secret-phone"), false);

  const owner = await T.partnerListSuggestionsWorker_(
    { telegramId: SHOP_OWNER, username: "shop_owner", _authVerified: "1" },
    ENV,
    {}
  );
  assert.equal(owner.status, "success");
  assert.deepEqual(idsOf(owner.suggestions, "id"), ["s1"]);
  assert.equal(leaked(owner).includes("secret-phone"), false);

  const all = await T.partnerListSuggestionsWorker_(
    { telegramId: OWNER_ALL, _authVerified: "1" },
    ENV,
    {}
  );
  assert.equal(all.status, "success");
  assert.deepEqual(idsOf(all.suggestions, "id"), ["s1", "s2"]);
});
