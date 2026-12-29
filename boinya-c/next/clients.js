/* Клиенты: подписки, карточка, расчёт и подбор. Запросы и формулы — как в app.main.js. */
(function (root) {
  "use strict";

  var access = null;
  var seg = "pp";
  var view = "list";
  var subs = [];
  var subsLoading = false;
  var subsError = "";
  var listScroll = 0;
  var surveys = [];
  var surveysLoading = false;
  var people = [];
  var search = "";
  var editMode = false;
  var picked = {};
  var card = null;
  var cardOpenGen = 0;
  var droppedSubs = {};
  var deep = false;
  var showBpForm = false;
  var showSurveyForm = false;
  var enroll = null;
  var editingId = "";
  /* defer-nick-keep-h1: ник с отложенного — не спрашивать снова при «В отложенное» */
  var deferredClientNick = "";
  var price = blankPrice();
  var crumbDraft = null;
  var pick = { type: "pp", anketa: "", result: null, text: "", busy: false };
  var focusNick = "";
  var leads = [];
  var leadsLoading = false;

  function sh() { return root.BoinyaShell; }
  function api() { return root.BoinyaApi; }
  function ax() { return root.BoinyaAccess; }
  function P() { return root.BoinyaPrice; }
  function eng() { return root.BoinyaOrderEngine; }
  function esc(s) { return sh().esc(s); }

  function blankPrice() {
    return {
      mode: "pp",
      baskets: { 1: [], 2: [] },
      dogCount: 1,
      activeDog: 1,
      dogNames: { 1: "", 2: "" },
      deliveriesN: 2,
      coef: 2.6,
      scheme: "RAW26",
      packs: { small: 0, medium: 0, large: 0, legs: 0 },
      packsManual: false,
      note: "",
      message: "",
      stated: "",
      statedTouched: false,
      fact: "",
      slot: 1,
      fracs: { slices: 0, strips: 1, large: 1, medium: 2, small: 3, extraSmall: 4 },
      ig: "",
      manualOpen: false,
      retailDelivery: ""
    };
  }

  function rubShort_(n) {
    var x = Math.round(Number(n) * 100) / 100;
    if (!isFinite(x)) x = 0;
    return x.toFixed(2).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",");
  }

  /** Розница: пустой override следует правилу прайса, «paid»/«free»/«plus15» его перекрывают. */
  function retailCalcChoice_(engine, list, override) {
    var auto = engine.calcRetailBasketTotal(list || [], { deliveriesN: 1 });
    var stdFee = Number(auto.deliveryFee);
    if (!isFinite(stdFee) || stdFee === 15) stdFee = 9;
    var mode;
    var fee = 0;
    if (override === "plus15" || override === "15") {
      mode = "plus15";
      fee = 15;
    } else if (override === "paid" || override === "plus9" || override === "9") {
      mode = "paid";
      fee = stdFee;
    } else if (override === "free" || override === "none" || override === "0") {
      mode = "free";
      fee = 0;
    } else {
      mode = auto.delivery > 0 ? "paid" : "free";
      fee = mode === "paid" ? stdFee : 0;
    }
    var goods = Number(auto.goods) || 0;
    var delivery = 0;
    var total = goods;
    // hot-fix: +9/+15 в итоге локально, глобальный fee не трогаем
    if (mode !== "free" && goods > 0 && fee > 0) {
      delivery = fee;
      total = Math.round((goods + fee) * 100) / 100;
    }
    var note = delivery > 0
      ? ("+" + rubShort_(delivery) + " р")
      : "доставка не считается";
    return {
      mode: mode,
      total: total,
      goods: goods,
      delivery: delivery,
      note: note
    };
  }

  var PP_COEF_PRESETS = ["2.0", "2.3", "2.5", "2.6"];
  var PP_COEF_MIN = 1;
  var PP_COEF_MAX = 5;
  var PP_COEF_DEFAULT = "2.6";

  function blankCard() {
    return {
      nick: "", label: "", subId: "", sheet: "ПП", deliveries: "2", status: "",
      wishes: "", igNick: "", address: "", phone: "", basket: [], basket2: [],
      factCost: "", statedCost: "", calcFactCost: "", statedTouched: false,
      coef: PP_COEF_DEFAULT, scheme: "RAW26", coefSaved: false, coefTouched: false,
      priceDirty: false,
      /* card-econ-fact-h1: флаг открытого листа Экономика (заморозка факта). */
      _econSheetOpen: false,
      _awaitLiveRaw: false,
      _rawCost: null,
      _rawCostSource: "",
      _rawCostAtCoef: "",
      priceCapNote: "",
      /* t454u: ON = ручные ПП1/ПП2; OFF = auto-разделение monthly. */
      ppManualDist: false,
      dogName: "", dogBreed: "", dogWeight: "",
      packCounts: { u1: 0, u2: 0, u3: 0, up4: 0 },
      surveyBp2Due: "", surveyFinalDue: "", ownerTelegramId: "", ownerName: "",
      basketBp1: [], basketBp2: [], bpTab: 1, slot: 1, econ: null,
      bpWeeks: "", bpWeeksSet: false, bpOutcome: "", bpKind: "", extendPrice: null
    };
  }

  /** t516u-clients #7: сердце «Целое» → «Ломтики» (жевалки не трогаем). */
  function normalizeHeartWhole_(list) {
    if (!Array.isArray(list)) return list;
    var changed = false;
    list.forEach(function (it) {
      if (!it) return;
      var main = String(it.main || it.name || "");
      var sub = String(it.sub || "").trim();
      if (!/сердц/i.test(main)) return;
      if (!/^цел/i.test(sub)) return;
      it.sub = "Ломтики";
      changed = true;
    });
    return changed;
  }

  function normalizeCardHeartFractions_() {
    if (!card) return false;
    var keys = ["basket", "basket2", "basketBp1", "basketBp2"];
    var any = false;
    keys.forEach(function (k) {
      if (normalizeHeartWhole_(card[k])) any = true;
    });
    return any;
  }

  function canSubs() {
    return ax().tabHas(access, "subsScreen") || ax().tabHas(access, "subDetailScreen");
  }
  function canCalc() { return ax().tabHas(access, "priceScreen.calc"); }
  function canPick() {
    return ax().tabHas(access, "priceScreen.pick") && ax().tabHas(access, "templatesScreen.ai");
  }

  function segs(acc) {
    var prev = access;
    if (acc) access = acc;
    var list = [];
    if (canSubs()) {
      // cabinet-login-h1: заявки новых клиентов, внутренний ID только для команды. live v71125407.
      list.push({ id: "pp", label: "ПП" }, { id: "afk", label: "АФК" }, { id: "bp", label: "БП" }, { id: "survey", label: "Опросник" }, { id: "leads", label: "Заявки" });
    }
    access = prev || access;
    if (acc) access = acc;
    return list;
  }

  function sheetOf(id) {
    if (id === "afk") return "АФК";
    if (id === "bp") return "БП";
    return "ПП";
  }

  function W() { return root.BoinyaBpWeeks; }

  function geoLib_() { return root.BoinyaWishesGeo; }

  function staffWishes_(raw) {
    var base = W() ? W().strip(P().stripPpMetaFromWishes_(raw || "")) : P().stripPpMetaFromWishes_(raw || "");
    var G = geoLib_();
    if (!G || !G.peel) return base;
    return G.peel(base).text;
  }

  function serviceGeoOf_(raw, extra) {
    if (extra && extra.lat != null && extra.lon != null) {
      return { lat: Number(extra.lat), lon: Number(extra.lon), yandexUrl: extra.yandexUrl || "" };
    }
    var G = geoLib_();
    if (!G || !G.peel) return null;
    return G.peel(raw || "").geo;
  }

  function tid() {
    try {
      var u = api().telegramUser();
      return String((u && u.id) || "");
    } catch (e) { return ""; }
  }

  function ymdPlusDaysLocal_(ymd, days) {
    var d;
    if (ymd && /^\d{4}-\d{2}-\d{2}/.test(ymd)) {
      var p = String(ymd).slice(0, 10).split("-");
      d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    } else d = new Date();
    d.setDate(d.getDate() + (Number(days) || 0));
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function isRetailMarkedSub_(s) {
    if (!s) return false;
    var segm = String(s.segment || "").trim().toUpperCase();
    var sheet = String(s.sheet || "").trim().toUpperCase();
    var st = String(s.status || s.ppStatus || s.stage || "").trim().toUpperCase();
    if (segm === "Р" || segm === "R" || segm === "РОЗНИЦА" || segm === "RETAIL") return true;
    if (sheet === "Р" || sheet === "R" || sheet === "РОЗНИЦА" || sheet === "RETAIL") return true;
    if (st === "Р" || st === "R" || /^РОЗНИЦ/.test(st) || st === "RETAIL") return true;
    return false;
  }

  function igHandleFromSubNick_(raw) {
    var s = String(raw || "").trim();
    if (!s) return "";
    var m = s.match(/@([A-Za-z0-9._]{2,30})/);
    if (m) return m[1];
    var bare = s.replace(/^@+/, "").trim();
    if (/^[A-Za-z0-9._]{2,30}$/.test(bare) && /[A-Za-z]/.test(bare)) return bare;
    var tokens = s.split(/[\s|/·•,()]+/).filter(Boolean);
    var i;
    for (i = 0; i < tokens.length; i++) {
      var t = String(tokens[i] || "").replace(/^@+/, "");
      if (/^[A-Za-z0-9._]{2,30}$/.test(t) && /[A-Za-z]/.test(t)) return t;
    }
    return "";
  }

  function groupBpSubscriptions_(list) {
    var byNick = Object.create(null);
    var order = [];
    (list || []).forEach(function (s) {
      var nick = String(s.nick || s.label || "").trim();
      var ig = igHandleFromSubNick_(s.nick) || igHandleFromSubNick_(s.label);
      var key = String(ig || nick).toUpperCase().replace(/[._]/g, "") || ("#" + (s.subId || Math.random()));
      if (!byNick[key]) {
        byNick[key] = Object.assign({}, s, {
          basketBp1: s.basketBp1 || ((/БП1/.test(String(s.status || ""))) ? (s.basket || []) : []),
          basketBp2: s.basketBp2 || ((/БП2/.test(String(s.status || ""))) ? (s.basket || []) : [])
        });
        order.push(key);
      } else {
        var cur = byNick[key];
        var st = String(s.status || "");
        if (/БП1/.test(st) && (s.basket || s.basketBp1)) cur.basketBp1 = s.basketBp1 || s.basket || cur.basketBp1;
        if (/БП2/.test(st) && (s.basket || s.basketBp2)) cur.basketBp2 = s.basketBp2 || s.basket || cur.basketBp2;
        if (s.surveyBp2Due) cur.surveyBp2Due = s.surveyBp2Due;
        if (s.surveyFinalDue) cur.surveyFinalDue = s.surveyFinalDue;
        if (s.ownerTelegramId) cur.ownerTelegramId = s.ownerTelegramId;
        if (s.ownerName) cur.ownerName = s.ownerName;
        if (Number(s.bpWeeks) === 1) cur.bpWeeks = 1;
        if (s.bpOutcome) cur.bpOutcome = s.bpOutcome;
        if (s.wishes) cur.wishes = (cur.wishes ? cur.wishes + "\n" : "") + s.wishes;
        var rankIn = /ФИНАЛ/i.test(st) ? 3 : (/БП2/.test(st) ? 2 : (/БП1/.test(st) ? 1 : 0));
        var rankCur = /ФИНАЛ/i.test(String(cur.status || "")) ? 3 : (/БП2/.test(String(cur.status || "")) ? 2 : (/БП1/.test(String(cur.status || "")) ? 1 : 0));
        if (rankIn > rankCur) cur.status = st;
        else if (st && !cur.status) cur.status = st;
      }
    });
    return order.map(function (k) { return byNick[k]; });
  }

  function monthN(raw) {
    return P() && P().monthDeliveriesN_ ? P().monthDeliveriesN_(raw) : Math.max(1, Number(raw) || 1);
  }

  function delivLine(raw) {
    var n = monthN(raw);
    return "Доставка 9×" + n + " = " + (9 * n) + " р";
  }

  function paintDelivLine(raw) {
    var line = document.getElementById("cxDelivLine");
    if (line) line.textContent = delivLine(raw);
  }

  /** Любой коэффициент 1–5; точка или запятая. Пустое/битое → 2.6. */
  function parsePpCoefInput_(raw, fallback) {
    var fb = Number(String(fallback != null ? fallback : PP_COEF_DEFAULT).replace(",", "."));
    if (!isFinite(fb) || fb <= 0) fb = 2.6;
    var s = String(raw == null ? "" : raw).trim().replace(",", ".");
    var v = Number(s);
    if (!isFinite(v) || v <= 0) v = fb;
    if (v < PP_COEF_MIN) v = PP_COEF_MIN;
    if (v > PP_COEF_MAX) v = PP_COEF_MAX;
    return String(Math.round(v * 1000) / 1000);
  }

  /** Эффективный coef для UI/расчёта: не задан → 2.6. */
  function effectivePpCoef_(raw) {
    return parsePpCoefInput_(raw, PP_COEF_DEFAULT);
  }

  function coefMatchesPreset_(coef, preset) {
    var a = Number(String(coef || "").replace(",", "."));
    var b = Number(preset);
    return isFinite(a) && isFinite(b) && Math.abs(a - b) < 0.0005;
  }

  var coefSoftTimer = 0;

  function applyPpCoef_(raw, opts) {
    opts = opts || {};
    var soft = !!opts.soft;
    var fallback = opts.fallback != null ? opts.fallback : (price.coef || (card && card.coef) || PP_COEF_DEFAULT);
    var typed = String(raw == null ? "" : raw).trim();
    /*
     * Смена M (чип или поле): сырьё только liveCalc/priceCostsPp.
     * Invert от указанной (144.63@3 → S≈29.5 → снова 144.63) запрещён — иначе
     * ручной ввод «3» без чипа залипает на недооценённой цене.
     * soft = input (debounce); hard = change/blur. marker pp-card-price-recalc-h6
     */
    var prevCoef = card && card.sheet === "ПП" ? card.coef : price.coef;
    if (soft) {
      if (!typed) return false;
      if (/[.,]$/.test(typed)) return true;
      var softN = Number(typed.replace(",", "."));
      if (!isFinite(softN) || softN <= 0) return false;
      if (softN < PP_COEF_MIN || softN > PP_COEF_MAX) return true;
      var softNext = String(Math.round(softN * 1000) / 1000);
      if (view === "card" && card && card.sheet === "ПП") {
        ensureCardRawCostBeforeCoefChange_(prevCoef, softNext);
      }
      price.coef = softNext;
      if (softN === 2.6) price.scheme = "RAW26";
      if (card) {
        card.coef = softNext;
        card.coefTouched = true;
        if (softN === 2.6) card.scheme = "RAW26";
      }
      /* Debounce soft: не дёргать live на каждый полуввод «2,». */
      if (view === "card" && card && card.sheet === "ПП") {
        clearTimeout(coefSoftTimer);
        coefSoftTimer = setTimeout(function () {
          scheduleCardPpRecalc_();
        }, 180);
      } else {
        schedulePpMessage();
      }
      return true;
    }
    clearTimeout(coefSoftTimer);
    var next = parsePpCoefInput_(typed, fallback);
    if (view === "card" && card && card.sheet === "ПП") {
      ensureCardRawCostBeforeCoefChange_(prevCoef, next);
    }
    var before = Number(String(typed).replace(",", "."));
    if (isFinite(before) && before > 0 && (before < PP_COEF_MIN || before > PP_COEF_MAX)) {
      sh().toast("Коэффициент от 1 до 5");
    }
    price.coef = next;
    if (Number(next) === 2.6) price.scheme = "RAW26";
    if (card) {
      card.coef = next;
      card.coefTouched = true;
      if (Number(next) === 2.6) card.scheme = "RAW26";
    }
    schedulePpMessage();
    return true;
  }

  function coefInterestBlock_(coef) {
    /* t516u-clients #9: всегда все 5 ступеней + разница в рублях. */
    /* price-basis-interest-h1: шкала от фактического себеса (fact.rawCost / factRawCost). */
    var lib = root.BoinyaCoefInterest;
    if (!lib || !lib.html) return "";
    var fact = null;
    var turn = 0;
    if (view === "card" && card && card.sheet === "ПП") {
      fact = card.econ || null;
      turn = Number(String(card.statedCost || card.calcFactCost || "").replace(",", ".")) || 0;
      if (!(turn > 0) && fact && fact.factCost != null) turn = Number(fact.factCost) || 0;
    } else if (view === "calc" || seg === "calc") {
      fact = (price && price._lastFact) || null;
      turn = Number(price && price.subTotal) || Number(price && price.fact) || 0;
      if (!(turn > 0) && fact && fact.factCost != null) turn = Number(fact.factCost) || 0;
      /* price-basis-interest-h1: розница — оборот = сумма заказа, себес = факт. */
      if (price && price.mode === "retail") {
        turn = Number(price.fact) || turn;
      }
    }
    if (!fact && !(turn > 0)) return "";
    if (fact && !fact.deliveriesN) {
      fact = Object.assign({}, fact, {
        deliveriesN: view === "card" && card ? monthN(card.deliveries) : monthN(price && price.deliveriesN)
      });
    }
    return lib.html(turn, fact || 0, esc);
  }

  function coefBlockHtml_(coef) {
    var shown = effectivePpCoef_(coef);
    var html = '<p class="b-lbl">Коэффициент</p><div class="b-row">';
    PP_COEF_PRESETS.forEach(function (v) {
      html += '<button type="button" class="b-chip' + (coefMatchesPreset_(shown, v) ? " b-chip--on" : "") + '" data-act="cl-coef" data-v="' + v + '">' + v + "</button>";
    });
    html += "</div>";
    html += field("cxCoef", shown, "свой, напр. 2.4", 'inputmode="decimal"');
    html += '<p class="b-note">По умолчанию 2.6. Свой: от 1 до 5, точка или запятая. Заготовки — быстрый выбор.</p>';
    /* price-basis-interest-h1: якорь для живого обновления шкалы. */
    html += '<div id="cxInterest">' + coefInterestBlock_(coef) + "</div>";
    return html;
  }

  function field(id, value, placeholder, extra) {
    return '<label class="b-field"><input class="b-field__input" id="' + id + '" data-k="' + id + '" value="' + esc(value || "") + '" placeholder="' + esc(placeholder || "") + '" ' + (extra || "") + "></label>";
  }

  function area(id, value, placeholder) {
    return '<label class="b-field b-field--area"><textarea class="b-field__input" id="' + id + '" data-k="' + id + '" placeholder="' + esc(placeholder || "") + '">' + esc(value || "") + "</textarea></label>";
  }

  function segBar() {
    var items = segs(access);
    if (!items.length) return "";
    return '<div class="b-seg" style="margin-bottom:16px">' + items.map(function (s) {
      return '<button type="button" class="b-seg__item' + (s.id === seg ? " b-seg__item--on" : "") + '" data-act="cseg" data-seg="' + s.id + '">' + esc(s.label) + "</button>";
    }).join("") + "</div>";
  }

  function actions(html) {
    return '<div class="nx-actions" style="margin-top:12px">' + html + "</div>";
  }

  function activeBasket() {
    if (view === "card" && card) {
      if (card.sheet === "БП") return card.basketBp1;
      if (Number(card.deliveries) >= 2 && card.slot === 2) return card.basket2;
      return card.basket;
    }
    return price.baskets[price.activeDog] || [];
  }

  function setActiveBasket(list) {
    if (view === "card" && card) {
      if (card.sheet === "БП") card.basketBp1 = list;
      else if (Number(card.deliveries) >= 2 && card.slot === 2) card.basket2 = list;
      else card.basket = list;
      return;
    }
    price.baskets[price.activeDog] = list;
  }

  function lineUnit(it) {
    var name = it.main || it.name || "";
    if (eng() && eng().unitForItem) return eng().unitForItem(it.cat, name);
    return it.cat === "chew" ? "шт" : "гр";
  }

  function lineTitle(it) {
    var raw = it.main || it.name || "";
    var name = (eng() && eng().prettyProductName) ? eng().prettyProductName(raw) : raw;
    var igName = root.BoinyaIgLabels && root.BoinyaIgLabels.shownProductName;
    if (igName && !/^крошк/i.test(raw)) name = igName(raw) || name;
    var sub = String(it.sub || "").trim();
    if (!sub) return name;
    if (it.cat === "crumb" || /^крошк/i.test(sub) || /^крошк/i.test(raw)) return name + " · " + sub;
    var word = eng() && eng().humanFraction ? eng().humanFraction(raw, sub) : "";
    return name + " · " + (word || sub);
  }

  function linePiece_(it) {
    var unit = lineUnit(it);
    return it.cat === "chew" || it.cat === "chews" || unit === "шт";
  }

  function lineGramHtml_(it, i, act) {
    if (linePiece_(it) || !root.BoinyaOrders || !root.BoinyaOrders.gramQtyHtml) return "";
    var mix = root.BoinyaCrumbMix;
    var srcs = (it.sources || []).filter(function (s) { return s && (s.name || s.main); });
    if (mix && mix.isCrumb(it) && srcs.length >= 2) return "";
    var val = it.val != null ? it.val : it.value;
    return root.BoinyaOrders.gramQtyHtml(act, val, lineUnit(it), ' data-i="' + i + '"');
  }

  function lineHtml(it, i) {
    var val = it.val != null ? it.val : it.value;
    var mix = root.BoinyaCrumbMix;
    var body;
    /* Состав на карточке — текстом; граммы правятся через +Позиция / deep.
       Цена от coef обновляется отдельно (coefBlock на основной карточке). */
    var grams = view === "card" ? "" : lineGramHtml_(it, i, "cl-gqty");
    if (mix && mix.isCrumb(it) && mix.rowHtml) {
      body = '<div class="b-grow">' + mix.rowHtml(it, function (name) {
        return (eng() && eng().prettyProductName) ? eng().prettyProductName(name) : name;
      }) + "</div>";
    } else if (grams) {
      body = '<span class="b-grow">' + esc(lineTitle(it)) + "</span>";
    } else {
      body = '<span class="b-grow">' + esc(lineTitle(it) + " · " + (val || 0) + " " + lineUnit(it)) + "</span>";
    }
    return '<div class="b-row" style="margin-top:6px">' + body + grams +
      '<button type="button" class="b-chip" data-act="cl-del-line" data-i="' + i + '">Удалить</button></div>';
  }

  function basketBlock() {
    var list = activeBasket();
    var html = '<p class="b-lbl">Состав</p>';
    if (!list.length) html += '<p class="b-note">Пока пусто.</p>';
    else html += list.map(lineHtml).join("");
    html += actions(
      '<button type="button" class="b-btn b-btn--sec" data-act="cl-add">+ Позиция</button>' +
      '<button type="button" class="b-btn b-btn--sec" data-act="cl-clear">Очистить</button>'
    );
    return html;
  }

  async function loadPeople() {
    if (people.length) return;
    try {
      var res = await api().apiGet({ action: "listAccess" }, { timeoutMs: 15000, cacheTtlMs: 60000 });
      people = (res && (res.people || res.items)) || [];
    } catch (e) { people = []; }
  }

  function ownerOptions(selected) {
    var html = '<option value="">— выберите —</option>';
    people.forEach(function (p) {
      var id = String(p.telegramId || "");
      if (!id) return;
      var name = p.name || id;
      html += '<option value="' + esc(id) + '"' + (id === String(selected || "") ? " selected" : "") + ">" + esc(name) + "</option>";
    });
    return html;
  }

  function sheetKey_(s) {
    var sh = String((s && (s.sheet || s.segment)) || "").trim().toUpperCase();
    if (sh === "BP") return "БП";
    return sh;
  }

  function filteredSubs() {
    var q = String(search || "").trim().toLowerCase();
    var sheet = sheetOf(seg);
    var rows = subs.filter(function (s) { return sheetKey_(s) === sheet; });
    if (sheet === "БП") {
      rows = rows.filter(function (s) { return !isRetailMarkedSub_(s); });
      rows = groupBpSubscriptions_(rows);
      /* t516u-clients #10: активные + «завершён» <7д; ≥7д → Завершённые; отказ отдельно. */
      rows = rows.filter(function (s) {
        if (!W() || !W().archiveBucket) {
          var o = W() ? W().outcomeOf(s.bpOutcome) : "";
          return o !== "refuse" && o !== "done";
        }
        var bucket = W().archiveBucket(enrichBpRow_(s));
        return bucket === "active";
      });
    }
    if (q) {
      rows = rows.filter(function (s) {
        return String(s.nick || "").toLowerCase().indexOf(q) >= 0 || String(s.label || "").toLowerCase().indexOf(q) >= 0;
      });
    }
    return rows;
  }

  function enrichBpRow_(s) {
    s = s || {};
    if ((!s.bpOutcome || !s.bpDoneAt || !s.bpKind) && W() && W().parseWishes) {
      var p = W().parseWishes(s.wishes || "");
      return Object.assign({}, s, {
        bpOutcome: s.bpOutcome || p.bpOutcome || "",
        bpDoneAt: s.bpDoneAt || p.bpDoneAt || "",
        bpKind: s.bpKind || p.bpKind || "",
        bpWeeks: s.bpWeeks != null && s.bpWeeks !== "" ? s.bpWeeks : p.bpWeeks
      });
    }
    return s;
  }

  function bpArchiveRows_(kind) {
    var rows = groupBpSubscriptions_(subs.filter(function (s) {
      return sheetKey_(s) === "БП" && !isRetailMarkedSub_(s);
    }));
    return rows.filter(function (s) {
      var row = enrichBpRow_(s);
      if (!W() || !W().archiveBucket) {
        var o = W() ? W().outcomeOf(row.bpOutcome) : "";
        return o === kind;
      }
      return W().archiveBucket(row) === kind;
    });
  }

  function subDropKey_(s) {
    s = s || {};
    var sheet = String(s.sheet || s.segment || "").trim();
    var id = String(s.subId || "").trim();
    var nick = String(s.nick || s.label || "").trim().toUpperCase();
    return sheet + "|" + (id || nick);
  }

  function withoutDropped_(list) {
    return (list || []).filter(function (s) {
      return !droppedSubs[subDropKey_(s)];
    });
  }

  function dropSub_(s) {
    if (!s) return;
    var sheet = String(s.sheet || s.segment || "").trim();
    var nick = String(s.nick || s.label || "").trim().toUpperCase();
    var id = String(s.subId || "").trim();
    if (id) droppedSubs[sheet + "|" + id] = 1;
    if (nick) droppedSubs[sheet + "|" + nick] = 1;
    subs = withoutDropped_(subs);
  }

  async function loadSubs(force, attempt) {
    subsLoading = true;
    subsError = "";
    var params = { action: "listSubscriptions" };
    if (force) { params.force = "1"; params._ = String(Date.now()); }
    try {
      var res = await api().apiGet(params, { timeoutMs: force ? 28000 : 22000, cacheTtlMs: force ? 0 : 30000 });
      if (!res || res.status !== "success") throw new Error((res && (res.message || res.detail)) || "CRM не ответила");
      subs = withoutDropped_(Array.isArray(res.subscriptions) ? res.subscriptions : []);
      subsLoading = false;
      subsError = "";
    } catch (e) {
      if (!force && !attempt) return loadSubs(false, 1);
      subsLoading = false;
      subsError = (e && e.message) || "Не удалось загрузить";
      if (!subs.length && force) sh().toast(subsError);
    }
  }

  async function loadSurveys() {
    surveysLoading = true;
    try {
      var res = await api().apiGet({ action: "listSurvey", activeOnly: "1" }, { timeoutMs: 45000, cacheTtlMs: 0 });
      surveys = (res && res.items) || [];
    } finally {
      surveysLoading = false;
    }
  }

  function paintList() {
    var rows = filteredSubs();
    var html = segBar();
    html += ppTotalsHtml();
    html += '<div class="b-row" style="margin-bottom:8px">' +
      '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="cl-refresh">Обновить</button>' +
      '<span class="b-note" style="margin:0">' + rows.length + "</span></div>";
    html += field("cxSearch", search, "Поиск по нику");
    if (seg === "bp") {
      html += actions(
        '<button type="button" class="b-btn b-btn--sec" data-act="cl-bp-add">+ Клиент БП</button>' +
        '<button type="button" class="b-btn b-btn--sec" data-act="cl-edit-mode">' + (editMode ? "Готово" : "Редактировать") + "</button>"
      );
      if (editMode) {
        html += '<button type="button" class="b-btn b-btn--sec" data-act="cl-del-picked" style="margin-top:8px">Удалить выбранных</button>';
      }
      if (showBpForm) html += bpForm();
    }
    if (subsLoading && !subs.length) html += sh().skeleton(4);
    else if (subsError && !subs.length) html += sh().errorBox({ title: "Не удалось загрузить", text: subsError, act: "cl-refresh" });
    else if (!rows.length) html += '<p class="b-note">В этом списке пусто.</p>';
    function renderSubRow_(s, i) {
      var key = String(s.subId || s.nick || i);
      var mark = editMode
        ? '<button type="button" class="b-chip' + (picked[key] ? " b-chip--on" : "") + '" data-act="cl-pick" data-key="' + esc(key) + '">' + (picked[key] ? "Выбран" : "Выбрать") + "</button>"
        : "";
      var who = String(s.label || s.nick || "Без ника").split(/\s*[·•]\s*/);
      var dog = who[0] || s.nick || "Без ника";
      var nick = who[1] || "";
      return '<button type="button" class="row" data-act="cl-open" data-nick="' + esc(s.nick || "") + '" data-sub="' + esc(s.subId || "") + '" data-sheet="' + esc(s.sheet || sheetOf(seg)) + '">' +
        '<span class="avatar" aria-hidden="true">' + esc(String(dog).slice(0, 1).toUpperCase()) + "</span>" +
        '<span class="who"><span class="name">' + esc(dog) + "</span>" +
        (nick ? '<span class="sub">' + esc(nick) + "</span>" : "") +
        (s.phone ? '<span class="sub">' + esc(s.phone) + "</span>" : "") +
        "</span>" +
        (function () {
          var pill = "";
          if (seg === "bp" && W() && W().listLabel) pill = W().listLabel(s.status, s.bpOutcome, s.bpKind);
          else if (seg === "bp") pill = "БП";
          else pill = s.status || "";
          return pill ? '<span class="pill pill--ok">' + esc(pill) + "</span>" : "";
        })() +
        mark + "</button>";
    }
    html += '<div class="b-list">';
    rows.forEach(function (s, i) { html += renderSubRow_(s, i); });
    html += "</div>";
    if (seg === "bp") {
      var doneRows = bpArchiveRows_("done");
      var refuseRows = bpArchiveRows_("refuse");
      if (doneRows.length) {
        html += '<p class="b-lbl" style="margin-top:16px">Завершённые</p><div class="b-list">';
        doneRows.forEach(function (s, i) { html += renderSubRow_(s, "d" + i); });
        html += "</div>";
      }
      if (refuseRows.length) {
        html += '<p class="b-lbl" style="margin-top:16px">Отказ</p><div class="b-list">';
        refuseRows.forEach(function (s, i) { html += renderSubRow_(s, "r" + i); });
        html += "</div>";
      }
    }
    if (showBpForm) {
      sh().dock('<div class="nx-actions"><button type="button" class="b-btn b-btn--sec" data-act="cl-bp-cancel">Отмена</button>' +
        '<button type="button" class="b-btn b-btn--main" data-act="cl-bp-save">Сохранить</button></div>');
    } else sh().dock("");
    sh().main(html);
    if (focusNick) {
      var btn = document.querySelector('[data-act="cl-open"][data-nick="' + focusNick.replace(/"/g, "") + '"]');
      if (btn) { focusNick = ""; btn.click(); }
    }
  }

  function bpForm() {
    /* t516u-clients #10: бесплатный / по себесу; без пожеланий; опросник +4 дня. */
    /* GB-50: источник клиента для CAC */
    return '<article class="b-card" style="margin-top:12px">' +
      '<p class="b-lbl">Новый клиент БП</p>' +
      field("cxBpNick", "", "Ник") +
      '<p class="b-lbl">Тип БП</p><div class="b-seg">' +
      '<button type="button" class="b-seg__item b-seg__item--on" data-act="cl-bp-kind" data-k="free">Бесплатный</button>' +
      '<button type="button" class="b-seg__item" data-act="cl-bp-kind" data-k="cost">По себестоимости</button></div>' +
      '<input type="hidden" id="cxBpKind" value="free">' +
      '<p class="b-lbl">Источник</p><label class="b-field"><select class="b-field__input" id="cxBpSource">' +
      '<option value="">не выбран</option>' +
      '<option value="Реклама">Реклама</option>' +
      '<option value="Instagram без рекламы">Instagram без рекламы</option>' +
      '<option value="Сарафан">Сарафан</option>' +
      '<option value="Партнёр">Партнёр</option>' +
      "</select></label>" +
      '<p class="b-lbl">Дата опросника</p>' + field("cxBpDate", ymdPlusDaysLocal_("", 4), "", 'type="date"') +
      '<p class="b-lbl">Менеджер</p><label class="b-field"><select class="b-field__input" id="cxBpOwner" data-k="cxBpOwner">' + ownerOptions("") + "</select></label>" +
      field("cxBpAddress", "", "Адрес") +
      field("cxBpPhone", "", "Телефон") +
      "</article>";
  }

  function paintSurvey() {
    /* t516u-clients #3/#10: без «Сохранить отв.»; опросник на менеджере карточки БП. */
    var rows = surveys.filter(function (it) {
      var st = String((it && it.status) || "").toLowerCase();
      return st !== "sent" && st !== "done" && st !== "cancelled" && st !== "canceled";
    });
    var html = segBar();
    html += actions(
      '<button type="button" class="b-btn b-btn--sec" data-act="cl-sv-add">+ Опросник</button>' +
      '<button type="button" class="b-btn b-btn--sec" data-act="cl-edit-mode">' + (editMode ? "Готово" : "Удалить выбранных") + "</button>"
    );
    if (editMode) html += '<button type="button" class="b-btn b-btn--sec" data-act="cl-sv-del" style="margin-top:8px">Удалить выбранных</button>';
    if (showSurveyForm) {
      html += '<article class="b-card" style="margin-top:12px"><p class="b-lbl">Новый опросник</p>' +
        field("cxSvNick", "", "Ник") +
        '<p class="b-note">Напоминание менеджеру карточки БП</p>' +
        field("cxSvDue", ymdPlusDaysLocal_("", 4), "", 'type="date"') +
        "</article>";
    }
    rows.forEach(function (it, i) {
      var id = String(it.id || i);
      var phase = W() && W().surveyPhase ? W().surveyPhase(it) : "week1";
      var phaseLab = W() && W().surveyKindLabel ? W().surveyKindLabel(phase) : "Опросник БП";
      var choices = W() && W().surveyChoices ? W().surveyChoices(phase) : [];
      var choiceBtns = choices.map(function (c) {
        return '<button type="button" class="b-btn b-btn--sec" data-act="cl-sv-choice" data-i="' + i + '" data-choice="' + esc(c.id) + '">' + esc(c.label) + "</button>";
      }).join("");
      html += '<article class="b-card" style="margin-top:8px">' +
        (editMode ? '<button type="button" class="b-chip' + (picked[id] ? " b-chip--on" : "") + '" data-act="cl-pick" data-key="' + esc(id) + '">' + (picked[id] ? "Выбран" : "Выбрать") + "</button>" : "") +
        '<p class="b-li__title" style="margin:8px 0 0">' + esc(it.nick || "Без ника") + "</p>" +
        '<p class="b-note">' + esc(phaseLab + " · " + (it.dueDate || "") + (it.ownerName ? (" · " + it.ownerName) : "")) + "</p>" +
        actions(
          choiceBtns +
          '<button type="button" class="b-btn b-btn--sec" data-act="cl-sv-st" data-i="' + i + '" data-st="sent">Отправлено</button>' +
          '<button type="button" class="b-btn b-btn--sec" data-act="cl-sv-st" data-i="' + i + '" data-st="cancelled">Отмена</button>'
        ) + "</article>";
    });
    if (surveysLoading && !rows.length) html += sh().skeleton(3);
    else if (!rows.length) html += '<p class="b-note">Опросников нет.</p>';
    if (showSurveyForm) {
      sh().dock('<div class="nx-actions"><button type="button" class="b-btn b-btn--sec" data-act="cl-sv-cancel">Отмена</button>' +
        '<button type="button" class="b-btn b-btn--main" data-act="cl-sv-save">Сохранить</button></div>');
    } else sh().dock("");
    sh().main(html);
  }

  function packsHtml(prefix, counts, keys) {
    var html = '<div class="b-row">';
    keys.forEach(function (k) {
      html += '<label class="b-field b-grow"><span class="b-note">' + esc(k[1]) + '</span><input class="b-field__input" data-k="' + prefix + k[0] + '" value="' + esc(counts[k[0]] || 0) + '" inputmode="numeric"></label>';
    });
    html += "</div>";
    return html;
  }

  function fracHtml(prefix, fr) {
    /* t516u-clients #8: сетка с nowrap-подписями — не ломать «Ломтики…» по буквам. */
    var keys = [["slices", "Ломтики"], ["strips", "Полоски"], ["large", "Крупное"], ["medium", "Среднее"], ["small", "Мелкое"], ["extraSmall", "Очень мелкое"]];
    var html = '<div class="nx-frac-rates">';
    keys.forEach(function (k) {
      html += '<label class="nx-frac-rate"><span class="nx-frac-rate__lab">' + esc(k[1]) + '</span>' +
        '<input class="b-field__input" data-k="' + prefix + k[0] + '" value="' + esc((fr && fr[k[0]]) || 0) + '" inputmode="numeric"></label>';
    });
    html += "</div>";
    return html;
  }

  function groupBox(title, inner) {
    return '<section class="nx-group"><h2>' + esc(title) + "</h2>" + inner + "</section>";
  }

  function splitAddr(raw) {
    var parsed = eng() && eng().parseDeliveryAddress ? eng().parseDeliveryAddress(raw || "") : null;
    return {
      street: (parsed && parsed.street) || raw || "",
      entrance: (parsed && parsed.entrance) || "",
      floor: (parsed && parsed.floor) || "",
      flat: (parsed && parsed.flat) || ""
    };
  }

  function joinAddr() {
    if (!card) return;
    if (eng() && eng().composeDeliveryAddress) {
      card.address = eng().composeDeliveryAddress(card.addrStreet, card.addrEntrance, card.addrFloor, card.addrFlat);
    } else {
      card.address = [card.addrStreet, card.addrEntrance, card.addrFloor, card.addrFlat].filter(Boolean).join(", ");
    }
  }

  /** t516u-clients #1: месячный оборот ПП = одна цена подписки, не сумма двух отгрузок и не ×N. */
  function subMonthlyTurnover_(s) {
    if (!s) return 0;
    var turn = Number(s.turnover);
    if (isFinite(turn) && turn > 0) return turn;
    var stated = Number(String(s.statedCost != null ? s.statedCost : "").replace(",", "."));
    if (isFinite(stated) && stated > 0) return stated;
    var client = Number(s.clientPrice);
    if (isFinite(client) && client > 0) return client;
    var fact = Number(String(s.factCost != null ? s.factCost : "").replace(",", "."));
    if (isFinite(fact) && fact > 0) return fact;
    return 0;
  }

  function ppListTotals_(list) {
    var seen = {};
    var turnover = 0;
    var cost = 0;
    var costKnown = false;
    var n = 0;
    (list || []).forEach(function (s) {
      if (String((s && s.sheet) || "") !== "ПП") return;
      var id = String((s && s.subId) || "").trim();
      var key = id ? ("id:" + id.toUpperCase()) : ("row:" + String((s && s.rowIndex) || "") + "|" + String((s && s.nick) || "").toUpperCase());
      if (seen[key]) return;
      seen[key] = true;
      n++;
      turnover += subMonthlyTurnover_(s);
      if (s.cost != null && s.cost !== "") {
        costKnown = true;
        cost += Number(s.cost) || 0;
      }
    });
    turnover = Math.round(turnover * 100) / 100;
    cost = costKnown ? Math.round(cost * 100) / 100 : null;
    return {
      clients: n,
      turnover: turnover,
      cost: cost,
      income: cost == null ? null : Math.round((turnover - cost) * 100) / 100
    };
  }

  var ppMoney = null;
  var ppMoneyState = "";

  function moneyFixed(v) {
    if (v == null) return "нет данных";
    return sh().money(v) + " BYN";
  }

  function finiteMoney_(v) {
    if (v == null || v === "" || !isFinite(Number(v))) return null;
    return Number(v);
  }

  /** Оборот листа ПП: ожидаемая цена подписки один раз (getStats.pp.expected).
   *  Не fact.ppRevenue и не statsScreen_().pp.turnover: то уже отвезено в этом месяце. */
  function ppMoneyFromStats_(res) {
    res = res || {};
    var pp = res.pp || {};
    var money = res.money || {};
    var turn = finiteMoney_(pp.expected);
    if (turn == null) turn = finiteMoney_(money.ppExpected);
    if (turn == null) turn = finiteMoney_(money.sheetTurnover);
    if (turn == null) turn = finiteMoney_(pp.turnover);
    if (turn == null) turn = finiteMoney_(money.ppTurnover);
    if (turn == null) return null;
    var cost = finiteMoney_(pp.cost);
    if (cost == null) cost = finiteMoney_(money.ppCost);
    var income = finiteMoney_(pp.clean);
    if (income == null) income = finiteMoney_(money.ppClean);
    if (income == null && cost != null) income = Math.round((turn - cost) * 100) / 100;
    return {
      turnover: turn,
      income: income,
      cost: cost,
      month: String(res.monthKey || "")
    };
  }

  async function loadPpMoney() {
    var lib = root.BoinyaStatsLogic;
    if (!lib || !lib.currentStatsMonthKey_) return;
    var mk = lib.currentStatsMonthKey_();
    if (ppMoney && ppMoney.month === mk && ppMoneyState === "ok") return;
    ppMoneyState = "load";
    try {
      var res = await api().apiGet(
        { action: "getStats", period: "month", month: mk },
        { timeoutMs: 28000, cacheTtlMs: 20000 }
      );
      if (!res || res.status !== "success") throw new Error("stats");
      var got = String(res.monthKey || "");
      if (got && got !== mk) throw new Error("month");
      ppMoney = ppMoneyFromStats_(res);
      ppMoneyState = ppMoney ? "ok" : "err";
    } catch (e) {
      ppMoney = null;
      ppMoneyState = "err";
    }
  }

  function ppTotalsHtml() {
    if (seg !== "pp") return "";
    var all = (subs || []).filter(function (s) { return String(s.sheet || "") === "ПП"; });
    if (!all.length && ppMoneyState !== "ok") return "";
    var fromStats = (ppMoneyState === "ok" && ppMoney && ppMoney.turnover != null) ? ppMoney : null;
    var fromList = all.length ? ppListTotals_(all) : null;
    /* t516u-clients #1: D1 statedCost один раз — источник оборота; себес/приход из stats если в списке нет cost. */
    var turn = null;
    var cost = null;
    var income = null;
    if (fromList && fromList.turnover > 0) turn = fromList.turnover;
    else if (fromStats) turn = fromStats.turnover;
    if (fromList && fromList.cost != null) cost = fromList.cost;
    else if (fromStats) cost = fromStats.cost;
    if (fromList && fromList.income != null && fromList.cost != null) income = fromList.income;
    else if (fromStats) income = fromStats.income;
    else if (turn != null && cost != null) income = Math.round((turn - cost) * 100) / 100;
    var wait = turn == null && ppMoneyState !== "ok" && ppMoneyState !== "err";
    return '<div class="nx-counters nx-pp-totals" style="margin:8px 0 12px">' +
      '<div class="nx-count"><b>' + esc(wait ? "…" : moneyFixed(turn)) + "</b><span>Оборот</span></div>" +
      '<div class="nx-count"><b>' + esc(wait ? "…" : moneyFixed(income)) + "</b><span>Приход</span></div>" +
      '<div class="nx-count"><b>' + esc(wait ? "…" : moneyFixed(cost)) + "</b><span>Себес</span></div>" +
      "</div>" +
      '<p class="b-note">Оборот = сумма цен подписок один раз (не ×N доставок). Сырьё/нарезка/пакеты/фракции — один раз; дважды только доставка.</p>';
  }

  function paintCard() {
    var c = card;
    var html = segBar();
    html += '<button type="button" class="nx-link" data-act="cl-back">← К списку</button>';
    /* t516u-clients #4: ник IG отдельно; пожелания в карточке не показываем (теги COEF/SCHEME остаются в фоне). */
    var clientFields = '<p class="b-lbl">Имя</p>' + field("cxLabel", c.label, "Имя") +
      '<p class="b-lbl">Ник</p>' + field("cxNick", c.nick, "Ник") +
      '<p class="b-lbl">Instagram</p>' + field("cxIgNick", c.igNick || "", "@ник") +
      '<p class="b-lbl">Телефон</p>' + field("cxPhone", c.phone, "Телефон") +
      '<p class="b-lbl">Адрес</p>' + field("cxAddress", c.addrStreet, "Адрес") +
      '<p class="b-lbl">Подъезд</p>' + field("cxEnt", c.addrEntrance, "Подъезд") +
      '<p class="b-lbl">Этаж</p>' + field("cxFl", c.addrFloor, "Этаж") +
      '<p class="b-lbl">Квартира</p>' + field("cxApt", c.addrFlat, "Квартира") +
      '<p class="b-lbl">Код домофона</p>' + field("cxDoor", c.doorCode, "Код");
    if (c.sheet === "БП") {
      clientFields += '<p class="b-lbl">Менеджер</p><label class="b-field"><select class="b-field__input" id="cxOwner" data-k="cxOwner">' + ownerOptions(c.ownerTelegramId) + "</select></label>";
    }
    html += groupBox("Клиент", clientFields);
    html += groupBox("Собака",
      '<p class="b-lbl">Кличка</p>' + field("cxDog", c.dogName, "Кличка") +
      '<p class="b-lbl">Порода</p>' + field("cxBreed", c.dogBreed, "Порода") +
      '<p class="b-lbl">Вес, кг</p>' + field("cxWeight", c.dogWeight, "кг"));
    var subFields = '<p class="b-lbl">Лист</p><p class="b-note">' + esc(c.sheet || "ПП") + "</p>" +
      (c.sheet === "БП"
        ? '<p class="b-lbl">Статус</p><p class="b-note">' + esc((W() && W().listLabel ? W().listLabel(c.status, c.bpOutcome, c.bpKind) : "БП")) + "</p>"
        : '<p class="b-lbl">Статус</p>' + field("cxStatus", c.status, "Статус")) +
      '<p class="b-lbl">Доставок</p>' + field("cxN", c.deliveries, "1", 'inputmode="numeric"') +
      (c.sheet === "ПП" ? '<p class="b-note" id="cxDelivLine">' + esc(delivLine(c.deliveries)) + "</p>" : "") +
      // publicId не заменяет subId: код выдаётся один раз, на карточке только для чтения.
      '<p class="b-lbl">Код</p><p class="b-note">' + esc(c.publicId || "—") + "</p>" +
      '<p class="b-lbl">ID</p>' + field("cxSubId", c.subId, "ID");
    if (c.sheet === "БП") {
      /* t516u-clients #10: без БП2/ФИНАЛ; один опросник + кнопка второй недели. */
      var wkLab = W() ? W().statusLabel(c.bpWeeks, c.bpOutcome, c.bpKind) : "";
      if (wkLab) subFields += '<p class="b-lbl">Итог</p><p class="b-note">' + esc(wkLab) + "</p>";
      if (c.bpKind) subFields += '<p class="b-lbl">Тип БП</p><p class="b-note">' + esc(c.bpKind === "cost" ? "по себестоимости" : "бесплатный") + "</p>";
      // GB-50: источник для CAC
      subFields += '<p class="b-lbl">Источник</p><label class="b-field"><select class="b-field__input" id="cxAcquireSource">' +
        '<option value="">не выбран</option>' +
        ["Реклама", "Instagram без рекламы", "Сарафан", "Партнёр"].map(function (opt) {
          return '<option value="' + esc(opt) + '"' + (String(c.acquireSource || "") === opt ? " selected" : "") + ">" + esc(opt) + "</option>";
        }).join("") +
        "</select></label>";
      subFields += '<p class="b-lbl">Дата опросника</p>' + field("cxSvF", c.surveyFinalDue || c.surveyBp2Due || "", "", 'type="date"');
    }
    html += groupBox("Подписка", subFields);
    var priceBits = "";
    if (c.sheet === "ПП" || c.sheet === "АФК") {
      if (Number(c.deliveries) >= 2) {
        priceBits += '<p class="b-lbl">Состав доставки</p><div class="b-seg">' +
          '<button type="button" class="b-seg__item' + (c.slot === 1 ? " b-seg__item--on" : "") + '" data-act="cl-slot" data-n="1">Доставка 1</button>' +
          '<button type="button" class="b-seg__item' + (c.slot === 2 ? " b-seg__item--on" : "") + '" data-act="cl-slot" data-n="2">Доставка 2</button></div>';
        if (c.sheet === "ПП") {
          /* t454u: тумблер ручного распределения ПП1/ПП2. */
          priceBits += '<label class="b-note" style="display:flex;align-items:center;gap:8px;margin-top:8px">' +
            '<input type="checkbox" id="cxManualDist" data-act="cl-manual-dist"' +
            (c.ppManualDist ? " checked" : "") + "> Ручное распределение</label>";
          if (!c.ppManualDist) {
            priceBits += '<p class="b-note">Авто: нечёт → в ПП1 на 1 больше; сумма 1+2 = месяц</p>';
          }
        }
      }
    }
    priceBits += basketBlock();
    if (c.sheet === "ПП") {
      /* Коэффициент на основной карточке (не только в «Глубоком») — иначе смена M «не видна». */
      priceBits += coefBlockHtml_(c.coef);
      priceBits += '<p class="b-lbl">Факт (расчёт)</p>' + field("cxFact", c.calcFactCost || c.factCost, "факт", "readonly");
      priceBits += '<p class="b-lbl">Указанная стоимость</p>' + field("cxStated", c.statedCost, "указанная");
      priceBits += '<p class="b-note" id="cxPriceCapNote">' + esc(c.priceCapNote || (c.scheme === "RAW26" ? "схема сырьё×coef + recover + 7.60×N" : "старая схема ×2.3+11+6N")) + "</p>";
      if (access && access.role === "owner") {
        priceBits += '<button type="button" class="b-btn b-btn--sec" data-act="cl-econ" style="margin-top:8px">Экономика</button>';
      }
      if (c.scheme !== "RAW26") {
        priceBits += '<button type="button" class="b-btn b-btn--sec" data-act="cl-migrate" style="margin-top:8px">Перевести на новую схему (сырьё×2.6)</button>';
      }
    }
    priceBits += '<button type="button" class="b-btn b-btn--sec" data-act="cl-deep" style="margin-top:8px">' + (deep ? "Свернуть" : "Глубокий редактор") + "</button>";
    html += groupBox("Состав и цена", priceBits);
    if (deep) html += deepHtml();
    var move = "";
    if (c.sheet === "ПП") move = '<button type="button" class="b-btn b-btn--sec" data-act="cl-move" data-to="АФК">Перенести в АФК</button>';
    if (c.sheet === "АФК") move = '<button type="button" class="b-btn b-btn--sec" data-act="cl-move" data-to="ПП">Вернуть в ПП</button>';
    html += actions(
      '<button type="button" class="b-btn b-btn--sec" data-act="cl-msg">Сообщение клиенту</button>' +
      move +
      '<button type="button" class="b-btn b-btn--sec" data-act="cl-delete">Удалить</button>'
    );
    if (c.sheet === "БП") {
      /* t516u-clients #10: убрать «Отметить контакт»; добавить «Вторая неделя». */
      var closed = W() && (W().outcomeOf(c.bpOutcome) === "done" || W().outcomeOf(c.bpOutcome) === "pp" || W().outcomeOf(c.bpOutcome) === "refuse");
      var bpActs = '<button type="button" class="b-btn b-btn--main" data-act="cl-to-pp">Переход → расчёт ПП</button>';
      if (!closed && Number(c.bpWeeks) !== 2) {
        bpActs += '<button type="button" class="b-btn b-btn--sec" data-act="cl-bp-week2">Вторая неделя</button>';
      }
      if (!closed) bpActs += '<button type="button" class="b-btn b-btn--sec" data-act="cl-bp-done">Завершён</button>';
      html += actions(bpActs);
    }
    sh().dock('<button type="button" class="b-btn b-btn--main" data-act="cl-save">Сохранить</button>');
    sh().main(html);
  }

  function deepHtml() {
    var coef = view === "card" ? card.coef : price.coef;
    /* На карточке ПП coef уже в основном блоке — в deep не дублируем (два #cxCoef ломают ввод). */
    var html = '<article class="b-card" style="margin-top:8px">';
    if (!(view === "card" && card && card.sheet === "ПП")) html += coefBlockHtml_(coef);
    html += '<p class="b-lbl">Пакеты У1–УП4</p>';
    var pc = (view === "card" ? card.packCounts : null) || { u1: price.packs.small, u2: price.packs.medium, u3: price.packs.large, up4: price.packs.legs };
    html += packsHtml("cxU", pc, [["u1", "У1"], ["u2", "У2"], ["u3", "У3"], ["up4", "УП4"]]);
    html += '<p class="b-lbl">Наценка фракций</p>' + fracHtml("cxF", view === "card" ? (card.fracs || price.fracs) : price.fracs);
    html += actions(
      '<button type="button" class="b-btn b-btn--sec" data-act="cl-recalc">Пересчитать цену</button>' +
      '<button type="button" class="b-btn b-btn--sec" data-act="cl-manual">Ручной ввод</button>' +
      '<button type="button" class="b-btn b-btn--sec" data-act="cl-clear">Очистить</button>' +
      '<button type="button" class="b-btn b-btn--sec" data-act="cl-deep">Свернуть</button>'
    );
    html += "</article>";
    return html;
  }

  // calc-cost-tab-h1: Себес — без N; доставка всегда 9 (N=1); без блока «Основа»
  function paintCostCalc_() {
    if (!price.packsManual) syncAutoPacks_();
    var html = '<button type="button" class="nx-link" data-act="price-back">← Назад</button>';
    html += '<p class="b-lbl">Режим</p><div class="b-seg">' +
      '<button type="button" class="b-seg__item" data-act="cl-mode" data-m="pp">Подписка</button>' +
      '<button type="button" class="b-seg__item" data-act="cl-mode" data-m="retail">Розница</button>' +
      '<button type="button" class="b-seg__item b-seg__item--on" data-act="cl-mode" data-m="cost">Себес</button></div>';
    html += '<p class="b-lbl">Собаки</p><div class="b-seg">' +
      '<button type="button" class="b-seg__item' + (price.dogCount === 1 ? " b-seg__item--on" : "") + '" data-act="cl-dogs" data-n="1">1</button>' +
      '<button type="button" class="b-seg__item' + (price.dogCount === 2 ? " b-seg__item--on" : "") + '" data-act="cl-dogs" data-n="2">2</button></div>';
    if (price.dogCount === 2) {
      html += '<div class="b-seg" style="margin-top:8px">' +
        '<button type="button" class="b-seg__item' + (price.activeDog === 1 ? " b-seg__item--on" : "") + '" data-act="cl-dog" data-n="1">' + esc(price.dogNames[1] || "Собака 1") + "</button>" +
        '<button type="button" class="b-seg__item' + (price.activeDog === 2 ? " b-seg__item--on" : "") + '" data-act="cl-dog" data-n="2">' + esc(price.dogNames[2] || "Собака 2") + "</button></div>";
    }
    html += field("cxDogName", price.dogNames[price.activeDog] || "", "Кличка");
    html += '<p class="b-lbl">Пакеты <span class="b-note" data-pack-byn>' + esc(rubShort_(packagesBynNow())) + " р</span></p>" + packsHtml("cxP", price.packs, [["small", "мал"], ["medium", "ср"], ["large", "бол"], ["legs", "ножк"]]);
    html += '<button type="button" class="b-btn b-btn--sec" data-act="cl-repack" style="margin-top:8px">Пересчитать пакеты</button>';
    html += basketBlock();
    html += '<p class="b-lbl">Чеклист Instagram</p>' + area("cxIg", price.ig, "Вставь список из Direct");
    html += actions('<button type="button" class="b-btn b-btn--sec" data-act="cl-ig">В состав</button><button type="button" class="b-btn b-btn--sec" data-act="cl-ig-clear">Очистить</button>');
    if (price.message) {
      html += '<article class="b-card" id="cxMsg" style="margin-top:12px;white-space:pre-wrap">' + esc(price.message) + "</article>";
    }
    html += '<div id="cxCalcTail" style="margin-top:8px">' +
      '<button type="button" class="b-btn b-btn--main" data-act="cl-cost-refresh">Пересчитать себес</button></div>';
    sh().dock("");
    sh().main(html);
  }

  function paintCalc() {
    if (!price.packsManual) syncAutoPacks_();
    // calc-cost-tab-h1: Себес — отдельный paint, ПП/розница ниже как на main
    if (price.mode === "cost") {
      paintCostCalc_();
      return;
    }
    var html = '<button type="button" class="nx-link" data-act="price-back">← Назад</button>';
    if (enroll && price.mode !== "retail") {
      html += '<article class="b-card" id="enrollCard"><p class="b-lbl">Внести в ПП</p>' +
        field("cxEnName", enroll.displayName, "Имя") +
        field("cxEnNick", enroll.nick, "Ник") +
        area("cxEnNote", enroll.note, "Примечание") +
        field("cxEnAddr", enroll.address, "Адрес") +
        field("cxEnPhone", enroll.phone, "Телефон") +
        field("cxEnN", enroll.deliveriesN, "N", 'inputmode="numeric"') +
        field("cxEnFact", enroll.fact, "Факт", 'inputmode="decimal"') +
        '<button type="button" class="b-btn b-btn--sec" data-act="cl-enroll-cancel" style="margin-top:8px">Отмена</button>' +
        "</article>";
    }
    html += '<p class="b-lbl">Режим</p><div class="b-seg">' +
      '<button type="button" class="b-seg__item' + (price.mode === "pp" ? " b-seg__item--on" : "") + '" data-act="cl-mode" data-m="pp">Подписка</button>' +
      '<button type="button" class="b-seg__item' + (price.mode === "retail" ? " b-seg__item--on" : "") + '" data-act="cl-mode" data-m="retail">Розница</button>' +
      // calc-cost-tab-h1: кнопка третьей вкладки (логика в paintCostCalc_)
      '<button type="button" class="b-seg__item" data-act="cl-mode" data-m="cost">Себес</button></div>';
    if (price.mode === "retail") {
      var retailNow = retailCalcChoice_(eng(), allItems(), price.retailDelivery);
      var feeLbl = Number(eng().PRICE_RETAIL_DELIVERY_BYN && eng().PRICE_RETAIL_DELIVERY_BYN()) || 9;
      if (!isFinite(feeLbl) || feeLbl === 15) feeLbl = 9;
      html += '<p class="b-lbl">Доставка</p><div class="b-seg">' +
        '<button type="button" class="b-seg__item' + (retailNow.mode === "free" ? " b-seg__item--on" : "") + '" data-act="cl-rdel" data-v="free">Нет</button>' +
        '<button type="button" class="b-seg__item' + (retailNow.mode === "paid" ? " b-seg__item--on" : "") + '" data-act="cl-rdel" data-v="paid">+' + esc(rubShort_(feeLbl)) + "</button>" +
        '<button type="button" class="b-seg__item' + (retailNow.mode === "plus15" ? " b-seg__item--on" : "") + '" data-act="cl-rdel" data-v="plus15">+15</button></div>' +
        '<p class="b-note">' + esc(retailNow.note) + "</p>";
      /* price-basis-interest-h1: шкала интереса в рознице от фактического себеса. */
      html += '<div id="cxInterest">' + coefInterestBlock_(price.coef) + "</div>";
    }
    html += '<p class="b-lbl">Собаки</p><div class="b-seg">' +
      '<button type="button" class="b-seg__item' + (price.dogCount === 1 ? " b-seg__item--on" : "") + '" data-act="cl-dogs" data-n="1">1</button>' +
      '<button type="button" class="b-seg__item' + (price.dogCount === 2 ? " b-seg__item--on" : "") + '" data-act="cl-dogs" data-n="2">2</button></div>';
    if (price.dogCount === 2) {
      html += '<div class="b-seg" style="margin-top:8px">' +
        '<button type="button" class="b-seg__item' + (price.activeDog === 1 ? " b-seg__item--on" : "") + '" data-act="cl-dog" data-n="1">' + esc(price.dogNames[1] || "Собака 1") + "</button>" +
        '<button type="button" class="b-seg__item' + (price.activeDog === 2 ? " b-seg__item--on" : "") + '" data-act="cl-dog" data-n="2">' + esc(price.dogNames[2] || "Собака 2") + "</button></div>";
    }
    html += field("cxDogName", price.dogNames[price.activeDog] || "", "Кличка");
    if (price.mode !== "retail") {
      html += '<p class="b-lbl">N доставок</p>' + field("cxDelN", price.deliveriesN, "2", 'inputmode="numeric"');
      html += '<p class="b-note" id="cxDelivLine">' + esc(delivLine(price.deliveriesN)) + "</p>";
      if (Number(price.deliveriesN) >= 2) {
        html += '<p class="b-lbl">Слот</p><div class="b-seg">' +
          '<button type="button" class="b-seg__item' + (price.slot === 1 ? " b-seg__item--on" : "") + '" data-act="cl-pslot" data-n="1">1</button>' +
          '<button type="button" class="b-seg__item' + (price.slot === 2 ? " b-seg__item--on" : "") + '" data-act="cl-pslot" data-n="2">2</button></div>';
      }
      html += coefBlockHtml_(price.coef);
      html += '<p class="b-lbl">Наценка фракций</p>' + fracHtml("cxF", price.fracs);
      html += '<p class="b-lbl">Пакеты <span class="b-note" data-pack-byn>' + esc(rubShort_(packagesBynNow())) + " р в цене</span></p>" + packsHtml("cxP", price.packs, [["small", "мал"], ["medium", "ср"], ["large", "бол"], ["legs", "ножк"]]);
      html += '<button type="button" class="b-btn b-btn--sec" data-act="cl-repack" style="margin-top:8px">Пересчитать пакеты</button>';
    }
    html += '<p class="b-lbl">Примечание для клиента</p>' + area("cxNote", price.note, "Примечание");
    html += basketBlock();
    html += '<p class="b-lbl">Чеклист Instagram</p>' + area("cxIg", price.ig, "Вставь список из Direct");
    html += actions('<button type="button" class="b-btn b-btn--sec" data-act="cl-ig">В состав</button><button type="button" class="b-btn b-btn--sec" data-act="cl-ig-clear">Очистить</button>');
    if (price.mode === "retail") {
      html += '<button type="button" class="b-btn b-btn--sec" data-act="cl-manual" style="margin-top:8px">Ручной ввод</button>';
    }
    // copy-compose-btn-h1: текст в #cxMsg; копирование только в dock (без дубля cl-copy рядом)
    if (price.message) {
      html += '<article class="b-card" id="cxMsg" style="margin-top:12px;white-space:pre-wrap">' + esc(price.message) + "</article>";
    }
    var tailEnroll = price.mode === "retail"
      ? '<button type="button" class="b-btn b-btn--sec" data-act="cl-order-open">Внести заказ</button>'
      : '<button type="button" class="b-btn b-btn--sec" data-act="cl-enroll-open">Внести в ПП</button>';
    if (price.mode !== "retail" && access && access.role === "owner") {
      html += '<button type="button" class="b-btn b-btn--sec" data-act="cl-econ" style="margin-top:8px">Экономика</button>';
    }
    html += '<div id="cxCalcTail">' + actions(
      '<button type="button" class="b-btn b-btn--sec" data-act="cl-defer">В отложенное</button>' +
      tailEnroll
    ) + "</div>";
    // copy-compose-btn-h1: было «Собрать сообщение» → копирует (compose если пусто)
    if (enroll && price.mode !== "retail") {
      sh().dock('<div class="nx-actions"><button type="button" class="b-btn b-btn--sec" data-act="cl-compose">Копировать сообщение</button>' +
        '<button type="button" class="b-btn b-btn--main" data-act="cl-enroll-go">Внести в лист ПП</button></div>');
    } else sh().dock('<button type="button" class="b-btn b-btn--main" data-act="cl-compose">Копировать сообщение</button>');
    sh().main(html);
  }

  function paintPick() {
    var html = '<button type="button" class="nx-link" data-act="price-back">← Назад</button>';
    html += '<p class="b-lbl">Тип</p><div class="b-row">';
    [["bp", "БП"], ["retail", "Розница"], ["pp", "Подписка"]].forEach(function (p) {
      var pickOn = pick.type === p[0] || (p[0] === "bp" && (pick.type === "bp1" || pick.type === "bp2"));
      html += '<button type="button" class="b-chip' + (pickOn ? " b-chip--on" : "") + '" data-act="cl-pick-type" data-t="' + p[0] + '">' + p[1] + "</button>";
    });
    html += "</div>";
    html += '<p class="b-lbl">Анкета</p>' + area("cxAnketa", pick.anketa, "Текст анкеты");
    html += '<button type="button" class="b-btn b-btn--sec" data-act="cl-pick-clear" style="margin-top:8px">Очистить</button>';
    if (pick.result && pick.result.items) {
      html += '<div id="cxPickOut">';
      var lastCat = "";
      pick.result.items.forEach(function (it, i) {
        var cat = it.cat === "dressura" ? "Дрессура" : (it.cat === "chew" ? "Жевалки" : (it.cat === "veg" ? "Овощи-Фрукты" : (it.cat === "crumb" ? "Крошки" : "Другое")));
        if (cat !== lastCat) {
          html += '<p class="b-lbl">' + esc(cat) + "</p>";
          lastCat = cat;
        }
        var val = it.val != null ? it.val : it.value;
        var sub = String(it.sub || "").trim();
        var subShown = sub;
        if (sub && it.cat !== "crumb" && !/^крошк/i.test(sub) && eng() && eng().humanFraction) {
          subShown = eng().humanFraction(it.main || it.name, sub) || sub;
        }
        var pickGrams = lineGramHtml_(it, i, "cl-pick-g");
        var pickTitle = it.main || it.name || "";
        var igName = root.BoinyaIgLabels && root.BoinyaIgLabels.shownProductName;
        if (igName) pickTitle = igName(pickTitle) || pickTitle;
        html += '<div class="b-row" style="margin-top:6px"><span class="b-grow"><span class="b-li__title">' + esc(pickTitle) + "</span>" +
          (subShown ? '<span class="b-li__sub">' + esc(subShown) + "</span>" : "") +
          (pickGrams ? "" : '<span class="b-li__sub">' + esc(String(val == null ? "" : val) + " " + lineUnit(it)) + "</span>") +
          "</span>" + pickGrams +
          '<button type="button" class="b-chip" data-act="cl-pick-del" data-i="' + i + '">Удалить</button></div>';
      });
      if (pick.text) html += '<article class="b-card" style="margin-top:12px;white-space:pre-wrap">' + esc(pick.text) + "</article>";
      html += actions(
        '<button type="button" class="b-btn b-btn--sec" data-act="cl-pick-calc">В расчёт</button>' +
        '<button type="button" class="b-btn b-btn--sec" data-act="cl-pick-again">Подобрать ещё</button>'
      );
      html += "</div>";
    }
    sh().dock(pick.busy
      ? '<button type="button" class="b-btn b-btn--main b-btn--loading" data-act="cl-pick-go" disabled><span class="b-spin"></span> Подбираю…</button>'
      : '<button type="button" class="b-btn b-btn--main" data-act="cl-pick-go">Подобрать</button>');
    sh().main(html);
  }

  function paintLeads() {
    var html = segBar();
    if (leadsLoading && !leads.length) html += '<p class="b-note">Загрузка…</p>';
    else if (!leads.length) html += '<p class="b-note">Заявок пока нет. Новая регистрация без подписки и «Хочу попробовать» появляются здесь.</p>';
    else {
      leads.forEach(function (row) {
        var dogs = (row.dogs || []).map(function (d) {
          return [d.name, d.breed, d.weight ? String(d.weight) + " кг" : "", d.allergies].filter(Boolean).join(", ");
        }).join(" · ");
        var who = [row.name, row.phone, row.nick ? "@" + String(row.nick).replace(/^@/, "") : ""].filter(Boolean).join(" · ");
        html += '<article class="b-card" style="margin-bottom:10px">' +
          '<div class="b-row"><strong>' + esc(row.publicId || "—") + "</strong><span>" +
          esc(row.kind === "register" ? "регистрация" : "хочу попробовать") + "</span></div>" +
          '<p class="b-note">' + esc(who) + "</p>" +
          (dogs || row.pet ? '<p class="b-note">' + esc(dogs || row.pet) + "</p>" : "") +
          "</article>";
      });
    }
    sh().dock("");
    sh().main(html);
  }

  async function loadLeads() {
    leadsLoading = true;
    try {
      var res = await api().apiGet({ action: "listGoodboyLeads" }, { timeoutMs: 20000, cacheTtlMs: 0 });
      leads = (res && res.items) || [];
    } catch (e) {
      leads = [];
    } finally {
      leadsLoading = false;
    }
  }

  function paint() {
    if (view === "card" && card) { paintCard(); return; }
    if (seg === "survey") { paintSurvey(); return; }
    if (seg === "leads") { paintLeads(); return; }
    if (seg === "calc") { paintCalc(); return; }
    if (seg === "pick") { paintPick(); return; }
    paintList();
  }

  async function show(nextSeg) {
    var tool = nextSeg === "calc" || nextSeg === "pick";
    var items = segs(access);
    if (!tool && !items.some(function (s) { return s.id === nextSeg; })) nextSeg = (items[0] && items[0].id) || "pp";
    if (nextSeg !== seg) { view = "list"; card = null; }
    seg = nextSeg;
    if ((seg === "pp" || seg === "afk" || seg === "bp") && canSubs() && view === "list" && !subs.length) subsLoading = true;
    if (seg === "survey" && canSubs() && !surveys.length) surveysLoading = true;
    if (seg === "leads" && canSubs() && !leads.length) leadsLoading = true;
    paint();
    if ((seg === "pp" || seg === "afk" || seg === "bp") && canSubs() && view === "list") {
      loadPeople().catch(function () {});
      if (seg === "pp") {
        loadPpMoney().then(function () {
          if (view === "list" && seg === "pp") paint();
        });
      }
      loadSubs(false).then(function () {
        if (view === "list" && (seg === "pp" || seg === "afk" || seg === "bp")) paint();
      });
    }
    if (seg === "survey" && canSubs()) {
      try { await loadPeople(); await loadSurveys(); } catch (e) {}
      paint();
    }
    if (seg === "leads" && canSubs()) {
      try { await loadLeads(); } catch (eL) {}
      if (seg === "leads") paint();
    }
  }

  function readNode(node, opts) {
    opts = opts || {};
    if (!node || !node.getAttribute) return false;
    var k = node.getAttribute("data-k") || "";
    if (!k) return false;
    var v = node.value;
    if (k === "cxSearch") {
      search = v;
      if (view === "list") {
        var caret = node.selectionStart;
        paint();
        var again = document.getElementById("cxSearch");
        if (again) {
          again.focus();
          try { again.setSelectionRange(caret, caret); } catch (eCaret) {}
        }
      }
      return true;
    }
    if (!card && view !== "card" && seg !== "calc" && seg !== "pick") return k.indexOf("cx") === 0;
    if (k === "cxLabel" && card) card.label = v;
    if (k === "cxNick" && card) card.nick = v;
    if (k === "cxDog" && card) card.dogName = v;
    if (k === "cxBreed" && card) card.dogBreed = v;
    if (k === "cxWeight" && card) card.dogWeight = v;
    if (k === "cxSubId" && card) card.subId = v;
    if (k === "cxN" && card) {
      if (card.sheet === "ПП") seedCardRawCostIfNeeded_();
      card.deliveries = v;
      paintDelivLine(v);
      scheduleCardPpRecalc_();
    }
    if (k === "cxStatus" && card) card.status = v;
    if (k === "cxIgNick" && card) card.igNick = String(v || "").replace(/^@+/, "").trim();
    if (k === "cxWishes" && card) card.wishes = v;
    if (k === "cxAddress" && card) { card.addrStreet = v; joinAddr(); }
    if (k === "cxEnt" && card) { card.addrEntrance = v; joinAddr(); }
    if (k === "cxFl" && card) { card.addrFloor = v; joinAddr(); }
    if (k === "cxApt" && card) { card.addrFlat = v; joinAddr(); }
    if (k === "cxDoor" && card) card.doorCode = v;
    if (k === "cxPhone" && card) card.phone = v;
    if (k === "cxStated" && card) {
      card.statedCost = v;
      card.statedTouched = true;
      // hot-fix: живая маржа при смене указанной
      paintInterestLive_();
    }
    if (k === "cxSv2" && card) card.surveyBp2Due = v;
    if (k === "cxSvF" && card) card.surveyFinalDue = v;
    if (k === "cxOwner" && card) card.ownerTelegramId = v;
    if (k === "cxDogName") price.dogNames[price.activeDog] = v;
    if (k === "cxDelN") { price.deliveriesN = monthN(v); paintDelivLine(v); schedulePpMessage(); }
    if (k === "cxCoef") {
      /* soft: true на input (черновик), false на change/blur (кламп 1–5 и пересчёт) */
      applyPpCoef_(v, {
        soft: !!opts.soft,
        fallback: price.coef || (card && card.coef) || PP_COEF_DEFAULT
      });
      if (!opts.soft) {
        var elCoef = document.getElementById("cxCoef");
        if (elCoef) elCoef.value = String(price.coef || "");
        paint();
      }
    }
    if (k === "cxNote") {
      var prevNote = price.note;
      price.note = v;
      if (enroll && String(enroll.note || "") === String(prevNote || "")) {
        enroll.note = v;
        var enMirror = document.getElementById("cxEnNote");
        if (enMirror && enMirror !== node) enMirror.value = v;
      }
      schedulePpMessage();
    }
    if (k === "cxIg") price.ig = v;
    if (k === "cxAnketa") pick.anketa = v;
    if (k === "cxEnName" && enroll) enroll.displayName = v;
    if (k === "cxEnNick" && enroll) enroll.nick = v;
    if (k === "cxEnNote" && enroll) {
      var prevEn = enroll.note;
      enroll.note = v;
      if (String(price.note || "") === String(prevEn || "")) {
        price.note = v;
        var cxMirror = document.getElementById("cxNote");
        if (cxMirror && cxMirror !== node) cxMirror.value = v;
      }
    }
    if (k === "cxEnAddr" && enroll) enroll.address = v;
    if (k === "cxEnPhone" && enroll) enroll.phone = v;
    if (k === "cxEnN" && enroll) enroll.deliveriesN = v;
    if (k === "cxEnFact" && enroll) enroll.fact = v;
    if (k.indexOf("cxP") === 0) {
      price.packs[k.slice(3)] = Number(v) || 0;
      price.packsManual = true;
      schedulePpMessage();
    }
    if (k.indexOf("cxF") === 0) {
      var fk = k.slice(3);
      if (view === "card" && card && card.sheet === "ПП") seedCardRawCostIfNeeded_();
      price.fracs[fk] = Number(v);
      if (card) { card.fracs = card.fracs || Object.assign({}, price.fracs); card.fracs[fk] = Number(v); }
      schedulePpMessage();
    }
    if (k.indexOf("cxU") === 0 && card) {
      if (card.sheet === "ПП") seedCardRawCostIfNeeded_();
      card.packCounts[k.slice(3)] = Number(v) || 0;
      scheduleCardPpRecalc_();
    }
    return k.indexOf("cx") === 0 || k.indexOf("svOwn") === 0;
  }

  function allItems() {
    var a = (price.baskets[1] || []).map(function (it) { var c = Object.assign({}, it); c.dog = 1; return c; });
    if (price.dogCount >= 2) {
      (price.baskets[2] || []).forEach(function (it) { var c = Object.assign({}, it); c.dog = 2; a.push(c); });
    }
    return a;
  }

  function fracRates() {
    return {
      slices: Number(price.fracs.slices) || 0,
      strips: Number(price.fracs.strips),
      large: Number(price.fracs.large),
      medium: Number(price.fracs.medium),
      small: Number(price.fracs.small),
      extraSmall: Number(price.fracs.extraSmall),
      whole: Number(price.fracs.slices) || 0
    };
  }

    async function liveCalc(list, extra) {
    extra = extra || {};
    var slim = list.map(function (it) { return eng().serializeBasketItem_(it); });
    var scheme = extra.scheme || price.scheme || P().defaultPpSchemeForNewLocal_();
    var coef = extra.coef != null ? extra.coef : price.coef;
    var deliveriesN = monthN(extra.deliveriesN != null && extra.deliveriesN !== "" ? extra.deliveriesN : price.deliveriesN);
    var forNew = extra.forNew !== 0;
    var payload = {
      action: "calcPrice",
      mode: extra.mode || (price.mode === "retail" ? "retail" : "pp"),
      basket: slim,
      deliveriesN: deliveriesN,
      coef: coef,
      fullFact: 1,
      forNew: forNew ? 1 : 0
    };
    if (scheme) payload.scheme = scheme;
    var packCounts = extra.packCounts || (
      view === "card" && card && card.sheet === "ПП"
        ? (card.packCounts || { u1: 0, u2: 0, u3: 0, up4: 0 })
        : packCountsForApi_()
    );
    payload.packCounts = JSON.stringify(packCounts);
    var res = null;
    try { res = await api().apiPost(payload); } catch (e) { res = null; }
    if (!res || res.status !== "success" || res.empty) {
      try {
        res = await api().apiGet({
          action: "calcPrice",
          mode: payload.mode,
          basket: JSON.stringify(slim),
          deliveriesN: String(deliveriesN),
          coef: String(coef),
          fullFact: "1",
          forNew: forNew ? "1" : "0",
          scheme: scheme || "",
          packCounts: payload.packCounts,
          _: String(Date.now())
        }, { timeoutMs: 25000, cacheTtlMs: 0 });
      } catch (e2) { res = null; }
    }
    if (!res || res.status !== "success" || res.empty) return null;
    return res;
  }

  function packagesBynNow() {
    var units = P().PRICE_PACK_UNIT || {};
    var sum = 0;
    ["small", "medium", "large", "legs"].forEach(function (k) {
      sum += (Number(price.packs[k]) || 0) * (Number(units[k]) || 0);
    });
    return Math.round(sum * 100) / 100;
  }

  function packCountsForApi_() {
    return {
      u1: Number(price.packs.small) || 0,
      u2: Number(price.packs.medium) || 0,
      u3: Number(price.packs.large) || 0,
      up4: Number(price.packs.legs) || 0
    };
  }

  function syncAutoPacks_() {
    if (price.packsManual) return false;
    var rec = P().recountPacks(allItems());
    var next = (rec && rec.counts) || {};
    var prev = price.packs || {};
    var same = ["small", "medium", "large", "legs"].every(function (k) {
      return (Number(prev[k]) || 0) === (Number(next[k]) || 0);
    });
    price.packs = {
      small: Number(next.small) || 0,
      medium: Number(next.medium) || 0,
      large: Number(next.large) || 0,
      legs: Number(next.legs) || 0
    };
    return !same;
  }

  function paintPackInputs_() {
    if (price.packsManual) return;
    ["small", "medium", "large", "legs"].forEach(function (k) {
      var el = document.querySelector('[data-k="cxP' + k + '"]');
      if (!el || document.activeElement === el) return;
      var next = String(price.packs[k] || 0);
      if (el.value !== next) el.value = next;
    });
    var note = document.querySelector("[data-pack-byn]");
    // calc-cost-tab-h1: в Себес подпись без «в цене» (наценки нет)
    if (note) note.textContent = rubShort_(packagesBynNow()) + (price.mode === "cost" ? " р" : " р в цене");
  }

  function retailWithPacks_(list) {
    var local = retailCalcChoice_(eng(), list, price.retailDelivery);
    return {
      mode: local.mode,
      goods: local.goods,
      delivery: local.delivery,
      packagesByn: 0,
      note: local.note,
      total: P().retailOfferTotal_(local.total)
    };
  }

  function keepEnrollFact_(sub) {
    if (!enroll) return;
    var prev = price.fact;
    var cur = enroll.fact;
    var same = cur === "" || cur == null || String(cur) === String(prev) || (Number(cur) === Number(prev) && String(prev) !== "");
    if (!same) return;
    enroll.fact = sub;
    var el = document.getElementById("cxEnFact");
    if (el && document.activeElement !== el) el.value = sub === "" || sub == null ? "" : String(sub);
  }

  function basketCostKey_(list) {
    return (list || []).map(function (it) {
      return [it.cat || "", it.main || it.name || "", it.sub || "", it.val != null ? it.val : it.value, it.dog || ""].join("|");
    }).join(";");
  }

  function offerFromCost_(list, cost, res) {
    var nOffer = monthN(price.deliveriesN);
    var packagesByn = packagesBynNow();
    /* price-basis-interest-h1: cost = себес в цене; factCostSum = факт. */
    var factCostSum =
      res && P().recalcPpFactCostSum ? P().recalcPpFactCostSum(res, list) : cost;
    var quote = P().quotePp({
      scheme: price.scheme,
      coef: price.coef,
      deliveriesN: nOffer,
      costSum: cost,
      factCostSum: factCostSum,
      list: list,
      packagesByn: packagesByn,
      dogCount: price.dogCount,
      dogNames: price.dogNames,
      fracRates: fracRates(),
      note: price.note
    });
    price._lastFact = quote.fact || null;
    price.subTotal = null;
    var retail = eng().calcRetailBasketTotal(list, { deliveriesN: nOffer });
    var apiOk = !res || price.scheme !== "RAW26" || (P().raw26ApiFactUsable_ && P().raw26ApiFactUsable_(res, nOffer));
    var fact = apiOk && res ? P().raw26ApiFactPrice_(res) : 0;
    var factPacks = res && res.packagesByn != null && res.packagesByn !== "" ? res.packagesByn : null;
    var sub = P().subscriptionOfferWithPacks_({
      fact: fact,
      factPacks: factPacks,
      packagesByn: packagesByn,
      quoteTotal: quote.total,
      retailTotal: retail.total,
      scheme: price.scheme
    });
    price.subTotal = sub;
    var message = P().offerMessage({
      scheme: price.scheme,
      mode: "pp",
      list: list,
      deliveriesN: nOffer,
      note: price.note,
      retailTotal: retail.total,
      subTotal: sub,
      dogCount: price.dogCount,
      dogNames: price.dogNames
    });
    return { sub: sub, message: message, packagesByn: packagesByn, cost: cost, fact: fact };
  }

  async function buildPpOffer(list) {
    if (!price.packsManual) syncAutoPacks_();
    var nOffer = monthN(price.deliveriesN);
    price.deliveriesN = nOffer;
    var res = await liveCalc(list, { scheme: price.scheme, coef: price.coef, deliveriesN: nOffer, forNew: 1 });
    var cost = res ? P().recalcPpCostSum(res, list) : (Number(price._cost) || 0);
    if (cost > 0) {
      price._cost = cost;
      price._costKey = basketCostKey_(list);
    }
    return offerFromCost_(list, cost, res);
  }

  var ppMsgTimer = 0;
  var ppMsgSeq = 0;
  var cardPriceTimer = 0;
  var cardPriceSeq = 0;

  function schedulePpMessage() {
    if (view === "card" && card && card.sheet === "ПП") {
      scheduleCardPpRecalc_();
      return;
    }
    if (seg !== "calc") return;
    clearTimeout(ppMsgTimer);
    ppMsgTimer = setTimeout(function () { refreshLiveMessage(); }, 250);
  }

  /** Карточка ПП: цена с листа заморожена, пока владелец сам не меняет coef/состав/пакеты/N/фракции. */
  function markCardPriceDirty_() {
    if (!(card && card.sheet === "ПП")) return;
    card.priceDirty = true;
  }

  function scheduleCardPpRecalc_(opts) {
    opts = opts || {};
    if (!(view === "card" && card && card.sheet === "ПП")) return;
    if (opts.basketChanged) {
      card._rawCost = null;
      card._rawCostSource = "";
      card._rawCostAtCoef = "";
      card._awaitLiveRaw = false;
    }
    markCardPriceDirty_();
    clearTimeout(cardPriceTimer);
    /* force: true — не пропускать, если предыдущий async уже сбросил priceDirty. */
    cardPriceTimer = setTimeout(function () { refreshCardPpPrice_({ force: true }); }, 120);
    /* Синхронно только если есть кэш сырья (coef/пакеты/N). Состав → ждём liveCalc. */
    if (!opts.basketChanged) {
      try { seedCardRawCostIfNeeded_(); } catch (eSeed) {}
      if (Number(card._rawCost) > 0) {
        try { applyCardPpQuoteLocal_({}); } catch (eSync) {}
      }
    }
  }

  function paintCardPriceFields_() {
    if (!(card && view === "card")) return;
    /* card-econ-fact-h1: пока открыта Экономика — не трогаем факт/указанную в полях. */
    if (card._econSheetOpen) return;
    var factEl = document.getElementById("cxFact");
    if (factEl) factEl.value = card.calcFactCost != null && card.calcFactCost !== "" ? String(card.calcFactCost) : "";
    var stEl = document.getElementById("cxStated");
    if (stEl) stEl.value = card.statedCost != null && card.statedCost !== "" ? String(card.statedCost) : "";
    var noteEl = document.getElementById("cxPriceCapNote");
    if (noteEl) {
      noteEl.textContent = card.priceCapNote || (
        card.scheme === "RAW26" ? "схема сырьё×coef + recover + 7.60×N" : "старая схема ×2.3+11+6N"
      );
    }
    // hot-fix: маржа при пакетах/фракциях/составе как paintInterestLive_
    paintInterestLive_();
  }

  function cardBasketList_() {
    /* t448u: N≥2 месячный fact = basket1+basket2; N=1 только basket1 (stale2 игнор).
       Формула/coef/пакеты те же (+7.60×N). Legacy N2 с пустым basket2 = как раньше. */
    if (!card) return [];
    var n = monthN(card.deliveries || 1);
    var out = (card.basket || []).slice();
    if (n >= 2) {
      var b2 = card.basket2 || [];
      for (var i = 0; i < b2.length; i++) out.push(b2[i]);
    }
    return out;
  }

  /** t454u: уже разные слоты или явный флаг → manual; не сбрасывать при открытии. */
  function cardInferManualDist_() {
    if (!(card && card.sheet === "ПП")) return false;
    var e = eng();
    if (!e || typeof e.inferPpManualDistribution_ !== "function") return !!card.ppManualDist;
    return !!e.inferPpManualDistribution_({
      deliveriesN: card.deliveries,
      basket: card.basket,
      basket2: card.basket2,
      ppManualDist: card.ppManualDist
    });
  }

  /**
   * t454u: auto materialize monthly→ПП1/ПП2 без basketChanged (сырьё/указанная не трогаем).
   * forceFromSum: manual→auto — сумма слотов → снова auto.
   */
  function cardMaterializeAutoSplit_(opts) {
    opts = opts || {};
    if (!(card && card.sheet === "ПП")) return false;
    var n = monthN(card.deliveries || 1);
    if (n < 2) return false;
    var e = eng();
    if (!e || typeof e.materializePpAutoSplit_ !== "function") return false;
    var mat = e.materializePpAutoSplit_({
      deliveriesN: n,
      basket: card.basket,
      basket2: card.basket2,
      ppManualDist: opts.forceFromSum ? true : card.ppManualDist,
      forceFromSum: !!opts.forceFromSum
    });
    if (!mat || !mat.ok) {
      sh().toast((mat && mat.reason) || "Не удалось авто-разделить");
      return false;
    }
    if (mat.skipped && !opts.forceFromSum) return true;
    card.basket = mat.delivery1 || [];
    card.basket2 = mat.delivery2 || [];
    card.ppManualDist = false;
    if (!card.slot || card.slot < 1) card.slot = 1;
    return true;
  }

  /** Правка состава в auto → включаем ручное (авто больше не перезапишет). */
  function cardMarkManualDistIfEditing_() {
    if (!(card && card.sheet === "ПП")) return;
    if (monthN(card.deliveries || 1) < 2) return;
    if (card.ppManualDist) return;
    card.ppManualDist = true;
  }

  function cardApplyPpDistOnOpen_() {
    if (!(card && card.sheet === "ПП")) return;
    var n = monthN(card.deliveries || 1);
    if (n < 2) {
      card.ppManualDist = false;
      return;
    }
    card.ppManualDist = cardInferManualDist_();
    if (!card.ppManualDist) cardMaterializeAutoSplit_({});
  }

  /** Указанная/факт > 0; строки «0» / 0 с листа — как пусто (нельзя инвертировать сырьё). */
  function ppPositiveMoney_(v) {
    var n = Number(String(v == null ? "" : v).replace(",", ".").replace(/\s/g, ""));
    return isFinite(n) && n > 0 ? n : 0;
  }

  /** t448u: fact можно освежить; указанную клиента не затираем (кроме явного coef / пустой). */
  function cardOverwriteStated_(opts) {
    opts = opts || {};
    if (opts.overwriteStated === false) return false;
    if (opts.overwriteStated === true) return true;
    if (card && card.coefTouched) return true;
    return !ppPositiveMoney_(card && card.statedCost);
  }

  /**
   * Инверсия сырьё S из указанной по uncapped-формуле.
   * Старые карточки часто выше сегодняшнего 0.92×R — кап при инверсии не стопим,
   * иначе seed не срабатывает и UI снова «заморожен» до liveCalc.
   * Отравленный stated ≈ recover+доставка+пакеты (после liveCalc с cost=0) не сидим —
   * иначе coef «заморожен» на ~56.
   */
  function invertCardRawCost_(stated, coef, nDel, list, packagesByn, fracRatesOpt) {
    var st = ppPositiveMoney_(stated);
    var m = Number(String(coef == null ? "" : coef).replace(",", "."));
    if (!(st > 0) || !(m > 0)) return 0;
    var n = monthN(nDel);
    var recover = P().recoverBynFromBasketLocal_(list || []) || 0;
    var frac = 0;
    try {
      frac = Number(P().calcDressuraFractionMarkup(list || [], fracRatesOpt || fracRates()).total) || 0;
    } catch (eF) { frac = 0; }
    var packs = Number(packagesByn) || 0;
    var delivery = 7.60 * n;
    var fixed = recover + delivery + packs + frac;
    var rest = st - fixed;
    if (!(rest > 0)) return 0;
    /* Сырьё×coef должно быть заметной долей цены; иначе это recover-only яд. */
    if (fixed > 0 && rest < fixed * 0.35) return 0;
    return Math.round((rest / m) * 100) / 100;
  }

  /**
   * Посев S из указанной. coefForInvert — M, при котором считалась указанная
   * (обычно предыдущий coef до смены). Live-сырьё (_rawCostSource=live) не затираем.
   */
  function seedCardRawCostIfNeeded_(coefForInvert) {
    if (!(card && card.sheet === "ПП")) return;
    /* Ждём live после retap того же M — иначе schedule снова сидит тождество. */
    if (card._awaitLiveRaw) return;
    /* Уже есть S (live или invert) — не трогаем. Сброс: ensure / basketChanged / open. */
    if (Number(card._rawCost) > 0) return;
    var list = cardBasketList_();
    if (!list.length) return;
    var pc = card.packCounts || {};
    var packsByn = P().packagesBynFromUCountsLocal_(pc);
    var statedSeed = ppPositiveMoney_(card.statedCost)
      ? card.statedCost
      : (ppPositiveMoney_(card.calcFactCost) ? card.calcFactCost : "");
    if (!ppPositiveMoney_(statedSeed)) return;
    var m = coefForInvert != null && coefForInvert !== "" ? coefForInvert : card.coef;
    var inv = invertCardRawCost_(
      statedSeed,
      m,
      card.deliveries,
      list,
      packsByn,
      card.fracs || fracRates()
    );
    if (inv > 0) {
      card._rawCost = inv;
      card._rawCostSource = "invert";
      card._rawCostAtCoef = String(m);
    }
  }

  /** hot-fix: заполнить card.econ для маржи, не трогая указанную / D1. */
  function fillCardEconLocal_() {
    if (!(card && card.sheet === "ПП")) return;
    var cost = Number(card._rawCost) || 0;
    var factRaw = Number(card._factRawCost) || cost;
    if (!(cost > 0) && !(factRaw > 0)) return;
    var list = cardBasketList_();
    if (!list.length) return;
    var packsByn = P().packagesBynFromUCountsLocal_(card.packCounts || {});
    var q = P().quotePp({
      scheme: card.scheme || "RAW26",
      coef: card.coef,
      deliveriesN: monthN(card.deliveries),
      costSum: cost || factRaw,
      factCostSum: factRaw || cost,
      list: list,
      packagesByn: packsByn,
      fracRates: card.fracs || fracRates()
    });
    if (q && q.fact) card.econ = q.fact;
  }

  /**
   * Перед сменой M: live-сырьё оставляем; invert от указанной НЕ сидим.
   * Иначе ввод «3» в поле при stated 144.63 даёт S=(P−F)/M ⇒ P'≡P (не 183.63).
   * marker pp-card-price-recalc-h6
   */
  function ensureCardRawCostBeforeCoefChange_(/* prevCoef, nextCoef */) {
    if (!(card && card.sheet === "ПП")) return;
    if (card._rawCostSource === "live" && Number(card._rawCost) > 0) {
      card._awaitLiveRaw = false;
      return;
    }
    card._rawCost = null;
    card._rawCostSource = "";
    card._rawCostAtCoef = "";
    card._awaitLiveRaw = true;
  }

  /**
   * Тихо подтянуть сырьё с liveCalc при открытии — без перезаписи указанной.
   * Live важнее invert: иначе S=(P−F)/M_saved на недооценённой карточке
   * блокирует настоящий cost и coef «залипает» тождеством.
   * Если coef уже трогали (или priceDirty), а invert успел воткнуть тождество —
   * пересчитать указанную с live S (без массовой переписи чужих карточек).
   * marker pp-card-price-recalc-h5
   */
  async function seedCardRawFromLiveQuiet_() {
    if (!(card && card.sheet === "ПП")) return;
    var list = cardBasketList_();
    if (!list.length) return;
    var gen = cardOpenGen;
    var nick = card.nick;
    /* card-econ-fact-h1: запоминаем seq — поздний ответ не должен переписать факт после refresh/Экономики. */
    var seqAtStart = cardPriceSeq;
    var res = null;
    try {
      res = await liveCalc(list, {
        scheme: card.scheme || "RAW26",
        coef: card.coef,
        deliveriesN: card.deliveries,
        forNew: 0
      });
    } catch (eLive) { res = null; }
    if (gen !== cardOpenGen || !card || card.nick !== nick) return;
    var cost = 0;
    if (res) {
      /* Нет себеса у позиции — предупреждение, не подставляем 0 в цену. */
      if (res.costIncomplete || (Number(res.missing) > 0 && Array.isArray(res.missingSkus) && res.missingSkus.length)) {
        var miss = (res.missingSkus || []).map(function (m) {
          return (m && (m.name || m.skuId)) || "";
        }).filter(Boolean).slice(0, 6).join(", ");
        sh().toast("Нет себеса: " + (miss || "позиции") + (miss ? "…" : ""));
        card._costIncomplete = true;
        return;
      }
      card._costIncomplete = false;
      cost = P().recalcPpCostSum(res, list) || 0;
      if (!(cost > 0)) cost = Number(res.rawCost != null ? res.rawCost : res.cost) || 0;
      /* price-basis-interest-h1: факт для шкалы интереса на карточке. */
      if (P().recalcPpFactCostSum) {
        card._factRawCost = P().recalcPpFactCostSum(res, list) || cost;
      }
    }
    if (cost > 0) {
      card._rawCost = cost;
      card._rawCostSource = "live";
      card._rawCostAtCoef = String(card.coef || "");
      card._awaitLiveRaw = false;
      /* card-econ-fact-h1: только греем кэш сырья. Раньше apply при coefTouched/priceDirty
         через ~20–30с (liveCalc) переписывал calcFactCost/econ — факт «прыгал» в карточке и Экономике. */
      if (seqAtStart !== cardPriceSeq) return;
      if (card._econSheetOpen) return;
      // hot-fix: econ для маржи сразу после live, указанную не пишем
      try { fillCardEconLocal_(); } catch (eEcon) {}
      paintInterestLive_();
    }
  }

  function applyCardPpQuoteLocal_(opts) {
    opts = opts || {};
    if (!(card && card.sheet === "ПП")) return null;
    /* card-econ-fact-h1: заморозка факта, пока открыт лист Экономика. */
    if (card._econSheetOpen && !opts.forceEcon) return card.econ ? { fact: card.econ, total: card.calcFactCost } : null;
    var overwriteStated = cardOverwriteStated_(opts);
    var list = cardBasketList_();
    if (!list.length) {
      card.calcFactCost = "";
      card.priceCapNote = "";
      if (overwriteStated) {
        card.statedCost = "";
        card.statedTouched = false;
      }
      paintCardPriceFields_();
      return null;
    }
    var nDel = monthN((document.getElementById("cxN") || {}).value || card.deliveries || 1);
    card.deliveries = String(nDel);
    var scheme = card.scheme || "RAW26";
    var coef = card.coef;
    var cost = Number(card._rawCost) || 0;
    /* Без сырья не затираем указанную «голым» recover — ждём liveCalc. */
    if (!(cost > 0) && opts.allowZeroCost !== true) return null;
    var pc = card.packCounts || {};
    var packagesByn = P().packagesBynFromUCountsLocal_(pc);
    var q = P().quotePp({
      scheme: scheme,
      coef: coef,
      deliveriesN: nDel,
      costSum: cost,
      factCostSum: Number(card._factRawCost) || cost,
      list: list,
      packagesByn: packagesByn,
      fracRates: card.fracs || fracRates()
    });
    var total = Math.round(Number(q.total) * 100) / 100;
    if (!(total > 0) && !(cost > 0)) return null;
    card.calcFactCost = total > 0 ? total : "";
    card.econ = q.fact || null;
    if (q.fact && q.fact.retailCapped) {
      card.priceCapNote = "потолок 92% розницы — coef/пакеты не двигают цену, пока сумма выше капа; меняйте граммы/состав";
    } else if (scheme === "RAW26") {
      card.priceCapNote = "схема сырьё×coef + recover + 7.60×N";
    } else {
      card.priceCapNote = "старая схема ×2.3+11+6N";
    }
    if (overwriteStated) {
      card.statedCost = total > 0 ? total : "";
      card.statedTouched = false;
    }
    paintCardPriceFields_();
    return q;
  }

  /**
   * Пересчёт fact/указанной по RAW26: сразу локально (кэш/_rawCost), затем уточнение live calcPrice.
   * Не вызывать при одном только открытии карточки — иначе массово перепишет старые цены.
   * Без сырья (cost=0) указанную не трогаем: иначе recover+пакеты (~56) «замораживают» coef.
   */
  async function refreshCardPpPrice_(opts) {
    opts = opts || {};
    if (!(card && card.sheet === "ПП")) return null;
    if (!opts.force && !card.priceDirty) return null;
    var overwriteStated = cardOverwriteStated_(opts);
    seedCardRawCostIfNeeded_();
    var list = cardBasketList_();
    if (!list.length) {
      card.calcFactCost = "";
      card._rawCost = null;
      card._rawCostSource = "";
      card._rawCostAtCoef = "";
      card.priceCapNote = "";
      if (overwriteStated) {
        card.statedCost = "";
        card.statedTouched = false;
      }
      paintCardPriceFields_();
      card.priceDirty = false;
      return null;
    }
    var seq = ++cardPriceSeq;
    var localQ = applyCardPpQuoteLocal_({ overwriteStated: overwriteStated });
    var nDel = monthN((document.getElementById("cxN") || {}).value || card.deliveries || 1);
    card.deliveries = String(nDel);
    var scheme = card.scheme || "RAW26";
    var coef = card.coef;
    var res = null;
    try {
      res = await liveCalc(list, { scheme: scheme, coef: coef, deliveriesN: nDel, forNew: 0 });
    } catch (eLive) { res = null; }
    if (seq !== cardPriceSeq) return localQ;
    var cost = 0;
    if (res) {
      cost = P().recalcPpCostSum(res, list) || 0;
      if (!(cost > 0)) cost = Number(res.rawCost != null ? res.rawCost : res.cost) || 0;
      if (P().recalcPpFactCostSum) {
        card._factRawCost = P().recalcPpFactCostSum(res, list) || cost;
      }
    }
    if (cost > 0) {
      card._rawCost = cost;
      card._rawCostSource = "live";
      card._rawCostAtCoef = String(coef || "");
      card._awaitLiveRaw = false;
    } else if (Number(card._rawCost) > 0) cost = Number(card._rawCost);
    else {
      /* Нет сырья — не пишем recover-only в указанную (яд для следующих coef). */
      return localQ;
    }
    var pc = card.packCounts || {};
    var packagesByn = P().packagesBynFromUCountsLocal_(pc);
    var q = P().quotePp({
      scheme: scheme,
      coef: coef,
      deliveriesN: nDel,
      costSum: cost,
      factCostSum: Number(card._factRawCost) || cost,
      list: list,
      packagesByn: packagesByn,
      fracRates: card.fracs || fracRates()
    });
    if (seq !== cardPriceSeq) return localQ;
    var total = Math.round(Number(q.total) * 100) / 100;
    if (!(total > 0) && !(cost > 0)) {
      card.priceDirty = false;
      return localQ;
    }
    /* card-econ-fact-h1: live-хвост refresh не должен переписать факт под открытой Экономикой. */
    if (card._econSheetOpen && !opts.forceEcon) {
      if (cost > 0) {
        card._rawCost = cost;
        card._rawCostSource = "live";
        card._rawCostAtCoef = String(coef || "");
      }
      card.priceDirty = false;
      return card.econ ? { fact: card.econ, total: card.calcFactCost } : localQ;
    }
    card.calcFactCost = total > 0 ? total : "";
    card.econ = q.fact || null;
    if (q.fact && q.fact.retailCapped) {
      card.priceCapNote = "потолок 92% розницы — coef/пакеты не двигают цену, пока сумма выше капа; меняйте граммы/состав";
    } else if (scheme === "RAW26") {
      card.priceCapNote = "схема сырьё×coef + recover + 7.60×N";
    } else {
      card.priceCapNote = "старая схема ×2.3+11+6N";
    }
    if (overwriteStated) {
      card.statedCost = total > 0 ? total : "";
      card.statedTouched = false;
    }
    card.priceDirty = false;
    paintCardPriceFields_();
    return q;
  }

  function paintMessage(text) {
    var box = document.getElementById("cxMsg");
    if (box) {
      box.textContent = text;
      // copy-compose-btn-h1: дубль cxMsgCopy убран — копирование в dock
      var oldCopy = document.getElementById("cxMsgCopy");
      if (oldCopy) oldCopy.remove();
      return;
    }
    var main = document.getElementById("nxMain");
    if (!main) return;
    var art = document.createElement("article");
    art.className = "b-card";
    art.id = "cxMsg";
    art.style.marginTop = "12px";
    art.style.whiteSpace = "pre-wrap";
    art.textContent = text;
    var tail = document.getElementById("cxCalcTail");
    if (tail && tail.parentNode) tail.parentNode.insertBefore(art, tail);
    else main.appendChild(art);
    // copy-compose-btn-h1: не вставляем вторую «Копировать» — только dock
  }

  function paintInterestLive_() {
    /* price-basis-interest-h1: обновить шкалу без полного paint. */
    var box = document.getElementById("cxInterest");
    if (!box) return;
    var coefNow = (view === "card" && card && card.coef != null) ? card.coef : (price && price.coef);
    box.innerHTML = coefInterestBlock_(coefNow);
    // hot-fix: цвета ступени маржи (green/blue/yellow/red/dark-red)
    var inner = box.querySelector ? box.querySelector(".nx-coef-interest") : null;
    if (inner && inner.getAttribute && box.setAttribute) {
      box.setAttribute("data-tier", inner.getAttribute("data-tier") || "");
    } else if (box.removeAttribute) {
      box.removeAttribute("data-tier");
    }
  }

  // calc-cost-tab-h1: себес без наценки; доставка внутри quoteCostTab_ всегда 9 (N=1)
  // price-basis-interest-h1: вкладка Себес — фактический себес (не себес в цене).
  async function buildCostOffer(list) {
    if (!price.packsManual) syncAutoPacks_();
    var cost = 0;
    var res = null;
    if (Number(price._factCost) > 0 && price._factCostKey === basketCostKey_(list)) {
      cost = Number(price._factCost);
    } else {
      res = await liveCalc(list, {
        scheme: price.scheme,
        coef: price.coef,
        deliveriesN: 1,
        forNew: 1,
        mode: "pp"
      });
      cost = res && P().recalcPpFactCostSum
        ? P().recalcPpFactCostSum(res, list)
        : (res ? P().recalcPpCostSum(res, list) : (Number(price._factCost) || 0));
      if (cost > 0) {
        price._factCost = cost;
        price._factCostKey = basketCostKey_(list);
      }
      var priceBasis = res ? P().recalcPpCostSum(res, list) : 0;
      if (priceBasis > 0) {
        price._cost = priceBasis;
        price._costKey = basketCostKey_(list);
      }
    }
    var packagesByn = packagesBynNow();
    var quote = P().quoteCostTab_({
      costSum: cost,
      list: list,
      packagesByn: packagesByn
    });
    var message = P().composeCostTabMessage_(list, quote, "");
    return { cost: cost, quote: quote, total: quote.total, message: message, packagesByn: packagesByn };
  }

  async function refreshLiveMessage() {
    if (seg !== "calc") return;
    var list = allItems();
    if (!list.length) return;
    var seq = ++ppMsgSeq;
    if (!price.packsManual) syncAutoPacks_();
    paintPackInputs_();
    // calc-cost-tab-h1: живой пересчёт вкладки Себес
    if (price.mode === "cost") {
      var costBuilt = await buildCostOffer(list);
      if (seq !== ppMsgSeq || seg !== "calc" || price.mode !== "cost") return;
      price.fact = costBuilt.total;
      price.message = costBuilt.message;
      paintMessage(price.message);
      return;
    }
    if (price.mode === "retail") {
      var local = retailWithPacks_(list);
      if (seq !== ppMsgSeq || seg !== "calc" || price.mode !== "retail") return;
      price.fact = local.total;
      price.message = P().composeRetailClientMessage(list, local.total, price.note);
      /* price-basis-interest-h1: факт-себес корзины для шкалы интереса в рознице. */
      try {
        var resR = await liveCalc(list, { scheme: "RAW26", coef: price.coef, deliveriesN: 1, forNew: 1, mode: "pp" });
        var factRaw = resR && P().recalcPpFactCostSum ? P().recalcPpFactCostSum(resR, list) : 0;
        var recoverR = P().recoverBynFromBasketLocal_ ? P().recoverBynFromBasketLocal_(list) : 0;
        price._lastFact = {
          rawCost: factRaw,
          recoverByn: recoverR,
          deliveriesN: 1,
          packagesByn: Number(local.packagesByn) || 0,
          factCost: local.total
        };
      } catch (eInt) {}
      paintMessage(price.message);
      paintInterestLive_();
      return;
    }
    if (Number(price._cost) > 0 && price._costKey === basketCostKey_(list)) {
      var quick = offerFromCost_(list, Number(price._cost), null);
      if (seq === ppMsgSeq && seg === "calc" && price.mode !== "retail" && price.mode !== "cost") {
        keepEnrollFact_(quick.sub);
        price.fact = quick.sub;
        price.message = quick.message;
        paintMessage(quick.message);
        paintInterestLive_();
      }
    }
    var built = await buildPpOffer(list);
    if (seq !== ppMsgSeq || seg !== "calc" || price.mode === "retail" || price.mode === "cost") return;
    if (!(built.cost > 0) && !(built.fact > 0) && !(built.packagesByn > 0)) return;
    keepEnrollFact_(built.sub);
    price.fact = built.sub;
    price.message = built.message;
    paintMessage(built.message);
    paintInterestLive_();
  }

  async function compose() {
    var list = allItems();
    if (!list.length) { sh().toast("Сначала набери состав"); return; }
    // calc-cost-tab-h1: Себес без «Собрать сообщение» — только пересчёт
    if (price.mode === "cost") {
      var costBuilt = await buildCostOffer(list);
      price.fact = costBuilt.total;
      price.message = costBuilt.message;
      paint();
      return;
    }
    if (price.mode === "retail") {
      var local = retailWithPacks_(list);
      price.fact = local.total;
      price.message = P().composeRetailClientMessage(list, local.total, price.note);
      paint();
      return;
    }
    clearTimeout(ppMsgTimer);
    ppMsgSeq++;
    sh().toast("Считаю…");
    var built = await buildPpOffer(list);
    keepEnrollFact_(built.sub);
    price.fact = built.sub;
    price.message = built.message;
    paint();
  }

  // copy-compose-btn-h1: dock «Копировать» — compose если поле пусто, затем clipboard + toast
  async function copyComposeMsg_() {
    var text = String(price.message || "").trim();
    if (!text) {
      await compose();
      text = String(price.message || "").trim();
    }
    if (!text) return;
    await copyMsg(text);
  }

  function openAdd() {
    crumbDraft = null;
    var cats = [
      ["dressura", "Дрессура"],
      ["chew", "Жевалки"],
      ["veg", "Овощи"],
      ["other", "Другое"],
      ["crumb", "Присыпки"]
    ];
    var html = '<div class="b-row" style="margin-bottom:8px">';
    cats.forEach(function (c) {
      html += '<button type="button" class="b-chip" data-act="cl-cat" data-cat="' + c[0] + '">' + c[1] + "</button>";
    });
    html += "</div><div id=\"clPicker\"></div>";
    sh().openSheet({ title: "Ручной ввод", html: html });
  }

  function markAddCat(cat) {
    var nodes = document.querySelectorAll("[data-act='cl-cat']");
    var i;
    for (i = 0; i < nodes.length; i++) {
      if (nodes[i].getAttribute("data-cat") === cat) nodes[i].classList.add("b-chip--on");
      else nodes[i].classList.remove("b-chip--on");
    }
  }

  function renderCrumbPicker() {
    var box = document.getElementById("clPicker");
    if (!box || !crumbDraft) return;
    var html = root.BoinyaOrders.crumbBuilderHtml(crumbDraft, {
      kind: "cl-ckind",
      src: "cl-csrc",
      add: "cl-csrc-add",
      del: "cl-csrc-del",
      gram: "cl-cgram",
      qty: "cl-cqty"
    });
    html += '<button class="b-btn b-btn--main" type="button" data-act="cl-cadd" style="margin-top:12px">В состав</button>';
    box.innerHTML = html;
  }

  function pickerCat(cat) {
    markAddCat(cat);
    if (cat === "crumb") {
      crumbDraft = { kind: "dress", sources: [], grams: [], qty: "" };
      renderCrumbPicker();
      return;
    }
    crumbDraft = null;
    var names = eng().catalogItemsForUi_(cat) || [];
    var html = names.map(function (n) {
      return '<button type="button" class="b-li" data-act="cl-sku" data-cat="' + esc(cat) + '" data-name="' + esc(n) + '"><span class="b-li__title">' + esc(eng().prettyProductName(n)) + "</span></button>";
    }).join("");
    var box = document.getElementById("clPicker");
    if (box) box.innerHTML = html || '<p class="b-note">Пусто</p>';
  }

  function addCrumbFromDraft() {
    if (!crumbDraft || !root.BoinyaOrders) return;
    var built = root.BoinyaOrders.crumbItemFromDraft(crumbDraft);
    if (!built.ok) { sh().toast(built.message); return; }
    var list = activeBasket().slice();
    list.push(built.item);
    setActiveBasket(list);
    cardMarkManualDistIfEditing_();
    crumbDraft = null;
    sh().closeTop("ok");
    paint();
    if (view === "card" && card && card.sheet === "ПП") scheduleCardPpRecalc_({ basketChanged: true });
    else schedulePpMessage();
  }

  function previewCardFromList(nick, subId, sheet) {
    var hit = null;
    (subs || []).forEach(function (s) {
      if (hit) return;
      var sameId = subId && String(s.subId || "") === String(subId);
      var sameNick = nick && String(s.nick || "") === String(nick);
      var sameSheet = !sheet || String(s.sheet || "") === String(sheet);
      if ((sameId || sameNick) && sameSheet) hit = s;
    });
    if (!hit) return false;
    card = blankCard();
    Object.keys(hit).forEach(function (k) {
      if (k === "status") return;
      if (hit[k] != null && hit[k] !== "") card[k] = hit[k];
    });
    card.status = hit.ppStatus || hit.stage || hit.status || "";
    card.sheet = sheet || hit.sheet || "ПП";
    card.nick = hit.nick || nick || "";
    card.label = hit.label || hit.nick || nick || "";
    card.openedNick = String(card.nick || "").trim();
    card.openedLabel = String(card.label || "").trim();
    card.subId = hit.subId || subId || "";
    card.basket = eng().mapApiBasketToLocal(hit.basket || []);
    card.basket2 = eng().mapApiBasketToLocal(hit.basket2 || []);
    card.basketBp1 = eng().mapApiBasketToLocal(hit.basketBp1 || []);
    view = "card";
    deep = false;
    return true;
  }

  async function openCard(nick, subId, sheet) {
    var gen = ++cardOpenGen;
    var shown = previewCardFromList(nick, subId, sheet);
    if (shown) {
      sh().resetScroll();
      paint();
    } else {
      sh().toast("Открываю…");
    }
    try {
    var res = await api().apiGet({
      action: "getSubscription",
      nick: nick || "",
      subId: subId || "",
      segment: sheet,
      sheet: sheet,
      _: String(Date.now())
    /* cacheTtlMs:0 — иначе reopen ≤20с поднимает старую указанную (145) поверх свежего coef. */
    }, { timeoutMs: 22000, cacheTtlMs: 0 });
    if (gen !== cardOpenGen) return;
    if (!res || res.status !== "success" || res.found === false) { sh().toast((res && res.message) || "Не открылось"); return; }
    card = blankCard();
    Object.keys(card).forEach(function (k) {
      if (k === "status") return;
      if (res[k] != null && res[k] !== "") card[k] = res[k];
    });
    card.status = res.ppStatus || res.stage || "";
    card.sheet = (Number(res.rowIndex) > 0 && res.sheet) ? res.sheet : (sheet || res.sheet || "ПП");
    card.nick = res.nick || nick || "";
    card.label = res.label || res.nick || nick || "";
    card.openedNick = String(card.nick || "").trim();
    card.openedLabel = String(card.label || "").trim();
    card.subId = res.subId || subId || "";
    card.basket = eng().mapApiBasketToLocal(res.basket || []);
    card.basket2 = eng().mapApiBasketToLocal(res.basket2 || []);
    card.basketBp1 = eng().mapApiBasketToLocal(res.basketBp1 || []);
    card.basketBp2 = eng().mapApiBasketToLocal(Array.isArray(res.basketBp2) ? res.basketBp2 : []);
    card.basketBp2Keep = Array.isArray(res.basketBp2)
      ? card.basketBp2.map(function (it) { return Object.assign({}, it); })
      : null;
    /* t516u-clients #7: нормализуем сердце Целое→Ломтики при открытии. */
    normalizeCardHeartFractions_();
    /* t454u: явный флаг или unequal slots → manual; иначе auto-materialize in-memory. */
    card.ppManualDist = !!(eng().parsePpManualDist_ && eng().parsePpManualDist_(res.ppManualDist));
    try { cardApplyPpDistOnOpen_(); } catch (eDist) { /* stub/eng без t454u — карточку всё равно рисуем */ }
    if (card.sheet === "БП" || String(sheet || "") === "БП") {
      if (!card.basketBp1.length && card.basket.length) card.basketBp1 = card.basket.slice();
    }
    // hot-fix: calc только RAW26; сохранённый [SCHEME:] не затираем, D1 цены не пишем
    card.scheme = P().parsePpSchemeFromWishes_(res.wishes || "") || res.ppScheme || res.scheme || (card.sheet === "ПП" ? "RAW26" : "");
    /* Сохранённый coef — только тег [COEF:] в wishes.
       Без тега UI показывает 2.6, но не пишет его, пока пользователь не тронул. */
    var coef = P().parsePpCoefFromWishes_(res.wishes || "");
    card.coefTouched = false;
    if (coef != null && isFinite(Number(coef)) && Number(coef) > 0) {
      card.coef = String(coef);
      card.coefSaved = true;
    } else {
      card.coef = PP_COEF_DEFAULT;
      card.coefSaved = false;
    }
    card.serviceGeo = serviceGeoOf_(res.wishes || "", res.serviceGeo);
    var parsedBp = W() ? W().parseWishes(res.wishes || "") : null;
    card.wishes = staffWishes_(res.wishes || "");
    /* t516u-clients #4: IG отдельно от имени/ника. */
    card.igNick = String(res.igNick || igHandleFromSubNick_(res.nick) || igHandleFromSubNick_(res.label) || "").replace(/^@+/, "");
    if (parsedBp && parsedBp.bpWeeksSet) {
      card.bpWeeks = parsedBp.bpWeeks;
      card.bpWeeksSet = true;
      if (!card.bpOutcome && parsedBp.bpOutcome) card.bpOutcome = parsedBp.bpOutcome;
      if (parsedBp.bpKind) card.bpKind = parsedBp.bpKind;
      // GB-50: источник с тега wishes
      if (parsedBp.acquireSource) card.acquireSource = parsedBp.acquireSource;
    }
    if (res.bpWeeksSet === true || res.bpWeeksSet === "1" || res.bpWeeksSet === 1) {
      card.bpWeeksSet = true;
      if (res.bpWeeks != null && res.bpWeeks !== "") card.bpWeeks = res.bpWeeks;
    } else if (!card.bpWeeksSet && res.bpWeeks != null && res.bpWeeks !== "") {
      card.bpWeeks = res.bpWeeks;
    }
    if (res.bpOutcome != null) card.bpOutcome = res.bpOutcome;
    if (res.extendPrice != null && res.extendPrice !== "") card.extendPrice = res.extendPrice;
    var addr = splitAddr(card.address || "");
    card.addrStreet = addr.street;
    card.addrEntrance = addr.entrance;
    card.addrFloor = addr.floor;
    card.addrFlat = addr.flat;
    card.statedCost = res.statedCost != null ? res.statedCost : (res.factCost || "");
    card.calcFactCost = res.calcFactCost || res.factCost || "";
    card.fracs = Object.assign({}, price.fracs);
    if (!card.packCounts) card.packCounts = { u1: 0, u2: 0, u3: 0, up4: 0 };
    card._rawCost = null;
    card._rawCostSource = "";
    card._rawCostAtCoef = "";
    card._awaitLiveRaw = false;
    card.priceDirty = false;
    view = "card";
    deep = false;
    sh().resetScroll();
    sh().hideToast();
    paint();
    /* Сырьё в кэш без смены указанной — иначе coef на нулевой цене с листа «не едет».
       Сначала invert (мгновенно), live тихим запросом перебьёт на настоящий cost. */
    if (card.sheet === "ПП" && (card.basket || []).length) {
      seedCardRawCostIfNeeded_(card.coef);
      // hot-fix: сразу card.econ, чтобы маржа не была 100% от нулевого себеса
      try { fillCardEconLocal_(); } catch (eOpenEcon) {}
      paintInterestLive_();
      seedCardRawFromLiveQuiet_().catch(function () {});
    }
    loadPeople().then(function () {
      if (gen !== cardOpenGen) return;
      if (view === "card" && card) paint();
    });
    } catch (eCard) {
      sh().toast((eCard && eCard.message) || "Не открылось");
    }
  }

  function flushClientNotes() {
    var wishesEl = document.getElementById("cxWishes");
    if (wishesEl && card) card.wishes = wishesEl.value;
    var noteEl = document.getElementById("cxNote");
    if (noteEl) price.note = noteEl.value;
    var enEl = document.getElementById("cxEnNote");
    if (enEl && enroll) enroll.note = enEl.value;
    if (enroll && !String(enroll.note || "").trim() && String(price.note || "").trim()) enroll.note = price.note;
  }

  async function saveCard() {
    flushClientNotes();
    if (!card) return;
    /* t516u-clients #7: при сохранении сердце Целое → Ломтики. */
    normalizeCardHeartFractions_();
    /* t454u: auto N2 — материализуем ПП1/ПП2 перед записью (без повторного half на suggest). */
    if (card.sheet === "ПП" && monthN(card.deliveries || 1) >= 2 && !card.ppManualDist) {
      cardMaterializeAutoSplit_({});
    }
    /* Пересчёт fact при dirty; указанную с формы не затираем (t448u split/monthly). */
    if (card.sheet === "ПП" && card.priceDirty) {
      try { await refreshCardPpPrice_({ force: true, overwriteStated: false }); } catch (ePrice) {}
    }
    var wishes = staffWishes_(card.wishes || "");
    var persistCoef = card.sheet === "ПП" && !!(card.coefSaved || card.coefTouched);
    var coefOut = persistCoef ? effectivePpCoef_(card.coef) : "";
    if (card.sheet === "ПП") {
      if (persistCoef) {
        wishes = P().stampPpCoefIntoWishes_(wishes, coefOut);
        card.coef = coefOut;
        card.coefSaved = true;
        card.coefTouched = false;
      }
      if (card.scheme === "RAW26" || P().parsePpSchemeFromWishes_(wishes)) wishes = P().stampPpSchemeIntoWishes_(wishes, card.scheme);
    }
    var ownerName = "";
    people.forEach(function (p) { if (String(p.telegramId) === String(card.ownerTelegramId)) ownerName = p.name || ""; });
    var openedNick = String(card.openedNick || "").trim();
    var openedLabel = String(card.openedLabel || "").trim();
    var nextNick = String(card.nick || card.label || "").trim();
    var body = {
      action: "saveSubscription",
      nick: nextNick,
      label: card.label || card.nick,
      subId: card.subId || "",
      sheet: card.sheet,
      segment: card.sheet,
      deliveries: card.deliveries || "",
      ppStatus: card.status || "",
      wishes: wishes,
      igNick: card.igNick || "",
      address: card.address || "",
      phone: card.phone || "",
      doorCode: card.doorCode || "",
      note: wishes,
      geo: card.serviceGeo || null,
      factCost: card.sheet === "ПП" ? (card.statedCost || "") : (card.factCost || ""),
      statedCost: card.sheet === "ПП" ? (card.statedCost || "") : "",
      calcFactCost: card.sheet === "ПП" ? (card.calcFactCost || card.statedCost || "") : "",
      statedTouched: card.statedTouched ? "1" : "0",
      basket: card.sheet === "БП" ? card.basketBp1 : card.basket,
      basket2: Number(card.deliveries) >= 2 ? card.basket2 : undefined,
      /* t454u: ручное распределение ПП1/ПП2. */
      ppManualDist: card.sheet === "ПП" && Number(card.deliveries) >= 2 && card.ppManualDist ? "1" : "0",
      /* Пустой coef → GAS/D1 не штампует [COEF:] на старые карточки без тега. */
      coef: card.sheet === "ПП" ? coefOut : "",
      scheme: card.sheet === "ПП" ? (card.scheme || "") : "",
      dogName: card.dogName || "",
      dogBreed: card.dogBreed || "",
      dogWeight: card.dogWeight || "",
      packCounts: card.sheet === "ПП" ? card.packCounts : null
    };
    if (openedNick && nextNick && openedNick.toUpperCase() !== nextNick.toUpperCase()) {
      body.prevNick = openedNick;
      body.prevLabel = openedLabel || openedNick;
    }
    if (card.sheet === "БП") {
      body.surveyBp2Due = card.surveyBp2Due || "";
      body.surveyFinalDue = card.surveyFinalDue || "";
      body.ownerTelegramId = card.ownerTelegramId || "";
      body.ownerName = ownerName;
      body.basketBp1 = card.basketBp1;
      if (card.basketBp2Keep && card.basketBp2Keep.length) body.basketBp2 = card.basketBp2Keep;
      if (card.bpWeeksSet) body.bpWeeks = String(card.bpWeeks);
      body.bpOutcome = card.bpOutcome || "";
      body.bpKind = card.bpKind || "";
      body.bpDoneAt = card.bpDoneAt || "";
      // GB-50: источник с карточки
      var acqEl = document.getElementById("cxAcquireSource");
      if (acqEl) card.acquireSource = String(acqEl.value || "").trim();
      body.acquireSource = card.acquireSource || "";
      if (W() && W().stampWishes) {
        body.wishes = W().stampWishes(wishes || "", {
          bpWeeks: card.bpWeeksSet ? card.bpWeeks : undefined,
          bpOutcome: card.bpOutcome || "",
          bpKind: card.bpKind || "",
          bpDoneAt: card.bpDoneAt || ""
        });
        body.note = body.wishes;
      }
    }
    var res = await api().apiPost(body);
    if (!res || res.status !== "success") { sh().toast((res && res.message) || "ошибка записи"); return false; }
    sh().toast("Сохранено");
    card.openedNick = nextNick || card.openedNick;
    card.openedLabel = String(card.label || card.openedLabel || "").trim();
    subs.forEach(function (s) {
      if (String(s.sheet || "") && card.sheet && String(s.sheet) !== String(card.sheet)) return;
      var sid = String(s.subId || "");
      var cid = String(card.subId || "");
      if (cid && sid && cid !== sid) return;
      var was = openedNick && (String(s.nick || "") === openedNick || String(s.label || "") === openedLabel);
      var now = String(s.nick || "") === String(card.nick || "");
      if (!was && !now) return;
      s.label = card.label || s.label;
      s.nick = card.nick || s.nick;
      s.phone = card.phone || s.phone;
      s.address = card.address || s.address;
      s.status = card.status || s.status;
    });
    loadSubs(false).then(function () {
      if (view === "list") paint();
    });
    return true;
  }

  async function enrollGo() {
    flushClientNotes();
    if (!enroll) return;
    var nick = String(enroll.nick || "").replace(/^@+/, "").trim();
    if (!nick) { sh().toast("Укажи ник Instagram"); return; }
    if (price.mode === "retail") { sh().toast("Для внесения в ПП нужен режим «Подписка»"); return; }
    var items = allItems();
    if (!items.length) { sh().toast("Состав пуст"); return; }
    var ok = await sh().confirm({ title: "В лист ПП", text: "Внести " + nick + (enroll.displayName ? " (" + enroll.displayName + ")" : "") + " в лист ПП?", ok: "Внести", cancel: "Отмена" });
    if (!ok) return;
    var built = await buildPpOffer(items);
    if (built && (built.sub > 0 || built.packagesByn > 0)) price.fact = built.sub;
    var scheme = price.scheme || P().defaultPpSchemeForNewLocal_();
    var wishes = P().stampPpSchemeIntoWishes_(P().stampPpCoefIntoWishes_(staffWishes_(enroll.note || ""), price.coef), scheme);
    var fact = enroll.fact;
    if (scheme === "RAW26" && price.fact) fact = price.fact;
    var body = {
      action: "enrollDeferredToPp",
      telegramId: tid(),
      clientNick: nick,
      displayName: enroll.displayName || "",
      deliveriesN: Number(enroll.deliveriesN) || Number(price.deliveriesN) || 1,
      wishes: wishes,
      note: wishes,
      scheme: scheme,
      coef: String(price.coef),
      address: enroll.address || "",
      phone: enroll.phone || "",
      factCost: fact,
      statedTouched: "0",
      packCounts: packCountsForApi_(),
      basket: items,
      basket2: (Number(enroll.deliveriesN) >= 2 ? (price.baskets[2] || []) : undefined)
    };
    if (enroll.id) body.id = enroll.id;
    var res = await api().apiPost(body);
    if (!res || res.status !== "success") {
      sh().toast("Не внеслось в ПП: " + ((res && (res.message || res.detail)) || "ошибка"));
      return;
    }
    sh().toast(enroll.id ? "Отправлено в ПП" : "Внесено в ПП: " + nick);
    if (root.BoinyaWeek && root.BoinyaWeek.noteMonth) root.BoinyaWeek.noteMonth({ op: "touch" });
    enroll = null;
    editingId = "";
    seg = "pp";
    view = "list";
    paint();
    loadSubs(false).then(function () { if (view === "list") paint(); });
  }

  function applyPayload(pl) {
    pl = pl || {};
    price = blankPrice();
    price.mode = (P().priceModeKey(pl.mode) === "retail") ? "retail" : "pp";
    price.baskets[1] = (pl.baskets && (pl.baskets[1] || pl.baskets["1"])) || pl.basket || [];
    price.baskets[2] = (pl.baskets && (pl.baskets[2] || pl.baskets["2"])) || [];
    price.dogCount = pl.dogCount === 2 ? 2 : 1;
    price.activeDog = pl.activeDog === 2 ? 2 : 1;
    price.dogNames = { 1: (pl.dogNames && pl.dogNames[1]) || "", 2: (pl.dogNames && pl.dogNames[2]) || "" };
    price.deliveriesN = pl.deliveriesN || 2;
    price.coef = pl.coef || 2.6;
    price.scheme = pl.scheme || P().defaultPpSchemeForNewLocal_();
    price.note = pl.note || "";
    price.message = pl.lastMessage || "";
    if (pl.packCounts) {
      price.packs.small = pl.packCounts.small || pl.packCounts.u1 || 0;
      price.packs.medium = pl.packCounts.medium || pl.packCounts.u2 || 0;
      price.packs.large = pl.packCounts.large || pl.packCounts.u3 || 0;
      price.packs.legs = pl.packCounts.legs || pl.packCounts.up4 || 0;
      var savedPacks = (Number(price.packs.small) || 0) + (Number(price.packs.medium) || 0) + (Number(price.packs.large) || 0) + (Number(price.packs.legs) || 0);
      price.packsManual = pl.packsManual != null ? !!pl.packsManual : savedPacks > 0;
    }
    if (pl.fracRates) price.fracs = Object.assign(price.fracs, pl.fracRates);
  }

  function armEnroll(item) {
    var pl = (item && item.payload) || {};
    applyPayload(pl);
    enroll = {
      id: item && item.id || "",
      displayName: pl.displayName || pl.clientName || "",
      nick: (item && item.clientNick) || pl.clientNick || "",
      note: pl.note || "",
      address: pl.address || "",
      phone: pl.phone || "",
      deliveriesN: pl.deliveriesN || price.deliveriesN || 1,
      fact: pl.subTotal != null ? Math.round(Number(pl.subTotal) * 100) / 100 : ""
    };
    view = "list";
    seg = "calc";
  }

  function armEdit(item) {
    var pl = (item && item.payload) || {};
    applyPayload(pl);
    editingId = (item && item.id) || "";
    // defer-nick-keep-h1: подставить сохранённый ник, не спрашивать повторно
    deferredClientNick = String((item && item.clientNick) || pl.clientNick || pl.client || "").trim();
    enroll = null;
    view = "list";
    seg = "calc";
  }

  async function migrateRaw() {
    if (!card || card.sheet !== "ПП") { sh().toast("Только для ПП"); return; }
    var nick = String(card.nick || card.label || "").trim();
    if (!nick && !card.subId) { sh().toast("Нет ника"); return; }
    var ok = await sh().confirm({
      title: "Новая схема",
      text: "Перевести на схему сырьё×2.6 + recover + 9×N?\n\nУказанная цена на карточке пересчитается.\nУже стоящие доставки в календаре не меняются.",
      ok: "Перевести",
      cancel: "Отмена"
    });
    if (!ok) return;
    sh().toast("Перевожу…");
    var res = null;
    try {
      res = await api().apiGet({
        action: "migratePpToRaw26Scheme",
        nick: nick || card.label || "",
        subId: card.subId || "",
        telegramId: tid(),
        applyStated: "1",
        _: String(Date.now())
      }, { timeoutMs: 28000, cacheTtlMs: 0 });
    } catch (e) { res = null; }
    if (!res || res.status !== "success") {
      sh().toast((res && res.message) || "Не удалось — нужен Deploy Code.gs");
      return;
    }
    sh().toast("Схема обновлена");
    openCard(card.nick || nick, card.subId, card.sheet);
  }

  function writeLineGrams_(it, n) {
    it.value = n;
    it.val = n;
    it.gramManual = true;
    if (it.sources && it.sources.length === 1) {
      it.sources[0].val = n;
      it.sources[0].value = n;
      if (it.ratio && it.ratio.length) it.ratio[0] = n;
    }
  }

  function applyClientGrams_(node, commit) {
    var kind = node.getAttribute("data-act");
    var i = Number(node.getAttribute("data-i"));
    var it = kind === "cl-pick-g-in"
      ? (pick.result && pick.result.items ? pick.result.items[i] : null)
      : (activeBasket() || [])[i];
    if (!it) return;
    var parsed = root.BoinyaOrders.parseGramText_(node.value);
    if (parsed.n) {
      writeLineGrams_(it, parsed.n);
      if (kind === "cl-gqty-in" && view === "card" && card && card.sheet === "ПП") {
        cardMarkManualDistIfEditing_();
        scheduleCardPpRecalc_({ basketChanged: true });
      } else if (kind === "cl-gqty-in" && (seg === "calc" || view === "card")) {
        schedulePpMessage();
      }
    } else if (commit) {
      sh().toast(parsed.bad === "frac" ? "Только целые граммы" : "Нужны граммы");
      node.value = String(it.val != null ? it.val : (it.value || ""));
    }
  }

  function stepClientGrams_(act, node) {
    var i = Number(node.getAttribute("data-i"));
    var fromPick = act === "cl-pick-g";
    var list = fromPick ? (pick.result && pick.result.items) : activeBasket();
    var it = list && list[i];
    if (!it) return;
    var cur = Number(it.value != null ? it.value : it.val);
    var next = root.BoinyaOrders.gramStep_(cur, Number(node.getAttribute("data-dir")));
    if (next <= 0) {
      list.splice(i, 1);
      if (!fromPick) setActiveBasket(list.slice());
    } else writeLineGrams_(it, next);
    if (fromPick) paintPick();
    else {
      cardMarkManualDistIfEditing_();
      paint();
      if (view === "card" && card && card.sheet === "ПП") scheduleCardPpRecalc_({ basketChanged: true });
      else if (seg === "calc" || view === "card") schedulePpMessage();
    }
  }

  function onAct(act, node) {
    if (act === "input" || act === "change") {
      if (crumbDraft && node && node.getAttribute) {
        var crumbAct = node.getAttribute("data-act");
        if (crumbAct === "cl-csrc") {
          var idx = Number(node.getAttribute("data-i"));
          var parts = String(node.value || "").split("|");
          while (crumbDraft.sources.length <= idx) crumbDraft.sources.push("");
          crumbDraft.sources[idx] = parts[1] || "";
          renderCrumbPicker();
          return true;
        }
        if (crumbAct === "cl-cgram") {
          var gi = Number(node.getAttribute("data-i"));
          if (!crumbDraft.grams) crumbDraft.grams = [];
          var mixParsed = root.BoinyaOrders.parseGramText_(node.value);
          if (mixParsed.n) crumbDraft.grams[gi] = String(mixParsed.n);
          else if (mixParsed.empty) crumbDraft.grams[gi] = "";
          else if (act === "change") {
            sh().toast(mixParsed.bad === "frac" ? "Только целые граммы" : "Нужны граммы");
            node.value = crumbDraft.grams[gi] || "";
          }
          return true;
        }
        if (crumbAct === "cl-cqty-in") {
          var qtyParsed = root.BoinyaOrders.parseGramText_(node.value);
          if (qtyParsed.n) crumbDraft.qty = qtyParsed.n;
          else if (qtyParsed.empty) {
            crumbDraft.qty = "";
            if (act === "change") sh().toast("Нужны граммы");
          } else if (act === "change") {
            sh().toast(qtyParsed.bad === "frac" ? "Только целые граммы" : "Нужны граммы");
            node.value = crumbDraft.qty == null || crumbDraft.qty === "" ? "" : String(crumbDraft.qty);
          }
          return true;
        }
      }
      if (node && node.getAttribute && (node.getAttribute("data-act") === "cl-gqty-in" || node.getAttribute("data-act") === "cl-pick-g-in")) {
        applyClientGrams_(node, act === "change");
        return true;
      }
      return readNode(node, { soft: act === "input" });
    }
    if (!node || String(act || "").indexOf("cl-") !== 0 && act !== "cseg") {
      if (act !== "cl-open") return false;
    }
    if (act === "cseg") return false;
    if (act === "cl-refresh") {
      ppMoney = null;
      ppMoneyState = "";
      if (seg === "pp") loadPpMoney().then(function () { if (view === "list" && seg === "pp") paint(); });
      loadSubs(true).then(paint);
      return true;
    }
    if (act === "cl-bp-add") { showBpForm = true; loadPeople().then(paint); return true; }
    if (act === "cl-bp-kind") {
      var kindEl = document.getElementById("cxBpKind");
      if (kindEl) kindEl.value = node.getAttribute("data-k") || "free";
      var segItems = document.querySelectorAll('[data-act="cl-bp-kind"]');
      for (var bi = 0; bi < segItems.length; bi++) {
        var on = segItems[bi].getAttribute("data-k") === (kindEl && kindEl.value);
        if (on) segItems[bi].classList.add("b-seg__item--on");
        else segItems[bi].classList.remove("b-seg__item--on");
      }
      return true;
    }
    if (act === "cl-bp-done") { doneBp(); return true; }
    if (act === "cl-bp-week2") { extendBpWeek2(); return true; }
    if (act === "cl-bp-cancel") { showBpForm = false; paint(); return true; }
    if (act === "cl-bp-save") { saveBp(); return true; }
    if (act === "cl-edit-mode") { editMode = !editMode; if (!editMode) picked = {}; paint(); return true; }
    if (act === "cl-pick") {
      var key = node.getAttribute("data-key");
      picked[key] = !picked[key];
      paint();
      return true;
    }
    if (act === "cl-del-picked") { delPicked(); return true; }
    if (act === "cl-open") {
      if (editMode) return true;
      listScroll = sh().scrollTop();
      openCard(node.getAttribute("data-nick"), node.getAttribute("data-sub"), node.getAttribute("data-sheet"));
      return true;
    }
    if (act === "cl-back") {
      view = "list";
      card = null;
      deep = false;
      sh().restoreScrollTo(listScroll);
      if (!subs.length) {
        subsLoading = true;
        paint();
        loadSubs(false).then(function () { if (view === "list") { sh().restoreScrollTo(listScroll); paint(); } });
      } else paint();
      return true;
    }
    if (act === "cl-slot") { if (card) card.slot = Number(node.getAttribute("data-n")) || 1; paint(); return true; }
    if (act === "cl-manual-dist") {
      /* t454u: тумблер «Ручное распределение». */
      if (!(card && card.sheet === "ПП")) return true;
      var wantManual = node && node.type === "checkbox" ? !!node.checked : !card.ppManualDist;
      if (wantManual) {
        if (!card.ppManualDist) {
          /* auto→manual: сначала материализуем слоты, потом правим вручную. */
          cardMaterializeAutoSplit_({});
          card.ppManualDist = true;
        }
      } else if (card.ppManualDist) {
        /* manual→auto: сумма слотов → auto, без потери qty. */
        cardMaterializeAutoSplit_({ forceFromSum: true });
        card.ppManualDist = false;
      }
      paint();
      return true;
    }
    if (act === "cl-deep") { deep = !deep; paint(); return true; }
    if (act === "cl-coef") {
      applyPpCoef_(node.getAttribute("data-v"), { soft: false, fallback: PP_COEF_DEFAULT });
      /* schedule уже сделал локальный quote в card.statedCost — paint покажет новую цену сразу. */
      paint();
      return true;
    }
    if (act === "cl-migrate") { migrateRaw(); return true; }
    if (act === "cl-add" || act === "cl-manual") { openAdd(); return true; }
    if (act === "cl-cat") { pickerCat(node.getAttribute("data-cat")); return true; }
    if (act === "cl-ckind") {
      if (!crumbDraft) return true;
      crumbDraft.kind = node.getAttribute("data-kind") || "dress";
      crumbDraft.sources = [];
      crumbDraft.grams = [];
      renderCrumbPicker();
      return true;
    }
    if (act === "cl-csrc-add") {
      if (!crumbDraft) return true;
      crumbDraft.sources.push("");
      if (!crumbDraft.grams) crumbDraft.grams = [];
      crumbDraft.grams.push("");
      renderCrumbPicker();
      return true;
    }
    if (act === "cl-csrc-del") {
      if (!crumbDraft) return true;
      crumbDraft.sources.pop();
      if (crumbDraft.grams) crumbDraft.grams.pop();
      renderCrumbPicker();
      return true;
    }
    if (act === "cl-cqty-in" || act === "cl-gqty-in" || act === "cl-pick-g-in") return true;
    if (act === "cl-cqty") {
      if (!crumbDraft || !node.getAttribute("data-dir")) return true;
      var crumbDir = Number(node.getAttribute("data-dir"));
      crumbDraft.qty = root.BoinyaOrders.gramBump_(crumbDraft.qty, crumbDir);
      renderCrumbPicker();
      return true;
    }
    if (act === "cl-gqty" || act === "cl-pick-g") {
      if (!node.getAttribute("data-dir")) return true;
      stepClientGrams_(act, node);
      return true;
    }
    if (act === "cl-cadd") { addCrumbFromDraft(); return true; }
    if (act === "cl-sku") { askQty(node.getAttribute("data-cat"), node.getAttribute("data-name")); return true; }
    if (act === "cl-del-line") {
      var list = activeBasket().slice();
      list.splice(Number(node.getAttribute("data-i")), 1);
      setActiveBasket(list);
      cardMarkManualDistIfEditing_();
      paint();
      if (view === "card" && card && card.sheet === "ПП") scheduleCardPpRecalc_({ basketChanged: true });
      else schedulePpMessage();
      return true;
    }
    if (act === "cl-clear") {
      setActiveBasket([]);
      cardMarkManualDistIfEditing_();
      if (seg === "calc" && view !== "card") {
        price.retailDelivery = "";
        price.message = "";
      }
      paint();
      if (view === "card" && card && card.sheet === "ПП") scheduleCardPpRecalc_({ basketChanged: true });
      else if (view === "card" || seg === "calc") schedulePpMessage();
      return true;
    }
    if (act === "cl-save") { saveCard(); return true; }
    if (act === "cl-delete") { delCard(); return true; }
    if (act === "cl-move") { moveCard(node.getAttribute("data-to")); return true; }
    if (act === "cl-msg") { clientMessage(); return true; }
    if (act === "cl-econ") { econ(); return true; }
    if (act === "cl-recalc") { recalcCard(); return true; }
    if (act === "cl-to-pp") { toPp(); return true; }
    /* t516u-clients #10: «Отметить контакт» убрана — no-op на старых кнопках. */
    if (act === "cl-touch") { sh().toast("Контакт больше не отмечаем — смотри опросник"); return true; }
    if (act === "cl-mode") {
      // calc-cost-tab-h1: режимы pp | retail | cost
      var rawM = String(node.getAttribute("data-m") || "");
      var nextMode = rawM === "retail" ? "retail" : (rawM === "cost" ? "cost" : "pp");
      if (nextMode !== price.mode) {
        price.retailDelivery = "";
        // hot-fix: PP↔retail — сброс старой разбивки подписки
        price.message = "";
        price._lastFact = null;
        price.subTotal = null;
        price.fact = "";
      }
      price.mode = nextMode;
      paint();
      schedulePpMessage();
      return true;
    }
    if (act === "cl-cost-refresh") {
      compose();
      return true;
    }
    if (act === "cl-rdel") {
      var rdel = String(node.getAttribute("data-v") || "");
      price.retailDelivery = rdel === "plus15" ? "plus15" : (rdel === "paid" ? "paid" : "free");
      var retailList = allItems();
      if (retailList.length) {
        var retailPick = retailWithPacks_(retailList);
        price.fact = retailPick.total;
        price.message = P().composeRetailClientMessage(retailList, retailPick.total, price.note);
      }
      paint();
      return true;
    }
    if (act === "cl-dogs") { price.dogCount = Number(node.getAttribute("data-n")) === 2 ? 2 : 1; if (price.dogCount < 2) price.activeDog = 1; paint(); schedulePpMessage(); return true; }
    if (act === "cl-dog") { price.activeDog = Number(node.getAttribute("data-n")) === 2 ? 2 : 1; paint(); schedulePpMessage(); return true; }
    if (act === "cl-pslot") { price.slot = Number(node.getAttribute("data-n")) || 1; paint(); schedulePpMessage(); return true; }
    if (act === "cl-repack") {
      var rec = P().recountPacks(allItems());
      price.packs = rec.counts;
      price.packsManual = false;
      sh().toast("Пакеты пересчитаны из состава");
      paint();
      schedulePpMessage();
      return true;
    }
    if (act === "cl-ig") { applyIg(); return true; }
    if (act === "cl-ig-clear") { price.ig = ""; paint(); return true; }
    // copy-compose-btn-h1: cl-compose = копирование (с compose при пустом тексте)
    if (act === "cl-compose") { copyComposeMsg_(); return true; }
    if (act === "cl-copy") { copyMsg(price.message || pick.text); return true; }
    if (act === "cl-defer") {
      if (price.mode === "cost") { sh().toast("В Себес запись не нужна"); return true; } // calc-cost-tab-h1
      deferCalc();
      return true;
    }
    if (act === "cl-order-open") {
      if (price.mode === "cost") { sh().toast("В Себес запись не нужна"); return true; } // calc-cost-tab-h1
      openRetailOrder();
      return true;
    }
    if (act === "cl-enroll-open") {
      if (price.mode === "cost") { sh().toast("В Себес запись не нужна"); return true; } // calc-cost-tab-h1
      if (price.mode === "retail") { openRetailOrder(); return true; }
      enroll = enroll || { id: "", displayName: "", nick: "", note: price.note, address: "", phone: "", deliveriesN: price.deliveriesN, fact: price.fact || "" };
      paint();
      return true;
    }
    if (act === "cl-enroll-cancel") { enroll = null; paint(); return true; }
    if (act === "cl-enroll-go") { enrollGo(); return true; }
    if (act === "cl-sv-add") { showSurveyForm = true; loadPeople().then(paint); return true; }
    if (act === "cl-sv-cancel") { showSurveyForm = false; paint(); return true; }
    if (act === "cl-sv-save") { saveSurvey(); return true; }
    if (act === "cl-sv-st") { surveyStatus(Number(node.getAttribute("data-i")), node.getAttribute("data-st")); return true; }
    if (act === "cl-sv-choice") { surveyChoice(Number(node.getAttribute("data-i")), node.getAttribute("data-choice")); return true; }
    /* bot-msgs-h1: cl-sv-owner / surveyOwner убраны — получатель = менеджер карточки */
    if (act === "cl-sv-del") { delSurveys(); return true; }
    if (act === "cl-pick-type") { pick.type = node.getAttribute("data-t"); paint(); return true; }
    if (act === "cl-pick-clear") { pick.anketa = ""; pick.result = null; pick.text = ""; paint(); return true; }
    if (act === "cl-pick-go" || act === "cl-pick-again") { runPick(); return true; }
    if (act === "cl-pick-del") {
      if (pick.result) pick.result.items.splice(Number(node.getAttribute("data-i")), 1);
      paint();
      return true;
    }
    if (act === "cl-pick-calc") { pickIntoCalc(); return true; }
    return false;
  }

  async function saveBp() {
    /* t516u-clients #10: карточка БП + опросник; задачу «Предложить переход на ПП» не ставим. */
    var nick = (document.getElementById("cxBpNick") || {}).value || "";
    nick = String(nick).trim();
    if (!nick) { sh().toast("Укажи ник"); return; }
    var fresh = W() && W().newCardFields ? W().newCardFields() : { status: "БП", surveyKind: "final", bpWeeks: "1" };
    var ownerId = (document.getElementById("cxBpOwner") || {}).value || "";
    if (!ownerId) { sh().toast("Выбери менеджера карточки"); return; }
    var ownerName = "";
    people.forEach(function (p) { if (String(p.telegramId) === String(ownerId)) ownerName = p.name || ""; });
    var surveyDate = (document.getElementById("cxBpDate") || {}).value || ymdPlusDaysLocal_("", 4);
    var bpKind = String((document.getElementById("cxBpKind") || {}).value || "free");
    var wishes = "";
    if (W() && W().stampWishes) wishes = W().stampWishes("", { bpWeeks: 1, bpKind: bpKind });
    var address = (document.getElementById("cxBpAddress") || {}).value || "";
    var phone = (document.getElementById("cxBpPhone") || {}).value || "";
    // GB-50: источник клиента → meta.acquireSource
    var acquireSource = String((document.getElementById("cxBpSource") || {}).value || "").trim();
    var payload = {
      action: "ensureBpFromOrder",
      nick: nick,
      label: nick,
      createCard: "1",
      needSurvey: "1",
      status: fresh.status || "БП",
      ppStatus: fresh.ppStatus || fresh.status || "БП",
      stage: fresh.stage || "БП",
      sheet: "БП",
      segment: "БП",
      surveyDate: surveyDate,
      surveyKind: fresh.surveyKind || "final",
      wishes: wishes,
      address: address,
      phone: phone,
      ownerTelegramId: ownerId,
      ownerName: ownerName,
      basket: "[]",
      bpWeeks: "1",
      bpKind: bpKind,
      skipPpRemind: "1",
      acquireSource: acquireSource
    };
    var res = await api().apiGet(payload, { timeoutMs: 60000, cacheTtlMs: 0 });
    if (!res || (res.status !== "success" && res.status !== "accepted")) { sh().toast("Не создалось: " + ((res && res.message) || "нет ответа")); return; }
    subs = subs.filter(function (s) {
      return !(sheetKey_(s) === "БП" && String(s.nick || "").trim().toUpperCase() === nick.toUpperCase());
    });
    subs.unshift({
      nick: nick,
      label: nick,
      sheet: "БП",
      segment: "БП",
      status: "БП1",
      bpWeeks: 1,
      bpWeeksSet: true,
      phone: phone,
      address: address,
      wishes: wishes,
      ownerTelegramId: ownerId,
      ownerName: ownerName,
      surveyFinalDue: surveyDate,
      acquireSource: acquireSource
    });
    sh().toast("Клиент БП сохранён");
    showBpForm = false;
    paint();
    loadSubs(true).then(function () { if (view === "list" && seg === "bp") paint(); });
  }

  async function delPicked() {
    var keys = Object.keys(picked).filter(function (k) { return picked[k]; });
    if (!keys.length) { sh().toast("Никого не выбрано"); return; }
    var ok = await sh().confirm({ title: "Удалить", text: "Удалить выбранных (" + keys.length + ")?", ok: "Удалить", cancel: "Отмена" });
    if (!ok) return;
    var rows = filteredSubs().filter(function (s, i) { return picked[String(s.subId || s.nick || i)]; });
    var res = await api().apiGet({
      action: "deleteSubscriptionBatch",
      sheet: "БП",
      segment: "БП",
      items: JSON.stringify(rows.map(function (s) { return { nick: s.nick, subId: s.subId, label: s.label }; })),
      _: String(Date.now())
    }, { timeoutMs: 90000, cacheTtlMs: 0 });
    if (!res || res.status !== "success") { sh().toast((res && res.message) || "Не удалилось"); return; }
    rows.forEach(dropSub_);
    picked = {};
    editMode = false;
    if (card && droppedSubs[subDropKey_(card)]) {
      cardOpenGen++;
      view = "list";
      card = null;
      deep = false;
    }
    sh().restoreScrollTo(listScroll);
    paint();
    sh().toast("Удалено");
    loadSubs(true).then(function () { if (view === "list") paint(); });
  }

  function fractionsWithoutCrumb_(list) {
    return (list || []).filter(function (f) {
      return !/^крошк/i.test(String(f).trim());
    });
  }

  function visibleFracs_(cat, name) {
    return fractionsWithoutCrumb_(eng().catalogFractionsForUi_(cat, name) || []);
  }

  /** Новая строка расчёта: скрытую фракцию заменяем видимой, старые записи не трогаем. */
  function snapCalcFrac_(cat, name, sub) {
    var fracs = visibleFracs_(cat, name);
    if (!fracs.length) return sub || "";
    if (!sub || fracs.indexOf(sub) >= 0) return sub || "";
    var up = String(sub).toUpperCase().replace(/Ё/g, "Е");
    if ((/^ПОЛОСК/.test(up) || /^КРУП/.test(up)) && fracs.indexOf("Кусочки") >= 0) return "Кусочки";
    if ((/^ПОЛОСК/.test(up) || /^КРУП/.test(up)) && fracs.indexOf("Среднее") >= 0) return "Среднее";
    return fracs[0];
  }

  async function askQty(cat, name) {
    var fracs = visibleFracs_(cat, name);
    var sub = "";
    if (fracs.length) {
      sub = await sh().choice({
        title: eng().prettyProductName(name),
        text: "Фракция",
        options: fracs.map(function (f) {
          return { value: f, label: eng().humanFraction(name, f) || f };
        })
      });
      if (sub == null) return;
    }
    var pieceAsk = cat === "chew";
    var qty = await sh().prompt({ title: eng().prettyProductName(name), text: pieceAsk ? "Штуки" : "Граммы", value: pieceAsk ? "1" : "100", ok: "В состав" });
    if (qty == null || !String(qty).trim()) return;
    var qtyN = 0;
    if (pieceAsk) {
      qtyN = Math.round(Number(String(qty).replace(",", ".")));
      if (!(qtyN >= 1)) { sh().toast("Нужны штуки"); return; }
    } else {
      var gramAsk = root.BoinyaOrders.parseGramText_(qty);
      if (!gramAsk.n) { sh().toast(gramAsk.bad === "frac" ? "Только целые граммы" : "Нужны граммы"); return; }
      qtyN = gramAsk.n;
    }
    var list = activeBasket().slice();
    list.push({ cat: cat, main: name, name: name, sub: sub || "", val: qtyN, value: qtyN, gramManual: !pieceAsk });
    setActiveBasket(list);
    cardMarkManualDistIfEditing_();
    sh().closeTop("ok");
    paint();
    if (view === "card" && card && card.sheet === "ПП") scheduleCardPpRecalc_({ basketChanged: true });
    else schedulePpMessage();
  }

  async function delCard() {
    if (!card) return;
    var ok = await sh().confirm({ title: "Удалить", text: "Удалить «" + (card.label || card.nick) + "» из " + card.sheet + "?\nСтрока в CRM будет удалена.", ok: "Удалить", cancel: "Отмена" });
    if (!ok) return;
    var res = await api().apiGet({
      action: "deleteSubscription",
      nick: card.nick || "",
      label: card.label || card.nick || "",
      subId: card.subId || "",
      sheet: card.sheet,
      segment: card.sheet,
      _: String(Date.now())
    }, { timeoutMs: 25000, cacheTtlMs: 0 });
    if (!res || (res.status !== "success" && res.status !== "deleted")) { sh().toast((res && res.message) || "Не удалилось"); return; }
    dropSub_(card);
    cardOpenGen++;
    view = "list";
    card = null;
    deep = false;
    sh().restoreScrollTo(listScroll);
    paint();
    sh().toast("Удалено");
    loadSubs(true).then(function () { if (view === "list") paint(); });
  }

  async function moveCard(to) {
    if (!card) return;
    var ok = await sh().confirm({
      title: to === "АФК" ? "В АФК" : "В ПП",
      text: to === "АФК" ? ("Перенести «" + (card.label || card.nick) + "» в АФК?") : ("Вернуть «" + (card.label || card.nick) + "» в ПП?"),
      ok: "Перенести",
      cancel: "Отмена"
    });
    if (!ok) return;
    var res = await api().apiGet({
      action: "moveSubscription",
      nick: card.nick || "",
      label: card.label || card.nick || "",
      subId: card.subId || "",
      fromSheet: card.sheet,
      toSheet: to,
      sheet: card.sheet,
      _: String(Date.now())
    }, { timeoutMs: 45000, cacheTtlMs: 0 });
    if (!res || res.status !== "success") { sh().toast((res && res.message) || "Не перенеслось"); return; }
    sh().toast("Готово → " + to);
    card.sheet = to;
    seg = to === "АФК" ? "afk" : "pp";
    await loadSubs(true);
    paint();
  }

  async function clientMessage() {
    if (!card) return;
    var nCard = monthN((document.getElementById("cxN") || {}).value || card.deliveries);
    card.deliveries = nCard;
    /* retail/fact как раньше (cardBasketList_/concat) — цены не трогаем */
    var retailList = (card.basket || []).concat(nCard >= 2 ? (card.basket2 || []) : []);
    var retail = eng().calcRetailBasketTotal(retailList, { deliveriesN: nCard });
    /* month-compose-once-h1 (правило 03.11): N2 — один суммарный список (merge), не concat-строки */
    var eMsg = eng();
    var list = (eMsg && typeof eMsg.monthComposeListForMessage_ === "function")
      ? eMsg.monthComposeListForMessage_(card.basket, card.basket2, nCard)
      : (card.basket || []).slice();
    var sub = Number(String(card.statedCost || card.calcFactCost || "").replace(",", ".")) || 0;
    var msg = P().composePpClientMessage(list, nCard, card.wishes, retail.total, sub, card.scheme || "RAW26", { statedTouched: card.statedTouched });
    sh().openSheet({
      title: "Сообщение клиенту",
      html: '<article class="b-card" style="white-space:pre-wrap">' + esc(msg) + "</article>" +
        '<button type="button" class="b-btn b-btn--main" data-act="cl-copy" style="margin-top:8px">Копировать сообщение</button>'
    });
    price.message = msg;
  }

  async function copyMsg(text) {
    if (!text) { sh().toast("Сначала собери сообщение"); return; }
    try { if (navigator.clipboard) await navigator.clipboard.writeText(text); } catch (e) {}
    sh().toast("Скопировано");
  }

  function money2(n) {
    var x = Number(n);
    if (!isFinite(x)) return "0";
    return (Math.round(x * 100) / 100).toFixed(2);
  }

  function econHtml(fact, lines, stated) {
    fact = fact || {};
    var n = Number(fact.deliveriesN) || 1;
    var raw = Number(fact.rawCost) || 0;
    var recover = Number(fact.recoverByn) || 0;
    var delivery = Number(fact.deliveryByn) || 0;
    var packs = Number(fact.packagesByn) || 0;
    var statedN = Number(String(stated == null ? "" : stated).replace(",", "."));
    if (!isFinite(statedN) || statedN <= 0) statedN = Math.round(Number(fact.factCost) || 0);
    var g = 0;
    var pcs = 0;
    var lineRows = "";
    var factLineSum = 0;
    var hasFactLine = false;
    (lines || []).forEach(function (L) {
      var val = Number(L.val != null ? L.val : L.value) || 0;
      if (L.piece) pcs += val;
      else g += val;
      var subShown = L.sub ? String(L.sub) : "";
      if (subShown && L.cat !== "crumb" && !/^крошк/i.test(subShown) && !/^крошк/i.test(L.name || "") && eng() && eng().humanFraction) {
        subShown = eng().humanFraction(L.name || L.main, L.sub) || subShown;
      }
      var titleName = L.name || "";
      var igName = root.BoinyaIgLabels && root.BoinyaIgLabels.shownProductName;
      if (igName) titleName = igName(titleName) || titleName;
      var title = titleName + (subShown ? " · " + subShown : "");
      /* chew-pcs-kg: партия / факт шт/кг / ручные шт/кг / себес в calc. */
      var tip = "";
      if (L.piece && (L.batchAvg != null || L.lastBatchCost != null || L.pcsPerKg != null || L.batchPcsPerKg != null || L.unitPrice != null)) {
        tip = '<div class="b-note">';
        var bits = [];
        if (L.lastBatchCost != null) bits.push("партия " + money2(L.lastBatchCost) + "/шт");
        if (L.batchPcsPerKg != null) bits.push("факт " + L.batchPcsPerKg + " шт/кг");
        else if (L.lastBatchPcsPerKg != null) bits.push("факт " + L.lastBatchPcsPerKg + " шт/кг");
        if (L.batchAvg != null) bits.push("ср. партий " + money2(L.batchAvg));
        if (L.pcsPerKg != null) bits.push("ручные " + L.pcsPerKg + " шт/кг");
        var man = L.manualCost != null ? L.manualCost : L.unitPrice;
        if (man != null) bits.push("в calc " + money2(man) + "/шт");
        tip += bits.join(" · ") + "</div>";
      }
      // hot-fix: строки + Сырьё от фактического сырья, не себеса в цене
      var lineCost = L.factCost != null && isFinite(Number(L.factCost)) ? Number(L.factCost) : L.cost;
      if (L.factCost != null && isFinite(Number(L.factCost))) {
        hasFactLine = true;
        factLineSum += Number(L.factCost) || 0;
      }
      lineRows += '<div class="nx-line"><span>' + esc(title) + tip + "</span><b>" + esc(money2(lineCost)) + "</b></div>";
    });
    if (hasFactLine) raw = Math.round(factLineSum * 100) / 100;
    var cost = Math.round((raw + recover + delivery + packs) * 100) / 100;
    var clean = Math.round((statedN - cost) * 100) / 100;
    var cutG = Math.round(2.5 * (g / 100) * 100) / 100;
    var lightG = Math.round(0.8 * (g / 100) * 100) / 100;
    var cutP = Math.round(0.5 * pcs * 100) / 100;
    var lightP = Math.round(0.3 * pcs * 100) / 100;
    var html = "";
    if (lineRows) html += '<p class="b-lbl">Себес позиций</p>' + lineRows;
    html += '<div class="nx-line"><span>Сырьё</span><b>' + esc(money2(raw)) + "</b></div>";
    html += '<p class="b-lbl">Recover</p>';
    html += '<div class="nx-line"><span>Нарезчик, ' + esc(String(g)) + ' г</span><b>' + esc(money2(cutG)) + "</b></div>";
    html += '<div class="nx-line"><span>Свет, граммы</span><b>' + esc(money2(lightG)) + "</b></div>";
    html += '<div class="nx-line"><span>Нарезчик, ' + esc(String(pcs)) + ' шт</span><b>' + esc(money2(cutP)) + "</b></div>";
    html += '<div class="nx-line"><span>Свет, штуки</span><b>' + esc(money2(lightP)) + "</b></div>";
    html += '<div class="nx-line"><span>Recover всего</span><b>' + esc(money2(recover)) + "</b></div>";
    html += '<p class="b-lbl">Доставка</p>';
    html += '<div class="nx-line"><span>Бензин 4×' + n + "</span><b>" + esc(money2(4 * n)) + "</b></div>";
    html += '<div class="nx-line"><span>Сборщик 3×' + n + "</span><b>" + esc(money2(3 * n)) + "</b></div>";
    html += '<div class="nx-line"><span>В чистое 0.60×' + n + "</span><b>" + esc(money2(0.6 * n)) + "</b></div>";
    html += '<div class="nx-line"><span>Доставка</span><b>' + esc(money2(delivery)) + "</b></div>";
    html += '<div class="nx-line"><span>Пакеты</span><b>' + esc(money2(packs)) + "</b></div>";
    html += '<div class="nx-line"><span>Себес</span><b>' + esc(money2(cost)) + "</b></div>";
    html += '<div class="nx-line"><span>Фактическая</span><b>' + esc(money2(fact.factCost)) + "</b></div>";
    html += '<div class="nx-line"><span>Указанная</span><b>' + esc(money2(statedN)) + "</b></div>";
    html += '<div class="nx-line"><span>Чистое</span><b>' + esc(money2(clean)) + "</b></div>";
    html += '<p class="b-note">Чистое = указанная − себес. Фракции и множитель в себес не входят.</p>';
    return html;
  }

  async function econ() {
    var onCard = !!(card && view === "card");
    if (onCard && card.sheet === "ПП") {
      /* card-econ-fact-h1: не markDirty + не второй liveCalc + не paint после листа —
         иначе тихий seed/повторный calc через ~30с меняли «Фактическую». */
      card._econSheetOpen = true;
      var listE = cardBasketList_();
      var factSnap = card.econ || null;
      var linesSnap = [];
      var costSnap = Number(card._rawCost) || 0;
      if (!(costSnap > 0) || !factSnap) {
        var qCard = await refreshCardPpPrice_({ force: true, overwriteStated: false });
        factSnap = (qCard && qCard.fact) || card.econ || factSnap;
        costSnap = Number(card._rawCost) || costSnap;
      }
      var resE = null;
      try {
        resE = await liveCalc(listE, {
          scheme: card.scheme || "RAW26",
          coef: card.coef,
          deliveriesN: monthN(card.deliveries),
          forNew: 0
        });
      } catch (eE) { resE = null; }
      linesSnap = (resE && resE.lines) || [];
      if (resE) {
        var liveCost = P().recalcPpCostSum(resE, listE) || 0;
        if (!(liveCost > 0)) liveCost = Number(resE.rawCost != null ? resE.rawCost : resE.cost) || 0;
        if (liveCost > 0) {
          card._rawCost = liveCost;
          card._rawCostSource = "live";
          costSnap = liveCost;
        }
        /* card-econ-fact-h1: не пересчитываем _factRawCost при открытии Экономики — факт заморожен. */
        // hot-fix: Сырьё в Экономике — фактический raw (строки берут L.factCost)
        if (factSnap && P().recalcPpFactCostSum) {
          var factRawSnap = P().recalcPpFactCostSum(resE, listE) || 0;
          if (factRawSnap > 0) factSnap = Object.assign({}, factSnap, { rawCost: factRawSnap });
        }
      }
      if (!factSnap || !(Number(factSnap.factCost) > 0)) {
        var packsE = P().packagesBynFromUCountsLocal_(card.packCounts || {});
        var qE = P().quotePp({
          scheme: card.scheme || "RAW26",
          coef: card.coef,
          deliveriesN: monthN(card.deliveries),
          costSum: costSnap,
          /* card-econ-fact-h1: без factCostSum здесь — не двигаем шкалу/факт при открытии листа. */
          list: listE,
          packagesByn: packsE,
          fracRates: card.fracs || fracRates()
        });
        factSnap = qE.fact || factSnap;
        if (factSnap) card.econ = factSnap;
      }
      var frozenFact = factSnap ? Object.assign({}, factSnap) : {};
      var frozenStated = card.statedCost;
      sh().openSheet({
        title: "Экономика",
        html: econHtml(frozenFact, linesSnap, frozenStated),
        onClose: function () {
          /* card-econ-fact-h1: снимаем заморозку при закрытии листа. */
          if (card) card._econSheetOpen = false;
        }
      });
      return;
    }
    var list = allItems();
    if (!list.length) { sh().toast("Состав пуст"); return; }
    var scheme = price.scheme || "RAW26";
    var coef = price.coef;
    var nDel = monthN(price.deliveriesN);
    var res = await liveCalc(list, { scheme: scheme, coef: coef, deliveriesN: nDel, forNew: 1 });
    var cost = res ? P().recalcPpCostSum(res, list) : 0;
    var factSum = res && P().recalcPpFactCostSum ? P().recalcPpFactCostSum(res, list) : cost;
    var packagesByn = P().packagesBynFromUCountsLocal_(packCountsForApi_());
    var q = P().quotePp({
      scheme: scheme,
      coef: coef,
      deliveriesN: nDel,
      costSum: cost,
      factCostSum: factSum,
      list: list,
      packagesByn: packagesByn,
      fracRates: price.fracs || fracRates()
    });
    var factShow = q.fact || {};
    // hot-fix: Сырьё в Экономике — фактический raw
    if (factSum > 0) factShow = Object.assign({}, factShow, { rawCost: factSum });
    sh().openSheet({
      title: "Экономика",
      html: econHtml(factShow, (res && res.lines) || [], "")
    });
  }

  async function recalcCard() {
    if (view === "card" && card && card.sheet === "ПП") {
      markCardPriceDirty_();
      await refreshCardPpPrice_({ force: true });
      sh().toast(card.calcFactCost ? ("Цена " + card.calcFactCost + " BYN") : "Не удалось посчитать");
      return;
    }
    if (view === "card") return econ();
    return compose();
  }

  async function markBpOutcome(outcome, title, text, toast) {
    if (!card) return;
    var ok = await sh().confirm({ title: title, text: text, ok: title, cancel: "Отмена" });
    if (!ok) return;
    card.bpOutcome = outcome;
    var saved = await saveCard();
    if (saved) sh().toast(toast);
  }

  async function doneBp() {
    if (!card) return;
    var ok = await sh().confirm({
      title: "Завершён",
      text: "Завершить БП? Новых доставок по этой карточке не будет. Через неделю — в «Завершённые», через 2 — в «Отказ».",
      ok: "Завершён",
      cancel: "Отмена"
    });
    if (!ok) return;
    var doneIso = new Date().toISOString();
    card.bpOutcome = "done";
    card.bpDoneAt = doneIso;
    if (W() && W().stampWishes) {
      card.wishes = W().stampWishes(card.wishes || "", {
        bpWeeks: card.bpWeeks || 1,
        bpOutcome: "done",
        bpKind: card.bpKind || "",
        bpDoneAt: doneIso
      });
    }
    var saved = await saveCard();
    if (saved) sh().toast("БП завершён");
  }

  async function extendBpWeek2() {
    /* t516u-clients #10: вторая неделя по сниженной цене после 1-й (бесплатной или по себесу). */
    if (!card || card.sheet !== "БП") return;
    var ok = await sh().confirm({
      title: "Вторая неделя",
      text: "Открыть вторую неделю по сниженной цене для «" + (card.label || card.nick) + "»?",
      ok: "Открыть",
      cancel: "Отмена"
    });
    if (!ok) return;
    card.bpWeeks = 2;
    card.bpWeeksSet = true;
    card.bpOutcome = "extend";
    card.surveyFinalDue = ymdPlusDaysLocal_("", 4);
    if (W() && W().stampWishes) {
      card.wishes = W().stampWishes(card.wishes || "", { bpWeeks: 2, bpOutcome: "extend", bpKind: card.bpKind || "" });
    }
    try {
      await api().apiPost({
        action: "saveSubscription",
        nick: card.nick || card.label,
        label: card.label || card.nick,
        subId: card.subId || "",
        sheet: "БП",
        segment: "БП",
        ppStatus: card.status || "БП",
        wishes: card.wishes || "",
        bpWeeks: 2,
        bpOutcome: "extend",
        bpKind: card.bpKind || "",
        surveyFinalDue: card.surveyFinalDue,
        ownerTelegramId: card.ownerTelegramId || "",
        needSurvey: true
      });
    } catch (eW2) {}
    try {
      await api().apiGet({
        action: "saveSurvey",
        nick: card.nick || card.label,
        kind: "week2",
        dueDate: card.surveyFinalDue,
        stage: "БП",
        status: "planned",
        templateId: "survey_final",
        ownerTelegramId: card.ownerTelegramId || "",
        ownerName: card.ownerName || "",
        _: String(Date.now())
      }, { timeoutMs: 45000, cacheTtlMs: 0 });
    } catch (eSv) {}
    sh().toast("Вторая неделя · опросник на " + card.surveyFinalDue);
    paint();
  }

  async function toPp() {
    if (!card) return;
    var ok = await sh().confirm({ title: "БП → ПП", text: "Перевести «" + (card.label || card.nick) + "» с БП в ПП?\nПопадёт в статистику «стало ПП», затем откроется расчёт.", ok: "Перевести", cancel: "Отмена" });
    if (!ok) return;
    if (card.sheet === "БП") {
      card.bpOutcome = "pp";
      try {
        await api().apiPost({
          action: "saveSubscription",
          nick: card.nick || card.label,
          label: card.label || card.nick,
          subId: card.subId || "",
          sheet: "БП",
          segment: "БП",
          ppStatus: card.status || "БП1",
          wishes: card.wishes || "",
          bpOutcome: "pp",
          ownerTelegramId: card.ownerTelegramId || "",
          surveyBp2Due: card.surveyBp2Due || "",
          surveyFinalDue: card.surveyFinalDue || ""
        });
      } catch (eOut) {}
    }
    var res = await api().apiGet({
      action: "moveSubscription",
      nick: card.nick || "",
      label: card.label || card.nick || "",
      subId: card.subId || "",
      fromSheet: "БП",
      toSheet: "ПП",
      sheet: "БП",
      _: String(Date.now())
    }, { timeoutMs: 45000, cacheTtlMs: 0 });
    try {
      await api().apiGet({
        action: "recordBpToPpConversion",
        nick: card.label || card.nick,
        label: card.label || card.nick,
        subId: (res && res.subId) || card.subId || "",
        telegramId: tid(),
        _: String(Date.now())
      }, { timeoutMs: 20000, cacheTtlMs: 0 });
    } catch (e) {}
    sh().toast(res && res.status === "success" ? "В ПП · учтено в статистике БП→ПП" : "Переход записан в статистику · открой расчёт");
    price = blankPrice();
    price.baskets[1] = (card.basketBp1 || []).slice();
    price.note = card.wishes || "";
    enroll = { id: "", displayName: card.label || "", nick: card.nick || "", note: card.wishes || "", address: card.address || "", phone: card.phone || "", deliveriesN: card.deliveries || 2, fact: "" };
    view = "list";
    card = null;
    seg = "calc";
    if (root.__nxPriceView) root.__nxPriceView("calc");
    else if (root.__nxSetSeg) root.__nxSetSeg("clients", "calc");
    paint();
  }

  async function touchBp() {
    if (!card || !card.nick) { sh().toast("Нет ника"); return; }
    try {
      await api().apiGet({ action: "markBpTouch", nick: card.nick, sheet: "БП", _: String(Date.now()) }, { timeoutMs: 15000, cacheTtlMs: 0 });
      sh().toast("Контакт отмечен");
    } catch (e) { sh().toast("Не вышло — Deploy Code.gs"); }
  }

  function applyIg() {
    var parsed = eng().parseIgLinesToItems(price.ig || "");
    var items = parsed && (parsed.items || parsed.list || parsed);
    if (!Array.isArray(items) || !items.length) { sh().toast("Не распознал"); return; }
    var list = activeBasket().slice();
    items.forEach(function (it) {
      var copy = Object.assign({}, it);
      if (copy.cat && copy.cat !== "crumb" && copy.cat !== "veg" && copy.cat !== "chew") {
        copy.sub = snapCalcFrac_(copy.cat, copy.main || copy.name, copy.sub || "");
      }
      list.push(copy);
    });
    setActiveBasket(list);
    sh().toast("В состав: " + items.length);
    paint();
    schedulePpMessage();
  }

  function openRetailOrder() {
    flushClientNotes();
    var nickEl = document.getElementById("cxEnNick");
    var nick = nickEl ? String(nickEl.value || "").trim() : "";
    if (!nick && enroll) nick = String(enroll.nick || "").replace(/^@+/, "").trim();
    var priced = retailWithPacks_(allItems());
    var paid = priced.mode === "paid" || priced.mode === "plus15";
    var payload = root.BoinyaOrderPayload;
    var orders = root.BoinyaOrders;
    if (!payload || !payload.retailOrderSnapshot || !orders || !orders.loadDeferred) return;
    var activeDog = Number(price.dogCount) >= 2 && Number(price.activeDog) === 2 ? 2 : 1;
    var priceInput = priced.total > 0 && (price.baskets[activeDog] || []).length ? String(priced.total) : "";
    var snap = payload.retailOrderSnapshot({
      client: nick,
      baskets: price.baskets,
      dogCount: price.dogCount,
      activeDog: price.activeDog,
      retailPaidDelivery: paid,
      // hot-fix: +15 в снимок, глобальный fee не трогаем
      retailDeliveryFee: priced.mode === "plus15" ? 15 : undefined,
      retailDelivery: price.retailDelivery,
      priceInput: priceInput
    }, eng());
    orders.loadDeferred(snap, "");
    if (root.__nxOpenNew) root.__nxOpenNew();
  }

  async function deferCalc() {
    flushClientNotes();
    var list = allItems();
    if (!list.length) { sh().toast("Сначала набери состав"); return; }
    // defer-nick-keep-h1: при правке отложенного с ником — не спрашивать снова
    var nick = String(deferredClientNick || "").trim();
    if (!(editingId && nick)) {
      var entered = await sh().prompt({
        title: "Ник клиента",
        text: "Можно пусто",
        ok: "Дальше",
        value: nick
      });
      if (entered === null) return;
      nick = String(entered || "").trim();
    }
    deferredClientNick = nick;
    var id = editingId || ("def_" + Date.now().toString(36));
    var retail = price.mode === "retail"
      ? retailWithPacks_(list)
      : eng().calcRetailBasketTotal(list, { deliveriesN: price.deliveriesN });
    var payload = {
      mode: price.mode,
      baskets: { 1: price.baskets[1], 2: price.baskets[2] },
      dogCount: price.dogCount,
      activeDog: price.activeDog,
      dogNames: price.dogNames,
      packCounts: price.packs,
      packsManual: !!price.packsManual,
      note: price.note,
      lastMessage: price.message,
      deliveriesN: price.deliveriesN,
      coef: price.coef,
      scheme: price.scheme,
      fracRates: fracRates(),
      subTotal: price.fact || null,
      retailTotal: retail.total,
      // defer-nick-keep-h1: ник внутри payload — armEdit подставит
      clientNick: nick
    };
    var title = P().priceModeLabel_(price.mode) + (nick ? " · " + nick : "");
    var res = await api().apiPost({
      action: "saveDeferred",
      telegramId: tid(),
      id: id,
      mode: price.mode,
      title: title,
      clientNick: nick,
      payload: payload
    });
    if (!res || (res.status !== "success" && res.status !== "accepted")) { sh().toast((res && res.message) || "Не сохранилось"); return; }
    editingId = "";
    deferredClientNick = "";
    sh().toast("В задачах");
  }

  async function saveSurvey() {
    /* bot-msgs-h1: получатель опросника = менеджер карточки БП (не cxSvOwner) */
    var nick = String((document.getElementById("cxSvNick") || {}).value || "").trim();
    if (!nick) { sh().toast("Укажи ник"); return; }
    var kind = "final";
    var due = String((document.getElementById("cxSvDue") || {}).value || ymdPlusDaysLocal_("", 4)).slice(0, 10);
    var ownerId = "";
    var ownerName = "";
    try {
      var sub = await api().apiGet({
        action: "getSubscription",
        nick: nick,
        segment: "БП",
        sheet: "БП",
        _: String(Date.now())
      }, { timeoutMs: 20000, cacheTtlMs: 0 });
      if (sub && sub.status === "success") {
        ownerId = String(sub.ownerTelegramId || "").trim();
        ownerName = String(sub.ownerName || "").trim();
      }
    } catch (eOwn) {}
    if (!ownerId && card && String(card.nick || card.name || "").toLowerCase() === nick.toLowerCase()) {
      ownerId = String(card.ownerTelegramId || "").trim();
    }
    if (!ownerId) {
      sh().toast("Нет менеджера карточки БП — сначала назначь менеджера");
      return;
    }
    if (!ownerName) {
      people.forEach(function (p) { if (String(p.telegramId) === String(ownerId)) ownerName = p.name || ""; });
    }
    var res = await api().apiGet({
      action: "saveSurvey",
      nick: nick,
      kind: kind,
      dueDate: due,
      stage: "БП",
      status: "planned",
      templateId: "survey_final",
      ownerTelegramId: ownerId,
      ownerName: ownerName,
      _: String(Date.now())
    }, { timeoutMs: 45000, cacheTtlMs: 0 });
    if (!res || res.status !== "success") { sh().toast("Не сохранилось: " + ((res && res.message) || "Deploy")); return; }
    sh().toast("Опросник на " + due);
    showSurveyForm = false;
    await loadSurveys();
    paint();
  }

  function surveyByIndex(i) {
    return surveys.filter(function (it) {
      var st = String((it && it.status) || "").toLowerCase();
      return st !== "sent" && st !== "done" && st !== "cancelled" && st !== "canceled";
    })[i];
  }
  function surveyVisible() { return true; }

  async function surveyStatus(i, status) {
    /* t516u-clients #3: Отправлено/Готово/Отмена убирают строку из активных. */
    var it = surveyByIndex(i);
    if (!it) return;
    var ownerId = it.ownerTelegramId || "";
    var ownerName = it.ownerName || "";
    people.forEach(function (p) { if (String(p.telegramId) === String(ownerId)) ownerName = p.name || ownerName; });
    var res = await api().apiGet({
      action: "saveSurvey",
      id: it.id || "",
      nick: it.nick || "",
      kind: it.kind || "final",
      dueDate: String(it.dueDate || "").slice(0, 10),
      stage: it.stage || "",
      status: status,
      templateId: it.templateId || "survey_final",
      ownerTelegramId: ownerId,
      ownerName: ownerName,
      _: String(Date.now())
    }, { timeoutMs: 45000, cacheTtlMs: 0 });
    if (!res || res.status !== "success") { sh().toast("Не вышло: " + ((res && res.message) || "Deploy")); return; }
    if (it.id) {
      try {
        await api().apiGet({ action: "deleteSurvey", id: it.id, _: String(Date.now()) }, { timeoutMs: 20000, cacheTtlMs: 0 });
      } catch (eDel) {}
    }
    sh().toast(status === "sent" ? "Отправлено — убрано из списка" : (status === "done" ? "Готово — убрано" : "Отменено — убрано"));
    await loadSurveys();
    paint();
  }

  /* t516u-clients #10: выбор в опроснике → ПП / вторая неделя / отказ. */
  async function surveyChoice(i, choice) {
    var it = surveyByIndex(i);
    if (!it) return;
    var ch = String(choice || "").toLowerCase();
    if (ch !== "pp" && ch !== "week2" && ch !== "refuse") return;
    var nick = String(it.nick || "").trim();
    if (!nick) return;
    var ok = await sh().confirm({
      title: ch === "pp" ? "В ПП" : (ch === "week2" ? "Вторая неделя" : "Отказ"),
      text: "«" + nick + "»: " + (ch === "pp" ? "перевести в ПП" : (ch === "week2" ? "открыть вторую неделю" : "архив Отказ")) + "?",
      ok: "Да",
      cancel: "Отмена"
    });
    if (!ok) return;
    try {
      var res = await api().apiPost({
        action: "applyBpSurveyChoice",
        surveyId: it.id || "",
        nick: nick,
        choice: ch,
        ownerTelegramId: it.ownerTelegramId || "",
        _: String(Date.now())
      });
      if (!res || (res.status !== "success" && res.status !== "accepted")) {
        sh().toast((res && res.message) || "Не применилось");
        return;
      }
      sh().toast(ch === "pp" ? "В ПП" : (ch === "week2" ? "Вторая неделя" : "Отказ"));
    } catch (eCh) {
      sh().toast((eCh && eCh.message) || "Ошибка");
      return;
    }
    await loadSurveys();
    await loadSubs(true);
    paint();
  }

  /* bot-msgs-h1: surveyOwner удалён — менеджер только с карточки */

  async function delSurveys() {
    var ids = Object.keys(picked).filter(function (k) { return picked[k]; });
    if (!ids.length) { sh().toast("Никого не выбрано"); return; }
    for (var i = 0; i < ids.length; i++) {
      await api().apiGet({ action: "deleteSurvey", id: ids[i], _: String(Date.now()) }, { timeoutMs: 20000, cacheTtlMs: 0 });
    }
    picked = {};
    editMode = false;
    sh().toast("Удалено");
    await loadSurveys();
    paint();
  }

  function revealPick() {
    var box = document.getElementById("cxPickOut");
    if (!box) return;
    try { box.scrollIntoView({ block: "start" }); }
    catch (e) { box.scrollIntoView(); }
  }

  async function runPick() {
    if (pick.busy) return;
    var areaEl = document.getElementById("cxAnketa");
    if (areaEl && typeof areaEl.value === "string") pick.anketa = areaEl.value;
    if (!String(pick.anketa || "").trim()) {
      sh().toast("Вставь текст анкеты");
      return;
    }
    pick.busy = true;
    paint();
    await new Promise(function (r) { setTimeout(r, 0); });
    try {
      var sig = P().parseAnketSignals_(pick.anketa || "");
      var target = pick.type === "retail" ? "retail" : ((pick.type === "bp" || pick.type === "bp1" || pick.type === "bp2") ? "bp" : "pp");
      var composed = P().pricePickComposeForTarget_(sig, target);
      var fit = null;
      try { fit = await P().pricePickFitBudget_({ items: composed.items, target: target, signals: sig }); } catch (eFit) { fit = null; }
      var items = (fit && fit.items) || composed.items || [];
      pick.result = { items: items, signals: sig, monthly: fit && fit.monthly };
      pick.text = P().pricePickOfferText_(sig, target, items);
    } catch (e) {
      sh().toast("Не получилось подобрать");
    }
    pick.busy = false;
    paint();
    revealPick();
  }

  function pickIntoCalc() {
    if (!pick.result) return;
    price = blankPrice();
    price.mode = pick.type === "retail" ? "retail" : "pp";
    price.baskets[1] = pick.result.items.slice();
    price.note = "";
    price.message = pick.text || "";
    seg = "calc";
    if (root.__nxPriceView) root.__nxPriceView("calc");
    else if (root.__nxSetSeg) root.__nxSetSeg("clients", "calc");
    paint();
  }

  function bind(acc) { access = acc; }
  function setSearch(q) { search = q || ""; focusNick = q || ""; }
  function currentSeg() { return seg; }

  function refreshQuiet() {
    if (view === "card" || view === "calc" || view === "pick") return;
    var a = document.activeElement;
    if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT")) return;
    if (!document.querySelector("[data-act='cseg']") && !document.querySelector("[data-act='cl-refresh']")) return;
    var job = seg === "survey" ? loadSurveys() : (seg === "leads" ? loadLeads() : loadSubs(true));
    Promise.resolve(job).then(function () {
      if (view === "list") paint();
    }).catch(function () {});
  }

  root.BoinyaClients = {
    bind: bind,
    show: show,
    onAct: onAct,
    refreshQuiet: refreshQuiet,
    segs: segs,
    armEnroll: armEnroll,
    armEdit: armEdit,
    setSearch: setSearch,
    currentSeg: currentSeg,
    ppListTotals_: ppListTotals_,
    ppMoneyFromStats_: ppMoneyFromStats_,
    subMonthlyTurnover_: subMonthlyTurnover_,
    normalizeHeartWhole_: normalizeHeartWhole_,
    retailCalcChoice_: retailCalcChoice_
  };
})(window);
