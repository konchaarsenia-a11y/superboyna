/**
 * partner-afk-h1 + partner-owner-auth:
 * АФК-точки неактивны; partnerSavePoint хранит afk;
 * подтверждённый владелец оформляет partnerSubmitOrder при AUTH_ENFORCE.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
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

const OWNER = "650923866";
const HELPER = "827494606";
const PARTNER = "693478633";

test("partner-owner-auth: урезанные вызовы isPartnerCanonOwner_ несут _authVerified", () => {
  assert.match(workerSrc, /partner-owner-auth/);
  assert.equal(
    /isPartnerCanonOwner_\(\{\s*username:\s*username,\s*telegramId:\s*tid\s*\}\)/.test(workerSrc),
    false
  );
  assert.equal(
    /isPartnerCanonOwner_\(\{\s*telegramId:\s*actorTid,\s*username:\s*actorUser\s*\}\)/.test(workerSrc),
    false
  );
  const writeFn = extractFn_(workerSrc, "partnerCanWriteAccess_");
  assert.match(writeFn, /_authVerified:\s*params && params\._authVerified/);
  const mutStart = workerSrc.indexOf("async function mutatePartnerD1_");
  const submitStart = workerSrc.indexOf('if (/^partnerSubmitOrder$/i.test(a))', mutStart);
  const submitChunk = workerSrc.slice(submitStart, submitStart + 9000);
  assert.match(submitChunk, /_authVerified:\s*params && params\._authVerified/);
  assert.match(submitChunk, /isPartnerCanonOwner_\(actorAuth\)/);
});

function makeHelpers_() {
  const sandbox = {
    console, Date, Math, JSON, Object, String, Array, Number,
    _authEnforceFlag: true,
    PARTNER_CANON_OWNER_TIDS: [HELPER, OWNER],
    PARTNER_CANON_OWNER_USERS: ["one_more_person_228"],
    partnerNormUserWorker_: (raw) => String(raw || "").replace(/^@/, "").trim().toLowerCase()
  };
  vm.createContext(sandbox);
  vm.runInContext(
    [
      extractFn_(workerSrc, "partnerFlagOn_"),
      extractFn_(workerSrc, "partnerFlagOff_"),
      extractFn_(workerSrc, "partnerPointIsAfk_"),
      extractFn_(workerSrc, "partnerPointInactive_"),
      extractFn_(workerSrc, "partnerInactivePointIds_"),
      extractFn_(workerSrc, "isPartnerCanonOwner_"),
      extractFn_(workerSrc, "partnerCanWriteAccess_")
    ].join("\n"),
    sandbox
  );
  return sandbox;
}

test("partner-afk-h1: afk:true считается неактивной точкой", () => {
  const h = makeHelpers_();
  assert.equal(h.partnerPointIsAfk_({ afk: true }), true);
  assert.equal(h.partnerPointInactive_({ id: "p1", active: true }), false);
  assert.equal(h.partnerPointInactive_({ id: "p1", active: false }), true);
  assert.equal(h.partnerPointInactive_({ id: "p1", active: true, afk: true }), true);
  const ids = h.partnerInactivePointIds_([
    { id: "live", active: true },
    { id: "afk", active: false, afk: true }
  ]);
  assert.equal(!!ids.live, false);
  assert.equal(!!ids.afk, true);
});

test("partner-owner-auth: isPartnerCanonOwner_ требует _authVerified при AUTH_ENFORCE", () => {
  const h = makeHelpers_();
  assert.equal(h.isPartnerCanonOwner_({ telegramId: OWNER, username: "arseniyhotko" }), false);
  assert.equal(h.isPartnerCanonOwner_({ telegramId: OWNER, username: "arseniyhotko", _authVerified: "1" }), true);
  assert.equal(h.partnerCanWriteAccess_({ telegramId: HELPER, actorUsername: "one_more_person_228" }), false);
  assert.equal(h.partnerCanWriteAccess_({
    telegramId: HELPER,
    actorUsername: "one_more_person_228",
    _authVerified: "1"
  }), true);
});

function makeOrderSandbox_(opts) {
  opts = opts || {};
  const mem = {
    partnerListAdmin: {
      status: "success",
      networks: [{ id: "net_varka", name: "Varka", active: true }],
      points: [
        { id: "pt_varka_repina_4", networkId: "net_varka", name: "Varka Репина 4", active: true, paidConsent: "accepted" },
        { id: "pt_varka_afk_1", networkId: "net_varka", name: "Varka АФК", active: false, afk: true, paidConsent: "accepted" }
      ],
      access: [
        { id: "pa_p", telegramId: PARTNER, username: "regular_partner", role: "partner", status: "active", networkId: "net_varka", pointIds: ["pt_varka_repina_4", "pt_varka_afk_1"] }
      ]
    },
    partnerOrders: { status: "success", orders: [] },
    listDeferred: { status: "success", items: [] }
  };
  const sandbox = {
    console, Date, Math, JSON, Object, String, Array, Number,
    mem,
    _authEnforceFlag: true,
    _ownerTelegramIdsCsv: OWNER,
    PARTNER_CANON_OWNER_TIDS: [HELPER, OWNER],
    PARTNER_CANON_OWNER_USERS: ["one_more_person_228"],
    getSnapRaw_: async (_env, key) => (mem[key] ? JSON.parse(JSON.stringify(mem[key])) : null),
    putSnap_: async (_env, key, payload) => { mem[key] = JSON.parse(JSON.stringify(payload)); },
    stripRepairedTransfers_: (items) => items || [],
    ensurePartnerAdminSnap_: async () => mem.partnerListAdmin,
    partnerAdminSnapOk_: (admin) => !!(admin && admin.status === "success" && Array.isArray(admin.networks) && Array.isArray(admin.points)),
    partnerQuoteTreatsByn_: async () => ({ status: "success", totalByn: 16, treatsByn: 12, deliveryByn: 4 }),
    isPartnerLiveTestUser_: () => false,
    isPartnerManualAccessUser_: () => false,
    isPartnerOwnerAllUser_: () => false,
    isPartnerArseniy_: () => false,
    partnerIsExcludedPoint_: () => false,
    partnerNormUserWorker_: (raw) => String(raw || "").replace(/^@/, "").trim().toLowerCase(),
    partnerUid_: (p) => String(p || "po") + "_test",
    partnerDeferredIdWorker_: () => "df_test_1",
    telegramSendTextWorker_: async () => ({ ok: true }),
    authOwnerIds_: () => [OWNER],
    partnerPointIsVarka_: (p) => !!(p && (p.networkId === "net_varka" || String(p.id || "").indexOf("pt_varka_") === 0)),
    partnerNormalizeConsent_: (c) => {
      const s = String(c || "").trim().toLowerCase();
      return s === "accepted" || s === "declined" || s === "pending" ? s : "";
    },
    partnerEffectiveConsent_: (p) => String((p && p.paidConsent) || "accepted"),
    partnerConsentRejectForPoint_: () => null
  };
  vm.createContext(sandbox);
  const names = [
    "PARTNER_TREAT_PP_MAP_",
    "PARTNER_BASKET_MAX_LINES_",
    "PARTNER_TREAT_STEP_G_",
    "PARTNER_TREAT_MAX_G_",
    "PARTNER_TREAT_TOTAL_MAX_G_",
    "PARTNER_BOINYA_GRAM_STEP_",
    "PARTNER_COUPON_MAX_",
    "PARTNER_ORDER_DEDUP_MS_",
    "PARTNER_VARKA_MIN_TREAT_GRAMS",
    "PARTNER_LIVE_TEST_ENABLED",
    "PARTNER_MANUAL_ACCESS_POINTS",
    "PARTNER_LIVE_TEST_QUEUE"
  ];
  vm.runInContext(
    names.map((n) => extractConstAssign_(workerSrc, n)).concat([
      extractFn_(workerSrc, "partnerFlagOn_"),
      extractFn_(workerSrc, "partnerFlagOff_"),
      extractFn_(workerSrc, "partnerPointIsAfk_"),
      extractFn_(workerSrc, "partnerPointInactive_"),
      extractFn_(workerSrc, "partnerInactivePointIds_"),
      extractFn_(workerSrc, "isPartnerCanonOwner_"),
      extractFn_(workerSrc, "partnerCanWriteAccess_"),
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
      extractFn_(workerSrc, "partnerEnqueueDeferredD1Worker_"),
      extractFn_(workerSrc, "partnerAlertDeferredFail_"),
      extractFn_(workerSrc, "mutatePartnerD1_")
    ]).join("\n"),
    sandbox
  );
  return { sandbox, mem };
}

test("partner-owner-auth: подтверждённый владелец оформляет partnerSubmitOrder при AUTH_ENFORCE", async () => {
  const { sandbox } = makeOrderSandbox_();
  const denied = await sandbox.mutatePartnerD1_("partnerSubmitOrder", {
    telegramId: OWNER,
    username: "arseniyhotko",
    locationId: "pt_varka_repina_4",
    basket: [{ id: "vr_t_heart", qty: 100 }]
  }, { DB: true });
  assert.equal(denied.status, "error");
  assert.equal(denied.message, "forbidden_point_or_owner_gas");

  const ok = await sandbox.mutatePartnerD1_("partnerSubmitOrder", {
    telegramId: OWNER,
    username: "arseniyhotko",
    _authVerified: "1",
    locationId: "pt_varka_repina_4",
    basket: [{ id: "vr_t_heart", qty: 100 }],
    clientRequestId: "owner_ok"
  }, { DB: true });
  assert.equal(ok.status, "success");
  assert.equal(ok.order.locationId, "pt_varka_repina_4");
});

test("partner-afk-h1: заказ на АФК-точку отклоняется, save хранит afk", async () => {
  const { sandbox, mem } = makeOrderSandbox_();
  const blocked = await sandbox.mutatePartnerD1_("partnerSubmitOrder", {
    telegramId: PARTNER,
    username: "regular_partner",
    _authVerified: "1",
    locationId: "pt_varka_afk_1",
    basket: [{ id: "vr_t_heart", qty: 100 }]
  }, { DB: true });
  assert.equal(blocked.status, "error");
  assert.equal(blocked.message, "point_inactive");

  const saved = await sandbox.mutatePartnerD1_("partnerSavePoint", {
    telegramId: OWNER,
    actorUsername: "arseniyhotko",
    _authVerified: "1",
    _actorRole: "owner",
    id: "pt_varka_repina_4",
    name: "Varka Репина 4",
    networkId: "net_varka",
    address: "Репина 4",
    active: "no",
    afk: "yes"
  }, { DB: true });
  assert.equal(saved.status, "success");
  assert.equal(saved.afk, true);
  assert.equal(saved.active, false);
  const row = mem.partnerListAdmin.points.find((p) => p.id === "pt_varka_repina_4");
  assert.equal(row.afk, true);
  assert.equal(row.active, false);

  const kept = await sandbox.mutatePartnerD1_("partnerSavePoint", {
    telegramId: OWNER,
    _authVerified: "1",
    _actorRole: "owner",
    id: "pt_varka_repina_4",
    name: "Varka Репина 4",
    networkId: "net_varka",
    address: "Репина 4"
  }, { DB: true });
  assert.equal(kept.afk, true);
  assert.equal(kept.active, false);

  const back = await sandbox.mutatePartnerD1_("partnerSavePoint", {
    telegramId: OWNER,
    _authVerified: "1",
    _actorRole: "owner",
    id: "pt_varka_repina_4",
    name: "Varka Репина 4",
    networkId: "net_varka",
    address: "Репина 4",
    active: "yes",
    afk: "no"
  }, { DB: true });
  assert.equal(back.afk, false);
  assert.equal(back.active, true);
});
