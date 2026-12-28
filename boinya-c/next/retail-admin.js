/* Прайс розницы владельца: getRetailPriceList / saveRetailPrices, как loadRetailPriceAdmin_. */
(function (root) {
  "use strict";

  var access = null;
  var pane = "price";
  /* price-basis-interest-h1: факт-себес и розница по sku для меток. */
  var factCostBySku_ = Object.create(null);
  var retailPriceBySku_ = Object.create(null);

  function sh() { return root.BoinyaShell; }
  function api() { return root.BoinyaApi; }
  function eng() { return root.BoinyaOrderEngine; }
  function logic() { return root.BoinyaWarehouseLogic; }
  function extras() { return root.BoinyaPriceExtras; }
  function esc(s) { return sh().esc(s); }
  function isOwner() { return !!(access && access.role === "owner"); }
  function interestLib() { return root.BoinyaCoefInterest; }

  function normSkuKey_(s) {
    return String(s || "").trim().toUpperCase().replace(/Ё/g, "Е").replace(/\s+/g, " ");
  }

  function retailMainFromKey_(key) {
    var raw = String(key || "");
    var pipe = raw.indexOf("|");
    return pipe >= 0 ? raw.slice(0, pipe) : raw;
  }

  function interestChipForPrice_(price, factCost) {
    var lib = interestLib();
    if (!lib || !lib.shortChip_) return "";
    // hot-fix: нет себеса — не зелёные 100%
    if (factCost == null || factCost === "" || !(Number(factCost) > 0)) {
      return '<span class="nx-interest-chip nx-interest-chip--none">нет себеса</span>';
    }
    return lib.shortChip_(price, factCost, esc);
  }

  function tid() {
    var u = api().telegramUser() || {};
    return String((access && access.telegramId) || u.id || "");
  }

  function feeDefault() {
    var n = eng() && eng().PRICE_RETAIL_DELIVERY_BYN ? eng().PRICE_RETAIL_DELIVERY_BYN() : 9;
    return n;
  }

  function freeDefault() {
    var n = eng() && eng().PRICE_RETAIL_FREE_FROM ? eng().PRICE_RETAIL_FREE_FROM() : 80;
    return n;
  }

  function segBar() {
    if (!isOwner()) return "";
    function item(id, label) {
      return '<button type="button" class="b-seg__item' + (pane === id ? " b-seg__item--on" : "") + '" data-act="rp-pane" data-seg="' + id + '">' + esc(label) + "</button>";
    }
    return '<div class="b-seg" style="margin-bottom:16px">' + item("price", "Прайс") + item("cost", "Себестоимость") + "</div>";
  }

  function paint() {
    if (!isOwner()) pane = "price";
    if (pane === "cost") {
      sh().dock("");
      sh().main(
        '<button type="button" class="nx-link" data-act="more-back">← Ещё</button>' +
        segBar() +
        '<div class="b-card" id="rawCostAdmin"><p class="b-note">Себес…</p></div>'
      );
      return;
    }
    /* GB-44 п.1: Сохранить только владельцу. */
    sh().dock(isOwner() ? '<button type="button" class="b-btn b-btn--main" data-act="rp-save">Сохранить</button>' : "");
    sh().main(
      '<button type="button" class="nx-link" data-act="more-back">← Ещё</button>' +
      segBar() +
      '<div class="b-card">' +
        /* hot-fix: длинный b-note → ? */
        '<p class="b-lbl" style="margin-top:0">Прайс розницы <button type="button" class="nx-help-btn" data-act="nx-help" data-help="rp-price" aria-label="Справка">?</button></p>' +
        '<div class="nx-pair" style="margin-top:12px">' +
          '<div><p class="b-note">Доставка BYN</p><label class="b-field"><input class="b-field__input" type="number" id="retailPriceFeeInput" step="1" min="0" placeholder="9"></label></div>' +
          '<div><p class="b-note">Бесплатно от</p><label class="b-field"><input class="b-field__input" type="number" id="retailPriceFreeFromInput" step="1" min="0" placeholder="80"></label></div>' +
        "</div>" +
        '<div class="nx-actions" style="margin-top:12px">' +
          '<button type="button" class="b-btn b-btn--sec" data-act="rp-reload">Обновить</button>' +
          (isOwner() ? '<button type="button" class="b-btn b-btn--sec" data-act="rp-add">Добавить позицию</button>' : "") +
        "</div>" +
        '<p class="b-note" id="retailPriceAdminStatus">—</p>' +
      "</div>" +
      '<div class="b-card" style="margin-top:12px" id="retailPriceAdminList"><p class="b-note">Загрузка…</p></div>' +
      '<div class="b-card" style="margin-top:12px" id="retailPriceExtraList"></div>'
    );
  }

  function extraCard(positions) {
    var box = document.getElementById("retailPriceExtraList");
    if (!box) return;
    if (!positions || !positions.length) {
      box.innerHTML = '<p class="b-lbl" style="margin-top:0">Добавленные позиции</p><p class="b-note">Пока пусто. Новая позиция появится в заказе, в списке «+позиция».</p>';
      return;
    }
    var ex = extras();
    box.innerHTML = '<p class="b-lbl" style="margin-top:0">Добавленные позиции</p>' + positions.map(function (p) {
      var fr = (p.fractions && p.fractions.length) ? p.fractions.join(", ") : "без фракций";
      var cat = ex && ex.CATS[p.cat] ? ex.CATS[p.cat] : p.cat;
      return '<div class="nx-line"><div class="b-grow"><b>' + esc(p.name) + '</b><div class="b-note">' +
        esc(cat) + ", " + esc(fr) + ", " + esc(p.unit) + "</div></div><b>" + esc(String(p.price)) + "</b></div>";
    }).join("");
  }

  async function loadExtras() {
    var res = null;
    try {
      res = await api().apiGet({ action: "listPricePositions", _: String(Date.now()) }, { timeoutMs: 15000, cacheTtlMs: 0 });
    } catch (e) { res = null; }
    var positions = (res && res.status === "success" && res.positions) ? res.positions : [];
    if (extras()) extras().remember_(positions);
    extraCard(positions);
    return positions;
  }

  function openAdd() {
    var ex = extras();
    var cats = ex ? ex.CATS : {};
    var chips = Object.keys(cats).map(function (id) {
      return '<button type="button" class="b-chip" data-act="rp-cat" data-cat="' + esc(id) + '">' + esc(cats[id]) + "</button>";
    }).join("");
    sh().openSheet({
      title: "Добавить позицию",
      id: "price-add",
      html: /* hot-fix: длинный b-note → ? */
        '<p class="b-lbl" style="margin-top:0">Название <button type="button" class="nx-help-btn" data-act="nx-help" data-help="rp-add" aria-label="Справка">?</button></p><label class="b-field"><input class="b-field__input" id="rpNewName" placeholder="Например, УТКА"></label>' +
        '<p class="b-lbl">Категория</p><div class="b-chips" id="rpNewCats">' + chips + "</div>" +
        '<p class="b-lbl">Фракции</p><label class="b-field"><input class="b-field__input" id="rpNewFractions" placeholder="Среднее, Мелкое"></label>' +
        '<p class="b-note">Несколько через запятую. Если фракций нет, оставьте пустым.</p>' +
        '<div class="nx-pair">' +
          '<div><p class="b-lbl">Цена</p><label class="b-field"><input class="b-field__input" id="rpNewPrice" inputmode="decimal" placeholder="12"></label></div>' +
          '<div><p class="b-lbl">Единица</p><div class="b-chips">' +
            '<button type="button" class="b-chip b-chip--on" data-act="rp-unit" data-unit="гр">гр</button>' +
            '<button type="button" class="b-chip" data-act="rp-unit" data-unit="шт">шт</button>' +
          "</div></div>" +
        "</div>" +
        '<p class="b-note" id="rpNewStatus"></p>',
      foot: '<button type="button" class="b-btn b-btn--main" data-act="rp-add-save">Добавить</button>'
    });
  }

  async function savePosition() {
    if (!isOwner()) { sh().toast("Только владелец"); return; }
    var ex = extras();
    var catBtn = document.querySelector("#rpNewCats .b-chip--on");
    var unitBtn = document.querySelector('[data-act="rp-unit"].b-chip--on');
    var draft = ex.normalizePricePosition_({
      name: (document.getElementById("rpNewName") || {}).value || "",
      cat: catBtn ? catBtn.getAttribute("data-cat") : "",
      fractions: (document.getElementById("rpNewFractions") || {}).value || "",
      price: (document.getElementById("rpNewPrice") || {}).value || "",
      unit: unitBtn ? unitBtn.getAttribute("data-unit") : ""
    });
    var st = document.getElementById("rpNewStatus");
    if (!draft.ok) {
      if (st) st.textContent = draft.message;
      return;
    }
    if (st) st.textContent = "Вношу…";
    var res = null;
    try {
      res = await api().apiPost(Object.assign({ action: "addPricePosition", telegramId: tid() }, draft.position));
    } catch (e) { res = null; }
    if (!res || res.status !== "success" || !res.position) {
      if (st) st.textContent = (res && res.message) || "Не сохранилось";
      return;
    }
    sh().closeTop("ok");
    sh().toast("Позиция добавлена");
    await loadExtras();
    if (extras() && eng()) extras().installCatalog_(eng());
  }

  async function load(opts) {
    opts = opts || {};
    var box = document.getElementById("retailPriceAdminList");
    var st = document.getElementById("retailPriceAdminStatus");
    if (box && opts.force && !opts.quiet) box.innerHTML = '<p class="b-note">Загрузка…</p>';
    var res = null;
    try {
      var q = { action: "getRetailPriceList", telegramId: tid() };
      if (opts.force) q._ = String(Date.now());
      res = await api().apiGet(q, { timeoutMs: 20000, cacheTtlMs: opts.force ? 0 : 60000 });
    } catch (e) { res = null; }
    if (!document.getElementById("retailPriceAdminList")) return;
    /* GB-44 п.8: не звать loadRawCosts холостым на вкладке Прайс. */
    box = document.getElementById("retailPriceAdminList");
    st = document.getElementById("retailPriceAdminStatus");
    if (res && res.status === "success" && eng() && eng().applyRetailPriceMapToUi_) {
      eng().applyRetailPriceMapToUi_(res.items || [], res.delivery || null);
    }
    if (!res || res.status !== "success") {
      /* GB-44 п.8: без устаревшего текста Deploy Code.gs. */
      if (box) box.innerHTML = '<p class="b-note">Не удалось загрузить прайс.</p>';
      if (st) st.textContent = "ошибка загрузки";
      return;
    }
    var feeEl = document.getElementById("retailPriceFeeInput");
    var freeEl = document.getElementById("retailPriceFreeFromInput");
    if (feeEl) feeEl.value = String((res.delivery && res.delivery.fee) != null ? res.delivery.fee : feeDefault());
    if (freeEl) freeEl.value = String((res.delivery && res.delivery.freeFrom) != null ? res.delivery.freeFrom : freeDefault());
    var items = logic().visibleRetailPriceItems_(res.items || []);
    if (!box) return;
    if (!items.length) {
      box.innerHTML = '<p class="b-note">Пусто</p>';
      return;
    }
    /* price-basis-interest-h1: подтянуть факт-себес для цветных меток. */
    await ensureFactCostsCache_();
    box.innerHTML = items.map(function (it) {
      var rawKey = String(it.key || "");
      var pipe = rawKey.indexOf("|");
      var main = pipe >= 0 ? rawKey.slice(0, pipe) : rawKey;
      var frac = pipe >= 0 ? rawKey.slice(pipe + 1) : "";
      var e = eng();
      var title = e && e.prettyProductName ? e.prettyProductName(main) : main;
      var word = frac && e && e.humanFraction ? e.humanFraction(main, frac) : "";
      var label = word ? (title + " · " + word) : title;
      /* GB-44 п.4: factCost по полному ключу parent|frac, fallback на родителя. */
      var fact = factCostBySku_[normSkuKey_(rawKey)];
      if (fact == null && frac) fact = factCostBySku_[normSkuKey_(main)];
      var chip = interestChipForPrice_(Number(it.price) || 0, fact);
      return '<div class="nx-line" style="flex-wrap:wrap">' +
        '<div class="b-grow"><b style="word-break:break-word">' + esc(label) + '</b><div class="b-note">' + esc(it.kind || "") + "</div>" +
        (chip ? '<div class="rp-interest" data-rp-interest="' + esc(it.key) + '">' + chip + "</div>" : "") +
        "</div>" +
        '<label class="b-field" style="width:96px;flex:none"><input class="b-field__input" type="number" step="0.01" min="0" data-rp-key="' +
        esc(it.key) + '" data-rp-kind="' + esc(it.kind || "per100") + '" data-rp-main="' + esc(main) + '" value="' + (Number(it.price) || 0) + '"></label>' +
        "</div>";
    }).join("");
    /* price-basis-interest-h1: метка пересчитывается при вводе цены. */
    box.oninput = box.onchange = function (ev) {
      var t = ev && ev.target;
      if (!t || !t.getAttribute || !t.getAttribute("data-rp-key")) return;
      var key = t.getAttribute("data-rp-key");
      var main = t.getAttribute("data-rp-main") || retailMainFromKey_(key);
      var fact = factCostBySku_[normSkuKey_(key)];
      if (fact == null) fact = factCostBySku_[normSkuKey_(main)];
      var host = box.querySelector('[data-rp-interest="' + key.replace(/"/g, "") + '"]');
      if (!host) return;
      host.innerHTML = interestChipForPrice_(Number(t.value) || 0, fact);
    };
    if (st) {
      /* GB-44 п.6: fee/freeFrom = 0 показывать как 0, не дефолт 9/80. */
      var freeShow = res.delivery && res.delivery.freeFrom != null ? res.delivery.freeFrom : freeDefault();
      var feeShow = res.delivery && res.delivery.fee != null ? res.delivery.fee : feeDefault();
      st.textContent = items.length + " позиций, доставка <" + freeShow + " → +" + feeShow;
    }
    var positions = await loadExtras();
    if (extras() && eng() && res.items) {
      eng().applyRetailPriceMapToUi_(extras().mergeRetailItems_(res.items, positions), res.delivery || null);
      extras().installCatalog_(eng());
    }
  }

  async function ensureFactCostsCache_() {
    if (!isOwner()) return;
    var res = null;
    try {
      res = await api().apiGet({ action: "listRawCosts", telegramId: tid(), _: String(Date.now()) }, { timeoutMs: 15000, cacheTtlMs: 0 });
    } catch (eF) { res = null; }
    factCostBySku_ = Object.create(null);
    if (!res || res.status !== "success" || !res.items) return;
    /* GB-44 п.4: ключи parent и parent|frac (через expand + skuId). */
    var expanded = expandChewFracItems_(res.items || [], res.versions || [], res.basisMap || {}, res.batchesBySku || {});
    expanded.forEach(function (it) {
      if (!it || it.headerOnly) return;
      var key = normSkuKey_(it.sku);
      var fact = it.factCost != null ? Number(it.factCost) : Number(it.cost);
      if (key && isFinite(fact) && fact > 0) factCostBySku_[key] = fact;
      if (it.skuId) factCostBySku_[String(it.skuId)] = fact;
    });
  }

  async function save() {
    /* GB-44 п.1: сохранение прайса только owner. */
    if (!isOwner()) { sh().toast("Только владелец"); return; }
    var box = document.getElementById("retailPriceAdminList");
    var st = document.getElementById("retailPriceAdminStatus");
    var inputs = box ? box.querySelectorAll("input[data-rp-key]") : [];
    var items = [];
    var bad = "";
    inputs.forEach(function (inp) {
      var price = Number(inp.value);
      /* GB-44 п.6: запрет пустых/NaN/отрицательных цен. */
      if (!isFinite(price) || price < 0) {
        bad = inp.getAttribute("data-rp-key") || "цена";
        return;
      }
      items.push({
        key: inp.getAttribute("data-rp-key"),
        kind: inp.getAttribute("data-rp-kind") || "per100",
        price: price
      });
    });
    if (bad) { sh().toast("Некорректная цена: " + bad); return; }
    if (!items.length) {
      sh().toast("Нечего сохранять");
      return;
    }
    var fee = Number(document.getElementById("retailPriceFeeInput") && document.getElementById("retailPriceFeeInput").value);
    var freeFrom = Number(document.getElementById("retailPriceFreeFromInput") && document.getElementById("retailPriceFreeFromInput").value);
    if (!isFinite(fee) || fee < 0 || !isFinite(freeFrom) || freeFrom < 0) {
      sh().toast("Некорректная доставка");
      return;
    }
    var id = tid();
    if (!id) {
      sh().toast("Нет telegramId");
      return;
    }
    try {
      sh().toast("Сохраняю прайс…");
      if (st) st.textContent = "сохранение…";
      var res = await api().apiPost({
        action: "saveRetailPrices",
        telegramId: id,
        items: items,
        delivery: { fee: fee, freeFrom: freeFrom }
      });
      if (!res || res.status !== "success") {
        /* GB-44 п.8: без Deploy Code.gs. */
        sh().toast((res && res.message) || "Не сохранилось");
        if (st) st.textContent = (res && res.message) || "ошибка";
        return;
      }
      if (eng() && eng().applyRetailPriceMapToUi_) {
        eng().applyRetailPriceMapToUi_(res.items || items, res.delivery || { fee: fee, freeFrom: freeFrom });
      }
      sh().toast("Прайс сохранён, " + (res.saved || items.length));
      /* GB-44 п.6: после save — force reload. */
      await load({ force: true });
    } catch (e) {
      sh().toast("Ошибка сети");
      if (st) st.textContent = "ошибка сети";
    }
  }

  /* raw-kg-shrink: себес100 = кг/10/(1−%/100); зеркало формулы worker. */
  function cost100FromKgShrinkUi_(kg, pct) {
    var a = Number(String(kg == null ? "" : kg).replace(",", "."));
    var b = Number(String(pct == null ? "" : pct).replace(",", "."));
    if (!isFinite(a) || a < 0 || !isFinite(b) || b < 0 || b >= 100) return "";
    return String(Math.round((a / 10 / (1 - b / 100)) * 10000) / 10000);
  }

  /* chew-pcs-kg: себес/шт = цена_кг / шт_в_кг. */
  function costPieceFromKgPcsUi_(kg, pcsKg) {
    var a = Number(String(kg == null ? "" : kg).replace(",", "."));
    var n = Number(String(pcsKg == null ? "" : pcsKg).replace(",", "."));
    if (!isFinite(a) || a < 0 || !isFinite(n) || !(n > 0)) return "";
    return String(Math.round((a / n) * 10000) / 10000);
  }

  /* chew-pcs-kg: себес партии за шт = кг × вес / штук (статистика). */
  function costPieceFromBatchUi_(kg, weight, pcs) {
    var a = Number(String(kg == null ? "" : kg).replace(",", "."));
    var w = Number(String(weight == null ? "" : weight).replace(",", "."));
    var n = Number(String(pcs == null ? "" : pcs).replace(",", "."));
    if (!isFinite(a) || a < 0 || !isFinite(w) || !(w > 0) || !isFinite(n) || !(n > 0)) return "";
    return String(Math.round(((a * w) / n) * 10000) / 10000);
  }

  /* t495: норма имени для матча родитель↔фракция. */
  function rcNormSku_(s) {
    return String(s || "")
      .trim()
      .toUpperCase()
      .replace(/Ё/g, "Е")
      .replace(/\s+/g, " ");
  }

  /* t495: канон долей жевалок; UI-строки с sku_id для saveRawCost/costs-map. */
  var CHEW_FRAC_GROUPS_ = [
    {
      parent: "БЫЧИЙ КОРЕНЬ",
      family: "koren",
      fracs: [
        { sku: "БЫЧИЙ КОРЕНЬ / ОГР", skuId: "KOREN_XL", label: "ОГР", share: 1, top: true },
        { sku: "БЫЧИЙ КОРЕНЬ / БОЛ", skuId: "KOREN_L", label: "БОЛ", share: 0.5 },
        { sku: "БЫЧИЙ КОРЕНЬ / СРЕД", skuId: "KOREN_M", label: "СРЕД", share: 0.25 },
        { sku: "БЫЧИЙ КОРЕНЬ / МАЛ", skuId: "KOREN_S", label: "МАЛ", share: 0.125 },
        { sku: "БЫЧИЙ КОРЕНЬ / ОЧ МАЛ", skuId: "KOREN_XS", label: "ОЧ МАЛ", share: 0.0625 }
      ]
    },
    {
      parent: "ТРАХЕЯ",
      family: "traheya",
      fracs: [
        { sku: "ТРАХЕЯ / ОГР", skuId: "TRAHEYA_XL", label: "ОГР", share: 1, top: true },
        { sku: "ТРАХЕЯ / БОЛ", skuId: "TRAHEYA_L", label: "БОЛ", share: 0.5 },
        { sku: "ТРАХЕЯ / СРЕД", skuId: "TRAHEYA_M", label: "СРЕД", share: 0.25 },
        { sku: "ТРАХЕЯ / ПЛАСТ", skuId: "TRAHEYA_PLAST", label: "ПЛАСТ", share: 0.25 },
        { sku: "ТРАХЕЯ / МАЛ", skuId: "TRAHEYA_S", label: "МАЛ", share: 0.125 }
      ]
    },
    {
      parent: "СТАНОВАЯ ЖИЛА",
      family: "zhila",
      fracs: [
        { sku: "СТАНОВАЯ ЖИЛА / БОЛ", skuId: "ZHILA_L", label: "БОЛ", share: 1, top: true },
        { sku: "СТАНОВАЯ ЖИЛА / СРЕД", skuId: "ZHILA_M", label: "СРЕД", share: 0.5 },
        /* t496: палочка = 1/8 целой (4 палки из половинки), не 1/4. */
        { sku: "СТАНОВАЯ ЖИЛА / ПАЛК", skuId: "ZHILA_PALK", label: "ПАЛК", share: 0.125 }
      ]
    },
    {
      parent: "АОРТА",
      family: "aorta",
      fracs: [
        { sku: "АОРТА", skuId: "AORTA", label: "целая", share: 1, top: true },
        { sku: "АОРТА / ПОЛОВИНКА", skuId: "AORTA_HALF", label: "ПОЛОВИНКА", share: 0.5 }
      ]
    },
    {
      parent: "УХО Г",
      family: "uho_g",
      fracs: [
        { sku: "УХО Г", skuId: "UHO_G", label: "целое", share: 1, top: true },
        { sku: "УХО Г / ПОЛОВИНКА", skuId: "UHO_G_HALF", label: "ПОЛОВИНКА", share: 0.5 }
      ]
    }
  ];

  /* t496: снимок загруженных полей для diff «Сохранить всё». */
  var rcBaseline_ = Object.create(null);

  /* t496: норма числа/строки для сравнения полей себеса. */
  function rcNormField_(v) {
    var s = String(v == null ? "" : v).trim().replace(",", ".");
    if (s === "") return "";
    var n = Number(s);
    if (!isFinite(n)) return s;
    return String(Math.round(n * 1000000) / 1000000);
  }

  /* t496: снимок строки (baseline или текущие поля). */
  function rcMakeSnap_(src) {
    src = src || {};
    return {
      skuId: String(src.skuId || ""),
      piece: !!src.piece,
      costKg: rcNormField_(src.costKg),
      shrinkPct: rcNormField_(src.shrinkPct),
      pcsPerKg: rcNormField_(src.pcsPerKg),
      from: String(src.from || src.effectiveFrom || "").slice(0, 10),
      cost: rcNormField_(src.cost)
    };
  }

  /* t496: пустые кг+% / кг+шт — не пишем. */
  function rcIsBlankSave_(snap, piece) {
    if (!snap) return true;
    if (piece) return !(snap.costKg !== "" && snap.pcsPerKg !== "");
    return !(snap.costKg !== "" && snap.shrinkPct !== "");
  }

  /* t496: без изменений относительно загрузки. */
  function rcSameSnap_(a, b, piece) {
    if (!a || !b) return false;
    if (rcNormField_(a.costKg) !== rcNormField_(b.costKg)) return false;
    if (String(a.from || "") !== String(b.from || "")) return false;
    if (piece) return rcNormField_(a.pcsPerKg) === rcNormField_(b.pcsPerKg);
    return rcNormField_(a.shrinkPct) === rcNormField_(b.shrinkPct);
  }

  /* t496: итоговый себес для текста подтверждения. */
  function rcSnapCostLabel_(snap, piece) {
    if (!snap) return "—";
    if (piece) {
      var p = costPieceFromKgPcsUi_(snap.costKg, snap.pcsPerKg);
      return p ? (p + "/шт") : (snap.cost ? (snap.cost + "/шт") : "—");
    }
    var g = cost100FromKgShrinkUi_(snap.costKg, snap.shrinkPct);
    return g ? (g + "/100г") : (snap.cost ? (snap.cost + "/100г") : "—");
  }

  /* t496: одна строка diff или null (пусто/без изменений). */
  function rcDiffOne_(sku, base, next, piece, skuId) {
    var after = rcMakeSnap_(Object.assign({}, next, { piece: piece, skuId: skuId || (next && next.skuId) || "" }));
    if (rcIsBlankSave_(after, piece)) return null;
    var before = rcMakeSnap_(Object.assign({}, base || {}, { piece: piece }));
    if (base && rcSameSnap_(before, after, piece)) return null;
    if (!base && rcIsBlankSave_(after, piece)) return null;
    return {
      sku: sku,
      skuId: after.skuId || skuId || "",
      piece: !!piece,
      before: before,
      after: after,
      costBefore: rcSnapCostLabel_(before, piece),
      costAfter: rcSnapCostLabel_(after, piece)
    };
  }

  /* t496: текст подтверждения было→станет. */
  function rcConfirmText_(diffs) {
    var lines = (diffs || []).map(function (d) {
      var b = d.before || {};
      var a = d.after || {};
      var was;
      var will;
      if (d.piece) {
        was = "кг " + (b.costKg || "—") + ", шт/кг " + (b.pcsPerKg || "—") + ", " + (d.costBefore || "—");
        will = "кг " + (a.costKg || "—") + ", шт/кг " + (a.pcsPerKg || "—") + ", " + (d.costAfter || "—") + ", с " + (a.from || "—");
      } else {
        was = "кг " + (b.costKg || "—") + ", усушка " + (b.shrinkPct || "—") + "%, " + (d.costBefore || "—");
        will = "кг " + (a.costKg || "—") + ", усушка " + (a.shrinkPct || "—") + "%, " + (d.costAfter || "—") + ", с " + (a.from || "—");
      }
      return "• " + d.sku + ": " + was + " → " + will;
    });
    return "Сохранить " + lines.length + " позиций?\n\n" + lines.join("\n");
  }

  /* t495: селектор атрибута с «/» в sku. */
  function rcAttrSel_(attr, val) {

    return "[" + attr + '="' + String(val || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"]';
  }

  /* t495: актуальная версия + история по sku_id (fallback по имени). */
  function rcPickFracVer_(versions, skuId, skuLabel, today) {
    var best = null;
    var hist = [];
    var want = rcNormSku_(skuLabel);
    (versions || []).forEach(function (v) {
      if (!v) return;
      var id = String(v.sku_id || v.skuId || "").trim();
      var nm = rcNormSku_(v.sku);
      if (!((skuId && id === skuId) || nm === want)) return;
      hist.push(v);
      var from = String(v.effectiveFrom || v.effective_from || "").slice(0, 10);
      if (from && from <= today && (!best || from >= String(best.effectiveFrom || best.effective_from || ""))) {
        best = v;
      }
    });
    return { cur: best, hist: hist };
  }

  /* GB-44 п.16: сегодня по Минску (как week-logic.minskIsoDate_). */
  function minskToday_() {
    var L = root.BoinyaWeekLogic;
    if (L && L.minskIsoDate_) return L.minskIsoDate_(0);
    try {
      var parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Minsk",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).formatToParts(new Date());
      var y = "", mo = "", da = "";
      parts.forEach(function (p) {
        if (p.type === "year") y = p.value;
        if (p.type === "month") mo = p.value;
        if (p.type === "day") da = p.value;
      });
      if (y && mo && da) return y + "-" + mo + "-" + da;
    } catch (eTz) {}
    return new Date().toISOString().slice(0, 10);
  }

  /* t495: родитель без sku_id → заголовок + строки фракций; УХО К не трогаем. */
  /* price-basis-interest-h1: basisMap — себес в цене по sku/skuId. */
  function expandChewFracItems_(items, versions, basisMap, batchesBySku) {
    var today = minskToday_();
    var byParent = Object.create(null);
    var basis = basisMap || Object.create(null);
    var batchesMap = batchesBySku || {};
    CHEW_FRAC_GROUPS_.forEach(function (g) {
      byParent[rcNormSku_(g.parent)] = g;
    });
    var out = [];
    (items || []).forEach(function (it) {
      var g = byParent[rcNormSku_(it && it.sku)];
      if (!g) {
        /* GB-44 п.13: нефракционные — дата сегодня Минск, не старый effective_from. */
        var copy = Object.assign({}, it);
        copy.effectiveFrom = today;
        out.push(copy);
        return;
      }
      /* t495: общая строка без ввода — только метка группы. */
      out.push({
        headerOnly: true,
        sku: g.parent,
        family: g.family,
        note: "фракции по sku_id · шт/кг нижних = шт/кг высшей ÷ доля"
      });
      g.fracs.forEach(function (fr) {
        var picked = rcPickFracVer_(versions, fr.skuId, fr.sku, today);
        var cur = picked.cur;
        var factC = cur && cur.cost != null ? cur.cost : null;
        var priceC = factC;
        if (fr.skuId && basis[fr.skuId] != null) priceC = basis[fr.skuId];
        else if (basis[rcNormSku_(fr.sku)] != null) priceC = basis[rcNormSku_(fr.sku)];
        /* GB-44 п.15: не занулять партии фракций. */
        var batches = (fr.skuId && batchesMap[fr.skuId]) || [];
        var batchAvg = null;
        var batchPcs = null;
        var lastBatch = batches.length ? batches[batches.length - 1] : null;
        if (batches.length) {
          var sumW = 0, sumC = 0, sumPcs = 0, sumPcsW = 0;
          batches.forEach(function (b) {
            var w = Number(b.weightKg != null ? b.weightKg : b.weight_kg) || 0;
            var c = Number(b.costPiece != null ? b.costPiece : b.cost_piece);
            var pcs = Number(b.pieces);
            if (w > 0 && isFinite(c)) { sumW += w; sumC += c * w; }
            if (w > 0 && isFinite(pcs) && pcs > 0) { sumPcsW += w; sumPcs += pcs; }
          });
          if (sumW > 0) batchAvg = Math.round((sumC / sumW) * 10000) / 10000;
          if (sumPcsW > 0) batchPcs = Math.round((sumPcs / sumPcsW) * 10000) / 10000;
        }
        out.push({
          sku: fr.sku,
          skuId: fr.skuId,
          piece: true,
          family: g.family,
          share: fr.share,
          top: !!fr.top,
          fracLabel: fr.label,
          cost: factC,
          factCost: factC,
          priceCost: priceC,
          dualLine: "факт " + (factC == null ? "—" : factC) + ", в цене " + (priceC == null ? "—" : priceC),
          costKg: cur && (cur.costKg != null ? cur.costKg : cur.cost_kg != null ? cur.cost_kg : null),
          pcsPerKg: cur && (cur.pcsPerKg != null ? cur.pcsPerKg : cur.pcs_per_kg != null ? cur.pcs_per_kg : null),
          shrinkPct: null,
          shrink: null,
          /* GB-44 п.13: дата = сегодня Минск. */
          effectiveFrom: today,
          builtin: null,
          history: picked.hist,
          batches: batches,
          batchAvg: batchAvg,
          batchPcsPerKg: batchPcs,
          lastBatchCost: lastBatch ? (lastBatch.costPiece != null ? lastBatch.costPiece : lastBatch.cost_piece) : null,
          lastBatchPcsPerKg: lastBatch && lastBatch.weightKg && lastBatch.pieces
            ? Math.round((Number(lastBatch.pieces) / Number(lastBatch.weightKg)) * 10000) / 10000
            : null,
          calcCost: factC
        });
      });
    });
    return out;
  }

  function costRows(items, note) {
    var box = document.getElementById("rawCostAdmin");
    if (!box || !isOwner()) return;
    var today = minskToday_();
    /* t496: новый baseline после загрузки списка. */
    rcBaseline_ = Object.create(null);
    var rows = (items || []).map(function (it) {
      /* t495: заголовок группы жевалок без полей ввода. */
      if (it && it.headerOnly) {
        return '<div class="nx-line" style="align-items:flex-start;flex-wrap:wrap;margin-top:10px" data-rc-header="' + esc(it.family || "") + '">' +
          '<div class="b-grow"><b>' + esc(it.sku) + '</b><div class="b-note">' + esc(it.note || "фракции") + "</div></div></div>";
      }
      var piece = !!it.piece;
      /* t496: запомнить загруженные значения для diff. */
      rcBaseline_[String(it.sku)] = rcMakeSnap_({
        skuId: it.skuId || "",
        piece: piece,
        costKg: it.costKg,
        shrinkPct: it.shrinkPct,
        pcsPerKg: it.pcsPerKg,
        from: it.effectiveFrom || today,
        cost: it.cost
      });
      var costVal = it.cost == null || it.cost === "" ? "" : String(it.cost);
      var kgVal = it.costKg == null || it.costKg === "" ? "" : String(it.costKg);
      var pcsKgVal = it.pcsPerKg == null || it.pcsPerKg === "" ? "" : String(it.pcsPerKg);
      var pctVal = it.shrinkPct == null || it.shrinkPct === "" ? "" : String(it.shrinkPct);
      var hist = (it.history || []).map(function (h) {
        var c = h.cost == null || h.cost === "" ? "пусто" : String(h.cost);
        /* chew-pcs-kg / raw-kg-shrink: в истории кг, шт/кг или усушка. */
        var extra = "";
        if (h.costKg != null && h.costKg !== "") extra += ", кг " + h.costKg;
        if (h.pcsPerKg != null && h.pcsPerKg !== "") extra += ", шт/кг " + h.pcsPerKg;
        if (h.shrinkPct != null && h.shrinkPct !== "") extra += ", усушка " + h.shrinkPct + "%";
        if (!extra && h.shrink != null && h.shrink !== "") extra = ", выход " + h.shrink;
        return String(h.effectiveFrom || h.effective_from || "").slice(0, 10) + " · " + c + extra;
      }).join("; ");
      var builtin = it.builtin == null || it.builtin === ""
        ? (it.skuId ? ("sku_id " + it.skuId) : "в таблице пусто")
        : ("в коде " + it.builtin);
      if (it.fracLabel) builtin += " · " + it.fracLabel + (it.share != null ? (" ×" + it.share) : "");
      var inputs;
      var avgNote = "";
      var batHist = "";
      var famAttrs = (it.family
        ? (' data-rc-family="' + esc(it.family) + '" data-rc-share="' + esc(String(it.share == null ? "" : it.share)) + '"' +
          (it.top ? ' data-rc-top="1"' : ""))
        : "");
      if (piece) {
        /* chew-pcs-kg: ввод цена/кг + шт/кг → себес; партии — сравнение. */
        var piecePreview = kgVal !== "" && pcsKgVal !== "" ? costPieceFromKgPcsUi_(kgVal, pcsKgVal) : costVal;
        var hintParts = [];
        hintParts.push("в calc " + (piecePreview || costVal || "—") + "/шт");
        if (pcsKgVal) hintParts.push("ручные шт/кг " + pcsKgVal);
        if (it.batchPcsPerKg != null) hintParts.push("факт шт/кг " + it.batchPcsPerKg);
        if (it.lastBatchCost != null) hintParts.push("партия " + it.lastBatchCost + "/шт");
        if (it.batchAvg != null) hintParts.push("ср. партий " + it.batchAvg);
        if (it.top) hintParts.push("высшая: шт/кг нижних = это ÷ доля");
        avgNote = hintParts.join(" · ");
        batHist = (it.batches || []).map(function (b) {
          return String(b.batchDate || "").slice(0, 10) + " · " + b.costPiece + "/шт (" + b.costKg + "×" + b.weightKg + "/" + b.pieces + ")";
        }).join("; ");
        inputs =
          '<label class="b-field" style="width:84px;flex:none"><input class="b-field__input" inputmode="decimal" data-rc-sku="' + esc(it.sku) + '" data-rc-field="costKg" placeholder="BYN/кг" value="' + esc(kgVal) + '"></label>' +
          '<label class="b-field" style="width:84px;flex:none"><input class="b-field__input" inputmode="decimal" data-rc-sku="' + esc(it.sku) + '" data-rc-field="pcsPerKg" placeholder="шт/кг" value="' + esc(pcsKgVal) + '"></label>' +
          '<span class="b-note rc-pout" data-rc-pout="' + esc(it.sku) + '" style="min-width:72px;padding-top:10px">шт: <b>' + esc(piecePreview || "—") + "</b></span>" +
          /* t496: без «Внести» — только «Сохранить всё». */
          '<label class="b-field" style="width:138px;flex:none"><input class="b-field__input" type="date" data-rc-sku="' + esc(it.sku) + '" data-rc-field="from" value="' + esc(String(it.effectiveFrom || today).slice(0, 10)) + '"></label>';
      } else {
        /* raw-kg-shrink: граммы — цена/кг + усушка%; себес100 рядом (считается). */
        var preview = kgVal !== "" && pctVal !== "" ? cost100FromKgShrinkUi_(kgVal, pctVal) : costVal;
        inputs =
          '<label class="b-field" style="width:84px;flex:none"><input class="b-field__input rc-kg" inputmode="decimal" data-rc-sku="' + esc(it.sku) + '" data-rc-field="costKg" placeholder="BYN/кг" value="' + esc(kgVal) + '"></label>' +
          '<label class="b-field" style="width:72px;flex:none"><input class="b-field__input rc-pct" inputmode="decimal" data-rc-sku="' + esc(it.sku) + '" data-rc-field="shrinkPct" placeholder="усуш %" value="' + esc(pctVal) + '"></label>' +
          '<span class="b-note rc-out" data-rc-out="' + esc(it.sku) + '" style="min-width:64px;padding-top:10px">100г: <b>' + esc(preview || "—") + "</b></span>" +
          /* t496: без «Внести» на граммах. */
          '<label class="b-field" style="width:138px;flex:none"><input class="b-field__input" type="date" data-rc-sku="' + esc(it.sku) + '" data-rc-field="from" value="' + esc(String(it.effectiveFrom || today).slice(0, 10)) + '"></label>';
      }
      /* price-basis-interest-h1: факт / в цене + интерес + Перенести в цену. */
      var factC = it.factCost != null ? it.factCost : it.cost;
      var priceC = it.priceCost != null ? it.priceCost : factC;
      var dual = it.dualLine || ("факт " + (factC == null ? "—" : factC) + ", в цене " + (priceC == null ? "—" : priceC));
      var retailFact = factCostBySku_[normSkuKey_(it.sku)];
      if (retailFact == null && factC != null) retailFact = Number(factC);
      /* price-basis-interest-h1: метка = розничная цена vs факт. */
      /* GB-44 п.15: розница по полному ключу, fallback на родителя. */
      var retailP = retailPriceBySku_[normSkuKey_(it.sku)];
      if (retailP == null) retailP = retailPriceBySku_[normSkuKey_(retailMainFromKey_(it.sku))];
      var chip = retailP != null ? interestChipForPrice_(retailP, retailFact) : "";
      var promoteBtn =
        '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="rc-promote" data-sku="' +
        esc(it.sku) +
        '" data-sku-id="' +
        esc(it.skuId || "") +
        '" data-was="' +
        esc(String(priceC == null ? "" : priceC)) +
        '" data-will="' +
        esc(String(factC == null ? "" : factC)) +
        '">Перенести в цену</button>';
      /* hot-fix: в коде / факт / % / версии / партия — в шит «?» */
      var extraBits = [builtin + (piece ? " · шт" : " · г"), dual];
      var chipText = chip ? String(chip).replace(/<[^>]+>/g, "") : "";
      if (chipText) extraBits.push(chipText);
      if (hist) extraBits.push("версии: " + hist);
      if (avgNote) extraBits.push(avgNote);
      if (batHist) extraBits.push(batHist);
      var helpBtn =
        '<button type="button" class="nx-help-btn" data-act="nx-help" data-help="rc-row" data-help-extra="' + esc(extraBits.join("\n")) + '"' +
        (piece ? ' data-help-batch="1" data-sku="' + esc(it.sku) + '" data-sku-id="' + esc(it.skuId || "") + '"' : "") +
        ' aria-label="Справка">?</button>';
      return '<div class="nx-line nx-rc-row" data-rc-row="' + esc(it.sku) + '" data-rc-piece="' + (piece ? "1" : "0") + '" data-rc-sku-id="' + esc(it.skuId || "") + '"' + famAttrs + ">" +
        '<div class="nx-rc-row__top">' +
        '<div class="b-grow"><b>' + esc(it.sku) + "</b></div>" +
        inputs +
        helpBtn +
        "</div>" +
        '<div class="nx-rc-row__bot">' + promoteBtn + "</div>" +
        "</div>";
    }).join("");
    /* hot-fix: длинный b-note → ? */
    box.innerHTML = '<p class="b-lbl" style="margin-top:0">Себес сырья <button type="button" class="nx-help-btn" data-act="nx-help" data-help="rc-canon" aria-label="Справка">?</button> <button type="button" class="nx-help-btn" data-act="nx-help" data-help="rc-how" aria-label="Справка">?</button></p>' +
      '<p class="b-note">' + esc(note || "") + "</p>" +
      /* price-basis-interest-h1: сохранение факта не двигает себес в цене / прайс. */
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0">' +
      '<button type="button" class="b-btn b-btn--main" data-act="rc-save-all">Сохранить всё</button>' +
      '<button type="button" class="b-btn b-btn--sec" data-act="rc-publish">Обновить прайс</button>' +
      "</div>" +
      '<p class="b-note" id="rcSaveAllStatus" style="margin:0 0 8px"></p>' +
      (rows || '<p class="b-note">Пусто</p>');
    /* raw-kg-shrink + chew-pcs-kg: живой пересчёт 100г / себес шт / партии. */
    box.onchange = box.oninput = function (ev) {
      var t = ev && ev.target;
      if (!t || !t.getAttribute) return;
      var field = t.getAttribute("data-rc-field");
      var sku = t.getAttribute("data-rc-sku");
      if (!sku) return;
      /* t496: правка снимает метку ошибки строки. */
      var failRow = box.querySelector(rcAttrSel_("data-rc-row", sku));
      if (failRow && failRow.getAttribute("data-rc-fail") === "1") {
        failRow.removeAttribute("data-rc-fail");
        failRow.style.outline = "";
        var failNote = failRow.querySelector("[data-rc-fail-note]");
        if (failNote) failNote.remove();
      }
      var f = costFields(sku);
      if (field === "costKg" || field === "shrinkPct") {
        var outEl = box.querySelector(rcAttrSel_("data-rc-out", sku));
        if (outEl) {
          var v = cost100FromKgShrinkUi_(f.costKg, f.shrinkPct);
          outEl.innerHTML = "100г: <b>" + esc(v || "—") + "</b>";
        }
      }
      if (field === "costKg" || field === "pcsPerKg") {
        var pout = box.querySelector(rcAttrSel_("data-rc-pout", sku));
        if (pout) {
          var pv = costPieceFromKgPcsUi_(f.costKg, f.pcsPerKg);
          pout.innerHTML = "шт: <b>" + esc(pv || "—") + "</b>";
        }
        /* t495: высшая фракция → подсказка кг/шт/кг нижним (без save). */
        var row = box.querySelector(rcAttrSel_("data-rc-row", sku));
        if (row && row.getAttribute("data-rc-top") === "1" && (field === "pcsPerKg" || field === "costKg")) {
          fillChewFracFromTop_(box, row, f);
        }
      }
      if (field === "batchKg" || field === "batchWeight" || field === "batchPcs") {
        var bout = box.querySelector(rcAttrSel_("data-rc-bout", sku));
        if (!bout) return;
        var bp = costPieceFromBatchUi_(f.batchKg, f.batchWeight, f.batchPcs);
        bout.innerHTML = "партия: <b>" + esc(bp || "—") + "</b>";
      }
    };
  }

  /* t495/t496: кг копируем; шт/кг = шт_высшей / доля; запись только через «Сохранить всё». */
  function fillChewFracFromTop_(box, topRow, topFields) {
    var family = topRow.getAttribute("data-rc-family") || "";
    if (!family) return;
    var topKg = topFields.costKg;
    var topPcs = Number(String(topFields.pcsPerKg == null ? "" : topFields.pcsPerKg).replace(",", "."));
    var nodes = box.querySelectorAll('[data-rc-family="' + family.replace(/"/g, "") + '"]');
    var i;
    for (i = 0; i < nodes.length; i++) {
      var row = nodes[i];
      if (row.getAttribute("data-rc-top") === "1") continue;
      var share = Number(row.getAttribute("data-rc-share"));
      if (!(share > 0)) continue;
      var sku = row.getAttribute("data-rc-row");
      if (!sku) continue;
      var kgInp = row.querySelector('[data-rc-field="costKg"]');
      var pcsInp = row.querySelector('[data-rc-field="pcsPerKg"]');
      if (kgInp && topKg != null && String(topKg) !== "") kgInp.value = String(topKg);
      if (pcsInp && isFinite(topPcs) && topPcs > 0) {
        pcsInp.value = String(Math.round((topPcs / share) * 10000) / 10000);
      }
      var pout = box.querySelector(rcAttrSel_("data-rc-pout", sku));
      if (pout) {
        var ff = costFields(sku);
        var pv2 = costPieceFromKgPcsUi_(ff.costKg, ff.pcsPerKg);
        pout.innerHTML = "шт: <b>" + esc(pv2 || "—") + "</b>";
      }
    }
  }

  async function loadRetailPriceCache_() {
    retailPriceBySku_ = Object.create(null);
    var res = null;
    try {
      res = await api().apiGet({ action: "getRetailPriceList", telegramId: tid(), _: String(Date.now()) }, { timeoutMs: 15000, cacheTtlMs: 0 });
    } catch (eR) { res = null; }
    if (!res || res.status !== "success") return;
    (res.items || []).forEach(function (it) {
      var full = normSkuKey_(it.key);
      var main = normSkuKey_(retailMainFromKey_(it.key));
      var p = Number(it.price);
      if (!(isFinite(p) && p > 0)) return;
      /* GB-44 п.15: полный ключ parent|frac + fallback на родителя. */
      if (full) retailPriceBySku_[full] = p;
      if (main && retailPriceBySku_[main] == null) retailPriceBySku_[main] = p;
    });
  }

  async function loadRawCosts() {
    var box = document.getElementById("rawCostAdmin");
    if (!box || !isOwner()) return;
    var res = null;
    try {
      res = await api().apiGet({ action: "listRawCosts", telegramId: tid(), _: String(Date.now()) }, { timeoutMs: 15000, cacheTtlMs: 0 });
    } catch (eC) { res = null; }
    if (!document.getElementById("rawCostAdmin")) return;
    if (!res || res.status !== "success") {
      box.innerHTML = '<p class="b-lbl" style="margin-top:0">Себес сырья</p><p class="b-note">Не загрузился.</p>';
      return;
    }
    var expanded = expandChewFracItems_(
      res.items || [],
      res.versions || [],
      res.basisMap || {},
      res.batchesBySku || {}
    );
    /* price-basis-interest-h1 / GB-44 п.4: кэш факта по полным ключам. */
    factCostBySku_ = Object.create(null);
    expanded.forEach(function (it) {
      if (!it || it.headerOnly) return;
      var key = normSkuKey_(it.sku);
      var fact = it.factCost != null ? Number(it.factCost) : Number(it.cost);
      if (key && isFinite(fact) && fact > 0) factCostBySku_[key] = fact;
      if (it.skuId && isFinite(fact) && fact > 0) factCostBySku_[String(it.skuId)] = fact;
    });
    try { await loadRetailPriceCache_(); } catch (eRc) {}
    costRows(expanded, res.shrinkNote || "");
  }

  /* price-basis-interest-h1: Перенести в цену с подтверждением было→станет. */
  async function promoteToPrice(sku, skuId, was, will) {
    if (!isOwner()) { sh().toast("Только владелец"); return; }
    if (!sku) return;
    var ok = await sh().confirm({
      title: "Перенести в цену",
      text: sku + ": себес в цене было " + (was || "—") + " → станет " + (will || "—") + ". Цены клиентов сдвинутся только после «Обновить прайс» / новых расчётов.",
      ok: "Перенести"
    });
    if (!ok) return;
    var res = null;
    try {
      res = await api().apiPost({
        action: "promoteRawCostToPrice",
        telegramId: tid(),
        sku: sku,
        skuId: skuId || ""
      });
    } catch (eP) { res = null; }
    if (!res || res.status !== "success") {
      sh().toast((res && res.message) || "Не перенеслось");
      return;
    }
    sh().toast("В цене: " + (res.was != null ? res.was : was) + " → " + (res.became != null ? res.became : will));
    await loadRawCosts();
  }

  function costFields(sku) {
    /* chew-pcs-kg: costKg+pcsPerKg для calc; batch* — статистика партий. */
    var out = { cost: "", shrink: "", costKg: "", shrinkPct: "", pcsPerKg: "", from: "", piece: false, batchKg: "", batchWeight: "", batchPcs: "", skuId: "" };
    var row = document.querySelector(rcAttrSel_("data-rc-row", sku));
    if (row && row.getAttribute("data-rc-piece") === "1") out.piece = true;
    if (row) out.skuId = row.getAttribute("data-rc-sku-id") || "";
    var nodes = document.querySelectorAll("[data-rc-sku]");
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (nodes[i].getAttribute("data-rc-sku") !== sku) continue;
      var f = nodes[i].getAttribute("data-rc-field");
      if (f === "cost" || f === "shrink" || f === "costKg" || f === "shrinkPct" || f === "pcsPerKg" || f === "from" ||
          f === "batchKg" || f === "batchWeight" || f === "batchPcs") out[f] = nodes[i].value;
    }
    return out;
  }

  /* t496: собрать изменённые строки относительно baseline. */
  function rcCollectDirtyDiffs_() {
    var box = document.getElementById("rawCostAdmin");
    if (!box) return [];
    var nodes = box.querySelectorAll("[data-rc-row]");
    var diffs = [];
    var i;
    for (i = 0; i < nodes.length; i++) {
      var row = nodes[i];
      var sku = row.getAttribute("data-rc-row");
      if (!sku) continue;
      var piece = row.getAttribute("data-rc-piece") === "1";
      var skuId = row.getAttribute("data-rc-sku-id") || "";
      var f = costFields(sku);
      var next = {
        skuId: f.skuId || skuId,
        piece: piece,
        costKg: f.costKg,
        shrinkPct: f.shrinkPct,
        pcsPerKg: f.pcsPerKg,
        from: f.from,
        cost: f.cost
      };
      var d = rcDiffOne_(sku, rcBaseline_[sku], next, piece, skuId);
      if (d) diffs.push(d);
    }
    return diffs;
  }

  /* t496: пометить строку после ошибки saveRawCost. */
  function rcMarkRowFail_(sku, message) {
    var box = document.getElementById("rawCostAdmin");
    if (!box) return;
    var row = box.querySelector(rcAttrSel_("data-rc-row", sku));
    if (!row) return;
    row.setAttribute("data-rc-fail", "1");
    row.style.outline = "2px solid #c45c26";
    var old = row.querySelector("[data-rc-fail-note]");
    if (old) old.remove();
    var note = document.createElement("div");
    note.className = "b-note";
    note.setAttribute("data-rc-fail-note", "1");
    note.style.width = "100%";
    note.textContent = "не сохранилось: " + String(message || "ошибка");
    row.appendChild(note);
  }

  /* t496: одна кнопка — confirm → saveRawCost по изменённым. */
  async function saveAllCosts() {
    if (!isOwner()) { sh().toast("Только владелец"); return; }
    var st = document.getElementById("rcSaveAllStatus");
    var diffs = rcCollectDirtyDiffs_();
    if (!diffs.length) {
      sh().toast("Нет изменений для сохранения");
      if (st) st.textContent = "Изменений нет.";
      return;
    }
    var badDate = diffs.filter(function (d) {
      return !/^\d{4}-\d{2}-\d{2}$/.test(String((d.after && d.after.from) || ""));
    });
    if (badDate.length) {
      sh().toast("Нужна дата у: " + badDate.map(function (d) { return d.sku; }).join(", "));
      return;
    }
    var ok = await sh().confirm({
      title: "Сохранить себес",
      text: rcConfirmText_(diffs),
      ok: "Сохранить"
    });
    if (!ok) {
      if (st) st.textContent = "Отменено — ничего не записано.";
      return;
    }
    if (st) st.textContent = "Сохраняю " + diffs.length + "…";
    var saved = 0;
    var failed = [];
    var i;
    for (i = 0; i < diffs.length; i++) {
      var d = diffs[i];
      var body = {
        action: "saveRawCost",
        telegramId: tid(),
        sku: d.sku,
        effectiveFrom: d.after.from
      };
      /* t495/t496: sku_id фракции → costs-map. */
      if (d.skuId) body.skuId = d.skuId;
      if (d.piece) {
        body.costKg = d.after.costKg;
        body.pcsPerKg = d.after.pcsPerKg;
      } else {
        body.costKg = d.after.costKg;
        body.shrinkPct = d.after.shrinkPct;
      }
      var res = null;
      try {
        res = await api().apiPost(body);
      } catch (eS) { res = null; }
      if (res && res.status === "success") {
        saved += 1;
        /* t496: успешная строка больше не dirty. */
        rcBaseline_[d.sku] = rcMakeSnap_(d.after);
      } else {
        var msg = (res && res.message) || "сеть/ошибка";
        failed.push({ sku: d.sku, message: msg });
        rcMarkRowFail_(d.sku, msg);
      }
    }
    if (!failed.length) {
      /* price-basis-interest-h1: факт сохранён, себес в цене и прайс без изменений. */
      sh().toast("Себес (факт): сохранено " + saved + ". В цене и прайс без изменений.");
      if (st) st.textContent = "Сохранено " + saved + " (факт; в цене без изменений).";
      await loadRawCosts();
      return;
    }
    var failNames = failed.map(function (f) { return f.sku + " (" + f.message + ")"; }).join("; ");
    sh().toast("Сохранено " + saved + ", не вышло: " + failed.length + ". " + failNames);
    if (st) st.textContent = "Сохранено " + saved + "; ошибки: " + failNames;
  }

  /* chew-pcs-kg: партия не пишет/не меняет pcs_per_kg в raw_cost_ver. */
  async function saveBatch(sku, skuId) {
    if (!isOwner()) { sh().toast("Только владелец"); return; }
    var f = costFields(sku);
    var batchDate = f.from || new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(batchDate)) { sh().toast("Нужна дата"); return; }
    var preview = costPieceFromBatchUi_(f.batchKg, f.batchWeight, f.batchPcs);
    if (!preview) { sh().toast("Нужны BYN/кг, вес кг и штук"); return; }
    var pcsBefore = f.pcsPerKg;
    var res = null;
    try {
      res = await api().apiPost({
        action: "savePieceBatch",
        telegramId: tid(),
        sku: sku,
        skuId: skuId || f.skuId || "",
        batchDate: batchDate,
        costKg: f.batchKg,
        weightKg: f.batchWeight,
        pieces: f.batchPcs
      });
    } catch (eB) { res = null; }
    if (!res || res.status !== "success") {
      sh().toast((res && res.message) || "Партия не сохранилась");
      return;
    }
    sh().toast(
      "Партия " + sku + ": " + res.costPiece + "/шт" +
      (res.batchPcsPerKg != null ? (", факт " + res.batchPcsPerKg + " шт/кг") : "") +
      (pcsBefore ? ("; ручные шт/кг " + pcsBefore + " без изменений") : "") +
      ". Прайс клиенту тот же."
    );
    await loadRawCosts();
  }

  async function publishPrices() {
    if (!isOwner()) { sh().toast("Только владелец"); return; }
    var ok = await sh().confirm({
      title: "Обновить прайс",
      text: "Розница пересчитается от нового себеса. Уже внесённые заказы и карточки не трогаем. Дальше обновите Instagram.",
      ok: "Обновить"
    });
    if (!ok) return;
    var res = null;
    try {
      res = await api().apiPost({ action: "publishRetailFromCosts", telegramId: tid() });
    } catch (eP) { res = null; }
    if (!res || res.status !== "success") {
      sh().toast((res && res.message) || "Прайс не обновился");
      return;
    }
    sh().toast(res.changed ? ("Прайс обновлён, позиций " + res.changed + ". Обновите Instagram.") : "Себес не менялся — цены те же.");
    pane = "price";
    paint();
    await load({ force: true });
  }

  function show() {
    if (!isOwner()) pane = "price";
    paint();
    if (pane === "cost") loadRawCosts();
    else load({ soft: true });
  }

  function refreshQuiet() {
    var a = document.activeElement;
    /* GB-44 п.16: не сбрасывать несохранённый ввод (себес + доставка прайса). */
    if (pane === "cost") {
      var costs = document.getElementById("rawCostAdmin");
      if (!costs || (a && costs.contains(a))) return;
      loadRawCosts();
      return;
    }
    if (!document.getElementById("retailPriceAdminList")) return;
    var box = document.getElementById("retailPriceAdminList");
    var feeEl = document.getElementById("retailPriceFeeInput");
    var freeEl = document.getElementById("retailPriceFreeFromInput");
    if (a && box && box.contains(a)) return;
    if (a && (a === feeEl || a === freeEl)) return;
    load({ force: true, quiet: true });
  }

  function onAct(act, node) {
    // hot-fix: живой пересчёт партии в шите «?»
    if (act === "input" || act === "change") {
      var field = node && node.getAttribute && node.getAttribute("data-rc-field");
      if (field !== "batchKg" && field !== "batchWeight" && field !== "batchPcs") return false;
      var skuB = node.getAttribute("data-rc-sku");
      var bout = document.querySelector(rcAttrSel_("data-rc-bout", skuB));
      if (!bout) return true;
      var fB = costFields(skuB);
      var bp = costPieceFromBatchUi_(fB.batchKg, fB.batchWeight, fB.batchPcs);
      bout.innerHTML = "партия: <b>" + esc(bp || "—") + "</b>";
      return true;
    }
    if (act === "rp-pane") {
      var next = node && node.getAttribute("data-seg");
      if (!isOwner() || (next !== "price" && next !== "cost") || next === pane) return true;
      pane = next;
      show();
      return true;
    }
    if (act === "rp-reload") { load({ force: true }); return true; }
    /* GB-44 п.1: Save только при isOwner. */
    if (act === "rp-save") { if (!isOwner()) { sh().toast("Только владелец"); return true; } save(); return true; }
    if (act === "rp-add") { openAdd(); return true; }
    /* t496: одна кнопка на весь блок себеса. */
    if (act === "rc-save-all") { saveAllCosts(); return true; }
    /* price-basis-interest-h1 */
    if (act === "rc-promote") {
      promoteToPrice(
        node && node.getAttribute("data-sku"),
        node && node.getAttribute("data-sku-id"),
        node && node.getAttribute("data-was"),
        node && node.getAttribute("data-will")
      );
      return true;
    }
    /* chew-batch-avg: кнопка «Партия» — savePieceBatch. */
    if (act === "rc-batch") { saveBatch(node && node.getAttribute("data-sku"), node && node.getAttribute("data-sku-id")); return true; }
    if (act === "rc-publish") { publishPrices(); return true; }
    if (act === "rp-add-save") { savePosition(); return true; }
    if (act === "rp-cat" || act === "rp-unit") {
      if (!node || !node.parentNode) return true;
      var kids = node.parentNode.querySelectorAll("[data-act]");
      var i;
      for (i = 0; i < kids.length; i++) kids[i].classList.remove("b-chip--on");
      node.classList.add("b-chip--on");
      return true;
    }
    return false;
  }

  root.BoinyaRetailAdmin = {
    bind: function (a) { access = a; },
    show: show,
    refreshQuiet: refreshQuiet,
    onAct: onAct,
    /* t496/t501: pure helpers для unit-теста diff/confirm/даты фракций. */
    _rcTest: {
      normField: rcNormField_,
      makeSnap: rcMakeSnap_,
      isBlankSave: rcIsBlankSave_,
      sameSnap: rcSameSnap_,
      diffOne: rcDiffOne_,
      confirmText: rcConfirmText_,
      cost100: cost100FromKgShrinkUi_,
      costPiece: costPieceFromKgPcsUi_,
      chewGroups: CHEW_FRAC_GROUPS_,
      expandChew: expandChewFracItems_
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
