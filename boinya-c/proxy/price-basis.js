/**
 * price-basis-interest-h1: фактический себес vs себес в цене (price basis).
 * Факт — raw_cost_ver; в цене — таблица/карта raw_cost_price_basis.
 * Расчёт цены клиенту берёт unitPrice (=price basis); интерес/Себес — factUnitPrice.
 */

export function rawCostNormKey_(s) {
  return String(s || "")
    .trim()
    .toUpperCase()
    .replace(/Ё/g, "Е")
    .replace(/\s+/g, " ");
}

/**
 * Накладывает себес в цене на costs-map: unitPrice/per100 ← basis, factUnitPrice ← факт.
 * Без basis оставляем unitPrice = факт (и factUnitPrice = тот же).
 */
export function applyPriceBasisToCostsMap_(costs, basisByKey) {
  const next = Object.create(null);
  const basis = basisByKey || Object.create(null);
  Object.keys(costs || {}).forEach(function (k) {
    if (k === "__canonV2") {
      next[k] = costs[k];
      return;
    }
    const row = costs[k];
    if (!row || typeof row !== "object") {
      next[k] = row;
      return;
    }
    const painted = Object.assign({}, row);
    const fact =
      painted.factUnitPrice != null && painted.factUnitPrice !== ""
        ? Number(painted.factUnitPrice)
        : Number(painted.unitPrice != null ? painted.unitPrice : painted.per100);
    if (isFinite(fact) && fact > 0) {
      painted.factUnitPrice = fact;
      painted.factPer100 = fact;
    }
    const skuId = String(painted.skuId || "").trim();
    const nameKey = rawCostNormKey_(painted.name || k);
    let basisCost = null;
    if (skuId && basis[skuId] != null && isFinite(Number(basis[skuId]))) {
      basisCost = Number(basis[skuId]);
    } else if (nameKey && basis[nameKey] != null && isFinite(Number(basis[nameKey]))) {
      basisCost = Number(basis[nameKey]);
    }
    if (basisCost != null && basisCost > 0) {
      painted.unitPrice = basisCost;
      painted.per100 = basisCost;
      painted.priceBasis = true;
    }
    next[k] = painted;
  });
  return next;
}

/**
 * Сиды для отсутствующих ключей: себес в цене = текущий факт.
 * Возвращает массив {key, cost} которые нужно вставить.
 */
export function seedPriceBasisMissing_(factualByKey, existingBasis) {
  const out = [];
  const have = existingBasis || Object.create(null);
  Object.keys(factualByKey || {}).forEach(function (key) {
    const k = String(key || "").trim();
    if (!k) return;
    if (have[k] != null && isFinite(Number(have[k])) && Number(have[k]) > 0) return;
    const cost = Number(factualByKey[k]);
    if (!(isFinite(cost) && cost > 0)) return;
    out.push({ key: k, cost: cost });
  });
  return out;
}

/** Строка себеса для UI: факт / в цене. */
export function dualCostLine_(factCost, priceCost) {
  const f = factCost == null || factCost === "" ? null : Number(factCost);
  const p = priceCost == null || priceCost === "" ? null : Number(priceCost);
  const fTxt = f != null && isFinite(f) ? String(Math.round(f * 10000) / 10000) : "—";
  const pTxt = p != null && isFinite(p) ? String(Math.round(p * 10000) / 10000) : "—";
  return "факт " + fTxt + ", в цене " + pTxt;
}
