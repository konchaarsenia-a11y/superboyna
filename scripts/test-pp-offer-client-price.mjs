#!/usr/bin/env node
/**
 * RAW26 offer: client price = calc fact, not inflated stated.
 * Рит мурр: 320г среднее → фракция 6.4; stated 195 не уходит клиенту.
 * LEGACY stated не ломаем. Крошку не трогаем.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function extractFn(src, name) {
  const start = src.indexOf("function " + name + "(");
  if (start < 0) throw new Error("missing function " + name);
  const brace = src.indexOf("{", start);
  let depth = 0;
  for (let i = brace; i < src.length; i++) {
    const ch = src[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error("unclosed function " + name);
}

function extractVarObject(src, name) {
  const start = src.indexOf("var " + name + " = {");
  const alt = start < 0 ? src.indexOf("const " + name + " = {") : start;
  const at = start >= 0 ? start : alt;
  if (at < 0) throw new Error("missing object " + name);
  const brace = src.indexOf("{", at);
  let depth = 0;
  for (let i = brace; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(at, i + 1) + ";";
    }
  }
  throw new Error("unclosed object " + name);
}

function line(name, sub, val, cat) {
  return { name: name, main: name, sub: sub, val: val, value: val, cat: cat };
}

const gsSrc = fs.readFileSync(path.join(root, "Code.gs"), "utf8");
const uiSrc = fs.readFileSync(path.join(root, "boinya-c/app.main.js"), "utf8");
const wSrc = fs.readFileSync(path.join(root, "boinya-c/proxy/worker.js"), "utf8");
const deploy = fs.readFileSync(path.join(root, "DEPLOY.md"), "utf8");

const gsCtx = vm.createContext({
  Math: Math,
  Number: Number,
  String: String,
  isFinite: isFinite,
  Object: Object,
  PP_RAW26_COEF_DEFAULT_: 2.6,
  PP_RAW26_RECOVER_100_: 3.9,
  PP_RAW26_RECOVER_PIECE_: 0.5,
  PP_RAW26_DELIVERY_PER_: 9,
  PP_RAW26_RETAIL_CAP_: 0.92,
  PP_RAW26_RETAIL_FREE_FROM_: 80,
  STATS_DELIVERY_FUEL_PER_: 4,
  PP_LEGACY_COEF_DEFAULT_: 2.3,
  PP_LEGACY_FIXED_: 11,
  PP_LEGACY_DELIVERY_PER_: 6,
  isPieceSkuName_: function () { return false; }
});
vm.runInContext(
  [
    extractVarObject(gsSrc, "DRESSURA_FRAC_RATES_DEFAULT_"),
    extractFn(gsSrc, "dressuraFractionSizeKey_"),
    extractFn(gsSrc, "dressuraFractionPickRate_"),
    extractFn(gsSrc, "dressuraFractionRates_"),
    extractFn(gsSrc, "dressuraFractionMarkupFromBasket_"),
    extractFn(gsSrc, "packagesBynFromUCounts_"),
    extractFn(gsSrc, "normalizePpScheme_"),
    extractFn(gsSrc, "isGramCrumbLineGs_"),
    extractFn(gsSrc, "recoverBynFromPpLines_"),
    extractFn(gsSrc, "ppOfferClientPrice_"),
    extractFn(gsSrc, "formatClientMessagePrice_"),
    extractFn(gsSrc, "statedTouchedFlag_"),
    extractFn(gsSrc, "ppClientDisplayPrice_"),
    extractFn(gsSrc, "applyClientPricePlaceholders_"),
    extractFn(gsSrc, "attachPpOfferClientPrice_"),
    extractFn(gsSrc, "raw26OfferCleanByn_"),
    extractFn(gsSrc, "raw26RetailCapBase_"),
    extractFn(gsSrc, "applyRaw26RetailCapAlloc_"),
    extractFn(gsSrc, "monthDeliveriesN_"),
    extractFn(gsSrc, "computePpFactFromCost_")
  ].join("\n"),
  gsCtx
);

const uiCtx = vm.createContext({
  Math: Math,
  Number: Number,
  String: String,
  isFinite: isFinite,
  Object: Object
});
vm.runInContext(
  [
    extractFn(uiSrc, "ppOfferClientPrice_"),
    extractFn(uiSrc, "statedTouchedFlag_"),
    extractFn(uiSrc, "formatClientMessagePrice_"),
    extractFn(uiSrc, "ppClientDisplayPrice_")
  ].join("\n"),
  uiCtx
);

const wCtx = vm.createContext({
  Math: Math,
  Number: Number,
  String: String,
  isFinite: isFinite,
  Object: Object
});
vm.runInContext(
  [
    extractFn(wSrc, "ppOfferClientPriceD1_"),
    extractFn(wSrc, "formatClientMessagePriceD1_"),
    extractFn(wSrc, "statedTouchedFlagD1_"),
    extractFn(wSrc, "ppClientDisplayPriceD1_"),
    extractFn(wSrc, "applyClientPricePlaceholdersD1_")
  ].join("\n"),
  wCtx
);

/* ---------- stated vs fact ---------- */
const STATED_195 = 195;
const FACT_OLD = 138.5;

function checkPicker(fn, label) {
  const raw26 = fn("RAW26", FACT_OLD, STATED_195, false);
  assert(raw26 === FACT_OLD, label + " RAW26 client = fact " + FACT_OLD + ", got " + raw26);
  const promo = fn("RAW26", FACT_OLD, 120, true);
  assert(promo === 120, label + " RAW26 touched stated 120, got " + promo);
  const legacy = fn("LEGACY", 100, STATED_195, false);
  assert(legacy === STATED_195, label + " LEGACY keeps stated 195, got " + legacy);
  const legacyEmpty = fn("LEGACY", 100, "", false);
  assert(legacyEmpty === 100, label + " LEGACY empty stated → fact, got " + legacyEmpty);
}

checkPicker(gsCtx.ppOfferClientPrice_, "Code.gs");
checkPicker(uiCtx.ppOfferClientPrice_, "app.main.js");
checkPicker(wCtx.ppOfferClientPriceD1_, "worker");

