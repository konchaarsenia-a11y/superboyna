/**
 * partner-pii-read: персональные чтения партнёрки только с проверенной подписью Telegram.
 * initData подписывается фейковым bot token, как настоящий Mini App.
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
const now = Math.floor(Date.now() / 1000);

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

function signLoginWidget(user, token, authDate) {
  const fields = { auth_date: String(authDate), id: String(user.id) };
  if (user.first_name) fields.first_name = user.first_name;
  if (user.username) fields.username = user.username;
  const dcs = Object.keys(fields)
    .sort()
    .map((k) => k + "=" + fields[k])
    .join("\n");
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

const innerCalls = [];
const snapReads = [];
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
  PARTNER_CANON_OWNER_TIDS: [],
  PARTNER_CANON_OWNER_USERS: [],
  getSnapRaw_: async (_env, key) => {
    snapReads.push(key);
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
    extractFn_(workerSrc, "stampVarkaAdminOwner_"),
    extractFn_(workerSrc, "cutoverPartnerGetMe_"),
    extractFn_(workerSrc, "partnerAdminRoleNorm_"),
    extractFn_(workerSrc, "partnerAdminRowOpen_"),
    extractFn_(workerSrc, "partnerAdminRowMatch_"),
    extractFn_(workerSrc, "partnerAdminIdsFromRows_"),
    extractFn_(workerSrc, "partnerAdminReadScope_"),
    extractFn_(workerSrc, "partnerAdminScopePayload_"),
    "this.__t = { handleAction_, signDesktopSession_, cutoverPartnerGetMe_ };"
  ].join("\n"),
  sb
);

const T = sb.__t;
const ENV = { DB: {}, TELEGRAM_BOT_TOKEN: BOT_TOKEN, OWNER_TELEGRAM_IDS: OWNER, PARTNER_OWNER_TIDS: HELPER, PARTNER_OWNER_USERNAMES: "one_more_person_228" };
const helperInit = signInitData(
  { id: Number(HELPER), first_name: "H", username: "one_more_person_228" },
  BOT_TOKEN,
  now
);
const ownerInit = signInitData({ id: Number(OWNER), first_name: "Арсений", username: "arseniy" }, BOT_TOKEN, now);

function last() {
  return innerCalls[innerCalls.length - 1];
}

test("personal partner reads reject a bare telegramId", async () => {
  const before = innerCalls.length;
  for (const action of ["partnerGetMe", "partnerListMyOrders", "partnerListAdmin", "partnerListSuggestions"]) {
    const r = await T.handleAction_(action, { telegramId: HELPER, username: "one_more_person_228" }, ENV);
    assert.equal(r.status, "error");
    assert.equal(r.message, "auth_required");
    assert.equal(r.reason, "no_init_data");
    assert.equal(r.action, action);
  }
  assert.equal(innerCalls.length, before);
});

test("a bad initData signature does not open partnerGetMe", async () => {
  const before = innerCalls.length;
  const r = await T.handleAction_(
    "partnerGetMe",
    { initData: signInitData({ id: Number(HELPER), first_name: "H" }, "999:other", now), telegramId: HELPER },
    ENV
  );
  assert.equal(r.message, "auth_required");
  assert.equal(innerCalls.length, before);
});

test("AUTH_ENFORCE=0 still refuses an unsigned partnerGetMe", async () => {
  const before = innerCalls.length;
  const r = await T.handleAction_(
    "partnerGetMe",
    { telegramId: HELPER },
    Object.assign({}, ENV, { AUTH_ENFORCE: "0" })
  );
  assert.equal(r.message, "auth_required");
  assert.equal(innerCalls.length, before);
});

test("signed initData replaces the requested telegramId and username", async () => {
  const r = await T.handleAction_(
    "partnerGetMe",
    { initData: signInitData({ id: 5555, first_name: "S" }, BOT_TOKEN, now), telegramId: HELPER, username: "one_more_person_228" },
    ENV
  );
  assert.equal(r.inner, true);
  assert.equal(last().p.telegramId, "5555");
  assert.equal(last().p.username, "");
  assert.equal(last().p._authVerified, "1");
});

test("helper initData is the identity for admin and own orders", async () => {
  let r = await T.handleAction_("partnerListAdmin", { initData: helperInit, telegramId: "1" }, ENV);
  assert.equal(r.inner, true);
  assert.equal(last().p.telegramId, HELPER);
  assert.equal(last().p.username, "one_more_person_228");
  r = await T.handleAction_("partnerListMyOrders", { initData: helperInit, telegramId: "1" }, ENV);
  assert.equal(last().p.telegramId, HELPER);
  r = await T.handleAction_("partnerListSuggestions", { initData: ownerInit, telegramId: "1" }, ENV);
  assert.equal(last().p.telegramId, OWNER);
});

test("Boinya desktop login still opens partnerListAdmin", async () => {
  const widget = signLoginWidget({ id: Number(HELPER), first_name: "H", username: "one_more_person_228" }, BOT_TOKEN, now);
  let r = await T.handleAction_("partnerListAdmin", { tgLogin: widget, telegramId: "1" }, ENV);
  assert.equal(r.inner, true);
  assert.equal(last().p.telegramId, HELPER);
  const sess = await T.signDesktopSession_(OWNER, ENV);
  r = await T.handleAction_("partnerListAdmin", { desktopSession: sess, telegramId: HELPER }, ENV);
  assert.equal(r.inner, true);
  assert.equal(last().p.telegramId, OWNER);
});

test("partnerCalcPrice stays public and unsigned writes are rejected", async () => {
  const price = await T.handleAction_("partnerCalcPrice", { basket: "[]" }, ENV);
  assert.equal(price.inner, true);
  assert.equal(price.action, "partnerCalcPrice");
  const before = innerCalls.length;
  const save = await T.handleAction_(
    "partnerSavePoint",
    { telegramId: HELPER, username: "one_more_person_228", name: "x", networkId: "net" },
    ENV
  );
  assert.equal(save.status, "error");
  assert.equal(save.message, "auth_required");
  assert.equal(innerCalls.length, before);
  const broadcast = await T.handleAction_("partnerVarkaBroadcast", { _varkaAdminAuth: "1" }, ENV);
  assert.equal(broadcast.inner, true);
  assert.equal(last().p._authVerified, "1");
  assert.equal(last().p.telegramId, HELPER);
});

test("partnerMe cache is not read without _authVerified", async () => {
  const before = snapReads.length;
  const denied = await T.cutoverPartnerGetMe_({ telegramId: HELPER, username: "one_more_person_228" }, ENV, {});
  assert.equal(denied.message, "auth_required");
  assert.equal(denied.action, "partnerGetMe");
  assert.equal(snapReads.length, before);
  const meFn = extractFn_(workerSrc, "cutoverPartnerGetMe_");
  assert.ok(meFn.indexOf("_authVerified") >= 0);
  assert.ok(meFn.indexOf("_authVerified") < meFn.indexOf("partnerMeSnapKey_"));
});
