/* Заказы → Новый. Цифры и saveBooking — из order-engine.js и order-payload.js. */
(function (root) {
  "use strict";

  var FULL_FROM = 8;
  var monthMap = {};
  var MONTHS = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
  var MONTHS_FULL = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
  var WEEK = [
    { day: "Понедельник", short: "Пн", off: false },
    { day: "Вторник", short: "Вт", off: false },
    { day: "Среда", short: "Ср", off: false },
    { day: "Четверг", short: "Чт", off: false },
    { day: "Пятница", short: "Пт", off: false },
    { day: "Суббота", short: "Сб", off: true },
    { day: "Воскресенье", short: "Вс", off: true }
  ];
  var TYPES = [
    { id: "pp", label: "ПП" },
    { id: "bp", label: "БП" },
    { id: "retail", label: "Розница" },
    { id: "partner", label: "Партнёр" }
  ];
  var CATS = [
    { id: "dressura", label: "Дрессура" },
    { id: "chew", label: "Жевалки" },
    { id: "other", label: "Другое" },
    { id: "veg", label: "Овощи/Фрукты" },
    { id: "crumb", label: "Крошки" }
  ];
  var MEM_KEY = "superboyna_client_memory_v1";
  var TG_KEY = "superboyna_tg_id";
  var DRAFT_KEY = "superboyna_order_form_draft_v1";

  var state = blank();
  var week = { items: [], error: "", loading: true, meta: null };
  var partners = [];
  var saving = false;
  var ppFact = null;
  var folds = { more: false, details: false, checklist: false };
  var picker = blankPicker();
  var suggest = [];
  var liveCards = null; // nick-suggest-card-h4/h5: ПП/БП + партнёры + profiles + local mem
  var suggestLockedNick = ""; // nick-suggest-card-h2: после выбора подсказки — закрыть список
  var nickPickGuard = false; // nick-suggest-card-h5: не принимать stale change во время paint после pick
  var addrSuggest = [];
  var addrSeq = 0;
  var addrTimer = null;
  var priceTimer = null;
  var draftReady = false;
  var whCopy = "";

  function eng() { return root.BoinyaOrderEngine; }
  function pay() { return root.BoinyaOrderPayload; }
  function sh() { return root.BoinyaShell; }
  function api() { return root.BoinyaApi; }

  function blank() {
    return {
      orderType: "pp",
      client: "",
      phone: "",
      address: "",
      entrance: "",
      doorCode: "",
      floor: "",
      flat: "",
      /* t516u-clients #5: встретит у подъезда — код/этаж/квартира не обязательны. */
      meetAtDoor: false,
      deliveryDate: "",
      day: "",
      deliveryAfter: "",
      deliveryBefore: "",
      priceInput: "",
      retailPriceManual: false,
      retailPaidDelivery: false,
      ppPartner: "",
      partnerCouponsEnabled: false,
      couponsQty: "",
      couponPrice: "",
      baskets: { 1: [], 2: [] },
      dogCount: 1,
      activeDog: 1,
      dogNames: { 1: "", 2: "" },
      notes: [],
      notesLoaded: false,
      notesEdited: false,
      clearPermanent: false,
      deliveryMethod: null,
      postOffice: "",
      mailOn: false,
      mailFio: "",
      mailPhone: "",
      mailHome: "",
      mailIndex: "",
      mailCity: "",
      mailDistrict: "",
      mailRegion: "",
      mailOther: "",
      outsideMinsk: false,
      geo: null,
      ppSlotManual: null,
      deliveriesN: 0,
      needManualSlot: false,
      igPaste: "",
      isEdit: false,
      editOriginalClient: "",
      editOriginalDay: "",
      editOriginalDate: "",
      editOriginalMatchKey: "",
      survey: null,
      deferredId: "",
      bpWeeks: 1,
      /* bp-cost-order-h1: free | cost — тот же bpKind, что на карточке Клиенты */
      bpKind: "free",
      bpCostManual: false
    };
  }

  function blankPicker() {
    return { cat: "chew", q: "", name: "", sub: "", qty: 1, kind: "dress", sources: [], open: false };
  }

  function esc(s) { return sh().esc(s); }
  function money(n) { return sh().money(n); }

  function isoFromAny(raw) {
    var s = String(raw || "").trim();
    var m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (m) return m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    return "";
  }

  function pretty(iso) {
    if (!iso) return "";
    var p = iso.split("-");
    var dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    var names = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
    return names[dt.getDay()] + " " + Number(p[2]) + " " + MONTHS[Number(p[1]) - 1];
  }

  function ymdPlus(ymd, days) {
    var d;
    if (ymd && /^\d{4}-\d{2}-\d{2}/.test(ymd)) {
      var p = String(ymd).slice(0, 10).split("-");
      d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    } else d = new Date();
    d.setDate(d.getDate() + (Number(days) || 0));
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function typeLabel(id) {
    for (var i = 0; i < TYPES.length; i++) if (TYPES[i].id === id) return TYPES[i].label;
    return id;
  }

  function weekItem(day) {
    var items = week.items || [];
    for (var i = 0; i < items.length; i++) if (items[i] && items[i].day === day) return items[i];
    return null;
  }

  function weekSum() {
    var n = 0;
    WEEK.forEach(function (d) {
      var it = weekItem(d.day);
      var c = it ? Number(it.count) : 0;
      if (isFinite(c) && c > 0) n += c;
    });
    return n;
  }

  function contextLine() {
    var left = state.deliveryDate ? pretty(state.deliveryDate) : "Дата не выбрана";
    if (state.day === "Будущая неделя") left = "Будущая неделя";
    var n = weekSum();
    return left + (week.loading ? "" : ", " + n + " чел.");
  }

  function titleLine() {
    if (state.isEdit) return "Правка заказа";
    return "Заказы";
  }

  function loadMemory() {
    try { return JSON.parse(localStorage.getItem(MEM_KEY) || "{}") || {}; } catch (e) { return {}; }
  }

  function remember() {
    var nick = String(state.client || "").trim();
    if (!nick) return;
    var mem = loadMemory();
    var key = nick.toUpperCase();
    var prev = mem[key] || {};
    var perm = "";
    try { perm = pay().permanentTagged(state.notes, eng()); } catch (ePerm) { perm = ""; }
    var noteMem = prev.note || "";
    if (state.notesLoaded || state.clearPermanent) noteMem = perm;
    else if (perm) {
      try { noteMem = pay().mergePermanentTagged(prev.note, perm, eng()); } catch (eMerge) { noteMem = perm; }
    }
    mem[key] = {
      nick: nick,
      address: state.address || prev.address || "",
      entrance: state.entrance || prev.entrance || "",
      doorCode: state.doorCode || prev.doorCode || "",
      floor: state.floor || prev.floor || "",
      flat: state.flat || prev.flat || "",
      dogNames: state.dogNames || prev.dogNames || null,
      phone: state.phone || prev.phone || "",
      note: noteMem,
      basket: prev.basket || [],
      orderType: state.orderType,
      ppPartner: state.ppPartner || prev.ppPartner || "",
      updatedAt: Date.now()
    };
    try { localStorage.setItem(MEM_KEY, JSON.stringify(mem)); } catch (e) {}
  }

  function persistDraft() {}

  function clearDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
  }

  function restoreDraft() {
    if (draftReady || state.isEdit) { draftReady = true; return; }
    draftReady = true;
    clearDraft();
  }

  function syncProfiles() {
    var opts = { timeoutMs: 20000, cacheTtlMs: 120000 };
    // nick-suggest-card-h4: ПП/БП + партнёры (h3) + listClientProfiles как main («розниц оставь»).
    // D1 clients не тянем — до #779 на main их не было.
    Promise.all([
      api().apiGet({ action: "listClientProfiles" }, opts),
      api().apiGet({ action: "listSubscriptions" }, opts),
      api().apiGet({ action: "listPartners", all: "1" }, opts)
    ]).then(function (both) {
      var profiles = (both[0] && both[0].status === "success" && both[0].clients) || [];
      var subs = [];
      if (both[1] && both[1].status === "success") {
        subs = both[1].subscriptions || both[1].items || both[1].list || [];
      }
      var partners = [];
      if (both[2] && both[2].status === "success") {
        partners = both[2].partners || both[2].items || both[2].list || [];
      }
      liveCards = pay().liveCardsFromSources(profiles, subs, eng(), { partners: partners });
      var asList = Object.keys(liveCards).map(function (k) { return liveCards[k]; });
      var mem = pay().mergeClientProfiles(loadMemory(), asList, eng());
      try { localStorage.setItem(MEM_KEY, JSON.stringify(mem)); } catch (e) {}
      if (String(state.client || "").trim()) scheduleSuggest();
    }).catch(function () {});
  }

  function telegramId() {
    var u = api().telegramUser() || {};
    if (u.id) return String(u.id);
    try { return String(localStorage.getItem(TG_KEY) || ""); } catch (e) { return ""; }
  }

  async function ensureTid() {
    var id = telegramId();
    if (id) return id;
    var entered = await sh().prompt({
      title: "Ваш Telegram ID",
      text: "Цифры из Telegram. Нужен, чтобы отложить заказ в задачи.",
      ok: "Запомнить"
    });
    if (entered == null) return "";
    id = String(entered).replace(/\D/g, "");
    if (!id) {
      sh().toast("Нужен Telegram ID");
      return "";
    }
    try { localStorage.setItem(TG_KEY, id); } catch (e) {}
    return id;
  }

  function syncRetail() {
    // bp-cost-order-h1: тот же хук, что у розницы — после правки состава
    scheduleBpCost();
    if (state.orderType !== "retail" || state.retailPriceManual) return;
    // retail-2dog-price-h1: retailDisplayed уже суммирует обе корзины при dogCount≥2
    var q = pay().retailDisplayed(state, eng());
    state.priceInput = q && q.total != null ? String(q.total) : "";
    // orders-pack2: #16 — параллельно для партнёра без ручной цены
    schedulePartnerPrice();
  }

  // bp-cost-order-h1: себес БП = quoteCostTab_ (сырьё+recover+9, N=1, без coef); пакеты в форме заказа = 0
  var bpCostTimer = 0;
  var bpCostSeq = 0;
  function bpKindOf_() {
    var k = String(state.bpKind || "free").trim().toLowerCase();
    if (k === "cost" || k === "paid" || k === "себес" || k === "себестоимость") return "cost";
    return "free";
  }
  function scheduleBpCost() {
    if (state.orderType !== "bp" || bpKindOf_() !== "cost") return;
    if (state.bpCostManual) return;
    clearTimeout(bpCostTimer);
    bpCostTimer = setTimeout(function () { syncBpCost(); }, 280);
  }
  async function syncBpCost() {
    if (state.orderType !== "bp") return;
    if (bpKindOf_() !== "cost") {
      state.priceInput = "0";
      patchMoney();
      return;
    }
    if (state.bpCostManual) return;
    var P = root.BoinyaPrice;
    if (!P || !P.quoteCostTab_) return;
    var list = [];
    (state.baskets[1] || []).forEach(function (it) { list.push(it); });
    if (state.dogCount >= 2) (state.baskets[2] || []).forEach(function (it) { list.push(it); });
    if (!list.length) {
      state.priceInput = "0";
      patchMoney();
      return;
    }
    var seq = ++bpCostSeq;
    var slim = list.map(function (it) { return eng().serializeBasketItem_(it); });
    var scheme = (P.defaultPpSchemeForNewLocal_ && P.defaultPpSchemeForNewLocal_()) || "RAW26";
    var coef = "2.6";
    var payload = {
      action: "calcPrice",
      mode: "pp",
      basket: slim,
      deliveriesN: 1,
      coef: coef,
      fullFact: 1,
      forNew: 1,
      scheme: scheme,
      packCounts: JSON.stringify({ u1: 0, u2: 0, u3: 0, up4: 0 })
    };
    var res = null;
    try { res = await api().apiPost(payload); } catch (e0) { res = null; }
    if (!res || res.status !== "success" || res.empty) {
      try {
        res = await api().apiGet({
          action: "calcPrice",
          mode: "pp",
          basket: JSON.stringify(slim),
          deliveriesN: "1",
          coef: String(coef),
          fullFact: "1",
          forNew: "1",
          scheme: scheme,
          packCounts: payload.packCounts,
          _: String(Date.now())
        }, { timeoutMs: 25000, cacheTtlMs: 0 });
      } catch (e1) { res = null; }
    }
    if (seq !== bpCostSeq || state.orderType !== "bp" || bpKindOf_() !== "cost" || state.bpCostManual) return;
    var costSum = res && P.recalcPpCostSum ? P.recalcPpCostSum(res, list) : 0;
    var quote = P.quoteCostTab_({ costSum: costSum, list: list, packagesByn: 0 });
    state.priceInput = String(quote && quote.total != null ? quote.total : 0);
    var priceEl = document.getElementById("priceInput");
    if (priceEl && document.activeElement !== priceEl) priceEl.value = state.priceInput;
    patchMoney();
  }

  // orders-pack2: #16 — без карточки партнёра считаем как Varka partnerCalcPrice
  var partnerPriceTimer = 0;
  var partnerPriceManual = false;
  function schedulePartnerPrice() {
    if (state.orderType !== "partner") return;
    if (partnerPriceManual && String(state.priceInput || "").trim() !== "") return;
    clearTimeout(partnerPriceTimer);
    partnerPriceTimer = setTimeout(function () { syncPartnerPrice(); }, 320);
  }
  async function syncPartnerPrice() {
    if (state.orderType !== "partner") return;
    if (partnerPriceManual && String(state.priceInput || "").trim() !== "") return;
    // hot-fix: 2 собаки — суммарная корзина, не только активная
    var list = ((state.baskets && state.baskets[1]) || []).slice();
    if (Number(state.dogCount) >= 2) {
      ((state.baskets && state.baskets[2]) || []).forEach(function (it) { list.push(it); });
    }
    if (!list.length) list = state.basket || [];
    if (!list.length) {
      if (!partnerPriceManual) state.priceInput = "";
      if (document.getElementById("nxSum")) patchMoney();
      return;
    }
    var res = null;
    try {
      res = await api().apiGet({
        action: "partnerCalcPrice",
        basket: JSON.stringify(list),
        _: String(Date.now())
      }, { timeoutMs: 15000, cacheTtlMs: 0 });
    } catch (eP) { res = null; }
    if (partnerPriceManual && String(state.priceInput || "").trim() !== "") return;
    if (res && res.status === "success" && isFinite(Number(res.totalByn))) {
      state.priceInput = String(Number(res.totalByn));
      if (document.getElementById("nxSum")) patchMoney();
      var priceEl = document.getElementById("priceInput");
      if (priceEl && document.activeElement !== priceEl) priceEl.value = state.priceInput;
    }
  }

  function shownMoney() {
    // bp-cost-order-h1: бесплатный БП = 0; cost — сумма себеса из priceInput
    if (state.orderType === "bp" && bpKindOf_() !== "cost") return 0;
    var price = pay().orderPriceOf(state, eng());
    if (price == null) return 0;
    return price;
  }

  function positions() {
    var n = (state.baskets[1] || []).length;
    if (state.dogCount >= 2) n += (state.baskets[2] || []).length;
    return n;
  }

  function outside() {
    var e = eng();
    if (e.looksLikeOtherCity(state.address)) return true;
    var geo = pay().geoOf(state, e);
    if (geo && e.haversineKm(e.MINSK_CENTER, geo) > e.MINSK_RADIUS_KM) return true;
    return !!state.outsideMinsk;
  }

  function field(id, value, placeholder, extra) {
    return '<label class="b-field"><input class="b-field__input" id="' + id + '" data-k="' + id + '" value="' + esc(value || "") + '" placeholder="' + esc(placeholder || "") + '" ' + (extra || "") + "></label>";
  }

  function dayLoadCls(n, kind) {
    var L = root.BoinyaWeekLogic;
    var mark = L && L.dayLoadMark ? L.dayLoadMark(n) : "";
    if (!mark) return "";
    if (kind === "cell") return " cell--load-" + mark;
    return " nx-day-load--" + mark;
  }

  function slotShown(it) {
    var L = root.BoinyaWeekLogic;
    if (L && L.slotDateCount) return L.slotDateCount(it);
    if (!it || String(it.day || "") === "Будущая неделя") return null;
    return isFinite(Number(it.count)) ? Number(it.count) : null;
  }

  function dayMeta(dayName) {
    var it = weekItem(dayName);
    var shown = it ? slotShown(it) : null;
    var num = shown == null ? null : shown;
    var dateIso = it ? isoFromAny(it.date) : "";
    var dom = dateIso ? Number(dateIso.slice(8, 10)) : "";
    var mon = dateIso ? MONTHS[Number(dateIso.slice(5, 7)) - 1] : "";
    return { num: num, dom: dom, mon: mon, iso: dateIso, full: num != null && num >= FULL_FROM };
  }

  function ddmmOf(iso) {
    var s = isoFromAny(iso) || "";
    if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return "";
    return s.slice(8, 10) + "." + s.slice(5, 7);
  }

  function weekdayFull(iso) {
    var s = isoFromAny(iso);
    if (!s) return "";
    var p = s.split("-");
    var names = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
    return names[new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getDay()] || "";
  }

  function posWord(n) {
    n = Math.abs(Number(n) || 0);
    var m10 = n % 10;
    var m100 = n % 100;
    if (m100 >= 11 && m100 <= 14) return "позиций";
    if (m10 === 1) return "позиция";
    if (m10 >= 2 && m10 <= 4) return "позиции";
    return "позиций";
  }

  function posLabel() {
    var n = positions();
    return "Итого " + n + " " + posWord(n);
  }

  function dayStrip() {
    var html = "";
    WEEK.forEach(function (d) {
      var m = dayMeta(d.day);
      var on = state.day === d.day ? ' aria-pressed="true"' : "";
      html += '<button type="button" class="sheet-act' + dayLoadCls(m.num) + '" data-act="day" data-day="' + esc(d.day) + '"' + on + ">" +
        "<span>" + esc(d.day) + (d.off ? " вых" : "") + "</span>" +
        '<span class="num">' + (m.num == null ? "" : esc(String(m.num))) + "</span></button>";
    });
    var fut = weekItem("Будущая неделя");
    var futShown = fut ? slotShown(fut) : null;
    var futN = futShown == null ? "" : String(futShown);
    html += '<button type="button" class="sheet-act' + dayLoadCls(futShown) + '" data-act="future">Будущая неделя <span class="num">' + esc(futN) + "</span></button>";
    html += '<button type="button" class="sheet-act" data-act="cal">Другая дата</button>';
    html += '<p class="b-note">Полный день от ' + FULL_FROM + " человек</p>";
    return html;
  }

  function dayBox() {
    if (state.day === "Будущая неделя") {
      return '<p class="kicker">День</p><button type="button" class="daybox b-day b-day--on" data-act="open-days">' +
        '<span class="b-day__w">Будущая неделя</span></button>';
    }
    var m = state.day ? dayMeta(state.day) : { iso: "" };
    var iso = (state.day && m.iso) || isoFromAny(state.deliveryDate) || "";
    var label = state.day || weekdayFull(iso) || "";
    var dateBit = ddmmOf(iso);
    var left = dateBit ? '<span class="num">' + esc(dateBit) + "</span>" : '<span class="b-day__w">Выберите день</span>';
    var right = dateBit && label ? '<span class="b-day__w">' + esc(label) + "</span>" : "";
    return '<p class="kicker">День</p><button type="button" class="daybox b-day b-day--on" data-act="open-days">' +
      left + right + "</button>";
  }

  function numFullHint() {
    return (week.items || []).some(function (it) {
      var n = slotShown(it);
      return n != null && Number(n) >= FULL_FROM;
    });
  }

  function itemGroup(it) {
    var mix = root.BoinyaCrumbMix;
    if (mix && mix.isCrumb(it)) return "Крошка";
    var cat = String((it && it.cat) || "").toLowerCase();
    var name = String((it && (it.main || it.name)) || "");
    var e = eng();
    if (cat === "chew" || cat === "chews") return "Жевалки";
    if (e && e.isChewProductName_ && e.isChewProductName_(name)) return "Жевалки";
    return "Мясо";
  }

  function basketRow(it, i) {
    var unit = eng().unitForItem(it.cat, it.main);
    var mix = root.BoinyaCrumbMix;
    var crumb = mix && mix.isCrumb(it);
    var srcs = crumb ? (it.sources || []).filter(function (s) {
      if (!s || !(s.name || s.main)) return false;
      var e = eng();
      if (e && e.isChewCrumbSource_ && e.isChewCrumbSource_(s)) return false;
      return true;
    }) : [];
    /* t747 basket-canon */
    var grams = (root.BoinyaBasketAmount && root.BoinyaBasketAmount.itemAmount)
      ? root.BoinyaBasketAmount.itemAmount(it)
      : ((mix && mix.itemAmount) ? mix.itemAmount(it) : (it.value != null ? it.value : (it.val != null ? it.val : it.qty)));
    var name = eng().prettyProductName ? eng().prettyProductName(it.main || it.name) : (it.main || it.name);
    /* order-compose-readable-h1: заметки под именем (микс/розница), без дубля фракции */
    var noteHtml = "";
    if (crumb && srcs.length >= 2) {
      /* t512: заголовок микса через общую подпись. */
      name = mix.crumbLineLabel
        ? mix.crumbLineLabel(it, eng().prettyProductName)
        : ("Крошка микс — " + grams + " г");
      noteHtml = '<div class="mix-parts">' + srcs.map(function (s, si) {
        var q = mix.partQty(it, s, si, srcs.length);
        var label = String(eng().prettyProductName(s.name || s.main) || s.name || s.main || "").toLowerCase();
        return '<div class="mix-part">' + esc(label + (q ? " — " + q.qty + " г" : "")) + "</div>";
      }).join("") + "</div>";
    } else if (crumb) {
      /* t512: один источник → Почки / Баранье лёгкое, не «Крошка — N г». */
      name = mix.crumbLineLabel
        ? mix.crumbLineLabel(it, eng().prettyProductName)
        : (grams != null && grams !== "" ? ("Крошка — " + grams + " г") : "Крошка");
    }
    if (state.orderType === "retail") {
      var c = eng().retailLineCost(it.main, it.sub, grams, it.cat, it);
      if (c && c.found) {
        noteHtml += '<span class="nx-compose__note">' + esc(money(c.cost) + " BYN") + "</span>";
      }
    }
    /* order-edit-row-actions-h1: удалить позицию + смена фракции/нарезки (как в legacy). */
    var fracs = (!crumb && it.cat !== "crumb")
      ? fractionsWithoutCrumb_(eng().catalogFractionsForUi_(it.cat, it.main || it.name) || [])
      : [];
    var fracBtn = fracs.length
      ? ('<button type="button" class="b-chip nx-compose__frac" data-act="ifrac" data-i="' + i + '" aria-label="Сменить фракцию">' +
        esc(it.sub ? (eng().humanFraction(it.main, it.sub) || it.sub) : "Фракция") + "</button>")
      : "";
    /* order-compose-readable-h1: компактное ✕ вместо «Удалить» */
    var delBtn = '<button type="button" class="b-chip nx-compose__del" data-act="idel" data-i="' + i + '" aria-label="Удалить позицию" title="Удалить">✕</button>';
    var qtyHtml = pieceQty_(it.cat, it.main, unit)
      ? '<div class="b-step" role="group"><button class="b-step__btn" type="button" data-act="step" data-i="' + i + '" data-dir="-1" aria-label="Меньше">−</button>' +
        '<span class="b-step__val">' + esc(grams) + " " + esc(unit) + "</span>" +
        '<button class="b-step__btn" type="button" data-act="step" data-i="' + i + '" data-dir="1" aria-label="Больше">+</button></div>'
      : gramQtyHtml("step", grams, unit, ' data-i="' + i + '"');
    /* order-compose-readable-h1: имя целиком → строка qty|frac|✕ */
    return '<div class="nx-line nx-line--compose" data-i="' + i + '">' +
      '<div class="nx-compose__head"><span class="nx-compose__name">' + esc(name) + "</span>" + noteHtml + "</div>" +
      '<div class="nx-compose__ctrl">' + qtyHtml + fracBtn + delBtn + "</div></div>";
  }

  function basketLines() {
    var list = state.baskets[state.activeDog] || [];
    if (!list.length) return '<p class="b-note">Состав пуст. Добавьте позицию или вставьте чеклист.</p>';
    var buckets = { "Мясо": [], "Крошка": [], "Жевалки": [] };
    list.forEach(function (it, i) { buckets[itemGroup(it)].push({ it: it, i: i }); });
    return ["Мясо", "Крошка", "Жевалки"].map(function (title) {
      if (!buckets[title].length) return "";
      return '<div class="nx-grp">' + esc(title) + "</div>" + buckets[title].map(function (row) {
        return basketRow(row.it, row.i);
      }).join("");
    }).join("");
  }

  function typeExtras() {
    var html = "";
    if (state.orderType === "pp") {
      html += '<button type="button" class="nx-link" data-act="from-pp">Из подписки ПП</button>';
      if (state.deliveriesN === 1) {
        html += '<p class="b-note">Одна доставка в месяц, слот ПП1</p>';
      } else {
        html += '<p class="b-lbl">Слот ПП1 или ПП2</p><div class="nx-pp-toggle" role="group" aria-label="Слот ПП">' +
          segBtn("pp1", "ПП1", state.ppSlotManual === 1) +
          segBtn("pp2", "ПП2", state.ppSlotManual === 2) + "</div>";
      }
      html += '<p class="b-lbl">Цена ПП, BYN</p>' + field("priceInput", state.priceInput, "из листа ПП", 'inputmode="decimal"');
      if (ppFact && (ppFact.factCost != null || ppFact.statedCost != null)) {
        var fact = ppFact.factCost != null ? ppFact.factCost : ppFact.statedCost;
        html += '<p class="b-note" style="margin-top:8px">по расчёту ' + esc(money(fact)) + "</p>";
      }
    }
    if (state.orderType === "bp") {
      var names = partners.map(function (p) { return String((p && p.name) || p || ""); }).filter(Boolean);
      var legacy = state.ppPartner && names.indexOf(state.ppPartner) < 0 && state.ppPartner !== "Другое";
      // bp-cost-order-h1: тот же выбор free/cost, что на карточке Клиенты (bpKind)
      var kindCost = bpKindOf_() === "cost";
      html += '<p class="b-lbl">Тип БП</p><div class="b-seg">' +
        segBtn("bpfree", "Бесплатный", !kindCost) +
        segBtn("bpcost", "По себестоимости", kindCost) + "</div>";
      if (kindCost) {
        html += '<p class="b-lbl">Цена БП (себес), BYN</p>' + field("priceInput", state.priceInput, "считается сама", 'inputmode="decimal"');
        html += '<p class="b-note">Сырьё + recover + доставка 9 (N=1). Цепочка — обычный БП.</p>';
      }
      // orders-pack2: #14 — вариант «Инстаграм» в «Кто привёл»
      html += '<p class="b-lbl">Кто привёл</p><label class="b-field"><select class="b-field__input" id="ppPartner" data-k="ppPartner">' +
        '<option value="">— точка —</option>' +
        (legacy ? ('<option value="' + esc(state.ppPartner) + '" selected>' + esc(state.ppPartner) + "</option>") : "") +
        partners.map(function (p) {
          var name = p.name || p;
          return '<option value="' + esc(name) + '"' + (state.ppPartner === name ? " selected" : "") + ">" + esc(name) + "</option>";
        }).join("") +
        '<option value="Инстаграм"' + (state.ppPartner === "Инстаграм" ? " selected" : "") + ">Инстаграм</option>" +
        '<option value="Другое"' + (state.ppPartner === "Другое" ? " selected" : "") + ">Другое</option></select></label>";
    }
    if (state.orderType === "retail") {
      html += '<p class="b-lbl">Цена, BYN</p>' + field("priceInput", state.priceInput, "по прайсу", 'inputmode="decimal"');
      html += '<div class="b-row" style="margin-top:8px"><button type="button" class="nx-link" data-act="price-auto">По прайсу</button></div>';
      // orders-pack2: #15 — опция «платная доставка +15»
      var feeList = Number(state.retailDeliveryFee);
      if (!(feeList > 0)) feeList = Number(eng().PRICE_RETAIL_DELIVERY_BYN()) || 9;
      var fee15 = !!state.retailPaidDelivery && Number(state.retailDeliveryFee) === 15;
      var feeStd = !!state.retailPaidDelivery && !fee15;
      html += '<p class="b-lbl">Платная доставка</p><div class="b-seg">' +
        segBtn("del0", "Нет", !state.retailPaidDelivery) +
        segBtn("del1", "Да +" + money(feeList === 15 ? 9 : feeList).replace(",00", ""), feeStd) +
        segBtn("del15", "Да +15", fee15) +
        "</div>";
    }
    if (state.orderType === "partner") {
      html += '<p class="b-lbl">Цена партнёра, BYN</p>' + field("priceInput", state.priceInput, "по Варке", 'inputmode="decimal"');
      html += '<div class="b-row" style="margin-top:8px"><button type="button" class="nx-link" data-act="partner-price-auto">Как в Партнёрке</button></div>';
      html += '<p class="b-lbl">Купоны</p><div class="b-seg">' +
        segBtn("cup0", "Нет", !state.partnerCouponsEnabled) +
        segBtn("cup1", "Да", !!state.partnerCouponsEnabled) + "</div>";
      if (state.partnerCouponsEnabled) {
        html += '<div class="nx-pair" style="margin-top:8px">' + field("couponsQty", state.couponsQty, "сколько", 'inputmode="numeric"') +
          field("couponPrice", state.couponPrice, "цена пачки", 'inputmode="decimal"') + "</div>";
      }
    }
    return html;
  }

  function segBtn(id, label, on) {
    return '<button type="button" class="b-seg__item' + (on ? " b-seg__item--on" : "") + '" data-act="seg" data-seg="' + id + '">' + esc(label) + "</button>";
  }

  function noteSummary() {
    var notes = (state.notes || []).filter(function (n) { return n && String(n.text || "").trim(); });
    if (!notes.length) return "Доп информация";
    return notes.map(function (n) {
      var who = [];
      if (n.roles && n.roles.cour) who.push("курьеру");
      if (n.roles && n.roles.mgr) who.push("менеджеру");
      if (n.roles && n.roles.cut) who.push("нарезчику");
      return (who.join(", ") || "без роли") + (n.permanent ? ", постоянное" : ", разовое");
    }).join(", ");
  }

  function view() {
    var html = "";
    if (week.error) html += sh().errorBox({ title: "Не удалось загрузить дни", text: week.error, act: "retry-days" });
    html += '<div class="b-seg" id="nxSegs"></div>';
    html += '<div class="tray" role="group" aria-label="Тип заказа">';
    TYPES.forEach(function (t) {
      html += '<button type="button" data-act="type" data-type="' + t.id + '" aria-pressed="' + (state.orderType === t.id ? "true" : "false") + '">' + esc(t.label) + "</button>";
    });
    html += "</div>";
    html += '<p class="kicker">Ник</p><label class="b-field">' +
      '<input class="b-field__input" id="client" data-k="client" value="' + esc(state.client) + '" placeholder="Ник" autocomplete="off"></label>';
    html += '<div id="nxSuggest"></div>';
    html += '<div id="nxExtras">' + typeExtras() + "</div>";
    if (week.loading && !(week.items || []).length) html += sh().skeleton(1);
    else html += dayBox();
    if (week.meta && week.meta.skew) {
      html += sh().errorBox({ title: "Даты недели уехали", text: week.meta.skew, act: "retry-days" });
    }
    html += '<p class="kicker">Адрес</p><div class="b-row" style="gap:8px"><div class="b-grow">' + field("address", state.address, "Улица и дом") +
      '</div><button class="b-ib" type="button" data-act="coords" aria-label="Координаты">' + sh().ico("cal", "b-ico b-ico--20") + "</button></div>";
    html += '<div id="nxAddr"></div>';
    html += '<p class="kicker">Состав</p>';
    html += '<div id="nxLines">' + basketLines() + "</div>";
    html += '<button class="b-btn b-btn--sec" type="button" data-act="add" style="margin-top:8px">+ Позиция</button>';
    html += '<button type="button" class="nx-link" data-act="fold-more">' + (folds.more ? "Скрыть доставку" : "Ещё у доставки") + "</button>";
    if (folds.more) {
      html += '<div class="b-row" style="margin-top:8px"><span class="b-grow b-note" style="margin:0">2 собаки</span><div class="b-seg" style="flex:none">' +
        segBtn("dog0", "Нет", state.dogCount < 2) + segBtn("dog1", "Да", state.dogCount >= 2) + "</div></div>";
      if (state.dogCount >= 2) {
        html += '<div class="b-seg" style="margin-top:8px">' + segBtn("ad1", "Собака 1", state.activeDog !== 2) + segBtn("ad2", "Собака 2", state.activeDog === 2) + "</div>";
        html += '<div class="nx-pair" style="margin-top:8px">' + field("dog1", state.dogNames[1], "кличка 1") + field("dog2", state.dogNames[2], "кличка 2") + "</div>";
      }
      html += '<p class="kicker">Телефон</p>' + field("phone", state.phone, "+375", 'inputmode="tel"');
      /* t516u-clients #5: обязательные поля доставки + тумблер «встретит у подъезда». */
      html += '<div class="b-row" style="margin-top:8px"><span class="b-grow b-note" style="margin:0">Встретит у подъезда</span><div class="b-seg" style="flex:none">' +
        segBtn("meet0", "Нет", !state.meetAtDoor) + segBtn("meet1", "Да", !!state.meetAtDoor) + "</div></div>";
      html += '<button type="button" class="nx-link" data-act="fold-details">' + (folds.details ? "Скрыть подъезд" : "Подъезд и детали") + "</button>";
      if (folds.details || !state.meetAtDoor) {
        folds.details = true;
        html += '<div class="nx-fold nx-pair">' + field("entrance", state.entrance, "подъезд") +
          (state.meetAtDoor ? "" : field("doorCode", state.doorCode, "код подъезда")) +
          (state.meetAtDoor ? "" : field("floor", state.floor, "этаж")) +
          (state.meetAtDoor ? "" : field("flat", state.flat, "квартира")) + "</div>";
      }
      html += '<p class="kicker">Почта</p><div class="b-row"><span class="b-grow b-note" style="margin:0">Отправка почтой</span><div class="b-seg" style="flex:none">' +
        segBtn("mail0", "Нет", !state.mailOn) + segBtn("mail1", "Да", !!state.mailOn) + "</div></div>";
      if (state.mailOn) {
        html += '<div class="b-chips" style="margin-top:8px">' +
          chipMeth("euro", "Европочта") + chipMeth("bel", "Белпочта") + chipMeth("other", "Другое") + "</div>";
        if (state.deliveryMethod === "euro") {
          html += '<div style="margin-top:8px">' + field("mailFio", state.mailFio, "ФИО") + field("postOffice", state.postOffice, "Адрес отделения") + field("mailPhone", state.mailPhone, "Телефон", 'inputmode="tel"') + "</div>";
        } else if (state.deliveryMethod === "bel") {
          html += '<div style="margin-top:8px">' + field("mailFio", state.mailFio, "ФИО") + field("mailPhone", state.mailPhone, "Телефон", 'inputmode="tel"') +
            field("mailHome", state.mailHome, "Домашний адрес") + field("mailIndex", state.mailIndex, "Индекс") +
            field("mailCity", state.mailCity, "Город") + field("mailDistrict", state.mailDistrict, "Район") + field("mailRegion", state.mailRegion, "Область") + "</div>";
        } else if (state.deliveryMethod === "other") {
          html += '<div style="margin-top:8px">' + field("mailOther", state.mailOther, "Куда и как отправить") + "</div>";
        }
      }
      html += '<p class="kicker">За Минском</p><div class="b-chips">' +
        chipMeth("courier", "Курьер") + "</div>";
      html += '<p class="kicker">Время</p><div class="nx-pair">' +
        '<label class="b-field"><input class="b-field__input" id="deliveryAfter" data-k="deliveryAfter" type="time" value="' + esc(state.deliveryAfter) + '" aria-label="Не раньше"></label>' +
        '<label class="b-field"><input class="b-field__input" id="deliveryBefore" data-k="deliveryBefore" type="time" value="' + esc(state.deliveryBefore) + '" aria-label="Не позже"></label></div>';
      html += '<button type="button" class="nx-link" data-act="notes">' + esc(noteSummary()) + "</button>";
      html += '<button class="b-btn b-btn--sec" type="button" data-act="fold-ig">Вставить чеклист</button>';
      if (folds.checklist) {
        html += '<label class="b-field b-field--area" style="margin-top:8px"><textarea class="b-field__input" id="igPaste" data-k="igPaste" placeholder="Строки из Instagram">' + esc(state.igPaste) + "</textarea></label>";
        html += '<div class="nx-actions" style="margin-top:8px"><button class="b-btn b-btn--sec" type="button" data-act="ig-go">В корзину</button>' +
          '<button class="b-btn b-btn--sec" type="button" data-act="ig-clear">Очистить</button></div>';
      }
      if ((state.baskets[state.activeDog] || []).length) {
        html += '<button type="button" class="nx-link" data-act="clear-basket">Очистить состав</button>';
      }
    }
    if (state.isEdit && !state.deferredId) {
      html += '<button type="button" class="b-btn b-btn--sec" data-act="cancel-order" style="margin-top:16px">Отмена</button>';
    }
    return html;
  }

  function chipMeth(id, label) {
    var on = state.deliveryMethod === id ? " b-chip--on" : "";
    return '<button type="button" class="b-chip' + on + '" data-act="method" data-method="' + id + '">' + esc(label) + "</button>";
  }

  function dock() {
    var total = shownMoney();
    // bp-cost-order-h1: в dock тоже показываем себес для БП-cost
    var label = (state.orderType === "bp" && bpKindOf_() !== "cost") ? "0,00 BYN" : money(total) + " BYN";
    return '<div class="b-dock__act"><div class="b-sum"><span class="b-sum__k">' + posLabel() + "</span>" +
      '<span class="b-sum__v" id="nxSum">' + esc(label) + "</span></div>" +
      '<div class="nx-actions"><button class="b-btn b-btn--sec" type="button" data-act="defer"' + (saving ? " disabled" : "") + ">На потом</button>" +
      '<button class="b-btn b-btn--main' + (saving ? " b-btn--loading" : "") + '" type="button" id="nxSave" data-act="save"' + (saving ? " disabled" : "") + ">" +
      (saving ? '<span class="b-spin"></span> Сохраняю…' : "Сохранить заказ") + "</button></div></div>";
  }

  function paintSegs(segs, current) {
    var box = document.getElementById("nxSegs");
    if (!box) return;
    box.innerHTML = (segs || []).map(function (s) {
      var on = s.id === current;
      return '<button type="button" class="b-seg__item' + (on ? " b-seg__item--on" : "") + '" data-act="oseg" data-seg="' + esc(s.id) + '" aria-pressed="' + (on ? "true" : "false") + '">' + esc(s.label) + "</button>";
    }).join("");
  }

  function pinOrderDock() {
    var d = document.getElementById("nxDock");
    var main = document.getElementById("nxMain");
    if (!d || d.hidden || !main) return;
    d.classList.add("nx-dock--order");
    var h = d.offsetHeight || 0;
    if (h > 0) {
      main.style.paddingBottom = h + "px";
      main.setAttribute("data-order-dock", "1");
    }
  }

  function paint() {
    restoreDraft();
    sh().main(view());
    sh().dock(dock());
    pinOrderDock();
    paintSuggest();
    paintAddr();
    if (root.__nxAfterOrderPaint) root.__nxAfterOrderPaint();
  }

  /** orders-page-fix: #2 — не рвать клавиатуру ника/адреса полным paint */
  function typingNickOrAddr() {
    if (typeof document === "undefined") return false;
    var a = document.activeElement;
    if (!a) return false;
    var id = String(a.id || "");
    var k = String(a.getAttribute && a.getAttribute("data-k") || "");
    return id === "client" || id === "address" || k === "client" || k === "address";
  }

  function paintUnlessTyping() {
    if (typingNickOrAddr()) {
      paintSuggest();
      paintAddr();
      return false;
    }
    paint();
    return true;
  }

  function hapticLight() {
    try {
      var tg = root.Telegram && root.Telegram.WebApp;
      if (tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred) tg.HapticFeedback.impactOccurred("light");
    } catch (eH) {}
  }

  function patchMoney() {
    var sum = document.getElementById("nxSum");
    if (sum) {
      var total = shownMoney();
      // bp-cost-order-h1: в футере показываем себес для БП-cost
      sum.textContent = (state.orderType === "bp" && bpKindOf_() !== "cost") ? "0,00 BYN" : money(total) + " BYN";
    }
    var priceEl = document.getElementById("priceInput");
    if (priceEl && document.activeElement !== priceEl) {
      if (state.orderType === "retail" && !state.retailPriceManual) priceEl.value = state.priceInput || "";
      // bp-cost-order-h1: автосебес в поле цены, пока не правили вручную
      if (state.orderType === "bp" && bpKindOf_() === "cost" && !state.bpCostManual) priceEl.value = state.priceInput || "";
    }
    var k = document.querySelector(".b-sum__k");
    if (k) k.textContent = posLabel();
  }

  function patchLines() {
    var box = document.getElementById("nxLines");
    if (box) box.innerHTML = basketLines();
    patchMoney();
  }

  /** order-edit-row-actions-h1: смена фракции/нарезки у строки состава. */
  async function changeLineFrac_(i) {
    var list = state.baskets[state.activeDog];
    var it = list && list[i];
    if (!it) return;
    var mix = root.BoinyaCrumbMix;
    if (mix && mix.isCrumb(it)) { sh().toast("У крошки фракцию не меняют"); return; }
    var fracs = fractionsWithoutCrumb_(eng().catalogFractionsForUi_(it.cat, it.main || it.name) || []);
    if (!fracs.length) { sh().toast("Нет фракций"); return; }
    var picked = await sh().choice({
      title: eng().prettyProductName(it.main || it.name),
      text: "Какая фракция?",
      options: fracs.map(function (f) {
        return { label: eng().humanFraction(it.main || it.name, f) || f, value: f };
      })
    });
    if (picked == null || picked === "") return;
    it.sub = picked;
    syncRetail();
    schedulePartnerPrice();
    persistDraft();
    patchLines();
  }

  function applyGramField_(node, commit) {
    if (!node || !node.getAttribute) return;
    var kind = node.getAttribute("data-act");
    var parsed = parseGramText_(node.value);
    if (kind === "pqty-in") {
      if (parsed.n) picker.qty = parsed.n;
      else if (parsed.empty) {
        picker.qty = "";
        if (commit) sh().toast(gramHint_(parsed));
      } else if (commit) {
        sh().toast(gramHint_(parsed));
        node.value = picker.qty == null || picker.qty === "" ? "" : String(picker.qty);
      }
      return;
    }
    var list = state.baskets[state.activeDog];
    var it = list && list[Number(node.getAttribute("data-i"))];
    if (!it) return;
    if (parsed.n) {
      it.value = parsed.n;
      it.val = parsed.n;
      it.gramManual = true;
      syncRetail();
      patchMoney();
      persistDraft();
    } else if (commit) {
      sh().toast(gramHint_(parsed));
      node.value = String(it.value != null ? it.value : (it.val || ""));
    }
  }

  function bindSuggestNoBlur_(box) {
    // addr-from-card-h3: blur поля ника/адреса раньше click съедал первый тап.
    // Legacy: onmousedown preventDefault. До PR в next было то же (только click).
    if (!box) return;
    box.querySelectorAll("[data-act='pick-client'], [data-act='pick-addr']").forEach(function (btn) {
      if (btn.__nxSuggestBound) return;
      btn.__nxSuggestBound = true;
      function holdFocus(e) {
        try { e.preventDefault(); } catch (ePrev) {}
      }
      btn.addEventListener("pointerdown", holdFocus);
      btn.addEventListener("mousedown", holdFocus);
    });
  }

  function paintAddr() {
    var box = document.getElementById("nxAddr");
    if (!box) return;
    if (!addrSuggest.length) { box.innerHTML = ""; return; }
    box.innerHTML = '<div class="nx-suggest">' + addrSuggest.map(function (s, i) {
      var title = s.title || s.address || "";
      return '<button type="button" data-act="pick-addr" data-i="' + i + '">' + esc(title) +
        (s.subtitle ? '<span class="b-note">, ' + esc(s.subtitle) + "</span>" : "") + "</button>";
    }).join("") + "</div>";
    bindSuggestNoBlur_(box);
  }

  function scheduleAddress() {
    var q = String(state.address || "").trim();
    clearTimeout(addrTimer);
    if (q.length < 2 && !eng().parseLatLonFromText_(q)) {
      addrSuggest = [];
      paintAddr();
      return;
    }
    addrTimer = setTimeout(function () { fetchAddress(q); }, 280);
  }

  function fetchAddress(q) {
    var seq = ++addrSeq;
    var coords = eng().parseLatLonFromText_(q);
    var params = { action: "suggestAddress", text: q, _: String(Date.now()) };
    if (coords) {
      params.lat = coords.lat;
      params.lon = coords.lon;
    }
    api().apiGet(params, { timeoutMs: 12000, cacheTtlMs: 0 }).then(function (res) {
      if (seq !== addrSeq) return;
      var list = (res && res.results) || [];
      if (!list.length && coords) {
        list = [{
          title: coords.lat.toFixed(6) + ", " + coords.lon.toFixed(6),
          address: coords.lat.toFixed(6) + ", " + coords.lon.toFixed(6),
          lat: coords.lat,
          lon: coords.lon
        }];
      }
      addrSuggest = list.slice(0, 6);
      paintAddr();
    }).catch(function () {
      if (seq !== addrSeq) return;
      addrSuggest = [];
      paintAddr();
    });
  }

  function applyAddress(row) {
    if (!row) return;
    var typed = String(state.address || "").trim();
    var text = row.address || row.title || "";
    // orders-page-fix: #4 — если ввели дом, а в подсказке дома нет — не подменять текст
    var typedHouse = (typed.match(/(?:^|[\s,])(?:д\.?|дом)?\s*([0-9]+[а-яa-z]?)\s*$/i) || [])[1] || "";
    var gotHouse = String(row.house || "").trim() ||
      ((String(text).match(/(?:^|[\s,])(?:д\.?|дом)?\s*([0-9]+[а-яa-z]?)\s*$/i) || [])[1] || "");
    if (typedHouse && !gotHouse) {
      addrSuggest = [];
      paintAddr();
      sh().toast("Точного дома нет — оставил как введено");
      return;
    }
    state.address = text;
    if (row.lat != null && row.lon != null) {
      state.geo = {
        lat: Number(row.lat),
        lon: Number(row.lon),
        address: text,
        yandexUrl: row.yandexUrl || ("https://yandex.ru/maps/?pt=" + row.lon + "," + row.lat + "&z=17&l=map")
      };
      state.outsideMinsk = eng().haversineKm(eng().MINSK_CENTER, state.geo) > eng().MINSK_RADIUS_KM;
    }
    addrSuggest = [];
    persistDraft();
    paint();
  }

  function paintSuggest() {
    var box = document.getElementById("nxSuggest");
    if (!box) return;
    if (!suggest.length) { box.innerHTML = ""; return; }
    box.innerHTML = '<div class="nx-suggest">' + suggest.map(function (s, i) {
      return '<button type="button" data-act="pick-client" data-i="' + i + '">' + esc(s.nick) +
        (s.phone ? '<span class="b-note">, ' + esc(s.phone) + "</span>" : "") + "</button>";
    }).join("") + "</div>";
    bindSuggestNoBlur_(box);
  }

  function readField(node) {
    var k = node.getAttribute("data-k");
    if (!k) return;
    // nick-suggest-card-h5: change/blur заменённого поля ника не откатывает выбранный ник
    if (k === "client") {
      if (nickPickGuard) return;
      if (pay() && pay().isStaleClientField_ && pay().isStaleClientField_(node)) return;
    }
    if (k === "dog1") state.dogNames[1] = node.value;
    else if (k === "dog2") state.dogNames[2] = node.value;
    else if (k === "priceInput") {
      state.priceInput = node.value;
      if (state.orderType === "retail") state.retailPriceManual = true;
      // orders-pack2: #16 — ручной ввод цены партнёра перекрывает Varka
      if (state.orderType === "partner") partnerPriceManual = true;
      // bp-cost-order-h1: ручная правка цены БП-cost не затирается автопересчётом
      if (state.orderType === "bp" && bpKindOf_() === "cost") state.bpCostManual = true;
      patchLines();
    } else state[k] = node.value;
    if (k !== "pq" && k.indexOf("noteItem") !== 0) persistDraft();
    if (k === "client") {
      // nick-suggest-card-h2: правка ника после выбора снова открывает подсказки
      if (suggestLockedNick && String(node.value || "").trim().toUpperCase() !== suggestLockedNick) {
        suggestLockedNick = "";
      }
      scheduleSuggest();
    }
    if (k === "address") scheduleAddress();
    if (k === "address" && pay() && pay().absorbGluedAddress) {
      var beforeAddr = state.address;
      pay().absorbGluedAddress(state, eng());
      if (state.address !== beforeAddr && node.value !== state.address) node.value = state.address;
      ["entrance", "doorCode", "floor", "flat"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el && document.activeElement !== el) el.value = state[id] || "";
      });
    }
  }

  var permNickKey = "";

  function scheduleSuggest() {
    var q = String(state.client || "").trim();
    if (q.length < 1) { suggest = []; suggestLockedNick = ""; paintSuggest(); return; }
    // nick-suggest-card-h2: после выбора подсказки список закрыт, пока ник не меняли
    if (suggestLockedNick && q.toUpperCase() === suggestLockedNick) {
      suggest = [];
      paintSuggest();
      return;
    }
    // nick-suggest-card-h5: liveCards + локальная история телефона (как main scheduleSuggest←loadMemory)
    var pool = pay().mergeSuggestPool_
      ? pay().mergeSuggestPool_(liveCards, loadMemory())
      : (liveCards || {});
    var rows = Object.keys(pool).map(function (k) { return pool[k]; }).filter(function (p) {
      return p && p.nick && eng().scoreClientNick(p.nick, q) > 0;
    });
    rows.sort(function (a, b) { return eng().scoreClientNick(b.nick, q) - eng().scoreClientNick(a.nick, q); });
    suggest = rows.slice(0, 6);
    paintSuggest();
    // orders-page-fix: #10 — смена ника сбрасывает чужие постоянные, пока не правили вручную
    var key = q.toUpperCase();
    if (permNickKey && permNickKey !== key && !state.notesEdited) {
      state.notes = (state.notes || []).filter(function (n) { return n && !n.permanent; });
      state.notesLoaded = false;
      state.clearPermanent = false;
    }
    clearTimeout(priceTimer);
    priceTimer = setTimeout(function () {
      refreshPp();
      pullPermanentNotes();
    }, 400);
  }

  var permReq = 0;

  function applyProfileNotes(raw) {
    // orders-page-fix: #10 — в правке тоже дотягиваем недостающие постоянные с карточки
    if (state.notesEdited) return false;
    var blocks = [];
    try { blocks = eng().parseOrderNotes(raw) || []; } catch (e) { blocks = []; }
    blocks = blocks.filter(function (n) { return n && n.permanent && String(n.text || "").trim(); });
    if (!blocks.length) return false;
    var have = {};
    (state.notes || []).forEach(function (n) {
      if (!n || !String(n.text || "").trim()) return;
      have[String(n.text).trim() + "|" + String(n.itemKey || "").trim()] = 1;
    });
    var add = blocks.filter(function (n) {
      return !have[String(n.text).trim() + "|" + String(n.itemKey || "").trim()];
    });
    if (!add.length) return false;
    var kept = (state.notes || []).filter(function (n) { return n && String(n.text || "").trim(); });
    state.notes = kept.concat(add);
    return true;
  }

  function pullPermanentNotes() {
    if (state.notesEdited) return;
    var nick = String(state.client || "").trim();
    if (nick.length < 2) return;
    var token = ++permReq;
    var req = { action: "getClientPermanentNotes", nick: nick, _: String(Date.now()) };
    if (state.orderType) req.orderType = state.orderType;
    if (state.address) req.address = state.address;
    api().apiGet(req, { timeoutMs: 12000, cacheTtlMs: 0 }).then(function (res) {
      if (token !== permReq) return;
      if (String(state.client || "").trim().toUpperCase() !== nick.toUpperCase()) return;
      if (state.notesEdited) return;
      if (!res || res.status !== "success") return;
      permNickKey = nick.toUpperCase();
      if (res.cleared) {
        state.notesLoaded = true;
        return;
      }
      var changed = false;
      if (res.note) {
        changed = applyProfileNotes(res.note);
        state.notesLoaded = true;
      } else {
        var mem = loadMemory()[nick.toUpperCase()];
        if (mem && mem.note) changed = applyProfileNotes(mem.note);
        if ((state.notes || []).some(function (n) { return n && n.permanent && String(n.text || "").trim(); })) {
          state.notesLoaded = true;
        }
      }
      // orders-page-fix: #2 — не paint(), пока печатают ник
      if (changed && !sh().sheetOpen()) paintUnlessTyping();
    }).catch(function () {
      if (token !== permReq || state.notesEdited) return;
      var mem = loadMemory()[nick.toUpperCase()];
      if (mem && mem.note && applyProfileNotes(mem.note)) {
        state.notesLoaded = true;
        permNickKey = nick.toUpperCase();
        if (!sh().sheetOpen()) paintUnlessTyping();
      }
    });
  }

  async function refreshPp() {
    if (state.orderType !== "pp") return;
    var nick = String(state.client || "").trim();
    if (nick.length < 2) { ppFact = null; return; }
    var res = await api().apiGet({
      action: "getPpFactCost",
      nick: nick,
      day: state.day || "",
      date: state.deliveryDate || ""
    }, { timeoutMs: 12000, cacheTtlMs: 15000 });
    if (!res || res.status !== "success") return;
    ppFact = res;
    state.deliveriesN = Number(res.deliveries) || 0;
    if (state.deliveriesN === 1) state.ppSlotManual = 1;
    state.needManualSlot = !!(res.needManualSlot && state.deliveriesN >= 2);
    if (!(state.ppSlotManual === 1 || state.ppSlotManual === 2) && state.deliveriesN >= 2) {
      var suggested = Number(res.suggestedSlot || res.deliverySlot) || 1;
      if (suggested >= 1) state.ppSlotManual = suggested;
    }
    if (!state.priceInput && (res.statedCost != null || res.factCost != null)) {
      state.priceInput = String(res.statedCost != null ? res.statedCost : res.factCost);
    }
    var filled = false;
    if (res.cardMatch !== "ambiguous" && pay() && pay().fillEmptyContact) {
      // addr-from-card-h1: части адреса с карточки, не только строка
      filled = pay().fillEmptyContact(state, {
        address: res.cardAddress || res.cardStreet || "",
        entrance: res.cardEntrance || "",
        doorCode: res.cardDoorCode || "",
        floor: res.cardFloor || "",
        flat: res.cardFlat || "",
        phone: res.cardPhone || "",
        dogName: res.cardDogName || "",
        dogName2: res.cardDogName2 || ""
      }, eng());
    }
    if (filled) {
      ["address", "entrance", "doorCode", "floor", "flat", "phone", "dog1", "dog2"].forEach(function (id) {
        var el = document.getElementById(id);
        var value = id === "dog1" ? (state.dogNames && state.dogNames[1]) : id === "dog2" ? (state.dogNames && state.dogNames[2]) : state[id];
        if (el && document.activeElement !== el) el.value = value || "";
      });
      if (state.entrance || state.doorCode || state.floor || state.flat) folds.details = true;
      var active = document.activeElement;
      if (!active || (active.id !== "client" && active.id !== "address")) paint();
    }
    var box = document.getElementById("nxExtras");
    if (box && !sh().sheetOpen()) box.innerHTML = typeExtras();
    patchMoney();
  }

  function orderVisible() {
    return !root.__nxOrderVisible || root.__nxOrderVisible();
  }

  async function loadDays() {
    var had = (week.items || []).length > 0;
    week.loading = !had;
    week.error = "";
    // orders-page-fix: #2 — не сбрасывать фокус ника при подгрузке дней
    if (orderVisible() && !had) paintUnlessTyping();
    var res = await api().apiGet({ action: "getWeekDayCounts" }, { timeoutMs: 18000, cacheTtlMs: 20000 });
    week.loading = false;
    if (!res || (res.status && res.status !== "success" && !res.items)) {
      week.error = (res && res.message) || "Нет связи с сервером. Данные от последней удачной загрузки ниже, если они были.";
      if (orderVisible()) paintUnlessTyping();
      return;
    }
    week.items = res.items || [];
    week.meta = skewMeta(res);
    if (!state.deliveryDate) pickDefaultDay();
    if (orderVisible()) paintUnlessTyping();
  }

  function skewMeta(res) {
    if (res && res.fromCalendar && res.sheetMonday) {
      return { skew: "Лист «Прием» стоит на " + res.sheetMonday + ". Счётчики сейчас с календаря " + (res.calendarMonday || "") + "." };
    }
    var mon = weekItem("Понедельник");
    if (!mon || !mon.date) return null;
    var iso = isoFromAny(mon.date);
    if (!iso) return null;
    var d = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var diff = Math.round((d.getTime() - today.getTime()) / 86400000);
    if (diff >= -10 && diff <= 14) return null;
    return { skew: "На листе понедельник " + mon.date + ". Приём показывает эту дату." };
  }

  function pickDefaultDay() {
    var today = new Date();
    var iso = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
    var hit = null;
    (week.items || []).forEach(function (it) {
      if (isoFromAny(it.date) === iso) hit = it;
    });
    if (!hit) {
      (week.items || []).some(function (it) {
        if (it && it.day && it.day !== "Будущая неделя" && it.date) { hit = it; return true; }
        return false;
      });
    }
    if (hit) selectDay(hit.day, true);
  }

  function selectDay(dayName, silent) {
    state.day = dayName;
    var hit = weekItem(dayName);
    var iso = hit ? isoFromAny(hit.date) : "";
    if (iso) state.deliveryDate = iso;
    if (!silent) {
      if (sh().sheetOpen()) sh().closeTop("ok");
      persistDraft();
      paint();
      sh().toast(iso ? (dayName + " " + ddmmOf(iso)) : dayName);
      refreshPp();
    }
  }

  function selectDate(iso) {
    state.deliveryDate = iso;
    var matched = "";
    (week.items || []).forEach(function (it) {
      if (isoFromAny(it.date) === iso) matched = it.day;
    });
    state.day = matched || "";
    persistDraft();
    paint();
    sh().toast(ddmmOf(iso) || iso);
  }

  async function setType(next) {
    if (next === state.orderType) return;
    if (pay().formHasData(state)) {
      var r = await sh().confirm({
        title: "Перенести данные в " + typeLabel(next) + "?",
        text: "В форме уже есть клиент, адрес и состав. Их можно перенести в заказ или начать с пустой формы.\n\nТап мимо листа — отмена. Форма не очищается.",
        ok: "Перенести",
        alt: "Начать с нуля",
        cancel: "Отмена — тип остаётся " + typeLabel(state.orderType)
      });
      if (r !== true && r !== "alt") return;
      if (r === "alt") {
        var date = state.deliveryDate;
        var day = state.day;
        state = blank();
        state.deliveryDate = date;
        state.day = day;
        clearDraft();
      }
    }
    state.orderType = next;
    if (next === "bp") {
      // bp-cost-order-h1: старт с бесплатного; cost пересчитывает себес
      if (!state.bpKind) state.bpKind = "free";
      state.bpCostManual = false;
      if (bpKindOf_() !== "cost") state.priceInput = "0";
      else scheduleBpCost();
    }
    if (next === "retail") syncRetail();
    // orders-pack2: #16
    if (next === "partner") { partnerPriceManual = false; schedulePartnerPrice(); }
    ppFact = null;
    paint();
    if (next === "pp") refreshPp();
    if (next === "bp") loadPartners();
  }

  async function countForSave() {
    var day = state.day || "";
    var iso = isoFromAny(state.deliveryDate);
    if (day) {
      var it = weekItem(day);
      if (it) {
        var itIso = isoFromAny(it.date);
        if (!iso || !itIso || itIso === iso) {
          var nSlot = slotShown(it);
          if (nSlot != null && isFinite(Number(nSlot))) return Number(nSlot);
        }
      }
    }
    if (!iso) return 0;
    var key = iso.slice(0, 7);
    var res = monthMap[key];
    if (!res) {
      try {
        res = await api().apiGet({ action: "getMonthOverview", month: key }, { timeoutMs: 12000, cacheTtlMs: 20000 });
      } catch (e) { res = { days: [] }; }
      monthMap[key] = res || { days: [] };
    }
    var L = root.BoinyaWeekLogic;
    return L && L.countFromMonth ? L.countFromMonth(res, iso) : 0;
  }

  async function loadPartners() {
    var res = await api().apiGet({ action: "partnerListAdmin", telegramId: telegramId() }, { timeoutMs: 20000, cacheTtlMs: 20000 });
    var pts = ((res && res.points) || []).filter(function (p) { return p && p.active !== false; });
    var nets = (res && res.networks) || [];
    partners = pts.map(function (p) {
      var net = nets.filter(function (n) { return n && n.id === p.networkId; })[0];
      var face = (p.name || p.id || "");
      var label = net && net.name ? (net.name + " · " + face) : face;
      return { name: label, id: p.id };
    });
    var box = document.getElementById("nxExtras");
    if (box && state.orderType === "bp" && !sh().sheetOpen()) box.innerHTML = typeExtras();
  }

  var calCursor = null;

  function monthDays(res, y, m) {
    var map = {};
    ((res && res.days) || []).forEach(function (d) {
      var iso = String(d.dateIso || d.date || "").slice(0, 10);
      if (iso) map[iso] = d;
    });
    return map;
  }

  function calCell(iso, d, hit) {
    var segs = (hit && hit.segments) || {};
    var n = hit && isFinite(Number(hit.count)) ? Number(hit.count) : 0;
    var dots = "";
    if (segs["ПП"]) dots += '<i class="dot dot-pp"></i>';
    if (segs["БП"]) dots += '<i class="dot dot-bp"></i>';
    if (segs["Р"]) dots += '<i class="dot dot-r"></i>';
    if (segs["ПАРТНЁР"]) dots += '<i class="dot dot-p"></i>';
    var cls = "cell";
    if (n > 0) cls += " cell--busy";
    cls += dayLoadCls(n, "cell");
    if (iso === state.deliveryDate) cls += " is-on";
    var label = d + " " + MONTHS_FULL[Number(iso.slice(5, 7)) - 1] + (n ? ", " + n + " чел." : ", никого");
    return '<button type="button" class="' + cls + '" data-act="cal-day" data-iso="' + iso + '" aria-label="' + esc(label) + '"' +
      (iso === state.deliveryDate ? ' aria-pressed="true"' : "") + ">" +
      '<span class="cell-date">' + d + "</span>" +
      (n ? '<span class="cell-count">' + n + "</span>" : "") +
      (dots ? '<span class="dots" aria-hidden="true">' + dots + "</span>" : "") + "</button>";
  }

  async function openCal() {
    var base = state.deliveryDate || new Date().toISOString().slice(0, 10);
    if (!calCursor) calCursor = { y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) - 1 };
    var y = calCursor.y;
    var m = calCursor.m;
    var key = y + "-" + String(m + 1).padStart(2, "0");
    function draw() {
    var by = monthDays(monthMap[key] || { days: [] }, y, m);
    function html() {
      var first = new Date(y, m, 1);
      var start = (first.getDay() + 6) % 7;
      var days = new Date(y, m + 1, 0).getDate();
      var cells = "";
      for (var i = 0; i < start; i++) cells += '<span class="cell cell--pad"></span>';
      var busy = 0;
      var people = 0;
      for (var d = 1; d <= days; d++) {
        var iso = y + "-" + String(m + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
        var hit = by[iso];
        var n = hit && isFinite(Number(hit.count)) ? Number(hit.count) : 0;
        if (n > 0) { busy++; people += n; }
        cells += calCell(iso, d, hit);
      }
      return '<div class="b-row"><button class="b-btn b-btn--sec b-btn--sm" type="button" data-act="cal-shift" data-dir="-1" aria-label="Предыдущий месяц">‹</button>' +
        '<span class="b-grow" style="text-align:center;font-weight:600">' + esc(MONTHS_FULL[m] + " " + y) + "</span>" +
        '<button class="b-btn b-btn--sec b-btn--sm" type="button" data-act="cal-shift" data-dir="1" aria-label="Следующий месяц">›</button></div>' +
        '<div class="nx-cal grid" style="margin-top:12px">' + cells + "</div>" +
        '<p class="b-note" style="margin-top:12px">' + busy + " дн. с записями, всего " + people + " чел. Другая дата уходит в календарь, если день не в текущей неделе.</p>";
    }
    // orders-page-fix: #3 — счётчик заказов на дне календаря сохраняем (cell-count)
    if (sh().sheetOpen()) sh().replaceTop({ title: "Дата", html: html() });
    else sh().openSheet({ title: "Дата", html: html(), id: "cal", onClose: function () { calCursor = null; } });
    }
    draw();
    if (monthMap[key]) return;
    api().apiGet({ action: "getMonthOverview", month: key }, { timeoutMs: 15000, cacheTtlMs: 20000 }).then(function (res) {
      monthMap[key] = res || { days: [] };
      if (calCursor && calCursor.y === y && calCursor.m === m && sh().sheetOpen()) draw();
    }).catch(function () { monthMap[key] = { days: [] }; });
  }

  function openNotes() {
    if (!state.notes.length) state.notes.push({ text: "", roles: { cour: true, mgr: false, cut: false }, permanent: false, itemKey: "" });
    function html() {
      return state.notes.map(function (n, i) {
        var r = n.roles || {};
        return '<div class="b-card" style="margin-bottom:8px;padding:12px">' +
          '<label class="b-field b-field--area"><span class="b-note">Доп информация</span><textarea class="b-field__input nx-extra-info" data-act="note-text" data-i="' + i + '">' + esc(n.text || "") + "</textarea></label>" +
          '<div class="b-chips" style="margin-top:8px">' +
          roleChip(i, "cour", "Курьеру", r.cour) + roleChip(i, "mgr", "Менеджеру", r.mgr) + roleChip(i, "cut", "Нарезчику", r.cut) +
          "</div><div class=\"b-seg\" style=\"margin-top:8px\">" +
          '<button type="button" class="b-seg__item' + (!n.permanent ? " b-seg__item--on" : "") + '" data-act="note-perm" data-i="' + i + '" data-p="0">Разовое</button>' +
          '<button type="button" class="b-seg__item' + (n.permanent ? " b-seg__item--on" : "") + '" data-act="note-perm" data-i="' + i + '" data-p="1">Постоянное</button></div>' +
          (r.cut ? '<div style="margin-top:8px">' + field("noteItem" + i, n.itemKey || "", "позиция для нарезчика") + "</div>" : "") +
          '<button type="button" class="nx-link" data-act="note-del" data-i="' + i + '" style="margin-top:8px">Убрать</button></div>';
      }).join("") + '<button class="b-btn b-btn--sec" type="button" data-act="note-add">Добавить ещё</button>' +
        '<button class="b-btn b-btn--main" type="button" data-act="note-done" style="margin-top:8px">Готово</button>';
    }
    picker._notes = html;
    sh().openSheet({ title: "Доп информация", html: html(), id: "notes" });
  }

  function roleChip(i, role, label, on) {
    return '<button type="button" class="b-chip' + (on ? " b-chip--on" : "") + '" data-act="note-role" data-i="' + i + '" data-role="' + role + '">' + esc(label) + "</button>";
  }

  async function ensurePriceExtras_() {
    var ex = root.BoinyaPriceExtras;
    if (!ex) return;
    if (!ex.ready_()) {
      try {
        var res = await api().apiGet({ action: "listPricePositions", _: String(Date.now()) }, { timeoutMs: 12000, cacheTtlMs: 0 });
        ex.remember_((res && res.status === "success" && res.positions) || []);
      } catch (eX) { ex.remember_([]); }
    }
    var price = null;
    try { price = await api().apiGet({ action: "getRetailPriceList" }, { timeoutMs: 12000, cacheTtlMs: 60000 }); } catch (eP) { price = null; }
    if (price && price.status === "success" && price.items && eng() && eng().applyRetailPriceMapToUi_) {
      eng().applyRetailPriceMapToUi_(ex.mergeRetailItems_(price.items, ex.list_()), price.delivery || null);
    }
    ex.installCatalog_(eng());
  }

  function extraUnit_(cat, name) {
    var ex = root.BoinyaPriceExtras;
    if (!ex) return "";
    return ex.unitFor_(cat, name) || "";
  }

  /** Граммы вводятся числом. Ноль снимает строку состава. Штуки сюда не попадают. */
  function gramStep_(qty, dir) {
    qty = Number(qty);
    if (!isFinite(qty)) qty = 0;
    dir = Number(dir) < 0 ? -1 : 1;
    if (dir > 0) return Math.ceil((qty + 1e-6) / 5) * 5;
    var down = Math.floor((qty - 1e-6) / 5) * 5;
    return down < 0 ? 0 : down;
  }

  /** Целые граммы как ввели. Пусто, 0 и дробь не подменяют число. */
  function parseGramText_(raw) {
    var s = String(raw == null ? "" : raw).replace(/\s+/g, "");
    if (!s) return { empty: true };
    if (/[.,]/.test(s)) return { bad: "frac" };
    if (!/^\d+$/.test(s)) return { bad: "bad" };
    var n = Number(s);
    if (!isFinite(n) || n < 1) return { zero: true };
    return { n: n };
  }

  function gramHint_(parsed) {
    if (parsed && parsed.bad === "frac") return "Только целые граммы";
    return "Нужны граммы";
  }

  function gramQtyHtml(act, value, unit, extra) {
    extra = extra || "";
    var empty = value == null || value === "";
    return '<label class="b-step b-gram"><input class="b-step__input" data-act="' + act + '-in" inputmode="numeric" enterkeyhint="done" autocomplete="off" aria-label="Граммы" placeholder="г" value="' + esc(empty ? "" : value) + '"' + extra + ">" +
      '<span class="b-step__unit">' + esc(unit) + "</span></label>";
  }

  /** Плюс с пустого поля ставит 5 г. Минус с пустого ничего не подставляет. */
  function gramBump_(qty, dir) {
    var parsed = parseGramText_(qty);
    if (!parsed.n) return Number(dir) < 0 ? "" : 5;
    var next = gramStep_(parsed.n, dir);
    return next <= 0 ? "" : next;
  }

  function pieceQty_(cat, name, unit) {
    if (cat === "chew" || cat === "chews") return true;
    return unit === "шт";
  }

  async function openAdd() {
    await ensurePriceExtras_();
    eng().applyState(state);
    picker.open = true;
    sh().openSheet({
      title: "Добавить позицию",
      html: addHtml(),
      foot: addFoot(),
      id: "add",
      onClose: function () { picker.open = false; }
    });
  }

  function fractionsWithoutCrumb_(list) {
    return (list || []).filter(function (f) {
      return !/^крошк/i.test(String(f).trim());
    });
  }

  function addFoot() {
    var e = eng();
    var btn = "В состав";
    if (picker.cat !== "crumb" && picker.name && state.orderType === "retail") {
      var unitFoot = extraUnit_(picker.cat, picker.name) || e.unitForItem(picker.cat, picker.name);
      var qtyFoot = pieceQty_(picker.cat, picker.name, unitFoot) ? Number(picker.qty) : (parseGramText_(picker.qty).n || 0);
      if (qtyFoot >= 1) {
        var cost = e.retailLineCost(picker.name, picker.sub, qtyFoot, picker.cat, { main: picker.name });
        if (cost && cost.found) btn += ", " + money(cost.cost) + " BYN";
      }
    }
    return '<button class="b-btn b-btn--main" type="button" data-act="padd">' + esc(btn) + "</button>";
  }

  function foldQuery_(s) {
    return String(s || "").toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
  }

  function rankCatalogName(query, name) {
    var q = foldQuery_(query);
    if (!q) return 0;
    var n = foldQuery_(name);
    if (!n) return -1;
    if (n.indexOf(q) === 0) return 0;
    var parts = n.split(/[\s\-–—\/]+/);
    var i;
    for (i = 0; i < parts.length; i++) {
      if (parts[i] && parts[i].indexOf(q) === 0) return 1;
    }
    return -1;
  }

  function bestNameRank_(query, raw, pretty) {
    var a = rankCatalogName(query, pretty);
    var b = rankCatalogName(query, raw);
    if (a < 0) return b;
    if (b < 0) return a;
    return a < b ? a : b;
  }

  function catalogSearchRows(engine, query) {
    engine = engine || eng();
    if (!engine || !foldQuery_(query)) return [];
    var cats = ["dressura", "chew", "other", "veg"];
    var hits = [];
    cats.forEach(function (cat) {
      (engine.catalogItemsForUi_(cat) || []).forEach(function (name) {
        var pretty = engine.prettyProductName(name);
        var rank = bestNameRank_(query, name, pretty);
        if (rank < 0) return;
        hits.push({ cat: cat, name: name, pretty: pretty, rank: rank });
      });
    });
    hits.sort(function (a, b) {
      if (a.rank !== b.rank) return a.rank - b.rank;
      var ap = foldQuery_(a.pretty);
      var bp = foldQuery_(b.pretty);
      if (ap < bp) return -1;
      if (ap > bp) return 1;
      return 0;
    });
    var rows = [];
    hits.forEach(function (hit) {
      var fr = fractionsWithoutCrumb_(engine.catalogFractionsForUi_(hit.cat, hit.name));
      if (!fr.length) {
        rows.push({ cat: hit.cat, name: hit.name, pretty: hit.pretty, frac: "", label: hit.pretty, rank: hit.rank });
        return;
      }
      fr.forEach(function (f) {
        var human = engine.humanFraction(hit.name, f) || String(f).toLowerCase();
        rows.push({
          cat: hit.cat,
          name: hit.name,
          pretty: hit.pretty,
          frac: f,
          label: hit.pretty + " " + human,
          rank: hit.rank
        });
      });
    });
    return rows;
  }

  function qtyHtml(e) {
    var unit = extraUnit_(picker.cat, picker.name) || e.unitForItem(picker.cat, picker.name);
    if (pieceQty_(picker.cat, picker.name, unit)) {
      return '<p class="b-lbl">Количество</p><div class="b-step"><button class="b-step__btn" type="button" data-act="pqty" data-dir="-1">−</button>' +
        '<span class="b-step__val">' + esc(picker.qty) + " " + esc(unit) + "</span>" +
        '<button class="b-step__btn" type="button" data-act="pqty" data-dir="1">+</button></div>';
    }
    return '<p class="b-lbl">Количество</p>' + gramQtyHtml("pqty", picker.qty, unit, "");
  }

  function browseListHtml(e) {
    var items = e.catalogItemsForUi_(picker.cat) || [];
    var body = items.map(function (name) {
      var on = picker.name === name ? " b-chip--on" : "";
      return '<button type="button" class="b-li' + on + '" data-act="pname" data-name="' + esc(name) + '"><span class="b-grow">' + esc(e.prettyProductName(name)) +
        '</span><span class="b-note">' + esc(extraUnit_(picker.cat, name) || e.unitForItem(picker.cat, name)) + "</span></button>";
    }).join("");
    if (picker.name) {
      var fr = fractionsWithoutCrumb_(e.catalogFractionsForUi_(picker.cat, picker.name));
      if (fr.length) {
        body += '<p class="b-lbl">' + esc(e.prettyProductName(picker.name)) + " фракция</p><div class=\"b-chips\">" +
          fr.map(function (f) {
            return '<button type="button" class="b-chip' + (picker.sub === f ? " b-chip--on" : "") + '" data-act="pfrac" data-frac="' + esc(f) + '">' + esc(e.humanFraction(picker.name, f)) + "</button>";
          }).join("") + "</div>";
      }
      body += qtyHtml(e);
    }
    return body;
  }

  function searchListHtml(e) {
    var rows = catalogSearchRows(e, picker.q);
    var html = rows.map(function (row) {
      var on = picker.cat === row.cat && picker.name === row.name && (picker.sub || "") === (row.frac || "");
      return '<button type="button" class="b-li' + (on ? " b-chip--on" : "") + '" data-act="phit" data-cat="' + esc(row.cat) + '" data-name="' + esc(row.name) + '" data-frac="' + esc(row.frac) + '"' + (on ? ' aria-pressed="true"' : "") + '><span class="b-grow">' + esc(row.label) + "</span></button>";
    }).join("");
    if (!html) html = '<p class="b-note">Ничего не найдено</p>';
    if (picker.name && rows.some(function (row) {
      return row.cat === picker.cat && row.name === picker.name && (row.frac || "") === (picker.sub || "");
    })) html += qtyHtml(e);
    return html;
  }

  function pickListHtml() {
    var e = eng();
    if (foldQuery_(picker.q)) return searchListHtml(e);
    return browseListHtml(e);
  }

  function patchPickList(keepScroll) {
    var list = document.getElementById("nxPickList");
    if (!list) return false;
    var body = list.closest(".nx-sheet__body");
    var top = body ? body.scrollTop : 0;
    list.innerHTML = pickListHtml();
    if (body) body.scrollTop = keepScroll ? top : 0;
    return true;
  }

  function patchPick() {
    if (!patchPickList(true)) { rebuildAdd(null); return; }
    var foot = document.querySelector(".nx-sheet__foot");
    if (foot) foot.innerHTML = addFoot();
  }

  function addHtml() {
    var chips = CATS.map(function (c) {
      return '<button type="button" class="b-chip' + (picker.cat === c.id ? " b-chip--on" : "") + '" data-act="pcat" data-cat="' + c.id + '">' + esc(c.label) + "</button>";
    }).join("");
    var body = picker.cat === "crumb" ? crumbHtml() : pickListHtml();
    return '<label class="b-field">' + sh().ico("search", "b-ico b-ico--20") +
      '<input class="b-field__input" id="pq" data-k="pq" value="' + esc(picker.q) + '" placeholder="Найти позицию" autocomplete="off"></label>' +
      '<div class="b-chips" style="margin-top:12px">' + chips + "</div>" +
      '<div class="b-list" id="nxPickList" style="margin-top:12px">' + body + "</div>";
  }

  function crumbActNames_(acts) {
    acts = acts || {};
    return {
      kind: acts.kind || "ckind",
      src: acts.src || "csrc",
      add: acts.add || "csrc-add",
      del: acts.del || "csrc-del",
      gram: acts.gram || "cgram",
      qty: acts.qty || "pqty"
    };
  }

  function crumbMixPool_(kind) {
    var e = eng();
    var raw = e.crumbSourcePool_("meat") || [];
    function up(n) {
      return String(n || "").toUpperCase().replace(/Ё/g, "Е").replace(/\s+/g, " ").trim();
    }
    function veg(n) { return /ТЫКВ|ЯБЛОК|ГРУШ|МОРКОВ|БАТАТ|БАНАН/.test(up(n)); }
    function dressura(n) {
      var u = up(n);
      return u === "ЛЕГКОЕ" || u === "СЕРДЦЕ" || u === "РУБЕЦ Т" || u === "БАРАНЬЕ ЛЕГКОЕ" || u === "ПОЧКИ";
    }
    function hypo(n) { return /КРОЛИК|ИНДЕЙК|БАРАН/.test(up(n)); }
    if (kind !== "veg" && kind !== "hypo" && kind !== "dress") kind = "dress";
    return raw.filter(function (p) {
      var n = p.name;
      if (up(n) === "КРОЛИК") return false;
      if (/^КАБАЧ/.test(up(n))) return false;
      if (e.isChewProductName_ && e.isChewProductName_(n)) return false;
      if (kind === "veg") return veg(n);
      if (kind === "hypo") return hypo(n) && !dressura(n);
      return dressura(n) || (!veg(n) && !hypo(n));
    });
  }

  function crumbBuilderHtml(draft, acts) {
    var e = eng();
    var a = crumbActNames_(acts);
    draft = draft || {};
    if (!draft.sources) draft.sources = [];
    if (!draft.grams) draft.grams = [];
    if (draft.kind !== "veg" && draft.kind !== "hypo" && draft.kind !== "dress") draft.kind = "dress";
    var kinds = [["dress", "Мясные (дрессура)"], ["veg", "Овощи/фрукты"], ["hypo", "Гипоаллергенные"]];
    var html = '<div class="b-chips">' + kinds.map(function (k) {
      return '<button type="button" class="b-chip' + (draft.kind === k[0] ? " b-chip--on" : "") + '" data-act="' + a.kind + '" data-kind="' + k[0] + '">' + esc(k[1]) + "</button>";
    }).join("") + "</div>";
    var pool = crumbMixPool_(draft.kind);
    var rate = draft.kind === "hypo" ? 22 : (draft.kind === "veg" ? 17 : 19);
    html += '<p class="b-note">' + rate + " BYN за 100 г, строго по весу.</p>";
    html += '<p class="b-lbl">Источники</p>';
    (draft.sources.length ? draft.sources : [""]).forEach(function (src, i) {
      html += '<label class="b-field" style="margin-top:8px"><select class="b-field__input" data-act="' + a.src + '" data-i="' + i + '"><option value="">— позиция —</option>' +
        pool.map(function (p) {
          return '<option value="' + esc(p.cat + "|" + p.name) + '"' + (src === p.name ? " selected" : "") + ">" + esc(e.prettyProductName(p.name)) + "</option>";
        }).join("") + "</select></label>";
    });
    html += '<div class="nx-actions" style="margin-top:8px"><button class="b-btn b-btn--sec b-btn--sm" type="button" data-act="' + a.add + '">+ ещё позицию</button>' +
      (draft.sources.length > 1 ? '<button class="b-btn b-btn--sec b-btn--sm" type="button" data-act="' + a.del + '">Убрать</button>' : "") + "</div>";
    var named = draft.sources.filter(Boolean);
    if (named.length >= 2) {
      html += '<p class="b-lbl">Граммы по источникам</p>';
      draft.sources.forEach(function (src, i) {
        if (!src) return;
        html += '<label class="b-field" style="margin-top:8px"><span class="b-note">' + esc(e.prettyProductName(src)) + ", г</span>" +
          '<input class="b-field__input" data-act="' + a.gram + '" data-i="' + i + '" inputmode="numeric" value="' + esc(draft.grams[i] || "") + '"></label>';
      });
    } else {
      html += '<p class="b-lbl">Граммы</p>' + gramQtyHtml(a.qty, draft.qty, "г", "");
    }
    return html;
  }

  function crumbHtml() {
    return crumbBuilderHtml(picker);
  }

  function crumbItemFromDraft(draft) {
    var e = eng();
    draft = draft || {};
    var sources = [];
    var ratio = [];
    var sumG = 0;
    var droppedChew = false;
    var multi = (draft.sources || []).filter(Boolean).length >= 2;
    (draft.sources || []).forEach(function (name, i) {
      if (!name) return;
      var pool = crumbMixPool_(draft.kind);
      var hit = null;
      pool.forEach(function (p) { if (p.name === name) hit = p; });
      var src = { cat: hit ? hit.cat : "", name: name, main: name, sub: "" };
      if ((e.isChewCrumbSource_ && e.isChewCrumbSource_(src)) || (e.isChewProductName_ && e.isChewProductName_(name))) {
        droppedChew = true;
        return;
      }
      var g = multi
        ? ((parseGramText_((draft.grams && draft.grams[i]) || "").n) || 0)
        : ((parseGramText_(draft.qty).n) || 0);
      src.val = g;
      src.value = g;
      sources.push(src);
      ratio.push(g);
      sumG += g;
    });
    if (!sources.length) {
      return { ok: false, message: droppedChew ? "Жевалки в крошку не входят" : "Выберите источник крошки" };
    }
    if (multi && ratio.some(function (n) { return !(n > 0); })) {
      return { ok: false, message: "Укажите граммы каждого источника" };
    }
    if (!(sumG >= 1)) return { ok: false, message: "Нужны граммы" };
    return {
      ok: true,
      item: {
        cat: "crumb",
        main: "КРОШКА",
        crumbKind: "mix4:" + (draft.kind === "veg" || draft.kind === "hypo" ? draft.kind : "dress"),
        sources: sources,
        ratio: ratio,
        value: sumG,
        sub: ""
      }
    };
  }

  function pushItem(row) {
    var list = state.baskets[state.activeDog] || (state.baskets[state.activeDog] = []);
    list.push(row);
    syncRetail();
    persistDraft();
    paint();
  }

  function addFromPicker() {
    var e = eng();
    if (picker.cat === "crumb") {
      var built = crumbItemFromDraft(picker);
      if (!built.ok) { sh().toast(built.message); return; }
      pushItem(built.item);
      sh().closeTop("ok");
      return;
    }
    if (!picker.name) { sh().toast("Выберите позицию"); return; }
    if (e.catalogFracRequired_(picker.cat, picker.name) && !picker.sub) {
      sh().toast("Выберите фракцию");
      return;
    }
    var addUnit = extraUnit_(picker.cat, picker.name) || e.unitForItem(picker.cat, picker.name);
    var addQty = picker.qty;
    if (!pieceQty_(picker.cat, picker.name, addUnit)) {
      var addParsed = parseGramText_(picker.qty);
      if (!addParsed.n) { sh().toast(gramHint_(addParsed)); return; }
      addQty = addParsed.n;
    } else if (!(Number(addQty) >= 1)) {
      sh().toast("Нужны штуки");
      return;
    }
    var row = { cat: picker.cat, main: picker.name, name: picker.name, sub: picker.sub || "", value: addQty };
    var xu = extraUnit_(picker.cat, picker.name);
    if (xu) row.unit = xu;
    pushItem(row);
    sh().closeTop("ok");
  }

  async function fromPp() {
    if (state.orderType !== "pp") { sh().toast("Сначала тип заказа: ПП"); return; }
    if (String(state.client || "").trim().length < 2) { sh().toast("Укажи ник клиента ПП"); return; }
    if (state.deliveriesN >= 2 && !(state.ppSlotManual === 1 || state.ppSlotManual === 2)) {
      sh().toast("Сначала выбери ПП 1 или ПП 2");
      return;
    }
    eng().applyState(state);
    var slot = eng().currentPpSlotPayload_();
    var req = { action: "getPpOrderSuggest", nick: state.client, day: state.day || "", date: state.deliveryDate || "" };
    if (slot.deliverySlot) { req.deliverySlot = slot.deliverySlot; req.ppSlot = slot.ppSlot; }
    var res = await api().apiGet(req, { timeoutMs: 20000, cacheTtlMs: 0 });
    if (!res || res.status !== "success") { sh().toast("Не удалось прочитать лист ПП"); return; }
    state.deliveriesN = Number(res.deliveriesN) || state.deliveriesN;
    if (res.needManualSlot && !(state.ppSlotManual >= 1)) { sh().toast("Выбери ПП 1 или ПП 2"); paint(); return; }
    if (res.cardMatch !== "ambiguous" && pay() && pay().fillEmptyContact) {
      // addr-from-card-h1
      pay().fillEmptyContact(state, {
        address: res.address || res.cardAddress || res.cardStreet || "",
        entrance: res.cardEntrance || res.entrance || "",
        doorCode: res.cardDoorCode || res.doorCode || "",
        floor: res.cardFloor || res.floor || "",
        flat: res.cardFlat || res.flat || "",
        phone: res.phone || res.cardPhone || "",
        dogName: res.cardDogName || "",
        dogName2: res.cardDogName2 || ""
      }, eng());
    } else if (res.address && !state.address) {
      state.address = res.address;
      if (pay() && pay().absorbGluedAddress) pay().absorbGluedAddress(state, eng());
    }
    if (res.phone && !state.phone) state.phone = res.phone;
    /* t454u: заказ = готовый слот целиком; не подменять auto/manual пустым monthly. */
    var proposed = eng().mapApiBasketToLocal(res.proposedBasket || []);
    if (!proposed.length) {
      if (res.needManualComposition) {
        sh().toast(res.hint || "Нет состава этой доставки — раздели или введи вручную");
        return;
      }
      proposed = eng().mapApiBasketToLocal(res.remainingBasket || []);
    }
    if (!proposed.length) { sh().toast("В листе ПП пустой состав"); return; }
    var ok = await sh().confirm({ title: "Состав из ПП", text: (res.hint || "Состав с листа ПП") + "\nВставить " + proposed.length + " поз.?", ok: "Вставить" });
    if (!ok) return;
    state.baskets[state.activeDog] = proposed;
    if (res.deliverySlot >= 1) state.ppSlotManual = Number(res.deliverySlot);
    syncRetail();
    paint();
    // orders-page-fix: #10 — после разворота ПП подтянуть постоянные
    pullPermanentNotes();
    sh().toast(res.hint || ("Состав ПП, " + proposed.length + " поз."));
  }

  async function applyChecklist() {
    var mix = root.BoinyaCrumbMix;
    // orders-page-fix: #11 — scrub N доставок до parseIg (order-engine не правим)
    var rawIg = state.igPaste || "";
    if (pay() && pay().scrubIgPasteDeliveries) rawIg = pay().scrubIgPasteDeliveries(rawIg);
    var crumb = mix ? mix.parseText(rawIg) : { items: [], rest: rawIg };
    var parsed = eng().parseIgLinesToItems(crumb.rest || "");
    var items = (crumb.items || []).concat((parsed && parsed.items) || []);
    if (pay() && pay().filterIgItemsDeliveryNoise) {
      items = pay().filterIgItemsDeliveryNoise(items, state.deliveriesN);
    }
    if (!items.length) { sh().toast("В чеклисте нет позиций"); return; }
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var fracs = fractionsWithoutCrumb_(it.fractions);
      if (it.needFrac && fracs.length) {
        var picked = await sh().choice({
          title: it.main,
          text: "Какая фракция?",
          options: fracs.map(function (f) { return { label: eng().humanFraction(it.main, f), value: f }; })
        });
        if (!picked) return;
        it.sub = picked;
      }
      if (it.needPiece || !(Number(it.value) > 0)) {
        var raw = await sh().prompt({ title: it.main, text: "Сколько?" + (it.pieceHint ? " Было: " + it.pieceHint : ""), value: "1" });
        if (raw == null) return;
        it.value = Number(String(raw).replace(",", ".")) || 1;
      }
      pushQuiet(it);
    }
    syncRetail();
    state.igPaste = "";
    folds.checklist = false;
    paint();
    sh().toast("В составе " + items.length + " поз.");
  }

  function pushQuiet(it) {
    state.baskets[state.activeDog].push({
      cat: it.cat, main: it.main, name: it.name || it.main, sub: it.sub || "", value: it.value, crumbKind: it.crumbKind, sources: it.sources, ratio: it.ratio
    });
  }

  async function resolveBp() {
    var clientName = String(state.client || "").trim();
    var res = null;
    try {
      sh().toast("Ищу в БП…");
      res = await api().apiGet({
        action: "getSubscription",
        nick: clientName,
        segment: "БП",
        sheet: "БП",
        _: String(Date.now())
      }, { timeoutMs: 22000, cacheTtlMs: 0 });
    } catch (e) {}
    var existing = res && res.status === "success" && (res.nick || res.label || res.rowIndex) ? res : null;
    async function ensureOwner(seed) {
      if (seed && seed.telegramId) return seed;
      var peopleRes = await api().apiGet({ action: "listReminderPeople", telegramId: telegramId() }, { timeoutMs: 12000, cacheTtlMs: 30000 });
      var people = (peopleRes && peopleRes.people) || [];
      var opts = [{ label: "Себе", value: "self" }].concat(people.map(function (p) {
        return { label: p.name || p.telegramId, value: String(p.telegramId || "") };
      }));
      /* bot-msgs-h1: вопрос = менеджер карточки */
      var pick = await sh().choice({ title: "Менеджер карточки", text: "Кто менеджер карточки (опросник)?", options: opts });
      if (!pick) return null;
      if (pick === "self") return { telegramId: telegramId(), name: "" };
      var name = "";
      people.forEach(function (p) { if (String(p.telegramId) === pick) name = p.name || ""; });
      if (!pick) return null;
      return { telegramId: pick, name: name };
    }
    var due = ymdPlus(state.deliveryDate || "", 4);
    // bp-cost-order-h1: newCardFields(kind) уже знает free/cost
    var fresh = root.BoinyaBpWeeks && root.BoinyaBpWeeks.newCardFields
      ? root.BoinyaBpWeeks.newCardFields(bpKindOf_())
      : { status: "БП1", stage: "БП1", surveyKind: "final", bpWeeks: "1", bpKind: bpKindOf_() };
    if (!existing) {
      var createBp = await sh().confirm({
        title: "Карточка БП",
        text: "«" + clientName + "» ещё нет в БП\nСоздать карточку БП?\nОпросник — через 4 дня после получения",
        ok: "Создать"
      });
      if (!createBp) return null;
      var ownNew = await ensureOwner(null);
      if (!ownNew || !ownNew.telegramId) { sh().toast("Нужен ответственный менеджер"); return false; }
      return {
        createCard: true,
        needSurvey: true,
        status: fresh.status || "БП1",
        stage: fresh.stage || "БП1",
        surveyDate: due,
        surveyKind: fresh.surveyKind || "final",
        ownerTelegramId: ownNew.telegramId,
        ownerName: ownNew.name,
        subId: "",
        advance: "new",
        bpWeeks: "1",
        bpKind: fresh.bpKind || bpKindOf_()
      };
    }
    var storedOut = root.BoinyaBpWeeks ? root.BoinyaBpWeeks.outcomeOf(existing.bpOutcome) : "";
    if (storedOut === "done") { sh().toast("БП уже завершён"); return null; }
    if (storedOut === "pp") { sh().toast("Клиент уже переведён в ПП"); return null; }
    var keepStatus = existing.ppStatus || existing.status || existing.stage || "БП1";
    var seed = { telegramId: existing.ownerTelegramId || "", name: existing.ownerName || "" };
    var stay = await sh().confirm({
      title: "Карточка БП",
      text: "«" + clientName + "» уже в БП\nОбновить состав и опросник на " + due + "?",
      ok: "Обновить"
    });
    if (!stay) return null;
    var ownStay = await ensureOwner(seed);
    if (!ownStay || !ownStay.telegramId) return false;
    var refresh = {
      createCard: true,
      needSurvey: true,
      status: keepStatus,
      stage: keepStatus,
      surveyDate: due,
      surveyKind: "final",
      ownerTelegramId: ownStay.telegramId,
      ownerName: ownStay.name,
      subId: existing.subId || "",
      advance: "refresh"
    };
    if (existing.bpWeeksSet) refresh.bpWeeks = existing.bpWeeks;
    return refresh;
  }

  function saveMessage(res) {
    if (res && res.sheetsVerified) return { ok: true, exact: true, text: "Точно сохранено" };
    if (res && (res.status === "accepted" || res.accepted || res.pendingSheets || res.writeId)) {
      return { ok: true, exact: false, text: "Вношу… таблица допишет" };
    }
    if (res && res.status === "success" && res.sheetsVerified !== false && !res.timedOut && !res.networkFallback && !root.__BOINYA_C_CUTOVER__) {
      return { ok: true, exact: false, text: "Сохранено" };
    }
    if (res && res.status === "success") return { ok: true, exact: false, text: "Вношу… проверка таблицы ещё идёт" };
    var why = (res && (res.message || res.status)) || "нет ответа";
    return { ok: false, exact: false, text: "Не сохранилось: " + why };
  }

  async function cancelDelivery() {
    if (!state.isEdit || state.deferredId) return;
    var name = String(state.editOriginalClient || state.client || "").trim();
    var when = state.editOriginalDate || state.deliveryDate || "";
    if (!name) { sh().toast("Нет клиента"); return; }
    var ok = await sh().confirm({
      title: "Отмена",
      text: "Отменить доставку «" + name + "»" + (when ? (" на " + when) : "") + "?",
      ok: "Отменить",
      cancel: "Назад",
      danger: true
    });
    if (!ok) return;
    var logic = root.BoinyaWeekLogic;
    if (!logic || !logic.deleteParams) { sh().toast("Нечем отменить"); return; }
    var params = logic.deleteParams({
      client: name,
      matchKey: state.editOriginalMatchKey || "",
      day: state.editOriginalDay || state.day || "",
      date: when,
      calendarOnly: !state.editOriginalDay && !!when,
      partnerOrderId: state.partnerOrderId || ""
    });
    var res = null;
    try {
      res = await api().apiGet(params, { timeoutMs: 30000, cacheTtlMs: 0 });
    } catch (e) {
      sh().toast("Не отменилось");
      return;
    }
    if (!logic.writeAccepted(res)) {
      sh().toast((res && (res.message || res.status)) || "Не отменилось");
      return;
    }
    clearDraft();
    var goneDate = when;
    var goneName = name;
    var goneKey = state.editOriginalMatchKey || "";
    state = blank();
    var goneChange = { op: "remove", date: goneDate, client: { name: goneName, matchKey: goneKey } };
    if (root.BoinyaWeek && root.BoinyaWeek.confirmWrite) root.BoinyaWeek.confirmWrite(res, "удалено", goneChange);
    else sh().toast(res && res.sheetsVerified ? "Точно отменено" : "Отменяю…");
    if (root.BoinyaWeek && root.BoinyaWeek.noteMonth) root.BoinyaWeek.noteMonth(goneChange);
    if (root.__nxOpenWeek) root.__nxOpenWeek();
  }

  function flushOrderNotes() {
    var areas = document.querySelectorAll("textarea[data-act='note-text']");
    for (var i = 0; i < areas.length; i++) {
      var idx = Number(areas[i].getAttribute("data-i"));
      if (state.notes[idx]) state.notes[idx].text = areas[i].value;
    }
  }

  async function save() {
    if (saving) return;
    var clientName = String(state.client || "").trim();
    if (pay() && pay().absorbGluedAddress) pay().absorbGluedAddress(state, eng());
    var street = eng().formatStreetHouse(state.address) || String(state.address || "").trim();
    state.address = street;
    if (!state.geo) {
      var manual = eng().parseLatLonFromText_(street);
      if (manual) state.geo = { lat: manual.lat, lon: manual.lon, yandexUrl: "https://yandex.ru/maps/?pt=" + manual.lon + "," + manual.lat + "&z=17&l=map" };
    }
    if (state.deliveryAfter && state.deliveryBefore && state.deliveryAfter >= state.deliveryBefore) {
      await sh().alert({ text: "«Не раньше» должно быть меньше «Не позже»" });
      return;
    }
    if (!clientName) { await sh().alert({ text: "Введите имя клиента" }); return; }
    if (!state.deliveryDate) { await sh().alert({ text: "Укажите дату доставки" }); return; }
    /* t516u-clients #5: адрес и телефон всегда; код/этаж/квартира — если не встретит у подъезда. */
    if (!String(state.address || "").trim()) {
      await sh().alert({ text: "Укажите адрес доставки" });
      return;
    }
    // hot-fix #811: партнёрам телефон не обязателен (остальным — как было)
    if (state.orderType !== "partner" && !String(state.phone || "").trim()) {
      folds.more = true;
      paint();
      await sh().alert({ text: "Укажите телефон" });
      return;
    }
    /* order-address-soft-required-h1: подъезд/код/этаж/квартира — предупреждение, save не блокируем */
    var addrSoftMissing = [];
    if (!state.meetAtDoor) {
      if (!String(state.entrance || "").trim()) addrSoftMissing.push("подъезд");
      if (!String(state.doorCode || "").trim()) addrSoftMissing.push("код");
      if (!String(state.floor || "").trim()) addrSoftMissing.push("этаж");
      if (!String(state.flat || "").trim()) addrSoftMissing.push("квартира");
    } else if (!String(state.entrance || "").trim()) {
      addrSoftMissing.push("подъезд");
    }
    if (addrSoftMissing.length) {
      folds.more = true;
      folds.details = true;
      paint();
      /* order-address-soft-required-h1: без return — сохранение идёт дальше */
    }
    eng().applyState(state);
    if (!eng().buildOrderSaveBasket_().length) { await sh().alert({ text: "Корзина пуста" }); return; }
    if (state.orderType === "partner") {
      var price = pay().orderPriceOf(state, eng());
      if (!(price >= 0)) { await sh().alert({ text: "Укажите цену партнёра (BYN)" }); return; }
      if (state.partnerCouponsEnabled) {
        if (!(Number(state.couponsQty) > 0)) { await sh().alert({ text: "Укажите количество купонов (или выберите «Нет»)" }); return; }
        if (!(Number(state.couponPrice) > 0)) { await sh().alert({ text: "Укажите цену всей пачки купонов (BYN)" }); return; }
      }
    }
    if (state.orderType === "pp" && state.deliveriesN >= 2 && !(state.ppSlotManual === 1 || state.ppSlotManual === 2)) {
      await sh().alert({ text: "Укажи какая сейчас доставка: ПП 1 или ПП 2" });
      return;
    }
    if (state.orderType === "bp") {
      var peek = null;
      try {
        peek = await api().apiGet({ action: "getSubscription", nick: clientName, segment: "БП", sheet: "БП", _: String(Date.now()) }, { timeoutMs: 12000, cacheTtlMs: 0 });
      } catch (e) {}
      if (!state.ppPartner && peek && peek.found !== false && peek.ppPartner) {
        state.ppPartner = String(peek.ppPartner).trim();
      }
      if (!state.ppPartner) {
        var mem = loadMemory()[clientName.toUpperCase()];
        if (mem && mem.ppPartner) state.ppPartner = mem.ppPartner;
      }
      if (!state.ppPartner) {
        var lp = await api().apiGet({ action: "lookupBpPartner", nick: clientName, _: String(Date.now()) }, { timeoutMs: 10000, cacheTtlMs: 0 });
        if (lp && lp.status === "success" && lp.ppPartner) state.ppPartner = String(lp.ppPartner).trim();
      }
      if (!state.ppPartner) {
        await sh().alert({ text: "Для БП обязательно укажите партнёра (кто привёл). Или выберите «Другое»." });
        return;
      }
    }
    flushOrderNotes();
    var badNote = (state.notes || []).some(function (n) {
      if (!String(n.text || "").trim()) return false;
      var r = n.roles || {};
      return !(r.mgr || r.cut || r.cour);
    });
    if (badNote) { await sh().alert({ text: "У каждого примечания выберите роли (менеджер / нарезчик / курьер)." }); return; }
    document.querySelectorAll("[data-k]").forEach(function (n) { readField(n); });
    state.outsideMinsk = outside();
    if (state.outsideMinsk && !state.deliveryMethod) {
      var picked = await sh().choice({
        title: "Доставка за Минском",
        text: "Адрес вне Минска или дальше 20 км. Как доставляем? Курьером физически не возим — обычно Европочта или Белпочта.",
        options: [
          { label: "Европочта", value: "euro" },
          { label: "Белпочта", value: "bel" },
          { label: "Другая почта", value: "other" },
          { label: "Всё же курьер", value: "courier" }
        ]
      });
      if (!picked) return;
      state.deliveryMethod = picked;
      if (picked === "euro" || picked === "bel" || picked === "other") state.mailOn = true;
    }
    if (!state.outsideMinsk && !state.mailOn) state.deliveryMethod = null;
    if (state.mailOn && (state.deliveryMethod === "euro" || state.deliveryMethod === "bel" || state.deliveryMethod === "other")) {
      var missMail = "";
      if (state.deliveryMethod === "euro") {
        if (!String(state.mailFio || "").trim() || !String(state.postOffice || "").trim() || !String(state.mailPhone || "").trim()) missMail = "Для Европочты нужны ФИО, адрес отделения и телефон.";
      } else if (state.deliveryMethod === "bel") {
        if (!String(state.mailFio || "").trim() || !String(state.mailPhone || "").trim() || !String(state.mailHome || "").trim() || !String(state.mailIndex || "").trim() || !String(state.mailCity || "").trim() || !String(state.mailDistrict || "").trim() || !String(state.mailRegion || "").trim()) {
          missMail = "Для Белпочты нужны ФИО, телефон, домашний адрес, индекс, город, район и область.";
        }
      } else if (!String(state.mailOther || "").trim()) missMail = "Напишите, куда отправить.";
      if (missMail) {
        folds.more = true;
        paint();
        await sh().alert({ text: missMail });
        return;
      }
    }
    var sameSlot = false;
    if (state.isEdit) {
      var origIso = isoFromAny(state.editOriginalDate);
      var nextIso = isoFromAny(state.deliveryDate);
      if (origIso && nextIso) sameSlot = origIso === nextIso;
      else sameSlot = !!state.editOriginalDay && state.editOriginalDay === (state.day || "");
    }
    if (!sameSlot) {
      var fullN = await countForSave();
      var fullText = root.BoinyaWeekLogic && root.BoinyaWeekLogic.fullDayPrompt(fullN);
      if (fullText) {
        var addMore = await sh().confirm({ title: "Полный день", text: fullText, ok: "Добавить", cancel: "Отмена" });
        if (!addMore) return;
      }
    }
    var priceShow = pay().orderPriceOf(state, eng());
    var msg = (state.isEdit ? "Обновить заказ " : "Сохранить заказ ") + clientName + "?";
    // bp-cost-order-h1: для БП-cost тоже показываем цену в confirm
    if ((state.orderType !== "bp" || bpKindOf_() === "cost") && priceShow != null && !isNaN(Number(priceShow))) {
      msg += "\nЦена: " + Number(priceShow) + " BYN";
    }
    /* order-address-soft-required-h1: в confirm видно, что поля пустые */
    if (addrSoftMissing.length) msg += "\nНе заполнено: " + addrSoftMissing.join(", ") + " — сохраним так";
    var ok = await sh().confirm({ title: "Сохранить заказ", text: msg, ok: "Сохранить заказ" });
    if (!ok) return;
    // orders-page-fix: #18 — после успеха закрыть задачу «На потом»
    var closeDeferredId = String(state.deferredId || "").trim();
    state.survey = null;
    if (state.orderType === "bp") {
      var survey = await resolveBp();
      if (survey === false) return;
      state.survey = survey;
    }
    saving = true;
    paint();
    sh().loader({ title: "Сохраняю заказ…", step: "запись в лист" });
    var weekDay = state.day || "";
    if (!weekDay && state.deliveryDate) {
      var resolved = null;
      try {
        resolved = await api().apiGet({ action: "resolveDayForDate", date: state.deliveryDate }, { timeoutMs: 12000, cacheTtlMs: 60000 });
      } catch (e) {}
      if (resolved && resolved.onWeek && resolved.dayName) weekDay = resolved.dayName;
    }
    // orders-pack2: #19 — смена ника через editClient/matchKey, без delete+create
    var book = pay().buildSaveBookingParams(state, eng(), weekDay);
    if (state.isEdit) book.isEdit = "1";
    var savedSurvey = state.survey;
    var res = await api().apiPost(book);
    sh().closeLoader();
    var msgOut = saveMessage(res);
    saving = false;
    if (!msgOut.ok) { sh().toast(msgOut.text); paint(); return; }
    if (savedSurvey && root.BoinyaBpWeeks && savedSurvey.advance !== "refresh" && String(savedSurvey.status || "") !== "ФИНАЛ") {
      try { await api().apiPost(root.BoinyaBpWeeks.remindBody(clientName, savedSurvey.ownerTelegramId || telegramId())); } catch (eRm) {}
    }
    var whClient = clientName;
    var whDay = weekDay || state.day || "";
    var whDate = state.deliveryDate || "";
    var whBasket = [];
    try { whBasket = eng().buildOrderSaveBasket_() || []; } catch (eWh) {}
    var savedChange = {
      op: "save",
      date: whDate,
      oldDate: state.isEdit ? (state.editOriginalDate || "") : "",
      oldClient: state.isEdit ? (state.editOriginalClient || "") : "",
      oldMatchKey: state.isEdit ? (state.editOriginalMatchKey || "") : "",
      client: {
        name: whClient,
        matchKey: state.isEdit ? (state.editOriginalMatchKey || "") : "",
        address: street,
        phone: state.phone || "",
        orderType: state.orderType,
        orderPrice: priceShow,
        day: whDay,
        basket: whBasket,
        note: book.note || ""
      }
    };
    if (root.BoinyaWeek && root.BoinyaWeek.confirmWrite) root.BoinyaWeek.confirmWrite(res, "сохранено", savedChange);
    else sh().toast(msgOut.text);
    /* order-address-soft-required-h1: после успеха — явное предупреждение */
    if (addrSoftMissing.length) sh().toast("Не заполнено: " + addrSoftMissing.join(", ") + " — сохранено");
    if (root.BoinyaWeek && root.BoinyaWeek.noteMonth) root.BoinyaWeek.noteMonth(savedChange);
    if (closeDeferredId) {
      try {
        var tidClose = await ensureTid();
        if (tidClose) {
          await api().apiGet({
            action: "cancelDeferred",
            telegramId: tidClose,
            id: closeDeferredId,
            _: String(Date.now())
          }, { timeoutMs: 20000, cacheTtlMs: 0 });
        }
      } catch (eDef) {}
    }
    remember();
    clearDraft();
    var keepDate = state.deliveryDate;
    var keepDay = state.day;
    state = blank();
    state.deliveryDate = keepDate;
    state.day = keepDay;
    ppFact = null;
    paint();
    warehouseAfterSave(whClient, whDay, whDate, whBasket);
  }

  function warehouseAfterSave(client, day, date, basket) {
    if (!client || !day) return;
    var params = {
      action: "checkOrderWarehouse",
      client: client,
      day: day,
      date: date || "",
      force: "1",
      _: String(Date.now())
    };
    if (basket && basket.length) {
      try { params.basket = JSON.stringify(basket); } catch (eB) {}
    }
    api().apiGet(params, { timeoutMs: 20000, cacheTtlMs: 0 }).then(function (res) {
      var wh = res && res.warehouseAlert;
      if (!pay().warehouseAlertOpen(wh)) return;
      showWarehouse(wh, client);
    }).catch(function () {});
  }

  function whRows(list, accent) {
    return (list || []).map(function (d) {
      return '<p style="margin:6px 0' + (accent ? ";color:var(--b-bad)" : "") + '"><b>' + esc(d.name || "") + "</b> −" +
        esc(d.deficit) + " " + esc(d.unit || "кг") +
        '<span class="b-note"> нужно ' + esc(d.needRaw) + ", есть " + esc(d.available) + "</span></p>";
    }).join("");
  }

  function showWarehouse(wh, name) {
    whCopy = String(wh.messageText || "");
    var clientDefs = wh.clientDeficits || [];
    var totalDefs = wh.totalDeficits || [];
    var html = '<p class="b-lbl">' + esc(name || "клиент") + "</p>" +
      (clientDefs.length ? whRows(clientDefs, true) : '<p class="b-note">По составу дефицита нет.</p>') +
      '<p class="b-lbl">Общий дефицит</p>' +
      (totalDefs.length ? whRows(totalDefs, false) : '<p class="b-note">Общего дефицита нет.</p>');
    var foot = '<div class="nx-actions"><button type="button" class="b-btn b-btn--main" data-act="wh-copy">Скопировать</button>' +
      '<button type="button" class="b-btn b-btn--sec" data-act="wh-share">Отправить</button>' +
      '<button type="button" class="b-btn b-btn--sec" data-act="wh-ok">OK</button></div>';
    sh().openSheet({ title: "Дефицит сырья", html: html, foot: foot, id: "wh" });
  }

  async function defer() {
    var tid = await ensureTid();
    if (!tid) return;
    eng().applyState(state);
    var nick = String(state.client || "").trim();
    var has = !!(eng().buildOrderSaveBasket_() || []).length;
    /* t516u-clients #29: «На потом» без корзины — ок, если есть ник (черновик).
       Без ника и без корзины откладывать нечего. Полный цикл теста — с непустой корзиной. */
    if (!nick && !has) { sh().toast("Укажи ник или корзину"); return; }
    var picked = await sh().pickRemindAt({
      title: "На потом",
      text: "Когда напомнить?",
      options: [
        { label: "Без напоминания", value: "none" },
        { label: "Сегодня 18:00", value: "today" },
        { label: "Завтра 10:00", value: "tomorrow" }
      ]
    });
    if (!picked) return;
    var whenDate = picked.none ? null : picked;
    var snap = pay().buildDeferredSnapshot(state, eng());
    var typeLab = { pp: "ПП", bp: "БП", retail: "Р", partner: "Партнёр" }[state.orderType] || "Заказ";
    var title = "Заказ, " + typeLab + (nick ? ", " + nick : "") + (state.deliveryDate ? ", " + ddmmOf(state.deliveryDate) : "");
    var id = state.deferredId || ("ord_" + Date.now().toString(36));
    var params = {
      action: "saveDeferred",
      telegramId: tid,
      id: id,
      mode: "order",
      title: title,
      clientNick: nick,
      payload: JSON.stringify(snap),
      _: String(Date.now())
    };
    if (whenDate) {
      params.remindAtMs = String(whenDate.getTime());
      params.remindAt = whenDate.toISOString();
    }
    var res;
    if (params.payload.length < 1400) res = await api().apiGet(params, { timeoutMs: 25000, cacheTtlMs: 0 });
    else {
      res = await api().apiPost({
        action: "saveDeferred",
        telegramId: tid,
        id: id,
        mode: "order",
        title: title,
        clientNick: nick,
        payload: snap,
        remindAtMs: params.remindAtMs || "",
        remindAt: params.remindAt || ""
      });
    }
    if (!res || (res.status !== "success" && res.status !== "sent" && res.status !== "accepted" && !res.sent_opaque)) {
      sh().toast("Не сохранилось: " + ((res && (res.message || res.status)) || "нет ответа"));
      return;
    }
    state.deferredId = (res && res.id) || id;
    sh().toast("Отложено");
  }

  function rebuildAdd(caret) {
    sh().replaceTop({ html: addHtml(), foot: addFoot() });
    if (caret == null) return;
    var again = document.getElementById("pq");
    if (!again) return;
    again.focus();
    try { again.setSelectionRange(caret, caret); } catch (ePq) {}
  }

  function onAct(act, node) {
    if (act === "input" || act === "change") {
      if (node && node.getAttribute && node.getAttribute("data-k")) readField(node);
      if (node && node.id === "pq") {
        picker.q = node.value;
        if (picker.cat !== "crumb") patchPickList(false);
      }
      if (node && node.getAttribute && node.getAttribute("data-act") === "note-text") {
        state.notes[Number(node.getAttribute("data-i"))].text = node.value;
      }
      if (node && node.getAttribute && node.getAttribute("data-act") === "csrc") {
        var idx = Number(node.getAttribute("data-i"));
        var parts = String(node.value || "").split("|");
        while (picker.sources.length <= idx) picker.sources.push("");
        picker.sources[idx] = parts[1] || "";
        rebuildAdd(null);
      }
      if (node && node.getAttribute && (node.getAttribute("data-act") === "pqty-in" || node.getAttribute("data-act") === "step-in")) {
        applyGramField_(node, act === "change");
      }
      if (node && node.getAttribute && node.getAttribute("data-act") === "cgram") {
        var gi = Number(node.getAttribute("data-i"));
        if (!picker.grams) picker.grams = [];
        var gramParsed = parseGramText_(node.value);
        if (gramParsed.n) picker.grams[gi] = String(gramParsed.n);
        else if (gramParsed.empty) picker.grams[gi] = "";
        else if (act === "change") {
          sh().toast(gramHint_(gramParsed));
          node.value = picker.grams[gi] || "";
        }
      }
      if (node && node.id && node.id.indexOf("noteItem") === 0) {
        var ni = Number(node.id.replace("noteItem", ""));
        if (state.notes[ni]) state.notes[ni].itemKey = node.value;
        state.notesEdited = true;
      }
      if (node && node.getAttribute && node.getAttribute("data-act") === "note-text") {
        var nti = Number(node.getAttribute("data-i"));
        if (state.notes[nti]) state.notes[nti].text = node.value;
        state.notesEdited = true;
      }
      return false;
    }
    if (act === "type") { setType(node.getAttribute("data-type")); return true; }
    // orders-page-fix: #3 — только календарь, без списка дней недели / «Будущая»
    if (act === "open-days" || act === "cal") { openCal(); return true; }
    if (act === "fold-more") { folds.more = !folds.more; paint(); return true; }
    if (act === "day") { selectDay(node.getAttribute("data-day")); return true; }
    if (act === "future") { selectDay("Будущая неделя"); return true; }
    if (act === "cal-shift") {
      var dir = Number(node.getAttribute("data-dir"));
      if (!calCursor) return true;
      calCursor.m += dir;
      if (calCursor.m < 0) { calCursor.m = 11; calCursor.y -= 1; }
      if (calCursor.m > 11) { calCursor.m = 0; calCursor.y += 1; }
      openCal();
      return true;
    }
    if (act === "cal-day") { sh().closeTop("ok"); selectDate(node.getAttribute("data-iso")); return true; }
    if (act === "seg") return onSeg(node.getAttribute("data-seg"));
    if (act === "fold-details") { folds.details = !folds.details; paint(); return true; }
    if (act === "meet0") { state.meetAtDoor = false; folds.details = true; paint(); return true; }
    if (act === "meet1") { state.meetAtDoor = true; paint(); return true; }
    if (act === "fold-ig") { folds.checklist = !folds.checklist; paint(); return true; }
    if (act === "method") {
      state.deliveryMethod = node.getAttribute("data-method");
      if (state.deliveryMethod === "euro" || state.deliveryMethod === "bel" || state.deliveryMethod === "other") state.mailOn = true;
      else state.mailOn = false;
      paint();
      return true;
    }
    if (act === "coords") { askCoords(); return true; }
    if (act === "notes") { openNotes(); return true; }
    if (act === "note-role") {
      flushOrderNotes();
      var n = state.notes[Number(node.getAttribute("data-i"))];
      var role = node.getAttribute("data-role");
      n.roles[role] = !n.roles[role];
      state.notesEdited = true;
      sh().replaceTop({ html: picker._notes() });
      return true;
    }
    if (act === "note-perm") {
      flushOrderNotes();
      var pn = state.notes[Number(node.getAttribute("data-i"))];
      var wantPerm = node.getAttribute("data-p") === "1";
      if (pn && pn.permanent && !wantPerm && String(pn.text || "").trim() && state.notesLoaded) state.clearPermanent = true;
      if (pn) pn.permanent = wantPerm;
      state.notesEdited = true;
      sh().replaceTop({ html: picker._notes() });
      return true;
    }
    if (act === "note-add") {
      flushOrderNotes();
      state.notes.push({ text: "", roles: { cour: true, mgr: false, cut: false }, permanent: false, itemKey: "" });
      state.notesEdited = true;
      sh().replaceTop({ html: picker._notes() });
      return true;
    }
    if (act === "note-del") {
      flushOrderNotes();
      var delI = Number(node.getAttribute("data-i"));
      var gone = state.notes[delI];
      if (gone && gone.permanent && String(gone.text || "").trim() && state.notesLoaded) state.clearPermanent = true;
      state.notes.splice(delI, 1);
      if (!state.notes.length) state.notes.push({ text: "", roles: { cour: true }, permanent: false, itemKey: "" });
      state.notesEdited = true;
      sh().replaceTop({ html: picker._notes() });
      return true;
    }
    if (act === "note-done") {
      var notesBefore = JSON.stringify(state.notes || []);
      flushOrderNotes();
      if (JSON.stringify(state.notes || []) !== notesBefore) state.notesEdited = true;
      sh().closeTop("ok");
      paint();
      return true;
    }
    if (act === "add") { openAdd(); return true; }
    if (act === "pcat") {
      hapticLight(); // orders-page-fix: #12
      picker.cat = node.getAttribute("data-cat");
      picker.name = "";
      picker.sub = "";
      picker.qty = picker.cat === "chew" ? 1 : "";
      rebuildAdd(null);
      return true;
    }
    if (act === "pname") {
      hapticLight(); // orders-page-fix: #12
      picker.name = node.getAttribute("data-name");
      picker.sub = "";
      picker.qty = (extraUnit_(picker.cat, picker.name) || eng().unitForItem(picker.cat, picker.name)) === "шт" ? 1 : "";
      patchPick();
      return true;
    }
    if (act === "phit") {
      hapticLight(); // orders-page-fix: #12
      var nextCat = node.getAttribute("data-cat") || picker.cat;
      var nextName = node.getAttribute("data-name") || "";
      var nextSub = node.getAttribute("data-frac") || "";
      var sameHit = picker.cat === nextCat && picker.name === nextName && (picker.sub || "") === nextSub;
      picker.cat = nextCat;
      picker.name = nextName;
      picker.sub = nextSub;
      if (!sameHit) {
        picker.qty = (extraUnit_(picker.cat, picker.name) || eng().unitForItem(picker.cat, picker.name)) === "шт" ? 1 : "";
      }
      patchPick();
      return true;
    }
    if (act === "pfrac") { hapticLight(); picker.sub = node.getAttribute("data-frac"); patchPick(); return true; }
    if (act === "pqty") {
      if (!node.getAttribute("data-dir")) return true;
      var pickUnit = picker.name ? (extraUnit_(picker.cat, picker.name) || eng().unitForItem(picker.cat, picker.name)) : "";
      var pickPiece = pieceQty_(picker.cat, picker.name, pickUnit);
      var pickDir = Number(node.getAttribute("data-dir"));
      if (pickPiece) picker.qty = Math.max(1, Number(picker.qty) + pickDir);
      else picker.qty = gramBump_(picker.qty, pickDir);
      if (picker.cat === "crumb") rebuildAdd(null);
      else patchPick();
      return true;
    }
    if (act === "pqty-in" || act === "step-in") return true;
    if (act === "ckind") { picker.kind = node.getAttribute("data-kind"); picker.sources = []; picker.grams = []; rebuildAdd(null); return true; }
    if (act === "csrc-add") { picker.sources.push(""); if (!picker.grams) picker.grams = []; picker.grams.push(""); rebuildAdd(null); return true; }
    if (act === "csrc-del") { picker.sources.pop(); if (picker.grams) picker.grams.pop(); rebuildAdd(null); return true; }
    if (act === "padd") { addFromPicker(); return true; }
    if (act === "step") {
      if (!node.getAttribute("data-dir")) return true;
      var list = state.baskets[state.activeDog];
      var i = Number(node.getAttribute("data-i"));
      var it = list[i];
      if (!it) return true;
      var unit = it.unit || eng().unitForItem(it.cat, it.main);
      var linePiece = pieceQty_(it.cat, it.main, unit);
      var lineDir = Number(node.getAttribute("data-dir"));
      var curQty = Number(it.value != null ? it.value : it.val);
      var next = linePiece ? curQty + lineDir : gramStep_(curQty, lineDir);
      if (next <= 0) list.splice(i, 1);
      else {
        it.value = next;
        it.val = next;
      }
      syncRetail();
      patchLines();
      return true;
    }
    /* order-edit-row-actions-h1 */
    if (act === "idel") {
      var delList = state.baskets[state.activeDog];
      var delI = Number(node.getAttribute("data-i"));
      if (delList && delList[delI]) {
        delList.splice(delI, 1);
        syncRetail();
        schedulePartnerPrice();
        persistDraft();
        patchLines();
      }
      return true;
    }
    if (act === "ifrac") {
      changeLineFrac_(Number(node.getAttribute("data-i")));
      return true;
    }
    if (act === "clear-basket") {
      state.baskets[state.activeDog] = [];
      syncRetail();
      schedulePartnerPrice();
      paint();
      return true;
    }
    if (act === "from-pp") { fromPp(); return true; }
    if (act === "ig-go") { applyChecklist(); return true; }
    if (act === "ig-clear") { state.igPaste = ""; paint(); return true; }
    if (act === "price-auto") { state.retailPriceManual = false; syncRetail(); paint(); return true; }
    // orders-pack2: #16 — пересчёт как Varka
    if (act === "partner-price-auto") {
      partnerPriceManual = false;
      syncPartnerPrice().then(function () { paint(); });
      return true;
    }
    if (act === "pick-addr") {
      applyAddress(addrSuggest[Number(node.getAttribute("data-i"))]);
      return true;
    }
    if (act === "wh-ok") { sh().closeTop("ok"); return true; }
    if (act === "wh-copy" || act === "wh-share") {
      var text = whCopy;
      if (act === "wh-share" && navigator.share) {
        navigator.share({ text: text, title: "Дефицит сырья" }).catch(function () {});
        return true;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { sh().toast("Скопировано"); }).catch(function () { sh().toast("Не скопировалось"); });
      } else sh().toast(text || "Не скопировалось");
      return true;
    }
    if (act === "pick-client") {
      var row = suggest[Number(node.getAttribute("data-i"))];
      if (!row) return true;
      // nick-suggest-card-h5: guard от reentrant change при замене input в paint
      nickPickGuard = true;
      try {
        state.client = row.nick;
        // addr-from-card-h1 / nick-suggest-card-h2: данные живой карточки, не stale mem
        var card = (liveCards && liveCards[String(row.nick || "").toUpperCase()]) || row;
        if (pay() && pay().applyCardContact) pay().applyCardContact(state, card, eng());
        else {
          if (row.phone) state.phone = row.phone;
          if (row.address || row.entrance || row.floor || row.flat || row.doorCode) {
            state.address = row.address || "";
            state.entrance = row.entrance || "";
            state.doorCode = row.doorCode || "";
            state.floor = row.floor || "";
            state.flat = row.flat || "";
            if (pay() && pay().absorbGluedAddress) pay().absorbGluedAddress(state, eng());
          }
        }
        if (state.entrance || state.doorCode || state.floor || state.flat) folds.details = true;
        // nick-suggest-card-h5: выбранный ник в state, список закрыт
        suggest = [];
        suggestLockedNick = String(state.client || "").toUpperCase();
        paint();
        paintSuggest();
      } finally {
        nickPickGuard = false;
      }
      refreshPp();
      pullPermanentNotes();
      return true;
    }
    if (act === "retry-days") { loadDays(); return true; }
    if (act === "cancel-order") { cancelDelivery(); return true; }
    if (act === "save") { save(); return true; }
    if (act === "defer") { defer(); return true; }
    if (act === "loader-hide") { sh().closeLoader(); return true; }
    return false;
  }

  function onSeg(id) {
    /* t561s2624-meet: «Встретит у подъезда» рисуется через segBtn→data-act=seg,
       а не meet0/meet1 — иначе клик Да/Нет молча ничего не делает. */
    if (id === "meet0") { state.meetAtDoor = false; folds.details = true; paint(); return true; }
    if (id === "meet1") { state.meetAtDoor = true; folds.details = true; paint(); return true; }
    if (id === "mail0") { state.mailOn = false; if (state.deliveryMethod !== "courier") state.deliveryMethod = null; paint(); return true; }
    if (id === "mail1") { state.mailOn = true; if (!state.deliveryMethod || state.deliveryMethod === "courier") state.deliveryMethod = "euro"; folds.more = true; paint(); return true; }
    if (id === "dog0") { state.dogCount = 1; state.activeDog = 1; paint(); return true; }
    if (id === "dog1") {
      if (!String(state.client || "").trim()) { sh().toast("Сначала укажи имя / ник владельца"); return true; }
      state.client = String(state.client).replace(/\s*[·•#]\s*2\s*$/i, "").trim();
      state.dogCount = 2;
      state.activeDog = 1;
      paint();
      sh().toast("Хозяин один, переключай Собака 1 / 2 и сохрани один раз");
      return true;
    }
    if (id === "ad1") { state.activeDog = 1; paint(); return true; }
    if (id === "ad2") { state.dogCount = 2; state.activeDog = 2; paint(); return true; }
    if (id === "pp1") { state.ppSlotManual = 1; paint(); return true; }
    if (id === "pp2") { state.ppSlotManual = 2; paint(); return true; }
    if (id === "del0") { state.retailPaidDelivery = false; if (!state.retailPriceManual) syncRetail(); paint(); return true; }
    if (id === "del1") {
      // orders-pack2: #15 — стандартная платная доставка из прайса
      state.retailPaidDelivery = true;
      var fee = Number(state.retailDeliveryFee);
      if (!(fee > 0) || fee === 15) fee = Number(eng().PRICE_RETAIL_DELIVERY_BYN()) || 9;
      if (fee === 15) fee = 9;
      state.retailDeliveryFee = fee;
      eng().applyState(state);
      if (!state.retailPriceManual) syncRetail();
      paint();
      return true;
    }
    if (id === "del15") {
      // orders-pack2: #15 — платная доставка +15
      state.retailPaidDelivery = true;
      state.retailDeliveryFee = 15;
      eng().applyState(state);
      if (!state.retailPriceManual) syncRetail();
      paint();
      return true;
    }
    if (id === "cup0") { state.partnerCouponsEnabled = false; paint(); return true; }
    if (id === "cup1") { state.partnerCouponsEnabled = true; paint(); return true; }
    // bp-cost-order-h1: переключатель бесплатный / по себестоимости
    if (id === "bpfree") {
      state.bpKind = "free";
      state.bpCostManual = false;
      state.priceInput = "0";
      paint();
      return true;
    }
    if (id === "bpcost") {
      state.bpKind = "cost";
      state.bpCostManual = false;
      paint();
      scheduleBpCost();
      return true;
    }
    return false;
  }

  async function askCoords() {
    var raw = await sh().prompt({
      title: "Координаты",
      text: "Широта, долгота (например 53.907861, 27.484504) или ссылка Яндекс с pt=",
      ok: "Поставить"
    });
    if (raw == null || !String(raw).trim()) return;
    var parsed = eng().parseLatLonFromText_(raw);
    if (!parsed) { sh().toast("Не разобрал координаты"); return; }
    state.geo = {
      lat: parsed.lat,
      lon: parsed.lon,
      yandexUrl: "https://yandex.ru/maps/?pt=" + parsed.lon + "," + parsed.lat + "&z=17&l=map"
    };
    state.outsideMinsk = eng().haversineKm(eng().MINSK_CENTER, state.geo) > eng().MINSK_RADIUS_KM;
    paint();
    sh().toast(state.outsideMinsk ? "Точка за Минском" : "Точка в Минске");
  }

  async function bootPrices() {
    var res = await api().apiGet({ action: "getRetailPriceList", telegramId: telegramId(), _: String(Date.now()) }, { timeoutMs: 20000, cacheTtlMs: 60000 });
    if (res && res.status === "success") {
      eng().applyRetailPriceMapToUi_(res.items || [], res.delivery || null);
      if (res.delivery) {
        state.retailDeliveryFee = res.delivery.fee;
        state.retailFreeFrom = res.delivery.freeFrom;
        eng().applyState(state);
      }
      if (document.getElementById("nxSum")) patchMoney();
    }
  }

  function resetKeepDate() {
    var date = state.deliveryDate;
    var day = state.day;
    state = blank();
    state.deliveryDate = date;
    state.day = day;
  }

  function basketFromClient(g) {
    g = g || {};
    var e = eng();
    var name = String(g.name || g.main || "");
    var crumbish = !!(g.crumbKind || String(g.cat || "").toLowerCase() === "crumb" || (Array.isArray(g.sources) && g.sources.length) || /крошк/i.test(name));
    if (crumbish && e && e.mapApiBasketToLocal) {
      var mapped = e.mapApiBasketToLocal([g]);
      if (mapped && mapped[0]) {
        var row = mapped[0];
        row.dog = g.dog ? Number(g.dog) : 0;
        if (row.value == null) row.value = row.val;
        if (!row.sources || !row.sources.length) {
          var names = String(g.sub || "").split(/\s*\+\s*/).map(function (p) { return String(p || "").trim(); }).filter(function (p) {
            return p && !/^крошка$/i.test(p);
          });
          if (names.length) {
            var pool = e.crumbSourcePool_("meat") || [];
            row.sources = names.map(function (n) {
              var hit = null;
              pool.forEach(function (p) {
                if (String(p.name || "").toUpperCase() === n.toUpperCase()) hit = p;
              });
              var canon = hit ? hit.name : n;
              return { cat: hit ? hit.cat : "", name: canon, main: canon, sub: "" };
            });
          }
        }
        var ratio = Array.isArray(row.ratio) ? row.ratio.slice() : (Array.isArray(g.ratio) ? g.ratio.slice() : []);
        (row.sources || []).forEach(function (s, i) {
          var own = Number(ratio[i]);
          if (!(own > 0)) {
            var raw = (g.sources || []).filter(function (r) {
              return String((r && (r.name || r.main)) || "").toUpperCase() === String(s.name || s.main || "").toUpperCase();
            })[0];
            own = Number(raw && (raw.val != null ? raw.val : raw.value));
          }
          if (own > 0) {
            s.val = own;
            s.value = own;
            ratio[i] = own;
          }
        });
        if (ratio.some(function (n) { return Number(n) > 0; })) row.ratio = ratio;
        if (row.frac != null) delete row.frac;
        return row;
      }
    }
    /* t747 basket-canon: loadFromClient → val+value */
    var norm = (root.BoinyaBasketAmount && root.BoinyaBasketAmount.normalizeItem)
      ? root.BoinyaBasketAmount.normalizeItem(g)
      : g;
    var amt = (root.BoinyaBasketAmount && root.BoinyaBasketAmount.itemAmount)
      ? root.BoinyaBasketAmount.itemAmount(norm)
      : ((root.BoinyaCrumbMix && root.BoinyaCrumbMix.itemAmount)
        ? root.BoinyaCrumbMix.itemAmount(norm)
        : (norm.val != null ? norm.val : (norm.value != null ? norm.value : norm.qty)));
    var plain = {
      cat: norm.cat || g.cat || "other",
      main: norm.name || norm.main || g.name || g.main,
      name: norm.name || norm.main || g.name || g.main,
      sub: norm.sub || g.sub || "",
      value: amt,
      val: amt,
      dog: (norm.dog || g.dog) ? Number(norm.dog || g.dog) : 0,
      frac: norm.frac || g.frac || ""
    };
    if (root.BoinyaCutFrac) root.BoinyaCutFrac.keep(plain);
    else if (plain.frac != null) delete plain.frac;
    return plain;
  }

  function loadFromClient(client, meta) {
    client = client || {};
    meta = meta || {};
    var next = blank();
    var ot = "pp";
    try {
      if (root.BoinyaWeekLogic) ot = root.BoinyaWeekLogic.resolveOrderType(client) || "pp";
    } catch (eOt) {}
    next.orderType = ot;
    next.client = client.name || client.client || "";
    next.phone = client.phone || "";
    next.address = client.address || "";
    next.entrance = client.entrance || "";
    next.doorCode = client.doorCode || "";
    next.floor = client.floor || "";
    next.flat = client.flat || "";
    if (client.dogNames && (client.dogNames[1] || client.dogNames["1"] || client.dogNames[2] || client.dogNames["2"])) {
      next.dogNames[1] = client.dogNames[1] || client.dogNames["1"] || "";
      next.dogNames[2] = client.dogNames[2] || client.dogNames["2"] || "";
    } else if (client.dogName) {
      next.dogNames[1] = client.dogName;
    }
    next.deliveryAfter = client.deliveryAfter || "";
    next.deliveryBefore = client.deliveryBefore || "";
    next.ppPartner = client.ppPartner || "";
    next.deliveryDate = meta.date || "";
    next.day = meta.day || "";
    next.isEdit = true;
    next.editOriginalClient = next.client;
    next.editOriginalDay = meta.calendarOnly ? "" : (meta.day || "");
    next.editOriginalDate = meta.date || "";
    next.editOriginalMatchKey = client.matchKey || "";
    next.deferredId = meta.deferredId || "";
    if (client.orderPrice != null && client.orderPrice !== "" && ot !== "bp") {
      next.priceInput = String(client.orderPrice);
      if (ot === "retail") next.retailPriceManual = true;
    }
    var slot = Number(client.deliverySlot) || 0;
    if (!slot && client.ppSlot) {
      var m = String(client.ppSlot).match(/(\d+)/);
      if (m) slot = Number(m[1]) || 0;
    }
    if (slot === 1 || slot === 2) next.ppSlotManual = slot;
    if (client.deliveriesN) next.deliveriesN = Number(client.deliveriesN) || 0;
    var basket = (client.basket || []).map(function (g) {
      return basketFromClient(g);
    });
    var has1 = basket.some(function (x) { return Number(x.dog) === 1; });
    var has2 = basket.some(function (x) { return Number(x.dog) === 2; });
    if (has1 && has2) {
      next.dogCount = 2;
      next.baskets[1] = basket.filter(function (x) { return Number(x.dog) !== 2; });
      next.baskets[2] = basket.filter(function (x) { return Number(x.dog) === 2; });
    } else {
      next.baskets[1] = basket;
    }
    if (Array.isArray(client.notes) && client.notes.length) next.notes = client.notes;
    else if (String(client.note || "").trim()) {
      try { next.notes = eng().parseOrderNotes(client.note) || []; } catch (eNote) { next.notes = []; }
    }
    next.notesLoaded = (next.notes || []).some(function (n) {
      return n && n.permanent && String(n.text || "").trim();
    });
    next.notesEdited = false;
    next.clearPermanent = false;
    if (client.geo) next.geo = client.geo;
    try {
      var mail = pay() && pay().mailFromNote_ ? pay().mailFromNote_(client.note || "") : null;
      if (mail && mail.mailOn) {
        next.mailOn = true;
        next.deliveryMethod = mail.deliveryMethod;
        if (mail.mailFio) next.mailFio = mail.mailFio;
        if (mail.mailPhone) next.mailPhone = mail.mailPhone;
        if (mail.postOffice) next.postOffice = mail.postOffice;
        if (mail.mailHome) next.mailHome = mail.mailHome;
        if (mail.mailIndex) next.mailIndex = mail.mailIndex;
        if (mail.mailCity) next.mailCity = mail.mailCity;
        if (mail.mailDistrict) next.mailDistrict = mail.mailDistrict;
        if (mail.mailRegion) next.mailRegion = mail.mailRegion;
        if (mail.mailOther) next.mailOther = mail.mailOther;
        folds.more = true;
      }
    } catch (eMail) {}
    state = next;
    eng().applyState(state);
    if (pay() && pay().absorbGluedAddress) pay().absorbGluedAddress(state, eng());
    paint();
    // orders-page-fix: #10 — правка/перенос: дотянуть постоянные с карточки
    pullPermanentNotes();
    if (next.orderType === "pp") refreshPp();
  }

  function loadDeferred(payload, id) {
    payload = payload || {};
    if (payload.mode === "order" || payload.client || payload.baskets) {
      state = blank();
      state.orderType = payload.orderType || "pp";
      state.client = payload.client || "";
      state.phone = payload.phone || "";
      state.address = payload.address || "";
      state.entrance = payload.entrance || "";
      state.doorCode = payload.doorCode || "";
      state.floor = payload.floor || "";
      state.flat = payload.flat || "";
      state.deliveryDate = payload.deliveryDate || "";
      state.day = payload.day || "";
      state.deliveryAfter = payload.deliveryAfter || "";
      state.deliveryBefore = payload.deliveryBefore || "";
      state.priceInput = payload.orderPrice || "";
      state.ppPartner = payload.ppPartner || "";
      state.notes = payload.notes || [];
      state.baskets = payload.baskets || { 1: [], 2: [] };
      state.dogCount = Number(payload.dogCount) >= 2 ? 2 : 1;
      state.activeDog = Number(payload.activeDog) === 2 ? 2 : 1;
      state.deliveryMethod = payload.deliveryMethod || null;
      state.postOffice = payload.postOffice || "";
      state.mailOn = !!payload.mailOn;
      state.mailFio = payload.mailFio || "";
      state.mailPhone = payload.mailPhone || "";
      state.mailHome = payload.mailHome || "";
      state.mailIndex = payload.mailIndex || "";
      state.mailCity = payload.mailCity || "";
      state.mailDistrict = payload.mailDistrict || "";
      state.mailRegion = payload.mailRegion || "";
      state.mailOther = payload.mailOther || "";
      state.geo = payload.geo || null;
      state.retailPaidDelivery = !!payload.retailPaidDelivery;
      if (payload.retailDeliveryFee != null && isFinite(Number(payload.retailDeliveryFee))) {
        state.retailDeliveryFee = Number(payload.retailDeliveryFee);
      }
      state.partnerCouponsEnabled = !!payload.partnerCouponsEnabled;
      state.couponsQty = payload.couponsQty || "";
      state.couponPrice = payload.couponPrice || "";
      state.ppSlotManual = payload.ppDeliverySlotManual || null;
      state.igPaste = payload.igPaste || "";
      state.deferredId = id || "";
      state.notesLoaded = (state.notes || []).some(function (n) {
        return n && n.permanent && String(n.text || "").trim();
      });
      eng().applyState(state);
      paint();
      // orders-page-fix: #10 — черновик «На потом» тоже подтягивает постоянные
      pullPermanentNotes();
      return;
    }
    loadFromClient({
      name: payload.client || payload.nick || "",
      phone: payload.phone || "",
      address: payload.address || "",
      basket: payload.basket || [],
      segment: payload.segment || "",
      orderType: payload.orderType || payload.mode || ""
    }, { deferredId: id || "", date: payload.deliveryDate || "", day: payload.day || "" });
  }

  root.BoinyaOrders = {
    FULL_FROM: FULL_FROM,
    paint: paint,
    paintSegs: paintSegs,
    loadDays: loadDays,
    bootPrices: bootPrices,
    loadPartners: loadPartners,
    onAct: onAct,
    contextLine: contextLine,
    titleLine: titleLine,
    getState: function () { return state; },
    setState: function (next) { state = next || blank(); },
    blank: blank,
    loadFromClient: loadFromClient,
    loadDeferred: loadDeferred,
    syncProfiles: syncProfiles,
    rankCatalogName: rankCatalogName,
    catalogSearchRows: catalogSearchRows,
    gramStep_: gramStep_,
    gramBump_: gramBump_,
    parseGramText_: parseGramText_,
    gramQtyHtml: gramQtyHtml,
    crumbBuilderHtml: crumbBuilderHtml,
    crumbItemFromDraft: crumbItemFromDraft,
    monthStore: function () { return { overview: monthMap, people: {} }; }
  };
  try {
    root.addEventListener("pagehide", persistDraft);
  } catch (eHide) {}
})(window);
