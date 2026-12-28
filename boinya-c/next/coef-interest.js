/* t516u-clients #9: градация выгоды у коэффициента (вариант 2).
   Месяц целиком: оборот = одна цена подписки; доставка N раз в себесе.
   Себес от коэффа не зависит. Аренду из «Целей» не делим. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.BoinyaCoefInterest = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var TIERS = [
    { id: "high", label: "высокий интерес", pct: 40 },
    { id: "good", label: "интересно", pct: 30 },
    { id: "meh", label: "без интереса", pct: 15 },
    { id: "bad", label: "невыгодно", pct: 0 },
    { id: "loss", label: "убыточно", pct: null }
  ];

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  /** Полная переменная себестоимость месяца: сырьё+recover+7.60×N+пакеты.
   *  hot-fix: 7.60×N = бензин 4 + сборщик 3 + 0.60; fracCost не в себесе маржи. */
  function monthVariableCost_(fact) {
    fact = fact || {};
    var raw = Number(fact.rawCost) || 0;
    var recover = Number(fact.recoverByn) || 0;
    var n = Math.max(1, Number(fact.deliveriesN) || 1);
    // hot-fix: 7.60×N (4+3+0.60), не 7×N
    var delivery = Number(fact.deliveryByn);
    if (!isFinite(delivery)) {
      var gas = Number(fact.gasByn);
      if (!isFinite(gas)) gas = 4 * n;
      var assembly = Number(fact.assemblyByn);
      if (!isFinite(assembly)) assembly = 3 * n;
      delivery = gas + assembly + 0.60 * n;
    }
    var packs = Number(fact.packagesByn) || 0;
    return round2(raw + recover + delivery + packs);
  }

  function pickTier_(pct) {
    if (!(isFinite(pct))) return "meh";
    if (pct < 0) return "loss";
    if (pct < 15) return "bad";
    if (pct < 30) return "meh";
    if (pct < 40) return "good";
    return "high";
  }

  /**
   * @param {number} turnover месячный оборот (одна цена подписки)
   * @param {number|object} costOrFact себес или fact из quotePp
   */
  function analyze(turnover, costOrFact) {
    var turn = round2(turnover);
    var cost =
      costOrFact != null && typeof costOrFact === "object"
        ? monthVariableCost_(costOrFact)
        : round2(costOrFact);
    var clean = round2(turn - cost);
    var pct = turn > 0 ? round2((clean / turn) * 100) : (clean < 0 ? -100 : 0);
    var current = pickTier_(pct);
    var goalRub = round2(turn * 0.3);
    var rows = TIERS.map(function (t) {
      var need = t.pct == null ? 0 : round2(turn * (t.pct / 100));
      var delta = t.id === "loss" ? clean : round2(clean - need);
      var gapLabel;
      if (t.id === "loss") {
        gapLabel = clean < 0 ? ("в минусе " + Math.abs(clean) + " р") : "не в минусе";
      } else if (delta >= 0) {
        gapLabel = "сверху " + delta + " р";
      } else {
        gapLabel = "не хватает " + Math.abs(delta) + " р";
      }
      return {
        id: t.id,
        label: t.label,
        pct: t.pct,
        needRub: need,
        delta: delta,
        gapLabel: gapLabel,
        current: t.id === current
      };
    });
    /* card-econ-fact-h1: плюс сверх текущей ступени и дефицит до следующей выше. */
    var order = ["loss", "bad", "meh", "good", "high"];
    var idx = order.indexOf(current);
    if (idx < 0) idx = 2;
    var curTier = rows.filter(function (t) { return t.id === current; })[0];
    var nextTier = idx < order.length - 1
      ? rows.filter(function (t) { return t.id === order[idx + 1]; })[0]
      : null;
    var aboveRub = 0;
    var abovePct = 0;
    if (curTier && curTier.pct != null) {
      aboveRub = round2(Math.max(0, clean - curTier.needRub));
      abovePct = turn > 0 ? round2((aboveRub / turn) * 100) : 0;
    } else if (current === "loss") {
      aboveRub = clean < 0 ? 0 : round2(clean);
      abovePct = turn > 0 ? round2((aboveRub / turn) * 100) : 0;
    }
    var needNextRub = 0;
    var needNextPct = 0;
    var nextPct = null;
    if (nextTier && nextTier.pct != null) {
      nextPct = nextTier.pct;
      needNextRub = round2(Math.max(0, nextTier.needRub - clean));
      needNextPct = turn > 0 ? round2((needNextRub / turn) * 100) : 0;
    }
    return {
      turnover: turn,
      cost: cost,
      clean: clean,
      pct: pct,
      goalRub: goalRub,
      current: current,
      tiers: rows,
      aboveRub: aboveRub,
      abovePct: abovePct,
      needNextRub: needNextRub,
      needNextPct: needNextPct,
      nextPct: nextPct
    };
  }

  /**
   * card-econ-fact-h1: без ярлыков «интерес»; метрики + плюс сверх ступени / нехватка до следующей.
   * Пороги 40/30/15/0 не меняем.
   */
  function html(turnover, costOrFact, escFn) {
    var esc = typeof escFn === "function" ? escFn : function (s) { return String(s == null ? "" : s); };
    var a = analyze(turnover, costOrFact);
    if (!(a.turnover > 0) && !(a.cost > 0)) return "";
    var out = '<div class="nx-coef-interest" data-tier="' + esc(a.current) + '">';
    out += '<p class="b-lbl">Маржа за месяц</p>';
    out +=
      '<p class="b-note">Чистыми ' +
      esc(String(a.clean)) +
      " р (" +
      esc(String(a.pct)) +
      "%). Цель 30% = " +
      esc(String(a.goalRub)) +
      " р.</p>";
    out += '<p class="b-note">Сверх текущей ступени: +' +
      esc(String(a.aboveRub)) +
      " р (" +
      esc(String(a.abovePct)) +
      "%).</p>";
    if (a.nextPct != null) {
      out +=
        '<p class="b-note">До следующей (≥' +
        esc(String(a.nextPct)) +
        "%): ещё " +
        esc(String(a.needNextRub)) +
        " р (" +
        esc(String(a.needNextPct)) +
        "%).</p>";
    } else {
      out += '<p class="b-note">Выше ступени нет.</p>';
    }
    out += "</div>";
    return out;
  }

  /**
   * price-basis-interest-h1 / card-econ-fact-h1: короткая метка без слов «интерес».
   * Цена позиции против себеса → чистые % и ступень data-tier.
   */
  function shortChip_(price, factCost, escFn) {
    var esc = typeof escFn === "function" ? escFn : function (s) { return String(s == null ? "" : s); };
    var a = analyze(price, factCost);
    if (!(a.turnover > 0) && !(a.cost > 0)) return "";
    return (
      '<span class="nx-interest-chip" data-tier="' +
      esc(a.current) +
      '">' +
      esc(String(a.pct)) +
      "%</span>"
    );
  }

  return {
    TIERS: TIERS,
    monthVariableCost_: monthVariableCost_,
    analyze: analyze,
    html: html,
    shortChip_: shortChip_
  };
});