function checkDisplay(fn, label) {
  assert(fn("RAW26", 157.5, 157.5, false) === 158, label + " RAW26 display Math.round(157.50)=158, got " + fn("RAW26", 157.5, 157.5, false));
  assert(fn("RAW26", 157.5, 157.5, true) === 157.5, label + " RAW26 touched stated as entered 157.50");
  assert(fn("RAW26", 157.5, 160, true) === 160, label + " RAW26 touched stated 160");
  assert(fn("RAW26", 67.16, "", false) === 67, label + " RAW26 fact 67.16 → 67");
  assert(fn("LEGACY", 100.4, 195, false) === 195, label + " LEGACY stated as entered 195");
  assert(fn("LEGACY", 100.4, "", false) === 100, label + " LEGACY empty stated → Math.round(fact)");
}
checkDisplay(gsCtx.ppClientDisplayPrice_, "Code.gs");
checkDisplay(uiCtx.ppClientDisplayPrice_, "app.main.js");
checkDisplay(wCtx.ppClientDisplayPriceD1_, "worker");

assert(gsCtx.formatClientMessagePrice_(157.5, false) === 158, "GS format rounds");
assert(gsCtx.formatClientMessagePrice_(157.5, true) === 157.5, "GS format as-entered keeps .50");
assert(gsCtx.applyClientPricePlaceholders_("цена {price} / {цена} / %PRICE%", 157.5, false) === "цена 158 / 158 / 158",
  "GS template placeholders use integer");
assert(wCtx.applyClientPricePlaceholdersD1_("итог {price}", 157.5, true) === "итог 157.50",
  "worker template keeps manual stated");
assert(gsCtx.ppOfferClientPrice_("RAW26", 157.5, 157.5, false) === 157.5, "picker fact stays 157.50");
assert(
  /clientDisplayPrice/.test(gsSrc) && /clientDisplayPrice/.test(wSrc),
  "API attach exposes clientDisplayPrice without changing clientPrice math"
);

