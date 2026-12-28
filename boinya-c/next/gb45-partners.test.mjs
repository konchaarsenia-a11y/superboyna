/**
 * GB-45: Партнёры Бойни — права, pointIds, сеть, заказ (deliverDateIso-only),
 * orders materialize, AFK revoked, _authVerified grant, без хардкодов.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const partners = require("./partners-logic.js");
const partnersUi = fs.readFileSync(path.join(here, "partners.js"), "utf8");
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

test("GB-45 п.2: canManagePartners false до загрузки / без partner", () => {
  assert.match(partnersUi, /GB-45 п\.2/);
  assert.match(partnersUi, /if \(!access\) return false/);
  assert.match(partnersUi, /if \(r === "partner" \|\| r === "staff"\) return false/);
  assert.match(partnersUi, /var manage = canManagePartners\(\); \/\/ GB-45 п\.2/);
});

test("GB-45 п.3: mergePointIds_ сохраняет остальные точки хозяина", () => {
  assert.match(partnersUi, /function mergePointIds_/);
  assert.match(partnersUi, /mergePointIds_\(prevOwn && prevOwn\.pointIds, pointId\)/);
  const ownSave = partnersUi.slice(
    partnersUi.indexOf("mergePointIds_(prevOwn"),
    partnersUi.indexOf("mergePointIds_(prevOwn") + 200
  );
  assert.match(ownSave, /role:\s*"partner"/);
});

test("GB-45 п.4: смена сети не переименовывает чужую", () => {
  assert.match(partnersUi, /GB-45 п\.4/);
  assert.match(partnersUi, /networkId === origNet/);
  assert.match(partnersUi, /function syncCardNetName_/);
  assert.match(partnersUi, /node\.id === "phCardNet"/);
});

test("GB-45 п.6/9/10/11: карточка, мёртвый UI, тосты, refreshQuiet", () => {
  assert.match(partnersUi, /все хозяева точки/);
  assert.match(partnersUi, /partnerRevokeAccess/);
  assert.match(partnersUi, /Хозяин не сохранился[\s\S]{0,80}return/);
  assert.match(partnersUi, /paidConsent: p\.paidConsent/);
  assert.doesNotMatch(partnersUi, /function paintPeople\(/);
  assert.doesNotMatch(partnersUi, /function paintNets\(/);
  assert.doesNotMatch(partnersUi, /function paintNotify\(/);
  assert.doesNotMatch(partnersUi, /function paintBp\(/);
  assert.doesNotMatch(partnersUi, /Deploy Code\.gs/);
  assert.match(partnersUi, /if \(cardId\) return/);
  assert.match(partnersUi, /keepCard: true/);
});

test("GB-45 п.7: без хардкодов face/hidden", () => {
  assert.equal(partners.partnerPointHidden_({ id: "pt_firedog_1" }), false);
  const face = partners.partnerPointFace_({ id: "pt_polotno_1", name: "ручное", address: "A1" });
  assert.equal(face.name, "ручное");
  assert.equal(face.address, "A1");
  assert.match(workerSrc, /GB-45 п\.7/);
  assert.doesNotMatch(workerSrc, /cleanName = "polotno_an"/);
  assert.doesNotMatch(workerSrc, /pt_firedog_1[\s\S]{0,40}active:\s*false/);
});

test("GB-45 п.8: partnerOrderDate_ только deliverDateIso", () => {
  const sandbox = { console, Date, Math, JSON, Object, String, Array, Number };
  vm.createContext(sandbox);
  vm.runInContext(extractFn_(workerSrc, "partnerOrderDate_"), sandbox);
  assert.equal(sandbox.partnerOrderDate_({ dateIso: "2026-11-16" }), "");
  assert.equal(sandbox.partnerOrderDate_({ deliverDateIso: "2026-12-01" }), "2026-12-01");
  assert.match(workerSrc, /GB-45 п\.8: только deliverDateIso/);
});

test("GB-45 п.8: submit/enqueue address + setSlot materialize + status sync", () => {
  assert.match(workerSrc, /locationAddress = String\(admin\.points\[p\]\.address/);
  assert.match(workerSrc, /address: locationAddress/);
  assert.match(workerSrc, /address: order\.address \|\| ""/);
  assert.match(workerSrc, /function partnerUpsertOrdersRowFromPartner_/);
  assert.match(workerSrc, /segment: "ПАРТНЁР"/);
  assert.match(workerSrc, /partnerOrderId: poId/);
  assert.match(workerSrc, /partnerUpsertOrdersRowFromPartner_\(env, updated\)/);
  assert.match(workerSrc, /partnerOrderAlreadyStored_\(env, o\)/);
  assert.match(workerSrc, /function partnerSyncOrdersRowStatus_/);
  assert.match(workerSrc, /function partnerPatchListDeferredStatus_/);
  // hot-fix #811: note без po:<id>
  const upsertFn = extractFn_(workerSrc, "partnerUpsertOrdersRowFromPartner_");
  assert.doesNotMatch(upsertFn, /noteBits\.push\(["']po:/);
  assert.doesNotMatch(upsertFn, /["']po:\s*["']\s*\+\s*poId/);
  assert.match(upsertFn, /без po:<id> в note/);
  // hot-fix #812: цена заявки в meta.orderPrice
  assert.match(upsertFn, /meta\.orderPrice = totalN/);
  assert.match(upsertFn, /hot-fix #812: цена заявки/);
  // п.5: in_transit тоже в listDeferred (внутри mutatePartnerD1_)
  const mutStart = workerSrc.indexOf("async function mutatePartnerD1_");
  const stStart = workerSrc.indexOf('if (/^partnerSetOrderStatus$/i.test(a))', mutStart);
  const stChunk = workerSrc.slice(stStart, stStart + 2500);
  assert.match(stChunk, /partnerPatchListDeferredStatus_/);
  assert.match(stChunk, /in_transit тоже синхронно/);
});

test("GB-45 / Партнёрка-2 п.2: listAdmin сохраняет revoked", () => {
  const gStart = workerSrc.indexOf("function partnerGuardOrRewrite_");
  const gChunk = workerSrc.slice(gStart, gStart + 1200);
  assert.match(gChunk, /оставляем revoked для АФК/);
  assert.match(gChunk, /!partnerIsOwnerIdentity_\(row\)/);
  assert.match(partnersUi, /accessOnPointAll_/);
});

test("GB-45 / Партнёрка-2 п.3: partnerActorGrantBlock_ → _authVerified", () => {
  const fn = extractFn_(workerSrc, "partnerActorGrantBlock_");
  assert.match(fn, /_authVerified:\s*params && params\._authVerified/);
});

test("GB-45 п.16: ротация партнёрских бэкапов", () => {
  const fn = extractFn_(workerSrc, "putSnap_");
  assert.match(fn, /partnerListAdminBackup:latest|partnerOrdersBackup:latest|k \+ "Backup:latest"/);
  assert.match(fn, /GB-45 п\.16/);
});

test("GB-45 п.8 runtime: enqueue payload has address + setStatus patches deferred", async () => {
  const OWNER = "650923866";
  const PARTNER = "693478633";
  const mem = {
    partnerListAdmin: {
      status: "success",
      networks: [{ id: "net_varka", name: "Varka", active: true }],
      points: [
        {
          id: "pt_varka_repina_4",
          networkId: "net_varka",
          name: "Varka Репина 4",
          address: "Репина 4",
          active: true,
          paidConsent: "accepted"
        }
      ],
      access: [
        {
          id: "pa_p",
          telegramId: PARTNER,
          username: "regular_partner",
          role: "partner",
          status: "active",
          networkId: "net_varka",
          pointIds: ["pt_varka_repina_4"]
        }
      ],
      notifyRecipients: [{ telegramId: OWNER }]
    },
    partnerOrders: { status: "success", orders: [] },
    listDeferred: { status: "success", items: [] }
  };
  const upserted = [];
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
    _authEnforceFlag: false,
    _ownerTelegramIdsCsv: OWNER,
    PARTNER_CANON_OWNER_TIDS: [OWNER],
    PARTNER_CANON_OWNER_USERS: ["arseniyhotko"],
    getSnapRaw_: async (_e, key) => (mem[key] ? JSON.parse(JSON.stringify(mem[key])) : null),
    putSnap_: async (_e, key, payload) => {
      mem[key] = JSON.parse(JSON.stringify(payload));
    },
    stripRepairedTransfers_: (items) => items || [],
    ensurePartnerAdminSnap_: async () => mem.partnerListAdmin,
    partnerAdminSnapOk_: (admin) => !!(admin && admin.status === "success"),
    partnerQuoteTreatsByn_: async () => ({ status: "success", totalByn: 16, treatsByn: 12, deliveryByn: 4 }),
    isPartnerLiveTestUser_: () => false,
    isPartnerManualAccessUser_: () => false,
    isPartnerOwnerAllUser_: () => false,
    isPartnerArseniy_: () => false,
    partnerIsExcludedPoint_: () => false,
    partnerNormUserWorker_: (raw) => String(raw || "").replace(/^@/, "").trim().toLowerCase(),
    partnerUid_: (p) => String(p || "po") + "_gb45",
    partnerDeferredIdWorker_: () => "df_gb45_1",
    telegramSendTextWorker_: async () => ({ ok: true }),
    authOwnerIds_: () => [OWNER],
    partnerPointIsVarka_: () => true,
    partnerNormalizeConsent_: (c) => String(c || "accepted"),
    partnerEffectiveConsent_: () => "accepted",
    partnerConsentRejectForPoint_: () => null,
    partnerBasketForClients_: (b) => b || [],
    resolveDay_: async () => ({ dayName: "понедельник", onWeek: true }),
    upsertOrderRow_: async (_e, row) => {
      upserted.push(row);
    },
    invalidateDays_: async () => {},
    delSnap_: async () => {},
    patchMonthOverviewCountFromD1_: async () => {},
    partnerTreatsToPpBasket_: (b) => b || [],
    normalizeBasketAmountsD1_: (b) => b || []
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
  vm.runInContext(
    names
      .map((n) => extractConstAssign_(workerSrc, n))
      .concat([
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
        extractFn_(workerSrc, "partnerPointKey_"),
        extractFn_(workerSrc, "partnerUpsertOrdersRowFromPartner_"),
        extractFn_(workerSrc, "partnerSyncOrdersRowStatus_"),
        extractFn_(workerSrc, "partnerPatchListDeferredStatus_"),
        extractFn_(workerSrc, "partnerEnqueueDeferredD1Worker_"),
        extractFn_(workerSrc, "partnerAlertDeferredFail_"),
        extractFn_(workerSrc, "mutatePartnerD1_")
      ])
      .join("\n"),
    sandbox
  );

  const submitted = await sandbox.mutatePartnerD1_(
    "partnerSubmitOrder",
    {
      telegramId: PARTNER,
      username: "regular_partner",
      _authVerified: "1",
      locationId: "pt_varka_repina_4",
      basket: [{ id: "vr_t_heart", qty: 100 }],
      clientRequestId: "gb45_1"
    },
    { DB: true }
  );
  assert.equal(submitted.status, "success");
  assert.equal(submitted.order.address, "Репина 4");
  assert.equal(submitted.order.locationName, "Varka Репина 4");
  assert.equal(submitted.order.deliverDateIso, "");
  const def = mem.listDeferred.items[0];
  assert.equal(def.payload.address, "Репина 4");
  assert.equal(def.payload.locationName, "Varka Репина 4");
  assert.match(def.title, /Varka Репина 4/);

  const slotted = await sandbox.mutatePartnerD1_(
    "partnerSetOrderSlot",
    {
      telegramId: OWNER,
      _authVerified: "1",
      _actorRole: "owner",
      partnerOrderId: submitted.id,
      deferredId: submitted.deferredId,
      deliverDateIso: "2026-12-25",
      deliverTimeFrom: "19:00",
      deliverTimeTo: "22:00"
    },
    { DB: true }
  );
  assert.equal(slotted.status, "success");
  assert.equal(slotted.deliverDateIso, "2026-12-25");
  assert.ok(upserted.length >= 1);
  assert.equal(upserted[0].segment, "ПАРТНЁР");
  assert.equal(upserted[0].address, "Репина 4");
  assert.match(upserted[0].meta_json, /partnerOrderId/);
  // hot-fix #811: note без технической приписки po:
  assert.doesNotMatch(String(upserted[0].note || ""), /po:/);
  // hot-fix #812: totalByn заявки → meta.orderPrice в orders
  assert.equal(submitted.order.totalByn, 16);
  const slotMeta = JSON.parse(upserted[0].meta_json);
  assert.equal(slotMeta.orderPrice, 16);
  assert.equal(slotMeta.totalByn, 16);
  assert.equal(slotMeta.treatsByn, 12);
  assert.equal(slotMeta.deliveryByn, 4);
  // чтение дня/клиента: clientFromRow_ = Object.assign({}, meta, …) → orderPrice на клиенте
  assert.match(extractFn_(workerSrc, "clientFromRow_"), /Object\.assign\(\{\},\s*meta/);
  const dayClient = Object.assign({}, slotMeta, {
    name: upserted[0].client,
    segment: upserted[0].segment,
    source: upserted[0].source
  });
  assert.equal(dayClient.orderPrice, 16);
  assert.equal(dayClient.totalByn, 16);

  const transit = await sandbox.mutatePartnerD1_(
    "partnerSetOrderStatus",
    {
      telegramId: OWNER,
      _authVerified: "1",
      _actorRole: "owner",
      id: submitted.id,
      deferredId: submitted.deferredId,
      orderStatus: "in_transit"
    },
    { DB: true }
  );
  assert.equal(transit.status, "success");
  const defAfter = mem.listDeferred.items.find((it) => String(it.payload && it.payload.partnerOrderId) === submitted.id);
  assert.ok(defAfter);
  assert.equal(defAfter.payload.orderStatus, "in_transit");
});

test("hot-fix: delivered не deleted, cancelled — deleted", () => {
  const fn = extractFn_(workerSrc, "partnerSyncOrdersRowStatus_");
  assert.match(fn, /hot-fix: delivered остаётся active/);
  assert.match(fn, /if \(!cancelled\) return/);
  assert.match(fn, /st === "cancelled" \|\| st === "canceled"/);
  assert.doesNotMatch(fn, /st === "delivered"/);
});