assert(
  /statedTouched/.test(uiSrc) && /calcFactCost/.test(uiSrc),
  "UI save sends statedTouched + calcFactCost"
);
assert(
  /function applyRaw26RetailCapAlloc_/.test(gsSrc) && /function applyRaw26RetailCapAllocD1_/.test(wSrc),
  "GS+worker allocate RAW26 cap cut (fractions first)"
);
assert(
  /function capRaw26PriceToRetail_/.test(uiSrc) &&
    /function raw26RetailCapBase_/.test(uiSrc) &&
    /function applyRaw26RetailCapAlloc_/.test(uiSrc),
  "UI has retail cap base + alloc + price helper"
);
assert(
  /crumbKindRateGs_\(it && \(it.crumbKind/.test(gsSrc) &&
    /crumbKindRateD1_\(\(it && \(it.crumbKind/.test(wSrc),
  "PP crumb retailGoods uses mixer 15/17/20 first (same as retail calcPrice)"
);
assert(
  /PP_RAW26_RETAIL_FREE_FROM_/.test(gsSrc) && /PP_RAW26_RETAIL_FREE_FROM_D1_/.test(wSrc),
  "free delivery threshold 80 switches +9×N in cap base"
);
assert(
  /cleanBeforeCap/.test(gsSrc) && /cleanAfterCap/.test(gsSrc) &&
    /cleanBeforeCap/.test(wSrc) && /cleanAfterCap/.test(uiSrc),
  "API+UI expose cleanBeforeCap / cleanAfterCap"
);
assert(
  /ppRetailCapFired_/.test(uiSrc) && /Чистыми <b>/.test(uiSrc) &&
    /function renderPpCostBreakdownHtml_/.test(uiSrc) &&
    /row\("Товар"/.test(uiSrc) && !/Товар до капа/.test(uiSrc) &&
    /Розничная цена/.test(uiSrc) && !/Розница строк/.test(uiSrc),
  "UI: Товар + Розничная цена; Чистыми pair only when cap fired"
);
assert(
  /<td>Цена<\/td>/.test(uiSrc) && /<td>Фракции<\/td>/.test(uiSrc) && /<td>Товар<\/td>/.test(uiSrc) &&
    !/<td>Пакеты<\/td>/.test(uiSrc),
  "cap mini-table is Цена/Фракции/Товар, not packages"
);

const uiEconCtx = vm.createContext({
  Math: Math,
  Number: Number,
  String: String,
  isFinite: isFinite,
  Object: Object
});
vm.runInContext(
  [
    extractFn(uiSrc, "ppEconNum_"),
    extractFn(uiSrc, "ppRetailCapFired_"),
    extractFn(uiSrc, "renderPpCostBreakdownHtml_")
  ].join("\n"),
  uiEconCtx
);
const uncappedHtml = uiEconCtx.renderPpCostBreakdownHtml_({
  rawCost: 21.54,
  recoverByn: 0,
  goodsBeforeCap: 56,
  goodsByn: 56,
  fractionMarkup: 0,
  packagesByn: 0,
  deliveryByn: 18,
  deliveriesN: 2,
  retailGoods: 55,
  factBeforeCap: 74,
  factAfterCap: 74,
  factCost: 74,
  capCutByn: 0,
  retailCapped: false
});
assert(!/pp-econ-mini/.test(uncappedHtml), "без капа нет мини-таблицы");
assert(/Товар/.test(uncappedHtml) && !/Товар до капа/.test(uncappedHtml), "без капа лейбл Товар");
assert(/Цена/.test(uncappedHtml) && /Пакеты/.test(uncappedHtml) && /Сырьё/.test(uncappedHtml), "без капа ядро экономики");
assert(/Розничная цена/.test(uncappedHtml) && !/Розница строк/.test(uncappedHtml), "без капа лейбл Розничная цена");
assert(!/до капа/.test(uncappedHtml) && !/срезал/.test(uncappedHtml), "без капа нет до/после и срезал");
const cappedHtml = uiEconCtx.renderPpCostBreakdownHtml_({
  rawCost: 21.54,
  recoverByn: 5,
  goodsBeforeCap: 61.04,
  goodsByn: 49.16,
  fractionBeforeCap: 8,
  fractionMarkup: 0,
  packagesByn: 4.2,
  packagesBeforeCap: 4.2,
  deliveryByn: 18,
  deliveriesN: 2,
  retailGoods: 55,
  retailCapBase: 73,
  retailCapAt: 67.16,
  retailFreeFrom: 80,
  factBeforeCap: 91.24,
  factAfterCap: 71.36,
  factCost: 71.36,
  capCutByn: 19.88,
  capCutFrom: "фракции, товар",
  cleanBeforeCap: 48.7,
  cleanAfterCap: 28.82,
  retailCapped: true
});
assert(/pp-econ-mini/.test(cappedHtml), "кап → мини-таблица");
assert(/<td>Цена<\/td>/.test(cappedHtml) && /<td>Фракции<\/td>/.test(cappedHtml) && /<td>Товар<\/td>/.test(cappedHtml),
  "таблица: Цена / Фракции / Товар");
assert(!/<td>Пакеты<\/td>/.test(cappedHtml) && !/<td>Сырьё<\/td>/.test(cappedHtml) && !/<td>Чистыми<\/td>/.test(cappedHtml),
  "пакеты/сырьё/чистыми не колонки капа");
assert(/Пакеты <b>4.2<\/b>/.test(cappedHtml) && /Сырьё <b>21.54<\/b>/.test(cappedHtml),
  "пакеты и сырьё — одиночные значения снаружи");
assert(/Розничная цена <b>55<\/b>/.test(cappedHtml) && !/Розница строк/.test(cappedHtml),
  "кап: Розничная цена снаружи, не колонка и не «строк»");
assert(/срезал/.test(cappedHtml) && /потолок/.test(cappedHtml), "кап → срез/потолок");
assert(
  /PP_COST_BREAKDOWN_PIN/.test(gsSrc) && /PP_COST_BREAKDOWN_PIN/.test(wSrc) && /PP_COST_BREAKDOWN_PIN/.test(deploy),
  "PIN lives in Script Property / Worker secret, documented"
);
assert(
  /pin_not_configured/.test(gsSrc) && /pin_not_configured/.test(wSrc),
  "empty PIN secret does not unlock"
);
assert(
  /хаб \*\*после merge\*\*/.test(deploy) || /хаб после merge/.test(deploy),
  "DEPLOY says hub sets PIN after merge"
);
assert(
  /unlockPpCostBreakdown/.test(gsSrc) && /unlockPpCostBreakdownD1_/.test(wSrc),
  "unlock action on GS+worker"
);
assert(
  /canSeePpCostBreakdownBtn_/.test(uiSrc) && /APP_ROLE === "owner"/.test(uiSrc),
  "breakdown button is owner/all only"
);
assert(
  !/PP_COST_BREAKDOWN_PIN["']?\s*[:=]\s*["'][^"']+["']/.test(gsSrc + wSrc + uiSrc),
  "PIN value is not hardcoded"
);
assert(
  /computePpFactFromCost_\(rawPp, baskPp, nDel, 1, packOpt, schPp, baskPp, 0\)/.test(gsSrc),
  "stats passes retail=0 so cost is not client-capped"
);
assert(
  /schClamp === "RAW26"/.test(gsSrc) && /keepRaw26StatedOnSave_/.test(gsSrc) && /calcIn/.test(gsSrc),
  "GAS saveSubscription RAW26 keeps manual stated; cap stays on calc"
);
assert(
  !/subTotal = \(isFinite\(stated\).*stated/.test(uiSrc),
  "card client message must not prefer stated blindly"
);

/* ---------- Рит мурр: 320г среднее ---------- */
const ritBasket = [line("ЛЁГКОЕ", "Среднее", 320, "dressura")];
const fracNew = gsCtx.dressuraFractionMarkupFromBasket_(ritBasket);
assert(Math.abs(fracNew - 6.4) < 0.001, "Рит мурр 320г среднее → фракция 6.4, got " + fracNew);

const crumb = gsCtx.dressuraFractionMarkupFromBasket_([
  line("КРОШКА МИКС", "Крошка", 80, "dressura")
]);
assert(crumb === 0, "крошка markup stays 0, got " + crumb);

const ritLines = [{
  name: "ЛЁГКОЕ", sub: "Среднее", val: 320, piece: false, cat: "dressura"
}];
/* old fact 138.5 with frac 9.6 → raw ≈ 37.85; new frac 6.4 → ~135.3 */
const raw = 37.85;
const emptyPacks = { u1: 0, u2: 0, u3: 0, up4: 0 };
const factNew = gsCtx.computePpFactFromCost_(
  raw, ritBasket, 2, 2.6, emptyPacks, "RAW26", ritLines, 0
);
assert(factNew.scheme === "RAW26", "scheme RAW26");
assert(factNew.fractionMarkup === 6.4, "fact fractionMarkup 6.4, got " + factNew.fractionMarkup);
assert(factNew.clientPrice === factNew.factCost, "RAW26 clientPrice synced to fact");
assert(factNew.statedSynced === false, "compute не пишет stated — это migrate/save");
assert(
  factNew.factCost >= 130 && factNew.factCost < 140,
  "Рит мурр fact after new rates in 130s, got " + factNew.factCost
);
assert(
  Math.abs(factNew.factCost - (FACT_OLD - (9.6 - 6.4))) < 0.2,
  "new fact ≈ old 138.5 − 3.2, got " + factNew.factCost
);
assert(
  gsCtx.ppOfferClientPrice_("RAW26", factNew.factCost, STATED_195, false) === factNew.factCost,
  "оффер Рит мурр: 195 stated ignored, client gets " + factNew.factCost
);

const legacyFact = gsCtx.computePpFactFromCost_(
  raw, ritBasket, 2, 2.3, emptyPacks, "LEGACY", ritLines, 0
);
assert(legacyFact.scheme === "LEGACY", "LEGACY scheme untouched");
assert(
  gsCtx.ppOfferClientPrice_("LEGACY", legacyFact.factCost, STATED_195, false) === STATED_195,
  "LEGACY client still stated 195"
);

const retailMedium = 9 + 2;
assert(retailMedium === 11, "розница среднее = база 9 + ставка 2 = 11");

/* ---------- потолок 92% на всю цену: min(товар + 9×N + F + пакеты, 0.92×показанной R) ---------- */
const ritRetail = Math.round((320 / 100) * retailMedium * 100) / 100;
assert(ritRetail === 35.2, "Рит мурр 320г × 11 = 35.20 розницы строк");
const ritN1Open = gsCtx.computePpFactFromCost_(
  raw, ritBasket, 1, 2.6, emptyPacks, "RAW26", ritLines, 0
);
assert(ritN1Open.factCost > ritRetail, "без Σрозница кап не выдумывать: " + ritN1Open.factCost + " > 35.20");
assert(ritN1Open.retailCapped === false, "retail=0 → retailCapped false");
const ritN1Cap = gsCtx.computePpFactFromCost_(
  raw, ritBasket, 1, 2.6, emptyPacks, "RAW26", ritLines, ritRetail
);
assert(ritN1Cap.retailCapBase === 44.2, "база = 35.20+9, got " + ritN1Cap.retailCapBase);
assert(ritN1Cap.retailCapIncludesDelivery === true, "розничная доставка в базе капа");
assert(ritN1Cap.retailCapAt === 40.66, "0.92×44.20 = 40.66, got " + ritN1Cap.retailCapAt);
assert(ritN1Cap.factCost === 40.66, "вся цена на потолке, got " + ritN1Cap.factCost);
assert(ritN1Cap.fractionMarkup === 6.4, "фракцию не режем, got " + ritN1Cap.fractionMarkup);
assert(ritN1Cap.deliveryByn === 9, "9×N не режем");
assert(ritN1Cap.packagesByn === 0, "пакеты не трогаем");
assert(ritN1Cap.goodsByn === ritN1Cap.goodsBeforeCap, "товар не урезаем");
assert(ritN1Cap.uncappedFloor === false, "пол больше не поднимает цену");

const baranRecover = 27.80;
const baranGrams = Math.round((baranRecover / 3.9) * 100 * 10000) / 10000;
const baranLines = [{ name: "DOC", val: baranGrams, piece: false, cat: "dressura" }];
const baranBasket = [{ name: "DOC", val: baranGrams, cat: "dressura" }];
const baranPacks = { u1: 0, u2: 0, u3: 0, up4: 1 };
const baranOpen = gsCtx.computePpFactFromCost_(
  44.18, baranBasket, 1, 2.6, baranPacks, "RAW26", baranLines, 0
);
assert(Math.abs(baranOpen.factCost - 153.07) < 0.02, "с_бараньим retail=0 → черновик 153.07, got " + baranOpen.factCost);
const baranOldInnerOnly = 122.64;
assert(baranOldInnerOnly > 122, "до фикса кап только на товар: 122.64 > розница 122");
const baranCap = gsCtx.computePpFactFromCost_(
  44.18, baranBasket, 1, 2.6, baranPacks, "RAW26", baranLines, 122
);
assert(baranCap.goodsByn === baranCap.goodsBeforeCap, "с_бараньим товар не урезан, got " + baranCap.goodsByn);
assert(baranCap.factCost === 112.24, "с_бараньим N=1 потолок 0.92×122, got " + baranCap.factCost);
assert(baranCap.retailCapBase === 122, "с_бараньим R≥80 база = R, got " + baranCap.retailCapBase);
assert(baranCap.retailCapIncludesDelivery === true, "флаг: база умеет розничную доставку");
assert(baranCap.packagesByn === 1.4, "пакет в компоненте цел");
assert(baranCap.deliveryByn === 9, "9×N в компоненте цел");
const baranN2 = gsCtx.computePpFactFromCost_(
  44.18, baranBasket, 2, 2.6, baranPacks, "RAW26", baranLines, 122
);
const baranN4 = gsCtx.computePpFactFromCost_(
  44.18, baranBasket, 4, 2.6, baranPacks, "RAW26", baranLines, 122
);
assert(baranN2.deliveryByn === 18 && baranN2.factCost <= baranN2.retailCapAt + 0.001, "с_бараньим N=2 на потолке, got " + baranN2.factCost);
assert(baranN4.deliveryByn === 36 && baranN4.factCost <= baranN4.retailCapAt + 0.001, "с_бараньим N=4 на потолке, got " + baranN4.factCost);
assert(baranCap.factCost !== 120.52, "#335 ошибочно клал +9 в базу капа → 120.52");

/* dasha_2135: R=55, потолок на всю цену, 9×N остаётся в deliveryByn */
const dashaRaw = 21.53846154;
const dashaOpen = gsCtx.computePpFactFromCost_(
  dashaRaw, [], 2, 2.6, emptyPacks, "RAW26", [], 0
);
assert(Math.abs(dashaOpen.factCost - 74) < 0.02, "dasha без фракций черновик ~74, got " + dashaOpen.factCost);
const dashaCap = gsCtx.computePpFactFromCost_(
  dashaRaw, [], 2, 2.6, emptyPacks, "RAW26", [], 55
);
const dashaN1 = gsCtx.computePpFactFromCost_(
  dashaRaw, [], 1, 2.6, emptyPacks, "RAW26", [], 55
);
const dashaN4 = gsCtx.computePpFactFromCost_(
  dashaRaw, [], 4, 2.6, emptyPacks, "RAW26", [], 55
);
assert(dashaCap.goodsByn === dashaCap.goodsBeforeCap, "dasha товар не урезан");
assert(dashaN1.factCost === 58.88, "dasha N=1: 0.92×(55+9), got " + dashaN1.factCost);
assert(dashaCap.factCost === 67.16, "dasha N=2: 0.92×(55+18), got " + dashaCap.factCost);
assert(dashaN4.factCost === 83.72, "dasha N=4: 0.92×(55+36), got " + dashaN4.factCost);
assert(dashaCap.deliveryByn === 18, "кап не режет 9×N, got " + dashaCap.deliveryByn);
assert(dashaN1.deliveryByn === 9 && dashaN4.deliveryByn === 36, "deliveryByn = 9×N");
assert(dashaCap.retailCapBase === 73, "база = 55+18, got " + dashaCap.retailCapBase);
assert(dashaCap.retailCapIncludesDelivery === true, "розничная доставка в базе");
assert(dashaCap.capCutByn > 0, "capCutByn > 0");
assert(Math.abs(dashaOpen.factCost - dashaCap.factBeforeCap) < 0.02, "factBeforeCap = черновик");
assert(dashaCap.factAfterCap === 67.16, "factAfterCap = потолок");
assert(
  Math.abs(dashaCap.cleanBeforeCap - dashaCap.cleanAfterCap - (dashaCap.factBeforeCap - dashaCap.factAfterCap)) < 0.02,
  "кап режет чистые на ту же величину, что и цену"
);
assert(
  Math.abs(dashaCap.cleanAfterCap - (dashaCap.factCost - dashaRaw - 0 - 0 - 8)) < 0.05,
  "чистые после = цена − сырьё − recover − пакеты − 4×N, got " + dashaCap.cleanAfterCap
);
const dashaPackCap = gsCtx.computePpFactFromCost_(
  dashaRaw, [], 2, 2.6, { u1: 0, u2: 0, u3: 0, up4: 1 }, "RAW26", [], 55
);
assert(dashaPackCap.factCost === 67.16, "пакет внутри потолка, got " + dashaPackCap.factCost);
assert(dashaPackCap.packagesByn === 1.4, "пакеты в компоненте целы, got " + dashaPackCap.packagesByn);
assert(dashaPackCap.goodsByn >= Math.round((dashaRaw + 0) * 100) / 100 - 0.01, "товар не ниже raw+recover");
const dashaMissing = gsCtx.computePpFactFromCost_(
  dashaRaw, [], 2, 2.6, emptyPacks, "RAW26", [], 0
);
assert(dashaMissing.retailCapped === false && Math.abs(dashaMissing.factCost - 74) < 0.02, "Σрозница 0 → без капа");

const dashaAlloc = gsCtx.applyRaw26RetailCapAlloc_(56, 18, 0, 11, 50.6, 21.54);
assert(dashaAlloc.goods === 56, "товар не урезан, got " + dashaAlloc.goods);
assert(dashaAlloc.fractionMarkup === 11, "фракцию не режем, got " + dashaAlloc.fractionMarkup);
assert(dashaAlloc.delivery === 18, "доставку не трогаем");
assert(dashaAlloc.factCost === 50.6, "вся сумма на потолке, got " + dashaAlloc.factCost);
const goodsCut = gsCtx.applyRaw26RetailCapAlloc_(56, 18, 0, 0, 50.6, 21.54);
assert(goodsCut.factCost === 50.6, "без фракций тоже потолок");
assert(goodsCut.delivery === 18, "доставку не режем");
assert(goodsCut.goods === 56, "товар остаётся 56, got " + goodsCut.goods);
const floorThenPack = gsCtx.applyRaw26RetailCapAlloc_(22, 18, 5, 0, 50.6, 22);
assert(floorThenPack.goods === 22, "сумма ниже потолка: товар цел");
assert(floorThenPack.delivery === 18, "доставку не режем");
assert(floorThenPack.packagesByn === 5, "пакеты не режем");
assert(floorThenPack.factCost === 45, "22+18+5");
assert(floorThenPack.retailCapped === false, "45 < 50.60");
const packAfterFloor = gsCtx.applyRaw26RetailCapAlloc_(80, 18, 40, 0, 50.6, 22);
assert(packAfterFloor.goods === 80 && packAfterFloor.delivery === 18, "компоненты целы");
assert(packAfterFloor.packagesByn === 40, "пакеты не сжимаем, got " + packAfterFloor.packagesByn);
assert(packAfterFloor.factCost === 50.6, "итог на потолке");
assert(packAfterFloor.uncappedFloor === false, "пол не поднимает цену");

const onlyFracGoods = gsCtx.applyRaw26RetailCapAlloc_(80, 9, 5, 10, 50, 60);
assert(onlyFracGoods.fractionMarkup === 10, "фракцию не режем");
assert(onlyFracGoods.goods === 80, "товар не сажаем на пол");
assert(onlyFracGoods.packagesByn === 5, "пакеты не трогаем");
assert(onlyFracGoods.delivery === 9, "9×N не трогаем");
assert(onlyFracGoods.factCost === 50, "итог = потолок");
assert(onlyFracGoods.uncappedFloor === false, "пол больше не выше капа");

const wFactCtx = vm.createContext({
  Math: Math,
  Number: Number,
  String: String,
  isFinite: isFinite,
  Object: Object,
  PP_RAW26_COEF_DEFAULT_D1_: 2.6,
  PP_RAW26_RECOVER_100_D1_: 3.9,
  PP_RAW26_RECOVER_PIECE_D1_: 0.5,
  PP_RAW26_DELIVERY_PER_D1_: 9,
  PP_RAW26_RETAIL_DELIVERY_PER_D1_: 9,
  PP_RAW26_RETAIL_CAP_D1_: 0.92,
  PP_RAW26_RETAIL_FREE_FROM_D1_: 80,
  STATS_DELIVERY_FUEL_PER_D1_: 4,
  PP_LEGACY_COEF_DEFAULT_D1_: 2.3,
  PP_LEGACY_FIXED_D1_: 11,
  PP_LEGACY_DELIVERY_PER_D1_: 6,
  isPieceSkuNameD1_: function () { return false; }
});
vm.runInContext(
  [
    extractVarObject(wSrc, "DRESSURA_FRAC_RATES_DEFAULT_D1_").replace(/^const /, "var "),
    extractFn(wSrc, "dressuraFractionSizeKeyD1_"),
    extractFn(wSrc, "dressuraFractionPickRateD1_"),
    extractFn(wSrc, "dressuraFractionRatesD1_"),
    extractFn(wSrc, "dressuraFractionMarkupFromBasketD1_"),
    extractFn(wSrc, "packagesBynFromUCountsD1_"),
    extractFn(wSrc, "normalizePpSchemeD1_"),
    extractFn(wSrc, "isGramCrumbLineD1_"),
    extractFn(wSrc, "recoverBynFromPpLinesD1_"),
    extractFn(wSrc, "ppOfferClientPriceD1_"),
    extractFn(wSrc, "formatClientMessagePriceD1_"),
    extractFn(wSrc, "statedTouchedFlagD1_"),
    extractFn(wSrc, "ppClientDisplayPriceD1_"),
    extractFn(wSrc, "attachPpOfferClientPriceD1_"),
    extractFn(wSrc, "raw26OfferCleanBynD1_"),
    extractFn(wSrc, "raw26RetailCapBaseD1_"),
    extractFn(wSrc, "applyRaw26RetailCapAllocD1_"),
    extractFn(wSrc, "monthDeliveriesN_"),
    extractFn(wSrc, "computePpFactFromCostD1_")
  ].join("\n"),
  wFactCtx
);
const wRit = wFactCtx.computePpFactFromCostD1_(
  raw, ritBasket, 1, 2.6, emptyPacks, "RAW26", ritLines, ritRetail
);
assert(wRit.factCost === 40.66, "worker Рит N=1 потолок 40.66, got " + wRit.factCost);
assert(wRit.uncappedFloor === false && wRit.fractionMarkup === 6.4, "worker Рит: фракция цела");
assert(wRit.packagesByn === 0 && wRit.deliveryByn === 9 && wRit.goodsByn === wRit.goodsBeforeCap, "worker не режет пакеты/доставку/товар");
const wBaran = wFactCtx.computePpFactFromCostD1_(
  44.18, baranBasket, 1, 2.6, baranPacks, "RAW26", baranLines, 122
);
assert(wBaran.factCost === 112.24, "worker с_бараньим потолок 0.92×122, got " + wBaran.factCost);
assert(wBaran.retailCapBase === 122 && wBaran.deliveryByn === 9, "worker база R≥80, доставка 9");
const wOpen = wFactCtx.computePpFactFromCostD1_(
  44.18, baranBasket, 1, 2.6, baranPacks, "RAW26", baranLines, 0
);
assert(Math.abs(wOpen.factCost - 153.07) < 0.02, "worker retail=0 не капает, got " + wOpen.factCost);
const wDasha = wFactCtx.computePpFactFromCostD1_(
  dashaRaw, [], 2, 2.6, emptyPacks, "RAW26", [], 55
);
assert(wDasha.factCost === 67.16, "worker dasha N=2 потолок, got " + wDasha.factCost);
assert(wDasha.deliveryByn === 18, "worker не режет доставку");
const wAlloc = wFactCtx.applyRaw26RetailCapAllocD1_(56, 18, 0, 11, 50.6, 21.54);
assert(wAlloc.fractionMarkup === 11, "worker фракцию не режет, got " + wAlloc.fractionMarkup);
assert(wAlloc.goods === 56 && wAlloc.delivery === 18 && wAlloc.factCost === 50.6, "worker потолок на сумме");

const uiCapCtx = vm.createContext({
  Math: Math,
  Number: Number,
  String: String,
  isFinite: isFinite,
  PP_RAW26_RETAIL_CAP: 0.92,
  PP_RAW26_DELIVERY_PER: 9,
  PP_RAW26_RETAIL_FREE_FROM: 80,
  STATS_DELIVERY_FUEL_PER: 4
});
vm.runInContext(
  [
    extractFn(uiSrc, "raw26OfferCleanByn_"),
    extractFn(uiSrc, "raw26RetailCapBase_"),
    extractFn(uiSrc, "applyRaw26RetailCapAlloc_"),
    extractFn(uiSrc, "capRaw26PriceToRetail_")
  ].join("\n"),
  uiCapCtx
);
assert(uiCapCtx.capRaw26PriceToRetail_(126.29, 0, 1) === 126.29, "UI: розница 0 → не капать");
assert(uiCapCtx.raw26RetailCapBase_(55, 2) === 73, "UI: база 55+18");
assert(uiCapCtx.capRaw26PriceToRetail_(74, 55, 2) === 67.16, "UI: 0.92×73");
assert(uiCapCtx.capRaw26PriceToRetail_(126.29, 35.2, 1) === 40.66, "UI: 0.92×44.20");
assert(uiCapCtx.raw26RetailCapBase_(171.2, 1) === 171.2, "UI: R>=80 база = R");
assert(uiCapCtx.raw26RetailCapBase_(80, 2) === 98, "UI: R=80 N=2 база = 80+18");
assert(uiCapCtx.raw26RetailCapBase_(79.99, 1) === 88.99, "UI: R<80 база с +9");
assert(uiCapCtx.capRaw26PriceToRetail_(153.07, 122, 1) === 112.24, "UI: 0.92×122");
const uiAlloc = uiCapCtx.applyRaw26RetailCapAlloc_(100, 18, 1.4, 8, 92, 40);
assert(uiAlloc.goods === 100 && uiAlloc.fractionMarkup === 8, "UI: F и товар не режем");
assert(uiAlloc.factCost === 92 && uiAlloc.delivery === 18, "UI: итог на потолке, доставка цела");
const uiN1 = uiCapCtx.applyRaw26RetailCapAlloc_(100, 9, 1.4, 8, 92, 40);
const uiN4 = uiCapCtx.applyRaw26RetailCapAlloc_(100, 36, 1.4, 8, 92, 40);
assert(uiN1.delivery === 9 && uiN4.delivery === 36 && uiN1.factCost === 92 && uiN4.factCost === 92, "UI: 9×N в компоненте");
assert(uiCapCtx.raw26OfferCleanByn_(75, 20, 5, 0, 2) === 42, "UI чистые: 75-20-5-0-8=42");
assert(uiCapCtx.raw26OfferCleanByn_(67.16, 21.54, 0, 0, 2) === 37.62, "UI чистые dasha 67.16-21.54-8");

/* ---------- convert-to-RAW26: потолок 0.92×показанной R на всю цену ---------- */
function convertToRaw26Like_(fn, rawCost, basket, n, packs, lines, retailGoods, baseFn) {
  const fact = fn(rawCost, basket, n, 2.6, packs, "RAW26", lines, retailGoods);
  const stated = fact.factCost;
  const base = baseFn(retailGoods, n);
  const capAt = base > 0 ? Math.round(base * 0.92 * 100) / 100 : 0;
  const packWant = packs
    ? Math.round(((packs.u1 || 0) * 0.34 + (packs.u2 || 0) * 0.56 + (packs.u3 || 0) * 0.80 + (packs.up4 || 0) * 1.4) * 100) / 100
    : 0;
  assert(Math.abs((Number(fact.packagesByn) || 0) - packWant) < 0.001, "convert не режет пакеты");
  assert(fact.deliveryByn === 9 * n, "convert не режет 9×N");
  assert(fact.fractionMarkup === fact.fractionBeforeCap, "convert не режет фракцию");
  assert(Math.abs(fact.goodsByn - fact.goodsBeforeCap) < 0.02, "товар = Товар_raw, без отдельного капа");
  const sum = Math.round((fact.goodsByn + fact.deliveryByn + fact.packagesByn + fact.fractionMarkup) * 100) / 100;
  const expectFact = capAt > 0 && sum > capAt + 0.001 ? capAt : sum;
  assert(Math.abs(stated - expectFact) < 0.02, "цена = min(товар+9×N+F+пакеты, 0.92×R), got " + stated + " vs " + expectFact);
  return { stated: stated, fact: fact, capAt: capAt, base: base };
}

const ritMurrBasket = [
  line("ЛЁГКОЕ", "Среднее", 320, "dressura"),
  line("СЕРДЦЕ", "Целое", 80, "dressura"),
  line("ПОЧКИ", "Целое", 40, "dressura"),
  { name: "БЫЧИЙ КОРЕНЬ", main: "БЫЧИЙ КОРЕНЬ", sub: "СРЕД", val: 8, value: 8, cat: "chew" },
  line("ЯБЛОКИ", "", 100, "veg"),
  {
    name: "крошка", main: "крошка", sub: "РУБЕЦ Т", val: 100, value: 100, cat: "crumb",
    crumbKind: "veg",
    sources: [{ cat: "dressura", name: "РУБЕЦ Т", main: "РУБЕЦ Т", sub: "" }],
    ratio: [1]
  }
];
const ritMurrLines = ritMurrBasket.map(function (it) {
  return {
    name: it.name, sub: it.sub, val: it.val,
    piece: it.cat === "chew", cat: it.cat, crumbKind: it.crumbKind
  };
});
const ritMurrPacks = { u1: 0, u2: 4, u3: 3, up4: 1 };
const ritMurrRetail = 171.2;
const ritMurrRaw = 49.6;
const convGs = convertToRaw26Like_(
  gsCtx.computePpFactFromCost_, ritMurrRaw, ritMurrBasket, 1, ritMurrPacks, ritMurrLines, ritMurrRetail,
  gsCtx.raw26RetailCapBase_
);
assert(gsCtx.raw26RetailCapBase_(171.2, 1) === 171.2, "(1) R≥80 база = R");
assert(gsCtx.raw26RetailCapBase_(80, 3) === 107, "(1) R=80 N=3 база = 80+27, got " + gsCtx.raw26RetailCapBase_(80, 3));
assert(wFactCtx.raw26RetailCapBaseD1_(171.2, 2) === 171.2, "(1) worker 171.20/2 ≥ 80, база без доставки");
assert(gsCtx.raw26RetailCapBase_(55, 2) === 73, "(2) R<80 база с розничной доставкой");
assert(wFactCtx.raw26RetailCapBaseD1_(55, 2) === 73, "(2) worker R<80 база с +18");
assert(wFactCtx.raw26RetailCapBaseD1_(55, 2, 0, 80) === 55, "hot-fix: worker fee=0");
assert(wFactCtx.raw26RetailCapBaseD1_(55, 2, 5, 80) === 65, "hot-fix: worker saved fee=5");
assert(convGs.base === 171.2, "(3) rit_murr capBase = показанная розница");
assert(convGs.capAt === 157.5, "(3) rit_murr потолок 0.92×171.20=157.50, got " + convGs.capAt);
assert(convGs.stated <= 157.5, "(3) rit_murr цена ≤ 157.50, got " + convGs.stated);
assert(convGs.stated === 157.5, "(3) rit_murr цена 157.50, got " + convGs.stated);
assert(convGs.stated !== 178.94, "(3) старая цена 178.94 была выше розницы");
assert(convGs.stated !== 161.18, "(3) #335 161.18 was wrong (always +9 in base)");
assert(convGs.fact.uncappedFloor === false, "rit_murr пол не поднимает цену");
assert(convGs.fact.packagesByn === 6.04, "rit_murr пакеты не режем, got " + convGs.fact.packagesByn);
assert(convGs.fact.goodsByn + 0.001 >= ritMurrRaw + convGs.fact.recoverByn, "rit_murr товар ≥ сырьё+recover");
assert(convGs.fact.deliveryByn === 9, "rit_murr deliveryByn = 9");
const convW = convertToRaw26Like_(
  wFactCtx.computePpFactFromCostD1_, ritMurrRaw, ritMurrBasket, 1, ritMurrPacks, ritMurrLines, ritMurrRetail,
  wFactCtx.raw26RetailCapBaseD1_
);
assert(convW.stated === 157.5, "worker convert rit_murr 157.50, got " + convW.stated);

const overStated = 166;
assert(
  gsCtx.ppOfferClientPrice_("RAW26", convGs.fact.factCost, overStated, false) === 157.5,
  "оффер rit_murr: 166 stated ignored, client " + convGs.stated
);

assert(
  /statedCost: applyStated \? fact\.factCost/.test(wSrc),
  "Worker migrate writes statedCost = capped fact"
);
assert(
  /statedTouched: applyStated \? 0/.test(wSrc),
  "Worker migrate clears statedTouched"
);
assert(
  /clampRaw26SubscriptionWriteD1_/.test(wSrc),
  "Worker save clamps RAW26 stated/fact to cap"
);
assert(
  /function keepRaw26StatedOnSave_/.test(gsSrc) && /function keepRaw26StatedOnSave_/.test(wSrc),
  "GAS+worker keep manual stated; 92% cap stays on calcFactCost"
);
assert(
  /uncappedFloor/.test(gsSrc) && /uncappedFloor/.test(wSrc) && /uncappedFloor/.test(uiSrc),
  "поле uncappedFloor остаётся, пол больше не поднимает цену"
);
assert(
  !/cutG2/.test(gsSrc) && !/cutG2/.test(wSrc) && !/cutG2/.test(uiSrc),
  "no second goods cut below raw+recover"
);

assert(gsCtx.ppOfferClientPrice_("RAW26", 157.5, 145, "1") === 145, "GS RAW26 statedTouched \"1\" keeps 145");
assert(uiCtx.ppOfferClientPrice_("RAW26", 157.5, 145, "1") === 145, "UI RAW26 statedTouched \"1\" keeps 145");
assert(wCtx.ppOfferClientPriceD1_("RAW26", 157.5, 145, "1") === 145, "worker RAW26 statedTouched \"1\" keeps 145");
assert(gsCtx.ppOfferClientPrice_("RAW26", 157.5, 166, false) === 157.5, "untouched 166 still uses calc fact");

function checkKeep_(fn, label) {
  const keptLow = fn({ statedCost: 145, factCost: 145, statedTouched: "1" }, 157.5);
  assert(Number(keptLow.statedCost) === 145, label + " stated 145, got " + keptLow.statedCost);
  assert(Number(keptLow.factCost) === 145, label + " column fact 145, got " + keptLow.factCost);
  assert(Number(keptLow.calcFactCost) === 157.5, label + " calc 157.5, got " + keptLow.calcFactCost);
  assert(keptLow.statedTouched === "1", label + " statedTouched survives");
  const keptHigh = fn({ statedCost: 166, factCost: 166, statedTouched: "1" }, 157.5);
  assert(Number(keptHigh.statedCost) === 166 && Number(keptHigh.calcFactCost) === 157.5, label + " stated 166 not capped");
  const filled = fn({ statedCost: "", factCost: "", statedTouched: "0" }, 157.5);
  assert(Number(filled.statedCost) === 157.5 && Number(filled.factCost) === 157.5, label + " empty fills from calc");
  assert(filled.statedTouched === "0", label + " untouched fill stays 0");
}
const gsKeep = vm.createContext({ Math: Math, Number: Number, String: String, isFinite: isFinite, Object: Object });
vm.runInContext(extractFn(gsSrc, "keepRaw26StatedOnSave_"), gsKeep);
checkKeep_(gsKeep.keepRaw26StatedOnSave_, "GAS");
const wKeep = vm.createContext({ Math: Math, Number: Number, String: String, isFinite: isFinite, Object: Object });
vm.runInContext(
  [extractFn(wSrc, "keepRaw26StatedOnSave_"), extractFn(wSrc, "sanitizeRaw26CalcFactCost_")].join("\n"),
  wKeep
);
checkKeep_(wKeep.keepRaw26StatedOnSave_, "worker");
const rowManual = {
  scheme: "RAW26",
  statedCost: 145,
  factCost: 145,
  calcFactCost: 157.5,
  statedTouched: "1",
  clientPrice: 157.5
};
wKeep.sanitizeRaw26CalcFactCost_(rowManual);
assert(Number(rowManual.calcFactCost) === 157.5, "sanitize must not pull calc down to stated 145");
assert(Number(rowManual.clientPrice) === 145, "client price follows stated 145");
const rowStale = { scheme: "RAW26", factCost: 157.5, calcFactCost: 161.18, statedTouched: "0", clientPrice: 161.18 };
wKeep.sanitizeRaw26CalcFactCost_(rowStale);
assert(Number(rowStale.calcFactCost) === 157.5, "stale calc 161.18 still clamps to fact when not manual");

const renderPick = extractFn(uiSrc, "renderPricePickPreview_");
const trialAt = renderPick.indexOf("if (trialPick)");
const cardAt = renderPick.indexOf("basket-card");
const retAt = renderPick.indexOf("return;", trialAt);
assert(trialAt > 0 && retAt > trialAt && cardAt > retAt, "BP pick returns before position cards");
assert(
  /if \(!statedSave && factSave && !_subDetailStatedTouched\)/.test(uiSrc),
  "filled stated is not replaced by fact on save"
);

console.log("ok pp-offer-client-price");
console.log("  Рит мурр before: stated 195 → client 195 (bug)");
console.log("  Рит мурр after:  fact " + factNew.factCost + " → client " + factNew.factCost +
  " (frac 6.4, retail=0 keeps draft)");
console.log("  Рит N=1 + розница 35.20: " + ritN1Open.factCost + " → " + ritN1Cap.factCost +
  " (пол+9+F, фракция цела)");
console.log("  с_бараньим N=1/2/4: " + baranCap.factCost + " / " + baranN2.factCost + " / " + baranN4.factCost);
console.log("  dasha_2135 N=1/2/4: " + dashaN1.factCost + " / " + dashaCap.factCost + " / " + dashaN4.factCost);
console.log("  rit_murr live: min(товар+9+F+пакеты, 0.92×171.20) → " + convGs.stated);
console.log("  LEGACY stated 195 kept; крошка 0");
