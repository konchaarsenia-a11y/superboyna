/* Производство: нарезка, сборка, маршрут. Запросы и порядок маршрута — как в app.main.js. */
(function (root) {
  "use strict";

  var access = null;
  var seg = "cut";
  var showTicket = 0;
  var warmCut = null;
  var warmAsm = null;
  var warmCour = null;
  var cutItems = [];
  var cutDate = "";
  var cutDone = null;
  var cutDetail = false;
  var cutSession = { active: false, startedAt: 0, day: "", timer: null, poll: null };
  var cutCutter = null;
  var cutterWait = null;
  var cutFlags = Object.create(null);
  var asm = null;
  var asmDaySeen = "";
  var asmDetail = false;
  var asmFlags = Object.create(null);
  var asmAssembler = null;
  var dryOpen = false;
  var packOn = { "маленький": true, "средний": true, "большой": true, "целое": true, "крафт": true };
  var cour = [];
  var courDetail = false;
  var courOpen = Object.create(null);
  var courFlags = Object.create(null);
  var courAsmPoll = null;
  var courAsmBusy = false;
  var planHtml = "";
  var depotAddr = "Белецкого 10к2";
  var depotName = "Склад";
  var depotId = "";
  var depotLat = null;
  var depotLon = null;
  var warehouses = [];
  var couriersN = 1;
  var payTplCache = { text: "", at: 0 }; /* courier-req-h1 */
  /* multi-day-cut-h1: кэш слотов недели для оракула дня + доп. дни объёма. */
  var cehDayCounts = [];
  var cutExtraDays = [];
  var asmExtraDays = [];

  function sh() { return root.BoinyaShell; }
  function api() { return root.BoinyaApi; }
  function ax() { return root.BoinyaAccess; }
  function rt() { return root.BoinyaRoute; }
  function price() { return root.BoinyaPrice; }
  function eng() { return root.BoinyaOrderEngine; }
  function maps() { return root.CourierMaps; }
  function wl() { return root.BoinyaWeekLogic; }
  function esc(s) { return sh().esc(s); }

  function shownProduct_(raw) {
    var ig = root.BoinyaIgLabels;
    var shown = ig && ig.shownProductName ? ig.shownProductName(raw) : "";
    return shown || raw || "";
  }

  function prettyName(raw) {
    var n = String(raw || "").trim();
    if (!n) return "";
    var e = eng();
    if (e && e.prettyProductName) {
      try { return e.prettyProductName(n) || n; } catch (err) {}
    }
    return n;
  }

  function crumbSourcesOf(g) {
    var out = [];
    if (g && Array.isArray(g.sources)) {
      g.sources.forEach(function (s) {
        var name = "";
        var val = null;
        var unit = "";
        var sub = "";
        if (typeof s === "string") name = s;
        else if (s) {
          name = s.name || s.main || "";
          val = s.val != null ? s.val : (s.value != null ? s.value : null);
          unit = s.unit || "";
          sub = s.sub || "";
        }
        name = String(name || "").trim();
        if (!name) return;
        out.push({ name: name, val: val, unit: unit, sub: sub });
      });
    }
    if (out.length) return out;
    var sub = String((g && g.sub) || "").trim();
    if (sub.indexOf("+") >= 0) {
      sub.split(/\s*\+\s*/).forEach(function (part) {
        var p = String(part || "").trim();
        if (p && !/^крошка$/i.test(p)) out.push({ name: p, val: null, unit: "", sub: "" });
      });
    }
    return out;
  }

  function isCrumbMix(g) {
    var name = String((g && (g.name || g.main)) || "");
    if (/крошк\w*\s*микс/i.test(name)) return true;
    return crumbSourcesOf(g).length >= 2;
  }

  function mixPartQty(g, src, index, count) {
    var own = Number(src.val);
    if (isFinite(own) && own > 0) {
      return { qty: own, unit: src.unit || "г" };
    }
    var ratio = Array.isArray(g.ratio) ? g.ratio : [];
    var sumR = 0;
    var i;
    for (i = 0; i < count; i++) sumR += Number(ratio[i]) || 0;
    if (!(sumR > 0)) return null;
    var grams = Number(itemAmount_(g)) || 0;
    if (!(grams > 0)) return null;
    var part = (Number(ratio[index]) || 0) / sumR;
    if (!(part > 0)) return null;
    var q = Math.round(grams * part);
    if (q <= 0) q = 1;
    return { qty: q, unit: src.unit || g.unit || "г" };
  }

  function dogPackHtml(c, ctx) {
    ctx = ctx || { note: c && c.note, role: "cour" };
    var secs = c && c.dogSections;
    if (!secs || secs.length < 2) return basketLinesHtml(c && c.basket, ctx);
    return secs.map(function (s) {
      var lines = basketLinesHtml(s.basket, ctx);
      return '<p class="b-lbl" style="margin:8px 0 0">' + esc(s.title || "") + "</p>" +
        (lines || '<p class="b-note">Состав не указан</p>');
    }).join("");
  }

  function parseBoundNotes_(note) {
    var out = [];
    var raw = String(note || "");
    var re = /\[NOTE:([^\|\]]+)\|(perm|once)(?:\|ITEM:([^\]]+))?\]\s*([^]*?)(?=\s*\|\|\s*\[NOTE:|$)/gi;
    var m;
    while ((m = re.exec(raw))) {
      var item = String(m[3] || "").trim();
      var text = String(m[4] || "").replace(/\[TEL:[^\]]+\]/gi, "").replace(/\s+/g, " ").trim();
      if (!item || !text) continue;
      var roles = String(m[1] || "").toLowerCase().split(/[,;\s]+/).filter(Boolean);
      out.push({ item: item, text: text, roles: roles });
    }
    return out;
  }

  function noteNameKey_(name) {
    var raw = String(name || "").toUpperCase().replace(/Ё/g, "Е").replace(/\s+/g, " ").trim();
    var squish = raw.replace(/[^A-ZА-Я0-9]+/g, "");
    if (/ЛОПАТОЧ/.test(raw) && /ХРЯЩ/.test(raw)) return "ЛОП ХРЯЩ";
    if (/ЛОП/.test(squish) && /ХРЯЩ/.test(squish)) return "ЛОП ХРЯЩ";
    return raw.replace(/\s*ШТ\.?$/i, "").trim();
  }

  function noteMatchesLine_(itemKey, name, sub) {
    var key = String(itemKey || "").trim();
    if (!key) return false;
    var parts = key.split("/");
    var wantName = noteNameKey_(parts[0]);
    var wantSub = String(parts[1] || "").toUpperCase().replace(/Ё/g, "Е").replace(/\s+/g, " ").trim();
    var n = noteNameKey_(name);
    var s = String(sub || "").toUpperCase().replace(/Ё/g, "Е").replace(/\s+/g, " ").trim();
    if (!wantName || !n) return false;
    var nameOk = n === wantName || n.indexOf(wantName) >= 0 || wantName.indexOf(n) >= 0;
    if (!nameOk) return false;
    if (wantSub) {
      if (!s) return false;
      if (s !== wantSub && s.indexOf(wantSub) < 0 && wantSub.indexOf(s) < 0) return false;
    }
    return true;
  }

  function notesForRole_(note, role) {
    return parseBoundNotes_(note).filter(function (n) {
      if (role === "asm") return true;
      return (n.roles || []).indexOf(role) >= 0;
    });
  }

  function itemNoteHtml_(note, role, g, nick) {
    if (!g) return "";
    var hits = notesForRole_(note, role).filter(function (n) {
      return noteMatchesLine_(n.item, g.name || g.main, g.sub);
    });
    if (!hits.length) return "";
    return hits.map(function (n) {
      var text = "прим.: " + n.text;
      if (nick) text += " · " + nick;
      return '<p class="b-note nx-item-note">' + esc(text) + "</p>";
    }).join("");
  }

  function crumbFp_(it) {
    if (!it) return "";
    var cat = String(it.cat || "").toLowerCase();
    var name = String(it.name || it.main || "");
    var crumb = cat === "crumb" || it.crumbKind || (Array.isArray(it.sources) && it.sources.length) || /^крошк/i.test(name);
    if (!crumb) return "";
    var grams = Math.round(Number(itemAmount_(it)) || 0);
    var src = (Array.isArray(it.sources) ? it.sources : []).map(function (s) {
      return String((s && (s.name || s.main)) || "").toUpperCase().replace(/Ё/g, "Е").trim();
    }).filter(Boolean).sort().join("+");
    return grams + "|" + (src || String(it.sub || "").toUpperCase());
  }

  /* t747 basket-canon: только через BoinyaBasketAmount / crumb-mix. */
  function itemAmount_(g) {
    if (root.BoinyaBasketAmount && root.BoinyaBasketAmount.itemAmount) {
      return root.BoinyaBasketAmount.itemAmount(g);
    }
    if (root.BoinyaCrumbMix && root.BoinyaCrumbMix.itemAmount) return root.BoinyaCrumbMix.itemAmount(g);
    if (!g) return null;
    if (g.val != null && g.val !== "") return g.val;
    if (g.value != null && g.value !== "") return g.value;
    if (g.qty != null && g.qty !== "") return g.qty;
    return null;
  }

  function viewBasket(c) {
    var base = ((c && c.basket) || []).slice();
    var extra = (c && c.crumbOverlay) || [];
    if (!extra.length) return base;
    var have = Object.create(null);
    base.forEach(function (it) {
      var k = crumbFp_(it);
      if (k) have[k] = true;
    });
    extra.forEach(function (it) {
      var k = crumbFp_(it);
      if (!k || have[k]) return;
      have[k] = true;
      base.push(it);
    });
    return base;
  }

  function basketLinesHtml(basket, ctx) {
    var mix = root.BoinyaCrumbMix;
    var noteOf = null;
    if (ctx && ctx.note) {
      noteOf = function (g) {
        return itemNoteHtml_(ctx.note, ctx.role || "asm", g, ctx.nick || "");
      };
    }
    if (mix && mix.linesHtml) return mix.linesHtml(basket, prettyName, noteOf);
    return (basket || []).map(function (g) {
      if (!g) return "";
      var nm = prettyName(g.name || g.main || "");
      var val = itemAmount_(g);
      var unit = g.unit || "";
      var word = "";
      var cut = root.BoinyaCutFrac;
      if (cut && cut.applies(g)) {
        word = cut.phrase ? cut.phrase(g) : cut.label(g.frac);
        if (word && (!unit || unit === "гр")) unit = cut.defaultUnit(g);
      }
      var bit = val != null && val !== "" ? (" " + val + (unit ? " " + unit : "")) : "";
      if (word) bit += " " + word;
      var extra = noteOf ? noteOf(g) : "";
      return "<div>" + esc(nm + bit) + "</div>" + (extra || "");
    }).filter(Boolean).join("");
  }

  function days() {
    var w = root.BoinyaWeek && root.BoinyaWeek.WEEK;
    return w || ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье", "Будущая неделя"];
  }

  function weekday(offset) {
    var names = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
    // ceh-pack-h1.8: день по календарю Europe/Minsk, не по часам устройства.
    var base = new Date();
    try {
      var parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Minsk",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).formatToParts(base);
      var y = "", mo = "", da = "";
      parts.forEach(function (p) {
        if (p.type === "year") y = p.value;
        if (p.type === "month") mo = p.value;
        if (p.type === "day") da = p.value;
      });
      if (y && mo && da) base = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(da)));
    } catch (eTz) {}
    base.setUTCDate(base.getUTCDate() + (offset || 0));
    return names[base.getUTCDay()];
  }

  function lsGet(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function dayOf(kind) {
    if (kind === "cut") return lsGet("opsDayCutting") || weekday(1);
    return lsGet("opsDayCourier") || lsGet("opsDayAssembly") || weekday(0);
  }

  /* ceh-pack-h1.8: при входе во вкладку — Нарезка=завтра, Сборка/Курьер=сегодня (как legacy forceSmart). */
  /* multi-day-cut-h1: offset тот же; имя слота через resolveCehSmartDay_ (не календарный Пн следующей недели). */
  function forceSmartDay(kind) {
    var offset = kind === "cut" ? 1 : 0;
    var cal = weekday(offset);
    var logic = wl();
    var day = cal;
    if (logic && logic.resolveCehSmartDay_) {
      day = logic.resolveCehSmartDay_({
        calendarName: cal,
        targetIso: logic.minskIsoDate_ ? logic.minskIsoDate_(offset) : "",
        todayIso: logic.minskIsoDate_ ? logic.minskIsoDate_(0) : "",
        counts: cehDayCounts
      }) || cal;
    }
    if (kind === "cut") {
      rememberDay("cut", day);
      return day;
    }
    rememberDay("route", day);
    return day;
  }

  function loadExtraDays(kind) {
    var raw = lsGet(kind === "cut" ? "opsCutExtraDays" : "opsAsmExtraDays");
    try {
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter(Boolean) : [];
    } catch (eJ) { return []; }
  }

  function saveExtraDays(kind, list) {
    var key = kind === "cut" ? "opsCutExtraDays" : "opsAsmExtraDays";
    try { lsSet(key, JSON.stringify(list || [])); } catch (eS) {}
    if (kind === "cut") cutExtraDays = list || [];
    else asmExtraDays = list || [];
  }

  function selectedOpsDays(primary, kind) {
    var extras = kind === "cut" ? cutExtraDays : asmExtraDays;
    if (!extras || !extras.length) extras = loadExtraDays(kind);
    var logic = wl();
    var allowed = logic && logic.followingWeekDays_ ? logic.followingWeekDays_(primary, days()) : [];
    var out = [primary];
    (extras || []).forEach(function (d) {
      if (allowed.indexOf(d) >= 0 && out.indexOf(d) < 0) out.push(d);
    });
    return out;
  }

  function rememberDay(kind, day) {
    if (!day) return;
    if (kind === "cut") lsSet("opsDayCutting", day);
    else {
      lsSet("opsDayCourier", day);
      lsSet("opsDayAssembly", day);
    }
  }

  function segItems() {
    var list = [];
    if (!access) return list;
    if (ax().tabHas(access, "cuttingScreen")) list.push({ id: "cut", label: "Нарезка" });
    if (ax().tabHas(access, "courierScreen.assembly")) list.push({ id: "pack", label: "Сборка" });
    if (ax().tabHas(access, "courierScreen.route")) list.push({ id: "route", label: "Курьер" });
    return list;
  }

  function segBar() {
    var items = segItems();
    if (items.length < 2) return "";
    return '<div class="b-seg" style="margin-bottom:16px">' + items.map(function (s) {
      return '<button type="button" class="b-seg__item' + (s.id === seg ? " b-seg__item--on" : "") + '" data-act="pseg" data-seg="' + s.id + '">' + esc(s.label) + "</button>";
    }).join("") + "</div>";
  }

  function dayField(id, value) {
    var opts = days().map(function (d) {
      return '<option value="' + esc(d) + '"' + (d === value ? " selected" : "") + ">" + esc(d) + "</option>";
    }).join("");
    var kind = id === "nxCutDay" ? "cut" : (id === "nxAsmDay" ? "pack" : "");
    var selectHtml = '<label class="b-field" style="flex:1 1 auto;min-width:0;margin:0;width:auto"><span class="b-note">День</span><select class="b-field__input" id="' + id + '">' + opts + "</select></label>";
    /* multi-day-cut-h1: доп. дни только для нарезки/сборки — суммарный объём, даты доставок не трогаем. */
    /* t722: кнопка «+ дни» в одной строке с select; чекбоксы — в мини-шите, не открытый ряд. */
    if (!kind) return selectHtml;
    var btn = extraDaysButtonHtml(kind, value);
    if (!btn) return selectHtml;
    return '<div class="nx-day-row" style="display:flex;gap:8px;align-items:center" data-multi-day-cut="1">' +
      selectHtml + btn + "</div>";
  }

  function extraDaysSelected_(kind, primary) {
    var logic = wl();
    var follow = logic && logic.followingWeekDays_ ? logic.followingWeekDays_(primary, days()) : [];
    var extras = kind === "cut" ? cutExtraDays : asmExtraDays;
    if (!extras || !extras.length) extras = loadExtraDays(kind === "cut" ? "cut" : "pack");
    return (extras || []).filter(function (d) { return follow.indexOf(d) >= 0; });
  }

  function extraDaysButtonHtml(kind, primary) {
    var logic = wl();
    var follow = logic && logic.followingWeekDays_ ? logic.followingWeekDays_(primary, days()) : [];
    if (!follow.length) return "";
    var n = extraDaysSelected_(kind, primary).length;
    var label = n > 0 ? ("+" + n + " дн.") : "+ дни";
    /* t722: b-btn по умолчанию width:100% — иначе сжимает #nxCutDay/#nxAsmDay до «скрытого». */
    return '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="pr-extra-days-open" data-kind="' +
      (kind === "cut" ? "cut" : "pack") +
      '" style="flex:0 0 auto;width:auto;max-width:none;height:48px;min-height:48px;white-space:nowrap;font-weight:600">' +
      esc(label) + "</button>";
  }

  function extraDaysSheetHtml(kind, primary) {
    var logic = wl();
    var follow = logic && logic.followingWeekDays_ ? logic.followingWeekDays_(primary, days()) : [];
    var extras = kind === "cut" ? cutExtraDays : asmExtraDays;
    if (!extras || !extras.length) extras = loadExtraDays(kind === "cut" ? "cut" : "pack");
    var chips = follow.map(function (d) {
      var on = extras.indexOf(d) >= 0;
      return '<label class="nx-check" style="display:block;margin:8px 0"><input type="checkbox" data-act="pr-extra-day" data-sheet="1" data-kind="' +
        (kind === "cut" ? "cut" : "pack") + '" data-day="' + esc(d) + '"' + (on ? " checked" : "") + "> " + esc(d) + "</label>";
    }).join("");
    return '<p class="b-note">Ещё дни (сумма объёма)</p><div>' + chips + "</div>" +
      '<button type="button" class="b-btn b-btn--main" data-act="pr-extra-days-done" data-kind="' +
      (kind === "cut" ? "cut" : "pack") + '" style="margin-top:12px;width:100%">Готово</button>';
  }

  function flagOn(v) {
    return v === true || v === 1 || v === "1" || String(v).toLowerCase() === "true";
  }

  function cutKey(it) {
    var row = Number(it && it.row);
    if (row) return "r" + row;
    return "n" + String(it && it.name || "");
  }

  function formatElapsed(ms) {
    var totalSec = Math.max(0, Math.min(Math.floor(Number(ms) / 1000) || 0, 12 * 3600));
    var h = Math.floor(totalSec / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var s = totalSec % 60;
    if (h > 0) return h + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function cutCounters() {
    var toCut = 0, laidOnly = 0, both = 0;
    cutItems.forEach(function (it) {
      if (it.done && it.laid) both++;
      else if (it.laid && !it.done) laidOnly++;
      if (!it.done) toCut++;
    });
    return { toCut: toCut, laidOnly: laidOnly, both: both };
  }

  function sortCut() {
    cutItems.sort(function (a, b) {
      function rank(it) {
        if (it.done && it.laid) return 3;
        if (it.done) return 2;
        if (it.laid) return 1;
        return 0;
      }
      var d = rank(a) - rank(b);
      if (d) return d;
      return (a.row || 0) - (b.row || 0);
    });
  }

  function applyCutLocal(items) {
    var now = Date.now();
    items.forEach(function (it) {
      var o = cutFlags[cutKey(it)];
      if (!o) return;
      if (now - (o.ts || 0) > 1800000) { delete cutFlags[cutKey(it)]; return; }
      if (o.laid !== undefined) it.laid = !!o.laid;
      if (o.done !== undefined) it.done = !!o.done;
      if (o.outNext !== undefined) it.outNext = !!o.outNext;
      if (o.surplus !== undefined) it.surplus = o.surplus;
    });
  }

  function rememberCut(it, patch) {
    var k = cutKey(it);
    var o = cutFlags[k] || { ts: Date.now() };
    o.ts = Date.now();
    if (patch.laid !== undefined) o.laid = !!patch.laid;
    if (patch.done !== undefined) o.done = !!patch.done;
    if (patch.outNext !== undefined) o.outNext = !!patch.outNext;
    if (patch.surplus !== undefined) o.surplus = patch.surplus;
    cutFlags[k] = o;
  }

  function cutNote(item) {
    var info = item && item.noteInfo;
    if (!info || !info.groups || !info.groups.length) return "";
    var unit = item.unit === "шт" ? "шт" : "гр";
    return info.groups.map(function (g) {
      var who = (g.clients || []).filter(Boolean).join(", ");
      var qty = Number(g.qty) || 0;
      var text = "прим.: " + (g.text || "");
      if (qty > 0) text += " · " + qty + " " + unit;
      if (who) text += " · " + who;
      return '<p class="b-note nx-item-note">' + esc(text) + "</p>";
    }).join("");
  }

  function cutSizesNote(item) {
    var cut = root.BoinyaCutFrac;
    if (!cut || !item || !item.sizes) return "";
    var sizes = item.sizes;
    var ig = root.BoinyaIgLabels;
    if (ig && ig.relabelSizes) sizes = ig.relabelSizes(item.name, sizes);
    var text = cut.sizesText(sizes, item.unit);
    if (!text) return "";
    return '<p class="b-note">' + esc(text) + "</p>";
  }

  /** Жевалки (шт / cat=chew). Весовые позиции склада излишек не показывают. */
  function isChewCut_(it) {
    if (!it) return false;
    var cat = String(it.cat || "").toLowerCase();
    if (cat === "chew" || cat === "chews") return true;
    if (String(it.unit || "").toLowerCase().indexOf("шт") >= 0) return true;
    var name = String(it.name || "");
    if (/шт/i.test(name)) return true;
    if (eng() && eng().isPieceSkuName && eng().isPieceSkuName(name)) return true;
    if (/УХО|УШК|КОРЕН|ХРЯЩ|КОПЫТ|НОСЫ|НОС\b|ШЕИ|ШЕЯ|ГУБЫ|АОРТ|ТРАХЕ|ЛОПАТ/i.test(name)) return true;
    return false;
  }

  function paintCutRow(it, readonly) {
    var key = cutKey(it);
    var chew = isChewCut_(it);
    var dry = it.unit === "шт" ? (it.dry + " шт") : (it.dry + " гр сухого");
    var raw = it.unit === "шт" ? (it.raw + " шт") : (Number(it.raw).toFixed(2) + " кг сырого");
    var sur = chew ? (Number(it.surplus) || 0) : 0;
    var cls = "b-card";
    if (it.done && it.laid) cls += " nx-dim";
    var html = '<article class="' + cls + '" style="margin-top:12px" data-cut="' + esc(key) + '">';
    html += '<div class="nx-cut-head"><button type="button" class="b-chip' + (it.outNext ? " b-chip--on" : "") + '" data-act="pr-bang" data-k="' + esc(key) + '"' + (readonly ? " disabled" : "") + '>!</button>';
    if (!readonly && chew) html += '<button type="button" class="b-chip nx-mini-bang' + (sur ? " b-chip--on" : "") + '" data-act="pr-surplus-open" data-k="' + esc(key) + '" aria-label="Излишек">!</button>';
    html += '<p class="b-li__title" style="margin:0">' + esc(shownProduct_(it.name) || "") + "</p></div>";
    html += cutNote(it);
    html += '<p class="b-note">Нужно: ' + esc(String(dry)) + "<br>Сырьё: " + esc(String(raw)) + (sur ? ", излишек " + esc(String(sur)) : "") + "</p>";
    html += cutSizesNote(it);
    if (!readonly) {
      html += '<button type="button" class="b-btn nx-cut-btn ' + (it.laid ? "b-btn--main" : "b-btn--sec") + '" data-act="pr-laid" data-key="' + esc(key) + '">Выложено</button>';
      html += '<button type="button" class="b-btn nx-cut-btn ' + (it.done ? "b-btn--main" : "b-btn--sec") + '" data-act="pr-done" data-key="' + esc(key) + '">Нарезано</button>';
    } else {
      var badges = [];
      if (it.laid) badges.push("выложено");
      if (it.done) badges.push("нарезано");
      if (it.outNext) badges.push("нет на след.");
      if (sur) badges.push("излишек " + sur);
      if (badges.length) html += '<p class="b-note">' + esc(badges.join(", ")) + "</p>";
    }
    return html + "</article>";
  }

  function paintCut() {
    var day = dayOf("cut");
    var html = segBar() + dayField("nxCutDay", day);
    if (cutDone && !cutDetail) {
      html += cutterLineHtml();
      html += '<article class="b-card" style="margin-top:12px"><p class="b-li__title" style="margin:0">Нарезка завершена</p>' +
        '<p class="b-note">Позиций: ' + esc(String(cutDone.count || cutItems.length || 0)) + "<br>Время: " + esc(formatElapsed(cutDone.elapsedMs || 0)) + "</p>" +
        '<p class="b-note">День закрыт</p>' +
        '<button type="button" class="b-btn b-btn--sec" data-act="pr-cut-more">Подробнее</button></article>';
      sh().dock("");
      sh().main(html);
      return;
    }
    var c = cutCounters();
    html += '<div class="nx-stats">' +
      '<div class="b-card"><b>' + c.toCut + '</b><span class="b-note">осталось нарезать</span></div>' +
      '<div class="b-card"><b>' + c.laidOnly + '</b><span class="b-note">выложено, не нарезано</span></div>' +
      '<div class="b-card"><b>' + c.both + '</b><span class="b-note">выложено и нарезано</span></div></div>';
    html += cutterLineHtml();
    if (cutSession.active) {
      html += '<article class="b-card" style="margin-top:12px"><p class="b-li__title" id="nxCutTimer" style="margin:0">' + esc(formatElapsed(Date.now() - cutSession.startedAt)) + '</p><p class="b-note">идёт нарезка</p></article>';
    } else if (cutItems.length) {
      html += '<button type="button" class="b-btn b-btn--main" data-act="pr-cut-start" style="margin-top:12px">Начать нарезку</button>';
    }
    html += cutProgressHtml();
    if (cutDone && cutDetail) html += '<button type="button" class="nx-link" data-act="pr-cut-back">← Итог</button><p class="b-note">Просмотр</p>';
    if (!cutItems.length && !cutDone) html += '<p class="b-note">На этот день резать нечего — или день ещё считается.</p>';
    cutItems.forEach(function (it) { html += paintCutRow(it, !!cutDone); });
    if (cutSession.active && !cutDone) {
      html += '<button type="button" class="b-btn b-btn--main" data-act="pr-cut-finish" style="margin-top:12px">Завершить нарезку</button>';
    }
    sh().dock("");
    sh().main(html);
    tickCut();
  }

  function cutProgressHtml() {
    var lib = root.BoinyaCutProgress;
    if (!lib || !cutItems.length) return "";
    var r = lib.summarize(cutItems);
    var html = '<div class="nx-prog">';
    html += '<div class="nx-bar" role="img" aria-label="' + r.total + ' процентов"><span style="width:' + r.total + '%"></span></div>';
    html += '<p class="nx-prog__pct">' + r.total + "%</p>";
    html += "</div>";
    return html;
  }

  function tickCut() {
    if (cutSession.timer) clearInterval(cutSession.timer);
    cutSession.timer = null;
    if (!cutSession.active || seg !== "cut") return;
    cutSession.timer = setInterval(function () {
      var el = document.getElementById("nxCutTimer");
      if (!el || !cutSession.active) return;
      el.textContent = formatElapsed(Date.now() - cutSession.startedAt);
    }, 1000);
  }

  function currentDay(id, kind) {
    var el = document.getElementById(id);
    var day = el && el.value;
    if (day) rememberDay(kind, day);
    return day || dayOf(kind);
  }

  function liveSeg(ticket, want) {
    return ticket === showTicket && seg === want;
  }

  function warmFresh(box, day) {
    return !!(box && box.day === day && box.res && Date.now() - box.at < 20000);
  }

  /* Три экрана Цеха качаются вместе при входе, без смены подвкладки и без отрисовки. */
  function warm() {
    var get = api() && api().apiGet;
    if (!get) return;
    /* multi-day-cut-h1: слоты недели для resolveCehSmartDay_ (стык недель → Будущая, не Пн листа). */
    get({ action: "getWeekDayCounts" }, { timeoutMs: 12000, cacheTtlMs: 20000 }).then(function (res) {
      if (res && Array.isArray(res.items)) cehDayCounts = res.items;
    }).catch(function () {});
    var cutDay = dayOf("cut");
    var opsDay = dayOf("route");
    if (!warmFresh(warmCut, cutDay)) {
      get({ action: "getCutting", day: cutDay }, { timeoutMs: 28000, cacheTtlMs: 8000 }).then(function (res) {
        if (res) warmCut = { day: cutDay, res: res, at: Date.now() };
      }).catch(function () {});
    }
    if (!warmFresh(warmAsm, opsDay)) {
      get({ action: "getAssembly", day: opsDay }, { timeoutMs: 22000, cacheTtlMs: 15000 }).then(function (res) {
        if (res) warmAsm = { day: opsDay, res: res, at: Date.now() };
      }).catch(function () {});
    }
    if (!warmFresh(warmCour, opsDay)) {
      get({ action: "getCourier", day: opsDay }, { timeoutMs: 22000, cacheTtlMs: 15000 }).then(function (res) {
        if (res) warmCour = { day: opsDay, res: res, at: Date.now() };
      }).catch(function () {});
    }
    get({ action: "listWarehouses" }, { timeoutMs: 12000, cacheTtlMs: 15000 }).catch(function () {});
  }

  function takeCutPayload(res, day) {
    // ceh-cut-finish-h1: completion из D1 переживает перезаход/F5
    cutDate = (res && res.date) || cutDate;
    cutCutter = (res && res.cutter && (res.cutter.id || res.cutter.name)) ? res.cutter : null;
    if (res && res.completion) {
      cutDone = res.completion;
      cutItems = ((res.items && res.items.length) ? res.items : (cutDone.items || [])).slice();
      cutSession.active = false;
      cutSession.day = "";
      cutSession.startedAt = 0;
      return;
    }
    var session = (res && res.session) || {};
    var items = (res && res.items) || [];
    items.forEach(function (it) {
      it.laid = flagOn(it.laid);
      it.done = flagOn(it.done);
      it.outNext = flagOn(it.outNext);
    });
    applyCutLocal(items);
    cutItems = items;
    sortCut();
    if (session.finished && !session.active) {
      cutDone = {
        day: day,
        elapsedMs: Number(session.elapsedMs) || 0,
        count: cutItems.length,
        items: cutItems.slice(),
        finishedAt: session.at || session.finishedAt || ""
      };
      cutSession.active = false;
      cutSession.day = "";
      cutSession.startedAt = 0;
      return;
    }
    cutDone = null;
    var active = !!session.active && (!session.day || String(session.day) === String(day));
    var started = Number(session.startedAt) || 0;
    if (active && (!started || Date.now() - started > 12 * 3600 * 1000)) started = Date.now();
    cutSession.active = active;
    cutSession.startedAt = active ? started : 0;
    cutSession.day = active ? day : "";
  }

  async function loadCut(ticket, attempt) {
    if (ticket == null) ticket = showTicket;
    attempt = Number(attempt) || 0;
    var day = currentDay("nxCutDay", "cut");
    cutExtraDays = loadExtraDays("cut");
    var dayList = selectedOpsDays(day, "cut");
    var warmKey = dayList.join("|");
    if (dayList.length === 1 && warmFresh(warmCut, day)) {
      var cached = warmCut.res;
      // ceh-pack-h1.8: calendar-stub в warm не считаем готовыми данными.
      if (!(cached && cached.fromCalendar && !cached.fromGas && !cached.fromOrders)) {
        takeCutPayload(cached, day);
        if (liveSeg(ticket, "cut")) paintCut();
        return;
      }
    }
    if (liveSeg(ticket, "cut") && !cutItems.length && !cutDone) {
      sh().main(segBar() + dayField("nxCutDay", day) + sh().skeleton(3));
    }
    var res = null;
    try {
      /* multi-day-cut-h1: параллельно getCutting по выбранным дням, сумма объёмов. */
      var parts = await Promise.all(dayList.map(function (d) {
        return api().apiGet(
          { action: "getCutting", day: d },
          { timeoutMs: 28000, cacheTtlMs: attempt ? 0 : 8000 }
        );
      }));
      res = parts[0] || null;
      if (dayList.length > 1 && wl() && wl().mergeCutItemsByName_) {
        var mergedItems = wl().mergeCutItemsByName_(parts.map(function (p) { return (p && p.items) || []; }));
        res = Object.assign({}, res || { status: "success" }, { items: mergedItems, multiDays: dayList.slice() });
      }
    } catch (e) {
      if (liveSeg(ticket, "cut")) {
        sh().toast("Не обновилось");
        paintCut();
      }
      return;
    }
    if (res && res.fromCalendar && !res.fromGas && !res.fromOrders && dayList.length === 1) {
      // ceh-pack-h1.8 + ceh-pack-h1.23: stub не кладём в warm; ретрай, иначе экран пустой.
      if (liveSeg(ticket, "cut")) sh().toast("Считаю нарезку…");
      if (attempt < 4 && liveSeg(ticket, "cut")) {
        setTimeout(function () {
          if (liveSeg(ticket, "cut")) loadCut(ticket, attempt + 1);
        }, 1200 + attempt * 800);
      } else if (liveSeg(ticket, "cut")) {
        takeCutPayload(res, day);
        paintCut();
      }
      return;
    }
    if (res && dayList.length === 1) warmCut = { day: day, res: res, at: Date.now() };
    else if (res) warmCut = { day: warmKey, res: res, at: Date.now() };
    takeCutPayload(res, day);
    if (liveSeg(ticket, "cut")) paintCut();
  }

  function findCut(key) {
    for (var i = 0; i < cutItems.length; i++) if (cutKey(cutItems[i]) === key) return cutItems[i];
    return null;
  }

  async function persistCut(it, patch) {
    var day = currentDay("nxCutDay", "cut");
    if (!day || !it) return false;
    if (patch && patch.surplus !== undefined && !isChewCut_(it)) {
      if (patch.laid === undefined && patch.done === undefined && patch.outNext === undefined) return false;
      patch = Object.assign({}, patch);
      delete patch.surplus;
    }
    var prevFlag = cutFlags[cutKey(it)];
    var flagBefore = prevFlag ? {
      laid: prevFlag.laid,
      done: prevFlag.done,
      outNext: prevFlag.outNext,
      surplus: prevFlag.surplus,
      ts: prevFlag.ts
    } : null;
    rememberCut(it, patch);
    var params = { action: "updateCutting", day: day, row: String(it.row || ""), _: String(Date.now()) };
    if (it.name) params.name = it.name;
    if (patch.laid !== undefined) params.laid = patch.laid ? "true" : "false";
    if (patch.done !== undefined) params.done = patch.done ? "true" : "false";
    if (patch.outNext !== undefined) params.outNext = patch.outNext ? "true" : "false";
    if (patch.surplus !== undefined) params.surplus = String(patch.surplus);
    var ok = false;
    try {
      var res = await api().apiGet(params, { timeoutMs: 22000, cacheTtlMs: 0 });
      if (res && (res.status === "success" || res.optimistic || res.wrote)) ok = true;
    } catch (eGet) {}
    if (!ok) {
      try {
        var body = { action: "updateCutting", day: day, row: Number(it.row) || it.row, name: it.name || "" };
        if (patch.laid !== undefined) body.laid = !!patch.laid;
        if (patch.done !== undefined) body.done = !!patch.done;
        if (patch.outNext !== undefined) body.outNext = !!patch.outNext;
        if (patch.surplus !== undefined) body.surplus = patch.surplus;
        var post = await api().apiPost(body);
        if (post && post.status !== "error") ok = true;
      } catch (ePost) {}
    }
    if (!ok) {
      if (patch.laid !== undefined) it.laid = !patch.laid;
      if (patch.done !== undefined) it.done = !patch.done;
      if (patch.outNext !== undefined) it.outNext = !patch.outNext;
      if (flagBefore) cutFlags[cutKey(it)] = flagBefore;
      else delete cutFlags[cutKey(it)];
      sh().toast("Не закрепилось, вернул как было");
    }
    return ok;
  }

  function cutterLineHtml() {
    var who = cutCutter && (cutCutter.name || cutCutter.id) ? (cutCutter.name || cutCutter.id) : "не выбран";
    return '<p class="b-note">Сегодня режет ' + esc(who) + ' · <button type="button" class="nx-link" data-act="pr-cutter">Сменить</button></p>';
  }

  function needCutterAsk_(cutter) {
    return !(cutter && (String(cutter.id || "").trim() || String(cutter.name || "").trim()));
  }

  function cutVolumes_(items) {
    var G = 0;
    var P = 0;
    (items || []).forEach(function (it) {
      var dry = Number(it && it.dry) || 0;
      var unit = String((it && it.unit) || "");
      if (unit === "шт") P += dry;
      else G += dry;
    });
    return { G: G, P: P };
  }

  function cutterWage_(G, P, N) {
    var lib = root.BoinyaFormulas;
    if (lib && lib.formulaParts_) return lib.formulaParts_({ G: G, P: P, N: N }).wage;
    var wage = 2.5 * (Number(G) || 0) / 100 + 0.5 * (Number(P) || 0) + 3 * (Number(N) || 0);
    return Math.round(wage * 100) / 100;
  }

  /* ceh-pack-h1.12: нарезчику только нарезка (без 3×N); сборщику только сборка 3×N. Ставки те же. */
  /* ceh-pack-h1.12b: N сборщика = число «Собран» (сервер), не все доставки дня. */
  function cutOnlyWage_(G, P) {
    var lib = root.BoinyaFormulas;
    if (lib && lib.formulaParts_) return lib.formulaParts_({ G: G, P: P, N: 0 }).cut;
    return cutterWage_(G, P, 0);
  }

  function assemblyOnlyWage_(N) {
    var lib = root.BoinyaFormulas;
    if (lib && lib.formulaParts_) return lib.formulaParts_({ G: 0, P: 0, N: N }).assembly;
    return Math.round(3 * (Number(N) || 0) * 100) / 100;
  }

  function askStaffPerson_(title, hint) {
    return api().apiGet({ action: "listCuttingStaff" }, { timeoutMs: 12000, cacheTtlMs: 0 }).catch(function () {
      return null;
    }).then(function (staff) {
      staff = staff || {};
      var people = Array.isArray(staff.people) ? staff.people.slice() : [];
      var def = staff.defaultCutter || {};
      var defId = String(def.id || "");
      if (!people.length && (defId || def.name)) {
        people = [{ id: defId, name: def.name || "Сотрудник" }];
      }
      if (defId && !people.some(function (p) { return String(p.id || "") === defId; })) {
        people.unshift({ id: defId, name: def.name || defId });
      }
      if (!people.length) {
        return new Promise(function (resolve) {
          cutterWait = resolve;
          sh().openSheet({
            title: title,
            html: '<p class="b-note">Список сотрудников пуст. Впишите имя.</p>' +
              '<label class="b-field"><span class="b-note">Имя</span><input class="b-field__input" id="nxCutterManual" placeholder="Имя"></label>' +
              '<button type="button" class="b-btn b-btn--main" data-act="pr-cutter-ok" style="margin-top:12px">Это он</button>',
            onClose: function () {
              if (!cutterWait) return;
              var done = cutterWait;
              cutterWait = null;
              done(null);
            }
          });
        });
      }
      var opts = people.map(function (p) {
        var id = String(p.id || "");
        var on = id && id === defId ? " selected" : "";
        return '<option value="' + esc(id) + '"' + on + ">" + esc(p.name || id) + "</option>";
      }).join("");
      return new Promise(function (resolve) {
        cutterWait = resolve;
        sh().openSheet({
          title: title,
          html: '<p class="b-note">' + esc(hint || "Один раз на этот день.") + "</p>" +
            '<label class="b-field"><span class="b-note">Сотрудник</span><select class="b-field__input" id="nxCutterPick">' + opts + "</select></label>" +
            '<button type="button" class="b-btn b-btn--main" data-act="pr-cutter-ok" style="margin-top:12px">Это он</button>',
          onClose: function () {
            if (!cutterWait) return;
            var done = cutterWait;
            cutterWait = null;
            done(null);
          }
        });
      });
    });
  }

  function askCutter() {
    return askStaffPerson_("Кто сегодня режет?", "Один раз на этот день. По умолчанию тот, кто назначен нарезчиком на месяц.");
  }

  async function saveCutter(day, picked) {
    var vol = cutVolumes_(cutItems);
    // ceh-pack-h1.12: N=0 — в ЗП нарезчика не входит 3×доставки (это сборка).
    var N = 0;
    var res = null;
    try {
      res = await api().apiGet({
        action: "saveCuttingCutter",
        day: day,
        cutterId: picked.id || "",
        cutterName: picked.name || "",
        G: String(vol.G),
        P: String(vol.P),
        N: String(N),
        _: String(Date.now())
      }, { timeoutMs: 20000, cacheTtlMs: 0 });
    } catch (e) { res = null; }
    if (!res || res.status !== "success") return null;
    return {
      id: (res.cutter && res.cutter.id) || picked.id || "",
      name: (res.cutter && res.cutter.name) || picked.name || "",
      iso: res.iso || "",
      wage: res.wage != null ? res.wage : cutOnlyWage_(vol.G, vol.P),
      G: vol.G,
      P: vol.P,
      N: N
    };
  }

  function askAssembler() {
    // ceh-pack-h1.12
    return askStaffPerson_("Кто сегодня собирает?", "Один раз на этот день. По умолчанию тот, кто назначен нарезчиком-сборщиком на месяц.");
  }

  async function saveAssembler(day, picked) {
    // ceh-pack-h1.12b: N считает сервер по отметкам «Собран», клиентский deliveriesOfDay_ не шлём.
    var res = null;
    try {
      res = await api().apiGet({
        action: "saveAssemblyAssembler",
        day: day,
        assemblerId: picked.id || "",
        assemblerName: picked.name || "",
        _: String(Date.now())
      }, { timeoutMs: 20000, cacheTtlMs: 0 });
    } catch (e) { res = null; }
    if (!res || res.status !== "success") return null;
    var N = res.N != null ? Number(res.N) || 0 : 0;
    return {
      id: (res.assembler && res.assembler.id) || picked.id || "",
      name: (res.assembler && res.assembler.name) || picked.name || "",
      iso: res.iso || "",
      wage: res.wage != null ? res.wage : assemblyOnlyWage_(N),
      N: N
    };
  }

  function needAssemblerAsk_(who) {
    return !(who && (String(who.id || "").trim() || String(who.name || "").trim()));
  }

  function assemblerLineHtml() {
    var who = asmAssembler && (asmAssembler.name || asmAssembler.id) ? (asmAssembler.name || asmAssembler.id) : "не выбран";
    var wageTxt = "";
    if (asmAssembler && asmAssembler.wage != null) {
      wageTxt = " · ЗП " + esc(String(asmAssembler.wage)) + " р (" + esc(String(asmAssembler.N != null ? asmAssembler.N : 0)) + "×3)";
    }
    // ceh-pack-h1.12 / .12b: выбор «кто сегодня собирает» + ЗП по «Собран».
    return '<p class="b-note">Сегодня собирает ' + esc(who) + wageTxt + ' · <button type="button" class="nx-link" data-act="pr-assembler">Сменить</button></p>';
  }

  async function startCut() {
    var day = currentDay("nxCutDay", "cut");
    if (!day) { sh().toast("Сначала выберите день"); return; }
    if (!cutItems.length) { sh().toast("Нечего резать"); return; }
    if (needCutterAsk_(cutCutter)) {
      var picked = await askCutter();
      if (!picked || (!picked.id && !picked.name)) {
        sh().toast("Нарезка не начата");
        return;
      }
      var saved = await saveCutter(day, picked);
      if (!saved) {
        sh().toast("Не записалось, кто режет");
        return;
      }
      cutCutter = saved;
    }
    var startedAt = Date.now();
    try {
      var res = await api().apiGet({ action: "startCuttingSession", day: day, startedAt: startedAt }, { timeoutMs: 20000, cacheTtlMs: 0 });
      var session = (res && res.session) || { active: true, startedAt: startedAt };
      cutSession.startedAt = Number(session.startedAt) || startedAt;
    } catch (e) {
      cutSession.startedAt = startedAt;
    }
    cutSession.active = true;
    cutSession.day = day;
    sh().toast("Нарезка началась — видно всем");
    paintCut();
  }

  async function finishCut() {
    var day = currentDay("nxCutDay", "cut");
    if (!day) { sh().toast("Выберите день"); return; }
    if (!cutSession.active) { sh().toast("Сначала нажмите «Начать нарезку»."); return; }
    var pending = cutItems.filter(function (x) { return !x.done; });
    var ready = [];
    var missing = [];
    if (pending.length) {
      for (var i = 0; i < pending.length; i++) {
        var it = pending[i];
        var ans = await sh().choice({
          title: "Позиция: " + shownProduct_(it.name),
          text: "Есть в наличии и заготовлена?",
          options: [
            { label: "Да, заготовлена", value: "ready" },
            { label: "Нет в наличии", value: "missing" },
            { label: "Отмена", value: "cancel" }
          ]
        });
        if (ans == null || ans === "cancel") { sh().toast("Отменено"); return; }
        if (ans === "ready") ready.push({ row: it.row, name: it.name });
        else missing.push({ row: it.row, name: it.name });
      }
    } else {
      var ok = await sh().confirm({ title: "Завершить нарезку", text: "Все позиции уже отмечены. Завершить нарезку?", ok: "Завершить" });
      if (!ok) return;
    }
    var cutSnap = cutItems.map(function (x) { return { done: !!x.done, laid: !!x.laid }; });
    ready.forEach(function (r) {
      cutItems.forEach(function (x) {
        if ((r.name && String(x.name) === String(r.name)) || Number(x.row) === Number(r.row)) {
          x.done = true;
          x.laid = true;
        }
      });
    });
    var flags = rt().cuttingFlags(cutItems);
    var readyRows = ready.map(function (r) { return r.row; }).join(",");
    var miss = rt().missingEnc(missing);
    var elapsed = cutSession.startedAt ? (Date.now() - cutSession.startedAt) : 0;
    sh().toast("Завершаю…");
    var res = null;
    try {
      res = await api().apiGet({
        action: "finishCutting", day: day, elapsed: elapsed, flags: flags, readyRows: readyRows, missing: miss
      }, { timeoutMs: 45000, cacheTtlMs: 0 });
    } catch (e1) {}
    if (!res || res.status !== "success") {
      var ticket = "f" + Date.now() + "_" + Math.floor(Math.random() * 1e6);
      try {
        await api().apiPost({
          action: "prepareFinishCutting",
          ticket: ticket,
          day: day,
          ready: ready,
          missing: missing,
          items: cutItems.map(function (it) {
            return { row: it.row, done: !!it.done, laid: !!it.laid, outNext: !!it.outNext, surplus: Number(it.surplus) || 0 };
          }),
          elapsed: elapsed
        });
      } catch (ePrep) {}
      await new Promise(function (r) { setTimeout(r, 500); });
      try {
        res = await api().apiGet({ action: "finishCutting", ticket: ticket, day: day, elapsed: elapsed, flags: flags }, { timeoutMs: 30000, cacheTtlMs: 0 });
      } catch (e2) {}
    }
    if (!res || res.status !== "success") {
      cutItems.forEach(function (x, idx) {
        if (!cutSnap[idx]) return;
        x.done = cutSnap[idx].done;
        x.laid = cutSnap[idx].laid;
      });
      paintCut();
      sh().toast("Не закрепилось, вернул как было");
      return;
    }
    cutSession.active = false;
    cutDone = res.completion || {
      day: day,
      elapsedMs: elapsed,
      count: cutItems.length,
      items: cutItems.slice()
    };
    cutDetail = false;
    if (missing.length) sh().toast("Дефицит отмечен");
    else sh().toast("Нарезка завершена за " + formatElapsed(elapsed));
    paintCut();
  }

  /* Те же живые жевалки, что уйдут в план нарезки: карточки сборки, без переноса. */
  function asmChewRollup(clients) {
    var cut = root.BoinyaCutFrac;
    if (!cut || !cut.isChew || !cut.phrase) return "";
    var groups = {};
    var orderKeys = [];
    (clients || []).forEach(function (c) {
      if (!c || c.skipAssemble) return;
      (viewBasket(c) || []).forEach(function (it) {
        if (!cut.isChew(it)) return;
        var nm = prettyName(it.name || it.main || "");
        var word = cut.phrase(it) || "";
        var n = Number(itemAmount_(it)) || 0;
        if (!nm || !(n > 0)) return;
        var key = nm + "\n" + word;
        if (!groups[key]) {
          groups[key] = { name: nm, word: word, n: 0 };
          orderKeys.push(key);
        }
        groups[key].n += n;
      });
    });
    if (!orderKeys.length) return "";
    var text = orderKeys.map(function (k) {
      var g = groups[k];
      return g.word ? (g.name + " " + g.word + " " + g.n + " шт") : (g.name + " " + g.n + " шт");
    }).join(", ");
    return '<p class="b-note">Жевалки: ' + esc(text) + "</p>";
  }

  function dressuraBlock(clients) {
    var mix = root.BoinyaCrumbMix;
    if (!mix || !mix.dressuraSummary || !mix.dressuraSummaryHtml) return "";
    var basket = [];
    (clients || []).forEach(function (c) {
      (c && c.basket || []).forEach(function (it) { basket.push(it); });
    });
    var html = mix.dressuraSummaryHtml(mix.dressuraSummary(basket, prettyName));
    if (!html) return "";
    return '<p class="b-lbl">Дрессура</p>' + html;
  }

  function basketForPacks(basket, printed) {
    if (!printed) return basket || [];
    return (basket || []).filter(function (it) {
      var name = String((it && (it.name || it.main)) || "");
      var cat = String((it && it.cat) || "").toLowerCase();
      if (cat === "chew" || cat === "chews") return false;
      if (eng() && eng().isPieceSkuName && eng().isPieceSkuName(name)) return false;
      return true;
    });
  }

  function localPacks(basket, printed) {
    var fn = price() && price().buildAssemblyPacksLocal;
    if (!fn) return [];
    return fn(basketForPacks(basket, printed), packOn) || [];
  }

  function asmNick(c, part) {
    var names = c && c.dogNames;
    var n = "";
    if (names && typeof names === "object") n = String(names[part] || names[String(part)] || "").trim();
    if (!n && Number(c && c.dogPart) === Number(part)) n = String(c.dogName || "").trim();
    if (!n && !part) n = String((c && c.dogName) || "").trim();
    if (n === "Собака 1" || n === "Собака 2" || n === "Собака " + part) n = "";
    return n;
  }

  function asmTitle(c) {
    var packs = root.BoinyaAsmPacks;
    var face = packs && packs.pointLabel && packs.pointLabel(c);
    var owner = face || (c && (c.ownerName || c.name)) || "";
    owner = String(owner).replace(/\s*[·•#]\s*2\s*$/i, "").trim();
    var part = Number(c && c.dogPart) || 0;
    var nick = asmNick(c, part || 1);
    if (part === 1 || part === 2) {
      var head = "Собака " + part + (nick ? " (" + nick + ")" : "");
      return owner + ", " + head;
    }
    if (nick && nick !== owner) return owner + ", " + nick;
    return (c && (c.displayName || c.name)) || "";
  }

  function dryRawKg_(grams, coef) {
    var c = Number(coef) || 0.2;
    var g = Number(grams);
    if (!isFinite(g) || g < 0) g = 0;
    return Math.round((g / 1000 / c) * 100) / 100;
  }

  function dryWeightsHtml() {
    var rows = (asm && asm.dryWeights) || [];
    if (!rows.length) return "";
    // ceh-pack-h1.27: по умолчанию компактная строка, по нажатию — ввод.
    if (!dryOpen) {
      return '<article class="b-card" style="margin-top:12px">' +
        '<button type="button" class="b-btn b-btn--sec" data-act="pr-dry-toggle" style="width:100%">Вес после сушки · ' +
        rows.length + " поз.</button></article>";
    }
    var html = '<article class="b-card" style="margin-top:12px"><p class="b-lbl">Вес после сушки' +
      ' · <button type="button" class="nx-link" data-act="pr-dry-toggle">Свернуть</button></p>' +
      '<p class="b-note">Граммы сухого продукта. Сырьё = вес ÷ коэффициент усушки. Пустое поле — считаем по плану.</p>';
    rows.forEach(function (row) {
      var key = String(row.key || "");
      var fact = row.factDryG;
      var shown = fact != null && fact !== "" ? String(fact) : "";
      var plan = Number(row.planDryG) || 0;
      var coef = Number(row.coef) || 0.2;
      var raw = shown === "" ? dryRawKg_(plan, coef) : dryRawKg_(shown, coef);
      html += '<label class="b-field" style="margin-top:10px"><span class="b-note">' + esc(row.name || key) +
        "</span><input class=\"b-field__input\" inputmode=\"numeric\" data-dry=\"" + esc(key) +
        "\" value=\"" + esc(shown) + "\" placeholder=\"граммы\"></label>";
      html += '<p class="b-note">План ' + esc(String(plan)) + " г · коэф " + esc(String(coef)) +
        " · сырьё " + esc(String(raw)) + " кг" + (shown === "" ? " по плану" : "") + "</p>";
      html += '<button type="button" class="b-btn b-btn--sec" data-act="pr-dry-save" data-k="' + esc(key) + '">Сохранить вес</button>';
    });
    return html + "</article>";
  }

  async function saveAsmDry(key) {
    var day = currentDay("nxAsmDay", "pack");
    var rows = (asm && asm.dryWeights) || [];
    var row = null;
    for (var i = 0; i < rows.length; i++) if (String(rows[i].key) === String(key)) row = rows[i];
    if (!row || !day) return;
    var input = document.querySelector('input[data-dry="' + String(key).replace(/"/g, "") + '"]');
    var raw = input ? String(input.value || "").trim() : "";
    var prev = row.factDryG;
    if (raw === "") row.factDryG = null;
    else if (/[.,]/.test(raw) || !/^\d+$/.test(raw)) {
      sh().toast(/[.,]/.test(raw) ? "Только целые граммы" : "Нужны граммы");
      if (input) input.value = prev != null && prev !== "" ? String(prev) : "";
      return;
    } else {
      var g = Number(raw);
      if (!isFinite(g) || g < 1) {
        sh().toast("Нужны граммы");
        if (input) input.value = prev != null && prev !== "" ? String(prev) : "";
        return;
      }
      row.factDryG = g;
    }
    row.fromFact = row.factDryG != null;
    row.rawKg = dryRawKg_(row.factDryG != null ? row.factDryG : row.planDryG, row.coef);
    paintAsm();
    try {
      var res = await api().apiPost({
        action: "saveAssemblyDry",
        day: day,
        key: row.key,
        name: row.name || "",
        coef: row.coef,
        dryG: raw
      });
      if (!res || res.status !== "success") throw new Error("save");
      sh().toast(raw === "" ? "Вес снят, снова план" : "Вес после сушки сохранён");
    } catch (e) {
      row.factDryG = prev;
      row.fromFact = prev != null && prev !== "";
      row.rawKg = dryRawKg_(row.fromFact ? prev : row.planDryG, row.coef);
      sh().toast("Не закрепилось, вернул как было");
      paintAsm();
    }
  }

  function paintAsm() {
    var day = dayOf("pack");
    var html = segBar() + dayField("nxAsmDay", day);
    html += assemblerLineHtml();
    html += '<button type="button" class="b-btn b-btn--sec" data-act="pr-asm-reload" style="margin-top:8px">Посчитать пакеты</button>';
    html += dryWeightsHtml();
    var res = asm;
    if (!res || !(res.clients || []).length) {
      html += '<p class="b-note">Нет клиентов на сборку.</p>';
      sh().main(html);
      return;
    }
    var clients = (res.clients || []).slice().sort(function (a, b) {
      var d = (a.assembled ? 1 : 0) - (b.assembled ? 1 : 0);
      if (d) return d;
      return String(a.name || "").localeCompare(String(b.name || ""), "ru");
    });
    var dateIso = res.dateIso || res.date || "";
    var packsApi = root.BoinyaAsmPacks;
    if (packsApi && packsApi.collapse) clients = packsApi.collapse(clients, dateIso);
    else if (packsApi) clients = packsApi.dedupe(clients, dateIso);
    var pending = clients.filter(function (c) { return !c.assembled; });
    var order = ["маленький", "средний", "большой", "целое", "крафт"];
    var tallied = packsApi ? packsApi.tally(pending, function (c) { return localPacks(c.basket, c.printed); }, dateIso) : null;
    var totals = {};
    order.forEach(function (k) { totals[k] = tallied ? (tallied.totals[k] || 0) : 0; });
    if (!tallied) {
      pending.forEach(function (c) {
        localPacks(c.basket, c.printed).forEach(function (p) {
          var k = p.counterKey;
          if (!k || k === "крафт") return;
          totals[k] = (totals[k] || 0) + (Number(p.bags) || 0);
        });
      });
    }
    var tallyRows = tallied ? tallied.rows : [];
    function rowKeyOf(c) {
      if (!packsApi || !c) return "";
      return packsApi.ownerKey(c) + "#" + String(Number(c.dogPart) || 0) + "#" + String(c.name || "").toUpperCase();
    }
    function rowOf(c) {
      var i;
      var want = rowKeyOf(c);
      for (i = 0; i < tallyRows.length; i++) {
        if (tallyRows[i].client === c) return tallyRows[i];
        if (want && rowKeyOf(tallyRows[i].client) === want) return tallyRows[i];
      }
      return null;
    }
    var enabledTotal = 0;
    order.forEach(function (k) { if (packOn[k] !== false) enabledTotal += totals[k] || 0; });
    var doneN = clients.filter(function (c) { return c.assembled; }).length;
    if (asmDetail) html += '<button type="button" class="nx-link" data-act="pr-asm-back">← Итог</button>';
    if (doneN === clients.length && clients.length && !asmDetail) {
      html += '<article class="b-card" style="margin-top:12px"><p class="b-li__title" style="margin:0">Сборка завершена</p>' +
        '<p class="b-note">Клиентов: ' + clients.length + ", пакетов: " + enabledTotal + "</p>" +
        '<p class="b-note">Все собраны</p>' +
        '<button type="button" class="b-btn b-btn--sec" data-act="pr-asm-more">Подробнее</button></article>';
      sh().main(html);
      return;
    }
    html += '<article class="b-card" style="margin-top:12px"><p class="b-lbl">Форматы пакетов</p><div class="nx-counters">';
    order.forEach(function (k) {
      if (!(totals[k] > 0) && packOn[k] !== false) return;
      html += '<button type="button" class="nx-count' + (packOn[k] === false ? " nx-dim" : "") + '" data-act="pr-pack" data-k="' + esc(k) + '"><b>' + (totals[k] || 0) + "</b><span>" + esc(k) + "</span></button>";
    });
    html += "</div>";
    html += '<p class="b-note">Итого пакетов: ' + enabledTotal + ", собрано " + doneN + " / " + clients.length + "</p>";
    html += asmChewRollup(clients);
    html += dressuraBlock(pending);
    html += "</article>";
    clients.forEach(function (c) {
      var row = rowOf(c);
      var by = {};
      if (row) {
        Object.keys(row.by || {}).forEach(function (k) {
          if (packOn[k] === false) return;
          by[k] = row.by[k];
        });
      } else {
        localPacks(c.basket, c.printed).forEach(function (p) {
          if (packOn[p.counterKey] === false || p.counterKey === "крафт") return;
          by[p.counterKey] = (by[p.counterKey] || 0) + (Number(p.bags) || 0);
        });
      }
      var bags = 0;
      Object.keys(by).forEach(function (k) { bags += Number(by[k]) || 0; });
      var summary = order.filter(function (k) { return by[k] > 0; }).map(function (k) { return by[k] + " " + k; }).join(", ") || "—";
      var lines = basketLinesHtml(viewBasket(c), { note: c.note, role: "asm" });
      lines = lines ? '<div class="b-note mix-list">' + lines + "</div>" : '<p class="b-note">Пустой состав</p>';
      var topLabels = c.cutItemLabels;
      if (typeof topLabels === "string") topLabels = topLabels.split("|").filter(Boolean);
      if (!Array.isArray(topLabels)) topLabels = [];
      var topUp = !c.assembled && (!!(c.topUp) || String(c.cutMode || "") === "partial") && topLabels.length;
      var plaque = c.assembled ? "собран" : (topUp ? "доложить" : "не собран");
      var pointFace = root.BoinyaAsmPacks && root.BoinyaAsmPacks.pointLabel && root.BoinyaAsmPacks.pointLabel(c);
      var pointAddr = pointFace && c.address ? '<p class="b-note">' + esc(c.address) + "</p>" : "";
      html += '<article class="b-card' + (c.assembled ? " nx-dim" : "") + '" style="margin-top:12px">' +
        '<label class="nx-check"><input type="checkbox" data-act="pr-asm" data-name="' + esc(asmTitle(c) || c.name || "") + '"' + (c.assembled ? " checked" : "") + "> " +
        esc(asmTitle(c)) + ", " + bags + " пак. " +
        '<span class="plaque ' + (c.assembled || topUp ? "plaque--gold" : "plaque--bad") + '">' + plaque + "</span>" +
        (c.printed ? ", пропечатано" : "") + "</label>" +
        pointAddr +
        (function () {
          var extra = "";
          try {
            var pay = root.BoinyaOrderPayload;
            if (pay && pay.headerNoteText) extra = pay.headerNoteText(c.note || "");
          } catch (eNote) { extra = ""; }
          return extra ? '<p class="b-note nx-extra-info">' + esc(extra) + "</p>" : "";
        })() +
        (topUp ? '<p class="b-note">Доложить: ' + esc(topLabels.join(", ")) + "</p>" : "") +
        '<label class="nx-check" style="margin-top:8px"><input type="checkbox" data-act="pr-print" data-name="' + esc(asmTitle(c) || c.name || "") + '"' + (c.printed ? " checked" : "") + '> Пропечатано <span class="b-note">(без лакомств)</span></label>' +
        lines +
        '<p class="b-note">Пакеты: ' + esc(summary) + (c.printed ? ", без лакомств" : "") + "</p></article>";
    });
    sh().main(html);
  }

  function takeAsmPayload(res) {
    if (!res || res.status !== "success") {
      asm = { clients: [] };
      return;
    }
    (res.clients || []).forEach(function (c) {
      var o = asmFlags[String(asmTitle(c) || c.name || "").toUpperCase()];
      if (!o) return;
      if (Date.now() - (o.ts || 0) > 1800000) return;
      if (o.assembled !== undefined) c.assembled = !!o.assembled;
      if (o.printed !== undefined) c.printed = !!o.printed;
    });
    asm = res;
    if (res.assembler && (res.assembler.id || res.assembler.name)) asmAssembler = res.assembler;
  }

  async function loadAsm(force, ticket) {
    if (ticket == null) ticket = showTicket;
    var day = currentDay("nxAsmDay", "pack");
    asmExtraDays = loadExtraDays("pack");
    var dayList = selectedOpsDays(day, "pack");
    var warmKey = dayList.join("|");
    if (asmDaySeen && asmDaySeen !== warmKey) asm = null;
    asmDaySeen = warmKey;
    if (force) asmDetail = false;
    if (!force && dayList.length === 1 && warmFresh(warmAsm, day)) {
      takeAsmPayload(warmAsm.res);
      if (liveSeg(ticket, "pack")) paintAsm();
      return;
    }
    if (liveSeg(ticket, "pack") && !asm) sh().main(segBar() + dayField("nxAsmDay", day) + sh().skeleton(3));
    var res = null;
    try {
      /* multi-day-cut-h1: сумма объёмов сборки по доп. дням. */
      var parts = await Promise.all(dayList.map(function (d) {
        var req = { action: "getAssembly", day: d };
        if (force) req.force = "1";
        return api().apiGet(req, { timeoutMs: 22000, cacheTtlMs: force ? 0 : 15000 });
      }));
      res = parts[0] || null;
      if (dayList.length > 1 && wl() && wl().mergeAsmClientsByName_) {
        var clients = wl().mergeAsmClientsByName_(parts.map(function (p) { return (p && p.clients) || []; }));
        res = Object.assign({}, res || { status: "success" }, { clients: clients, multiDays: dayList.slice() });
      }
    } catch (e) {
      if (liveSeg(ticket, "pack")) {
        sh().toast("Ошибка сети");
        paintAsm();
      }
      return;
    }
    if (res && !force) warmAsm = { day: dayList.length === 1 ? day : warmKey, res: res, at: Date.now() };
    if (!liveSeg(ticket, "pack")) return;
    takeAsmPayload(res);
    paintAsm();
  }

  function findAsm(name) {
    var list = (asm && asm.clients) || [];
    var want = String(name || "");
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].name || "") === want) return list[i];
      if (asmTitle(list[i]) === want) return list[i];
    }
    return null;
  }

  async function setAsmFlag(name, patch) {
    var c = findAsm(name);
    var day = currentDay("nxAsmDay", "pack");
    if (!c || !day) return;
    // ceh-pack-h1.12: перед первой сборкой дня — кто собирает.
    if (patch.assembled && needAssemblerAsk_(asmAssembler)) {
      var picked = await askAssembler();
      if (!picked || (!picked.id && !picked.name)) {
        sh().toast("Сборка без сборщика не отмечена");
        paintAsm();
        return;
      }
      var saved = await saveAssembler(day, picked);
      if (!saved) {
        sh().toast("Не записалось, кто собирает");
        paintAsm();
        return;
      }
      asmAssembler = saved;
    }
    var key = String(asmTitle(c) || c.name || "").toUpperCase();
    var prev = { assembled: !!c.assembled, printed: !!c.printed };
    if (patch.assembled !== undefined) c.assembled = !!patch.assembled;
    if (patch.printed !== undefined) c.printed = !!patch.printed;
    if (patch.assembled === false) asmDetail = true;
    asmFlags[key] = { assembled: c.assembled, printed: c.printed, ts: Date.now() };
    paintAsm();
    try { overlayCour(cour, (asm && asm.clients) || []); } catch (eOv) {}
    try {
      var body = patch.printed !== undefined
        ? { action: "setPrinted", day: day, client: c.name, matchKey: c.matchKey || "", printed: !!c.printed }
        : { action: "setAssembled", day: day, client: c.name, matchKey: c.matchKey || "", dogPart: c.dogPart || "", assembled: !!c.assembled };
      var res = await api().apiPost(body);
      if (!res || (res.status !== "success" && res.status !== "sent_opaque")) throw new Error("save");
      // ceh-pack-h1.12b: сервер вернул пересчитанные N/wage после setAssembled.
      if (patch.assembled !== undefined) {
        if (res && (res.wage != null || res.N != null || res.assembler)) {
          asmAssembler = Object.assign({}, asmAssembler || {}, {
            N: res.N != null ? Number(res.N) || 0 : (asmAssembler && asmAssembler.N) || 0,
            wage: res.wage != null ? res.wage : (asmAssembler && asmAssembler.wage) || 0
          });
          if (res.assembler) {
            if (res.assembler.id) asmAssembler.id = res.assembler.id;
            if (res.assembler.name) asmAssembler.name = res.assembler.name;
            if (res.assembler.iso) asmAssembler.iso = res.assembler.iso;
            if (res.assembler.N != null) asmAssembler.N = Number(res.assembler.N) || 0;
            if (res.assembler.wage != null) asmAssembler.wage = res.assembler.wage;
          }
        } else {
          try {
            var snapWage = await api().apiGet({ action: "getAssembly", day: day, force: "1", _: String(Date.now()) }, { timeoutMs: 12000, cacheTtlMs: 0 });
            if (snapWage && snapWage.assembler) asmAssembler = snapWage.assembler;
          } catch (eW) {}
        }
        paintAsm();
      }
      var whoAsm = asmTitle(c) || c.name;
      if (patch.printed !== undefined) sh().toast(c.printed ? ("Пропечатано без лакомств: " + whoAsm) : ("Печать сброшена: " + whoAsm));
      else {
        var wageHint = asmAssembler && asmAssembler.wage != null ? (" · ЗП " + asmAssembler.wage + " р") : "";
        sh().toast((c.assembled ? ("Собран: " + whoAsm) : ("Снято: " + whoAsm)) + wageHint);
      }
    } catch (e) {
      c.assembled = prev.assembled;
      c.printed = prev.printed;
      asmFlags[key] = { assembled: c.assembled, printed: c.printed, ts: Date.now() };
      try { overlayCour(cour, (asm && asm.clients) || []); } catch (eOv2) {}
      sh().toast("Не закрепилось, вернул как было");
      paintAsm();
    }
  }

  function asmDogs(list, dateIso) {
    var api = root.BoinyaAsmPacks;
    if (api && api.collapse) return api.collapse(list || [], dateIso || "");
    return list || [];
  }

  function overlayCour(list, asmClients) {
    var lib = root.BoinyaCourierAsm;
    if (!lib || !list) return list;
    lib.apply(list, asmDogs(asmClients), { localFlags: asmFlags });
    return list;
  }

  function courBadge(c) {
    var lib = root.BoinyaCourierAsm;
    if (lib) return lib.badgeText(c);
    return c && c.assembled ? "собран" : "не собран";
  }

  function stopCourAsmPoll() {
    if (courAsmPoll) {
      clearInterval(courAsmPoll);
      courAsmPoll = null;
    }
  }

  function pauseBackground() {
    stopCourAsmPoll();
    if (cutSession.timer) {
      clearInterval(cutSession.timer);
      cutSession.timer = null;
    }
  }

  function resumeBackground() {
    if (seg === "route") startCourAsmPoll();
    if (seg === "cut" && cutSession.active) tickCut();
  }

  function startCourAsmPoll() {
    if (courAsmPoll) return;
    courAsmPoll = setInterval(function () {
      if (seg !== "route" || (typeof document !== "undefined" && document.hidden)) return;
      refreshCourAsm();
    }, 12000);
  }

  async function refreshCourAsm() {
    if (courAsmBusy || seg !== "route") return;
    var day = (cour && cour._day) || currentDay("nxCourDay", "route");
    if (!day || !cour || !cour.length) return;
    var lib = root.BoinyaCourierAsm;
    if (!lib) return;
    courAsmBusy = true;
    try {
      var res = await api().apiGet(
        { action: "getAssembly", day: day },
        { timeoutMs: 7000, cacheTtlMs: 8000 }
      );
      if (seg !== "route" || !res || res.status !== "success" || !Array.isArray(res.clients)) return;
      if (String(cour._day || "") !== String(day)) return;
      var before = lib.sig(cour);
      overlayCour(cour, asmDogs(res.clients, res.dateIso || res.date || ""));
      if (lib.sig(cour) === before) return;
      readDepot();
      paintRoute();
    } catch (eR) {}
    finally { courAsmBusy = false; }
  }

  function telHref(phone) {
    var raw = String(phone || "").replace(/[^\d+]/g, "");
    if (!raw) return "";
    var d = raw.replace(/\D/g, "");
    if (!d) return "";
    if (d.indexOf("375") === 0) return "tel:+" + d;
    if (d.indexOf("80") === 0) return "tel:+375" + d.slice(2);
    if (d.length === 9) return "tel:+375" + d;
    return "tel:+" + d;
  }

  function inTelegram() {
    var tg = root.Telegram && root.Telegram.WebApp;
    if (!tg) return false;
    if (String(tg.initData || "")) return true;
    var platform = String(tg.platform || "");
    return !!platform && platform !== "unknown";
  }

  function copyPhone(text) {
    var s = String(text || "");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(s).catch(function () { fallbackCopy(s); });
    }
    fallbackCopy(s);
    return Promise.resolve();
  }

  function fallbackCopy(s) {
    try {
      var ta = document.createElement("textarea");
      ta.value = s;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    } catch (e) {}
  }

  function dialPhone(raw, ev) {
    var href = telHref(raw);
    if (!href) return;
    if (!inTelegram()) return;
    if (ev && ev.preventDefault) ev.preventDefault();
    var opened = null;
    try { opened = window.open(href, "_blank"); } catch (e) { opened = null; }
    if (opened) return;
    copyPhone(String(raw || "").trim());
    sh().toast("Номер скопирован");
  }

  function phoneOf(c) {
    var s = String((c && c.phone) || "");
    if (s) return s;
    var note = String((c && c.note) || "");
    var mTel = note.match(/\[TEL:([^\]]+)\]/i);
    if (mTel) return mTel[1].trim();
    var m = note.match(/(\+?375[\s\-]?\d{2}[\s\-]?\d{3}[\s\-]?\d{2}[\s\-]?\d{2})/);
    return m ? m[1].replace(/\s+/g, "") : "";
  }

  function noteFor(note, role) {
    var raw = String(note || "");
    var bits = [];
    var re = /\[NOTE:([^\|\]]+)\|(perm|once)(?:\|ITEM:([^\]]+))?\]\s*([^]*?)(?=\s*\|\|\s*\[NOTE:|$)/gi;
    var m;
    var any = false;
    while ((m = re.exec(raw))) {
      any = true;
      var roles = String(m[1] || "").toLowerCase().split(/[,;\s]+/).filter(Boolean);
      if (roles.indexOf(role) < 0) continue;
      if (String(m[3] || "").trim()) continue;
      var t = String(m[4] || "").replace(/\[TEL:[^\]]+\]/gi, "").trim();
      if (t) bits.push(t);
    }
    var shown = any
      ? bits.join(", ")
      : raw.replace(/\[[^\]]+\]/g, " ").replace(/\+?375[\d\s\-]{9,}/g, "").replace(/\s{2,}/g, " ").trim();
    try {
      var wishGeo = root.BoinyaWishesGeo;
      if (wishGeo && wishGeo.peel) shown = wishGeo.peel(shown).text;
    } catch (eWishGeo) {}
    return shown;
  }

  function publicAddr(raw) {
    var p = eng() && eng().parseDeliveryAddress ? eng().parseDeliveryAddress(raw) : null;
    if (!p) return String(raw || "").trim();
    var street = p.street || String(raw || "").trim();
    if (p.entrance) street += (street ? ", " : "") + "п." + p.entrance;
    return street;
  }

  function privateAddr(raw) {
    var p = eng() && eng().parseDeliveryAddress ? eng().parseDeliveryAddress(raw) : null;
    if (!p) return "";
    var bits = [];
    if (p.floor) bits.push("этаж " + p.floor);
    if (p.flat) bits.push("кв. " + p.flat);
    return bits.join(", ");
  }

  function fracSlot(raw) {
    var s = String(raw == null ? "" : raw).trim();
    var frac = s.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (frac && (frac[1] === "1" || frac[1] === "2")) return frac[1];
    return "";
  }

  function looseSlot(raw) {
    var s = String(raw == null ? "" : raw).trim();
    if (s === "1" || s === "2") return s;
    var hint = s.match(/пп\s*([12])/i);
    return hint ? hint[1] : "";
  }

  function clientTypeLabel(c) {
    var seg = String((c && (c.segment || c.source || c.orderType || c.type)) || "").trim().toLowerCase();
    if (seg === "partner" || seg === "партнёр" || seg === "партнер") return "партнёр";
    if (seg === "bp" || seg === "бп" || seg.indexOf("бп") === 0) return "БП";
    if (seg === "retail" || seg === "розница" || seg.indexOf("розн") === 0) return "розница";
    if (seg === "pp" || seg === "пп" || seg.indexOf("пп") === 0 || seg === "subscription") return "ПП";
    var slot = slotLabel(c);
    if (/^ПП/.test(String(slot || ""))) return "ПП";
    return "";
  }

  /* t506: в адресе курьера без «·» — только запятые. */
  function courierFmtStreet_(s) {
    return String(s || "")
      .replace(/[ \t]*·[ \t]*/g, ", ")
      .replace(/(?:,\s*){2,}/g, ", ")
      .replace(/^,\s*|,\s*$/g, "")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
  }

  function addrBits(c) {
    var client = typeof c === "string" ? { address: c } : (c || {});
    var pay = root.BoinyaOrderPayload;
    var parts = pay && pay.addressParts ? pay.addressParts(client, eng()) : null;
    if (!parts) {
      return { street: courierFmtStreet_(client.address || ""), details: "" };
    }
    var bits = [];
    if (parts.entrance) bits.push("подъезд " + parts.entrance);
    if (parts.doorCode) bits.push("домофон " + parts.doorCode);
    if (parts.floor) bits.push("этаж " + parts.floor);
    if (parts.flat) bits.push("кв " + parts.flat);
    return {
      street: courierFmtStreet_(parts.street || client.address || ""),
      details: bits.join(", ")
    };
  }

  function retailClient_(c) {
    if (clientTypeLabel(c) === "розница") return true;
    var segName = String((c && (c.segment || c.source || c.orderType)) || "").trim().toUpperCase();
    return segName === "Р" || segName === "РОЗНИЦА" || segName === "RETAIL" || segName === "R";
  }

  /* ceh-pack-h1.56: у всех типов одинаково — улица + раскрытие подъезда/этажа/кв/кода. */
  function courierAddressLine(c) {
    var bits = addrBits(c);
    var comment = String((c && (c.addressComment || c.addrComment || c.addressNote)) || "").trim();
    if (comment && String(bits.details || "").indexOf(comment) < 0) {
      bits.details = bits.details ? (bits.details + ", " + comment) : comment;
    }
    return bits;
  }

  function partnerOrderMoney_(c) {
    if (clientTypeLabel(c) !== "партнёр") return null;
    var raw = null;
    if (c.orderPrice != null && c.orderPrice !== "") raw = c.orderPrice;
    else if (c.totalByn != null && c.totalByn !== "") raw = c.totalByn;
    else if (c.clientPrice != null && c.clientPrice !== "") raw = c.clientPrice;
    else {
      var m = String((c && c.note) || "").match(/\[ЦЕНА:\s*([0-9]+(?:[.,][0-9]+)?)/i);
      if (m) raw = m[1];
    }
    if (raw == null || raw === "") return null;
    var v = Number(String(raw).replace(/\s/g, "").replace(",", "."));
    if (!isFinite(v) || v < 0) return null;
    return v;
  }

  function cardMoney(c) {
    var due = stopMoney(c);
    if (due != null) return due;
    return partnerOrderMoney_(c);
  }

  function mapStreet(c) {
    var pay = root.BoinyaOrderPayload;
    if (pay && pay.mapStreet) return pay.mapStreet(c, eng());
    return String((c && c.address) || "");
  }

  function slotLabel(c) {
    var frac = fracSlot(c && c.ppSlot) || fracSlot(c && c.deliverySlot);
    if (frac) return "ПП" + frac;
    var hint = looseSlot(c && c.ppHint) || looseSlot(c && c.segment);
    var bare = looseSlot(c && c.ppSlot) || looseSlot(c && c.deliverySlot);
    if (hint === "2" && bare === "1") return "ПП2";
    var n = bare || hint;
    if (n === "1" || n === "2") return "ПП" + n;
    var seg = String((c && c.segment) || "");
    if (/пп/i.test(seg)) return "ПП";
    return seg;
  }

  function hm(raw) {
    var s = String(raw || "").trim();
    var m = s.match(/^(\d{1,2}):(\d{2})/);
    if (!m) return "";
    var h = m[1];
    if (h.length === 1) h = "0" + h;
    return h + ":" + m[2];
  }

  function windowLabel(c) {
    var a = hm(c && c.deliveryAfter);
    var b = hm(c && c.deliveryBefore);
    if (a && b) return "от " + a + " до " + b;
    if (a) return "от " + a;
    if (b) return "до " + b;
    return "";
  }

  function moneyText(n) {
    var x = Math.round(Number(n) * 100) / 100;
    if (!isFinite(x)) return "0 BYN";
    var neg = x < 0;
    var cents = Math.round(Math.abs(x) * 100);
    var whole = Math.floor(cents / 100);
    var frac = cents % 100;
    var s = String(whole);
    if (frac) {
      s += "," + (frac < 10 ? "0" + frac : String(frac));
      if (s.charAt(s.length - 1) === "0") s = s.slice(0, -1);
    }
    return (neg ? "-" : "") + s + " BYN";
  }

  function stopMoney(c) {
    var lib = root.BoinyaWeekLogic;
    if (!lib || !lib.courierStopMoney) return null;
    return lib.courierStopMoney(c);
  }

  function collectSum(list) {
    var lib = root.BoinyaWeekLogic;
    if (lib && lib.courierCollectSum) return lib.courierCollectSum(list);
    var sum = 0;
    (list || []).forEach(function (c) {
      var m = stopMoney(c);
      if (m != null) sum += m;
    });
    return Math.round(sum * 100) / 100;
  }

  /* Выплата дня: 4 BYN × карточки с «доставлено». «Курьеров 2» не удваивает. */
  function dayPay(list) {
    var lib = root.BoinyaFormulas;
    if (lib && lib.courierDayPayOf_) return lib.courierDayPayOf_(list);
    var n = 0;
    (list || []).forEach(function (c) { if (c && c.delivered) n++; });
    return Math.round(4 * n * 100) / 100;
  }

  function routePayHtml(list) {
    var rows = list || [];
    var doneCount = 0;
    rows.forEach(function (c) { if (c && c.delivered) doneCount++; });
    return counterRow([
      { value: moneyText(dayPay(rows)), label: "Выплата" },
      { value: String(doneCount), label: "Доставлено" },
      { value: String(rows.length - doneCount), label: "Осталось" }
    ]);
  }

  function counterRow(pairs) {
    return '<div class="nx-counters">' + pairs.map(function (p) {
      return '<div class="nx-count"><b>' + esc(p.value) + "</b><span>" + esc(p.label) + "</span></div>";
    }).join("") + "</div>";
  }

  function paintRoute() {
    var day = dayOf("route");
    var html = segBar() + dayField("nxCourDay", day);
    html += '<div class="nx-actions" style="margin-top:8px"><button type="button" class="b-btn b-btn--sec" data-act="pr-cour-reload">Обновить список</button></div>';
    var depotGeoLine = depotHasCoords() ? (depotLat + ", " + depotLon) : "";
    html += '<p class="b-lbl">Точка выезда</p><article class="b-card nx-depot"><p class="b-li__title" style="margin:0">' + esc(depotName || "Склад") + '</p><p class="b-note">' + esc(depotAddr || "Белецкого 10к2") + "</p>" +
      (depotGeoLine ? '<p class="b-note">' + esc(depotGeoLine) + "</p>" : "") +
      '<button type="button" class="b-btn b-btn--sec" data-act="pr-dep-open" style="margin-top:8px">Сменить точку</button></article>';
    html += '<div class="nx-actions" style="margin-top:8px">' +
      '<button type="button" class="b-btn ' + (couriersN === 1 ? "b-btn--main" : "b-btn--sec") + '" data-act="pr-cn" data-n="1">Курьеров 1</button>' +
      '<button type="button" class="b-btn ' + (couriersN === 2 ? "b-btn--main" : "b-btn--sec") + '" data-act="pr-cn" data-n="2">Курьеров 2</button></div>';
    html += '<div class="nx-actions"><button type="button" class="b-btn b-btn--main" data-act="pr-build">Собрать маршруты</button></div>';
    html += '<p class="nx-collect" id="nxCollect">' + esc("К сбору сегодня " + moneyText(collectSum(cour))) + "</p>";
    html += '<div id="nxPlan">' + (planHtml || "") + "</div>";
    var list = cour || [];
    html += routePayHtml(list);
    var allDone = list.length && list.every(function (c) { return c.delivered; });
    if (courDetail) html += '<button type="button" class="nx-link" data-act="pr-cour-back">← Итог</button>';
    if (allDone && !courDetail) {
      html += '<article class="b-card" style="margin-top:12px"><p class="b-li__title" style="margin:0">Доставки завершены</p>' +
        '<p class="b-note">Все галочки проставлены</p>' +
        '<button type="button" class="b-btn b-btn--sec" data-act="pr-cour-more">Подробнее</button></article>';
      sh().main(html);
      return;
    }
    if (!list.length) html += '<p class="b-note">Нет клиентов на день</p>';
    list.forEach(function (c, idx) {
      var addr = courierAddressLine(c);
      var noteCtx = { note: c.note || "", role: "cour" };
      var note = noteFor(c.note || "", "cour");
      var tel = phoneOf(c);
      var facePacks = root.BoinyaAsmPacks;
      var face = facePacks && facePacks.pointLabel && facePacks.pointLabel(c);
      var who = String(face || c.name || "").split(/\s*[·•]\s*/);
      var dog = who[0] || "";
      var nick = who[1] || who[0] || c.name || "Клиент";
      var kind = clientTypeLabel(c);
      var slot = slotLabel(c);
      var when = windowLabel(c);
      var due = cardMoney(c);
      var price = due != null ? moneyText(due) : "";
      var accentBits = [];
      if (slot && slot !== kind && /^ПП/.test(slot)) accentBits.push(slot);
      if (price) accentBits.push(price);
      else if (c && c.payMoved === "pp2") accentBits.push("0, перенесено на доставку 2");
      var accent = accentBits.join(", ");
      var packsApi = root.BoinyaAsmPacks;
      var dogLine = c.twoDogs && packsApi && packsApi.courierDogLine ? packsApi.courierDogLine(c) : (c.twoDogs ? "2 собаки, 2 пакета" : "");
      var pet = "";
      if (!c.twoDogs) {
        pet = String((c.dogNames && (c.dogNames[1] || c.dogNames["1"])) || c.dogName || "").trim();
        if (pet === "Собака 1" || pet === "Собака 2" || pet === nick || pet === c.name) pet = "";
      }
      var basket = c.twoDogs && c.dogSections && c.dogSections.length > 1 ? dogPackHtml(c, noteCtx) : basketLinesHtml(viewBasket(c), noteCtx);
      var telHtml = tel
        ? '<p class="b-note"><a class="nx-tel" href="' + esc(telHref(tel)) + '" data-act="pr-tel" data-phone="' + esc(tel) + '">' + esc(tel) + "</a></p>"
        : '<p class="b-note">нет телефона</p>';
      var details = "";
      if (addr.details) {
        details = '<button type="button" class="nx-link" data-act="pr-open" data-i="' + idx + '">' +
          (courOpen[idx] ? "Скрыть детали адреса" : "Подъезд, этаж, квартира") + "</button>" +
          (courOpen[idx] ? '<p class="b-note">' + esc(addr.details) + "</p>" : "");
      }
      // ceh-pack-h1.72: отметка сборки на карточке курьера.
      var asmMark = '<span class="plaque ' + (c.assembled ? "plaque--gold" : "plaque--bad") + '">' + esc(courBadge(c)) + "</span>";
      html += '<article class="b-card' + (c.delivered ? " nx-dim" : "") + '" style="margin-top:12px">' +
        '<div class="nx-nickrow"><div class="nx-nickbox">' + esc(nick) + "</div>" +
        (kind ? '<span class="nx-type">' + esc(kind) + "</span>" : "") + asmMark + "</div>" +
        (who[1] && dog ? '<p class="b-note" style="margin:6px 0 0">' + esc(dog) + "</p>" : "") +
        (pet ? '<p class="b-note" style="margin:6px 0 0">' + esc(pet) + "</p>" : "") +
        (dogLine ? '<p class="nx-accent">' + esc(dogLine) + "</p>" : "") +
        '<p class="nx-addr">' + esc(addr.street || "Адрес не указан") + "</p>" +
        details +
        (note ? '<p class="b-lbl">Доп информация</p><p class="nx-extra-info">' + esc(note) + "</p>" : "") +
        telHtml +
        (when ? '<p class="nx-accent">' + esc(when) + "</p>" : "") +
        (accent ? '<p class="nx-accent">' + esc(accent) + "</p>" : "") +
        '<section class="nx-pack-grp"><div class="nx-grp">Состав набора</div>' +
        (basket || '<p class="b-note">Состав не указан</p>') + "</section>" +
        '<label class="nx-check nx-check--lg"><input type="checkbox" data-act="pr-del" data-i="' + idx + '"' + (c.delivered ? " checked" : "") + "> Доставлен</label>" +
        (addr ? '<button type="button" class="b-btn b-btn--sec" data-act="pr-map" data-i="' + idx + '" style="margin-top:8px">Карта</button>' : "") +
        (!c.delivered ? '<button type="button" class="b-btn b-btn--sec" data-act="pr-miss" data-i="' + idx + '" style="margin-top:8px">Не получил</button>' : "") +
        (showPayReq(c) ? '<button type="button" class="b-btn b-btn--sec" data-act="pr-pay-req" data-i="' + idx + '" style="margin-top:8px">Отправить реквизиты</button>' : "") +
        (mailPayAsk(c) ? '<button type="button" class="b-btn" data-act="pr-mail-pay" data-i="' + idx + '" style="margin-top:8px">Оплата</button>' : "") +
        (mailPaidLabel(c) ? '<p class="b-note" style="margin-top:8px">' + esc(mailPaidLabel(c)) + "</p>" : "") +
        "</article>";
    });
    sh().main(html);
  }

  async function loadCour(force, ticket) {
    if (ticket == null) ticket = showTicket;
    var day = currentDay("nxCourDay", "route");
    if (force) courDetail = false;
    var regJob = registerCourier();
    var res = null;
    var asmRes = null;
    try {
      var courReq = { action: "getCourier", day: day };
      var asmReq = { action: "getAssembly", day: day };
      if (!force && warmFresh(warmCour, day)) courReq = null;
      if (!force && warmFresh(warmAsm, day)) asmReq = null;
      var pair = await Promise.all([
        loadDeparture(),
        courReq ? api().apiGet(courReq, { timeoutMs: 22000, cacheTtlMs: force ? 0 : 15000 }) : Promise.resolve(warmCour.res),
        asmReq ? api().apiGet(asmReq, { timeoutMs: 8000, cacheTtlMs: force ? 0 : 8000 }).catch(function () { return null; }) : Promise.resolve(warmAsm.res)
      ]);
      res = pair[1];
      asmRes = pair[2];
    } catch (e) {
      if (liveSeg(ticket, "route")) {
        sh().toast("Ошибка сети");
        paintRoute();
      }
      return;
    }
    if (res && !force) warmCour = { day: day, res: res, at: Date.now() };
    if (asmRes && !force) warmAsm = { day: day, res: asmRes, at: Date.now() };
    if (!liveSeg(ticket, "route")) return;
    if (!res || res.status !== "success" || !(res.clients || []).length) {
      cour = [];
      paintRoute();
      return;
    }
    var list = res.clients.slice();
    list.forEach(function (c) {
      var o = courFlags[String(c.name || "").trim().toUpperCase()];
      if (o && Date.now() - o.ts < 1800000) c.delivered = !!o.delivered;
    });
    var asmClients = [];
    if (asmRes && asmRes.status === "success" && Array.isArray(asmRes.clients)) asmClients = asmRes.clients;
    try { await regJob; } catch (eReg) {}
    if (!asmClients.length && asm && String(asm.day || "") === String(day) && Array.isArray(asm.clients)) {
      asmClients = asm.clients;
    }
    overlayCour(list, asmClients);
    var packsFold = root.BoinyaAsmPacks;
    if (packsFold && packsFold.courierStops) list = packsFold.courierStops(list);
    list.sort(function (a, b) {
      var d = (a.delivered ? 1 : 0) - (b.delivered ? 1 : 0);
      if (d) return d;
      return String(a.name || "").localeCompare(String(b.name || ""), "ru");
    });
    list._date = res.date || day;
    list._day = day;
    cour = list;
    if (!liveSeg(ticket, "route")) return;
    paintRoute();
    registerCourier();
    startCourAsmPoll();
  }

  async function registerCourier() {
    if (!access || access.role !== "courier") return;
    var u = api().telegramUser && api().telegramUser();
    if (!u || !u.id) return;
    var dayKey = new Date().getFullYear() + "-" + (new Date().getMonth() + 1) + "-" + new Date().getDate();
    if (lsGet("superboyna_courier_reg") === String(u.id) + "|" + dayKey) return;
    try {
      await api().apiPost({
        action: "registerCourier",
        telegramId: u.id,
        name: [u.first_name, u.last_name].filter(Boolean).join(" ").trim(),
        username: u.username || ""
      });
      lsSet("superboyna_courier_reg", String(u.id) + "|" + dayKey);
    } catch (e) {}
  }

  function applyDeparture(res, opts) {
    var list = (res && res.warehouses) || [];
    if (list.length) warehouses = list;
    /* GB-43: listWarehouses не сбрасывает __geo__; force — при выборе склада. */
    if (!(opts && opts.force) && String(depotId) === "__geo__" && depotHasCoords()) return;
    var dep = res && res.departure;
    if (!dep) {
      for (var i = 0; i < warehouses.length; i++) if (warehouses[i] && warehouses[i].departure) dep = warehouses[i];
    }
    if (dep && dep.address) {
      depotAddr = String(dep.address);
      depotName = String(dep.name || "Склад");
      depotId = dep.id != null ? String(dep.id) : depotId;
      depotLat = dep.lat != null && dep.lat !== "" ? Number(dep.lat) : null;
      depotLon = dep.lon != null && dep.lon !== "" ? Number(dep.lon) : null;
      if (!isFinite(depotLat) || !isFinite(depotLon)) { depotLat = null; depotLon = null; }
      return;
    }
    depotAddr = "Белецкого 10к2";
    depotName = "Склад";
    depotLat = null;
    depotLon = null;
  }

  function depotHasCoords() {
    return depotLat != null && depotLon != null && isFinite(depotLat) && isFinite(depotLon);
  }

  /* GB-43: координаты курьера — LocationManager, иначе navigator.geolocation. */
  function requestCourierGeo_() {
    return new Promise(function (resolve, reject) {
      var settled = false;
      function ok(lat, lon, via) {
        if (settled) return;
        lat = Number(lat);
        lon = Number(lon);
        if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
          fail("Не удалось получить координаты");
          return;
        }
        settled = true;
        resolve({ lat: lat, lon: lon, via: via || "" });
      }
      function fail(msg) {
        if (settled) return;
        settled = true;
        reject(new Error(msg || "Не удалось получить координаты"));
      }
      function fromNav() {
        if (!(navigator && navigator.geolocation && navigator.geolocation.getCurrentPosition)) {
          fail("Геолокация недоступна");
          return;
        }
        navigator.geolocation.getCurrentPosition(
          function (pos) {
            ok(pos && pos.coords && pos.coords.latitude, pos && pos.coords && pos.coords.longitude, "navigator");
          },
          function (err) {
            if (err && Number(err.code) === 1) fail("Доступ к геолокации запрещён");
            else fail("Не удалось получить координаты");
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
      }
      var tg = root.Telegram && root.Telegram.WebApp;
      var lm = tg && tg.LocationManager;
      if (!(lm && typeof lm.getLocation === "function")) {
        fromNav();
        return;
      }
      function onLoc(loc) {
        if (loc && loc.latitude != null && loc.longitude != null) {
          ok(loc.latitude, loc.longitude, "tg");
        } else {
          fromNav();
        }
      }
      try {
        if (typeof lm.init === "function" && !lm.isInited) {
          lm.init(function () {
            try { lm.getLocation(onLoc); } catch (eInitLoc) { fromNav(); }
          });
        } else {
          lm.getLocation(onLoc);
        }
      } catch (eLm) {
        fromNav();
      }
    });
  }

  /* GB-43: локальная точка выезда __geo__ (не setDepartureWarehouse / D1). */
  async function applyMyLocation_(lat, lon) {
    depotId = "__geo__";
    depotName = "Моё местоположение";
    depotAddr = "Моё местоположение (" + Number(lat).toFixed(5) + ", " + Number(lon).toFixed(5) + ")";
    depotLat = Number(lat);
    depotLon = Number(lon);
    var route = rt();
    if (route && route.state) route.state.depot = { lat: depotLat, lon: depotLon };
    try { sh().closeTop("ok"); } catch (eClose) {}
    paintRoute();
    sh().toast("Точка выезда: моё местоположение");
    var withAddr = (cour || []).filter(function (c) {
      return String(c.address || "").trim() && !c.delivered;
    });
    if (withAddr.length) await buildPlan();
  }

  async function pickMyLocation() {
    /* GB-43: повторное нажатие заново определяет координаты; при ошибке склад не трогаем. */
    sh().toast("Определяю местоположение…");
    try {
      var g = await requestCourierGeo_();
      await applyMyLocation_(g.lat, g.lon);
    } catch (eGeo) {
      sh().toast(String((eGeo && eGeo.message) || "Не удалось получить координаты"));
    }
  }

  function openDepot() {
    /* GB-43: «Моё местоположение» всегда, даже без складов. */
    var geoOn = String(depotId) === "__geo__";
    var html = '<button type="button" class="b-btn ' + (geoOn ? "b-btn--main" : "b-btn--sec") +
      '" data-act="pr-dep-geo" style="margin-top:8px">Моё местоположение</button>';
    if (warehouses.length) {
      html += warehouses.map(function (w) {
        var on = String(w.id) === String(depotId) || (!depotId && w.departure);
        return '<button type="button" class="b-btn ' + (on ? "b-btn--main" : "b-btn--sec") + '" data-act="pr-dep" data-id="' + esc(w.id) + '" style="margin-top:8px">' +
          esc((w.name || "Точка") + (w.address ? ", " + w.address : "")) + "</button>";
      }).join("");
    } else {
      html += '<p class="b-note" style="margin-top:8px">Складов пока нет — можно выехать с текущего места</p>';
    }
    sh().openSheet({ title: "Точка выезда", html: html });
  }

  async function setDepot(id) {
    var u = api().telegramUser && api().telegramUser();
    var res = null;
    try {
      res = await api().apiPost({ action: "setDepartureWarehouse", id: id, telegramId: u && u.id });
    } catch (eDep) { res = null; }
    if (!res || res.status !== "success") { sh().toast("Не сменилось"); return; }
    /* GB-43: возврат со «Моё местоположение» на склад — force перетирает __geo__. */
    applyDeparture(res, { force: true });
    sh().closeTop("ok");
    sh().toast("Точка выезда обновлена");
    paintRoute();
  }

  async function loadDeparture() {
    try {
      var res = await api().apiGet({ action: "listWarehouses" }, { timeoutMs: 12000, cacheTtlMs: 15000 });
      applyDeparture(res);
    } catch (eDep) {}
  }

  function readDepot() {
    // ceh-pack-h1.71: поля часа выезда убраны; константа 14:00 остаётся для расчёта маршрута.
    if (rt()) rt().setDepart(14, 0);
    if (rt()) rt().setCourierCount(couriersN);
    return depotAddr || "Белецкого 10к2";
  }

  async function resolveMissedStops_(failed) {
    if (!failed || !failed.length) return { keep: [], drop: [] };
    var keep = [];
    var drop = [];
    var i;
    for (i = 0; i < failed.length; i++) {
      var f = failed[i];
      var ans = await sh().choice({
        title: "Не найдена точка",
        text: (f.name || "Клиент") + "\n" + (f.address || "адрес пуст") + "\nУточнить координаты или пропустить?",
        options: [
          { label: "Ввести lat,lon", value: "coords" },
          { label: "Другой адрес", value: "addr" },
          { label: "Пропустить", value: "skip" },
          { label: "Отмена сборки", value: "cancel" }
        ]
      });
      if (!ans || ans === "cancel") return { keep: keep, drop: drop, cancel: true };
      if (ans === "skip") { drop.push(f); continue; }
      if (ans === "coords") {
        var raw = await sh().prompt({ title: "Координаты", text: "53.9, 27.56", ok: "Ок" });
        if (raw == null) { drop.push(f); continue; }
        var m = String(raw).match(/(-?\d+[.,]\d+)\s*[,;\s]\s*(-?\d+[.,]\d+)/);
        if (!m) { sh().toast("Не разобрал координаты"); drop.push(f); continue; }
        f.lat = Number(String(m[1]).replace(",", "."));
        f.lon = Number(String(m[2]).replace(",", "."));
        keep.push(f);
        continue;
      }
      if (ans === "addr") {
        var alt = await sh().prompt({ title: "Адрес", text: f.address || "", ok: "Искать" });
        if (alt == null || !String(alt).trim()) { drop.push(f); continue; }
        f.address = String(alt).trim();
        var geo = await rt().geocodeAddress(rt().normalizeAddressForMaps(f.address), true);
        if (geo) { f.lat = geo.lat; f.lon = geo.lon; keep.push(f); }
        else { sh().toast("Снова не нашлось: " + f.name); drop.push(f); }
      }
    }
    return { keep: keep, drop: drop };
  }

  async function buildPlan() {
    readDepot();
    var withAddr = (cour || []).filter(function (c) { return String(c.address || "").trim() && !c.delivered; });
    var skipped = (cour || []).filter(function (c) { return String(c.address || "").trim() && c.delivered; });
    if (!withAddr.length) {
      sh().toast(skipped.length ? "Все клиенты с адресом уже доставлены" : "Нет адресов на этот день");
      return;
    }
    planHtml = '<p class="b-note">Считаю точки…</p>';
    paintRoute();
    var route = rt();
    var depotGeo = depotHasCoords()
      ? { lat: depotLat, lon: depotLon }
      : await route.geocodeAddress(route.normalizeAddressForMaps(depotAddr), true);
    route.state.depot = depotGeo || { lat: route.MINSK_CENTER.lat, lon: route.MINSK_CENTER.lon };
    var stops = [];
    var failed = [];
    for (var i = 0; i < withAddr.length; i++) {
      var c = withAddr[i];
      planHtml = '<p class="b-note">Точка ' + (i + 1) + "/" + withAddr.length + "…</p>";
      var box = document.getElementById("nxPlan");
      if (box) box.innerHTML = planHtml;
      var method = route.parseDeliveryMethod(c.note || "");
      var lat = null, lon = null, address = "";
      if (method === "euro" || method === "bel") {
        var officeAddr = route.parseOfficeAddress(c.note || "");
        if (officeAddr) {
          address = officeAddr;
          var og = await route.geocodeAddress(route.normalizeAddressForMaps(officeAddr), true);
          if (og) { lat = og.lat; lon = og.lon; }
        } else {
          var office = await route.nearestPostOffice(method, route.state.depot);
          address = office.address;
          lat = office.lat;
          lon = office.lon;
        }
      } else {
        address = route.normalizeAddressForMaps(mapStreet(c));
        var saved = c.geo || route.parseGeoFromNote(c.note || "");
        if (maps() && maps().savedGeoUsable && maps().savedGeoUsable(saved, mapStreet(c))) {
          lat = Number(saved.lat);
          lon = Number(saved.lon);
        } else {
          var geo = await route.geocodeAddress(address, true);
          if (geo) { lat = geo.lat; lon = geo.lon; }
        }
      }
      /* courier-mail-info-h1: поля из тегов note для карточки точки. */
      var payMail = root.BoinyaOrderPayload;
      var mailInfo = payMail && payMail.mailFromNote_ ? payMail.mailFromNote_(c.note || "") : null;
      var deliveryLabel = null;
      if (payMail && payMail.mailMethodLabel_) deliveryLabel = payMail.mailMethodLabel_(method) || null;
      else if (method === "euro") deliveryLabel = "Европочта";
      else if (method === "bel") deliveryLabel = "Белпочта";
      else if (method === "other") deliveryLabel = "Другое";
      var stop = {
        name: c.name,
        address: address,
        clientAddress: c.address || "",
        delivery: method || "courier",
        deliveryLabel: deliveryLabel,
        mailInfo: mailInfo,
        lat: lat,
        lon: lon,
        deliveryAfter: c.deliveryAfter || "",
        deliveryBefore: c.deliveryBefore || "",
        clientIndex: (cour || []).indexOf(c)
      };
      // ceh-pack-h1.46: не ставить наугад — явно спросить, если точку не нашло.
      if (lat == null || lon == null || !isFinite(Number(lat)) || !isFinite(Number(lon))) {
        failed.push(stop);
      } else {
        stops.push(stop);
      }
    }
    if (failed.length) {
      var names = failed.map(function (f) { return f.name; }).join(", ");
      planHtml = '<article class="b-card" style="margin-top:8px"><p class="b-lbl">Не найдены точки</p><p class="b-note">' +
        esc(names) + "</p></article>";
      paintRoute();
      var fixed = await resolveMissedStops_(failed);
      if (fixed.cancel) {
        planHtml = '<p class="b-note">Сборка маршрута отменена</p>';
        paintRoute();
        return;
      }
      (fixed.keep || []).forEach(function (s) { stops.push(s); });
      if (fixed.drop && fixed.drop.length) {
        sh().toast("Пропущены: " + fixed.drop.map(function (d) { return d.name; }).join(", "));
      }
    }
    if (!stops.length) {
      planHtml = '<p class="b-note">Нет точек с координатами</p>';
      paintRoute();
      return;
    }
    planHtml = '<p class="b-note">Считаю порядок…</p>';
    await route.refreshDriveMatrix(route.state.depot, stops);
    route.autoSplitStops(stops);
    planHtml = renderPlan();
    paintRoute();
    var t0 = route.estimateRouteMinutes(route.state.depot, route.state.routes[0] || []);
    var t1 = route.estimateRouteMinutes(route.state.depot, route.state.routes[1] || []);
    var wall = couriersN === 2 ? Math.max(t0, t1) : t0;
    sh().toast("Готово · " + route.formatMinutes(wall));
  }

  /* courier-mail-info-h1: аккуратный блок в карточке точки маршрута. */
  function mailStopBlockHtml_(stop, routeIndex, stopIndex) {
    var pay = root.BoinyaOrderPayload;
    /* courier-mail-info-h1: сначала stop.delivery; курьер/пусто — без блока даже при старых тегах. */
    if (!pay || !pay.isActiveMailDelivery_ || !pay.isActiveMailDelivery_(stop && stop.delivery)) return "";
    var mail = stop && stop.mailInfo;
    if ((!mail || !mail.mailOn) && stop && stop.clientIndex != null && cour[stop.clientIndex]) {
      mail = pay.mailFromNote_ ? pay.mailFromNote_(cour[stop.clientIndex].note || "") : null;
    }
    if (!pay.mailInfoLines_ || !mail || !mail.mailOn) return "";
    var rows = pay.mailInfoLines_(mail);
    if (!rows.length) return "";
    var body = rows.map(function (row) {
      return '<div><span class="b-note">' + esc(row.label) + ":</span> " + esc(row.value) + "</div>";
    }).join("");
    return '<div class="nx-mail-info" data-courier-mail-info="1" style="margin-top:6px;padding:8px;border:1px solid var(--b-line, #ddd);border-radius:8px">' +
      body +
      '<button type="button" class="b-btn b-btn--sec" style="margin-top:6px" data-act="pr-mail-copy" data-r="' +
      routeIndex + '" data-i="' + stopIndex + '">Скопировать</button></div>';
  }

  function renderPlan() {
    var route = rt();
    var depot = route.state.depot || route.MINSK_CENTER;
    var count = couriersN;
    var html = "";
    var total = 0;
    for (var r = 0; r < count; r++) {
      var stops = route.state.routes[r] || [];
      var mins = route.estimateRouteMinutes(depot, stops);
      if (mins > total) total = mins;
      html += '<article class="b-card" style="margin-top:12px"><p class="b-li__title" style="margin:0">Курьер ' + (r + 1) + " · " + stops.length + " точ.</p>";
      html += '<p class="b-note">ориентир ' + esc(route.formatMinutes(mins)) + "</p>";
      stops.forEach(function (s, i) {
        var stopAsm = "";
        var courHit = null;
        for (var ci = 0; ci < (cour || []).length; ci++) {
          if (cour[ci] && (cour[ci].name === s.name || (s.clientIndex === ci))) { courHit = cour[ci]; break; }
        }
        if (courHit) stopAsm = " · " + courBadge(courHit);
        html += '<p style="margin:8px 0 0"><b>' + (i + 1) + ". " + esc(s.name) + esc(stopAsm) + "</b><br>" + esc(s.address || "") + "</p>";
        if (s.deliveryLabel) html += '<p class="b-note">' + esc(s.deliveryLabel) + (s.clientAddress ? " → " + esc(s.clientAddress) : "") + "</p>";
        /* courier-mail-info-h1: блок данных почты + копировать (stripMetaFromNote не трогаем). */
        html += mailStopBlockHtml_(s, r, i);
        html += '<button type="button" class="b-btn b-btn--sec" data-act="pr-ig" data-r="' + r + '" data-i="' + i + '">Копировать через N мин</button>';
        if (count === 2) html += '<button type="button" class="b-btn b-btn--sec" data-act="pr-move" data-r="' + r + '" data-i="' + i + '">→ ' + ((r === 0 ? 1 : 0) + 1) + "</button>";
      });
      // ceh-pack-h1.52: кнопка «Все тексты клиентам» убрана.
      html += '<div class="nx-actions" style="margin-top:8px">' +
        '<button type="button" class="b-btn b-btn--main" data-act="pr-ymap" data-r="' + r + '">Карты · порядок · курьер ' + (r + 1) + "</button>" +
        '<button type="button" class="b-btn b-btn--sec" data-act="pr-send" data-r="' + r + '">Отправить курьеру ' + (r + 1) + " в Telegram</button></div></article>";
    }
    html = '<p class="b-note">Ориентир ' + esc(route.formatMinutes(total)) + "</p>" + html;
    return html;
  }

  function pointsOf(routeIndex) {
    var route = rt();
    var stops = route.state.routes[routeIndex] || [];
    var depot = route.state.depot;
    var points = [];
    if (depot && depot.lat != null) points.push({ lat: Number(depot.lat), lon: Number(depot.lon) });
    else points.push({ address: depotAddr });
    stops.forEach(function (s) {
      if (s.lat != null && s.lon != null) points.push({ lat: Number(s.lat), lon: Number(s.lon), address: s.address || "" });
      else if (s.address) points.push({ address: s.address });
    });
    return points;
  }

  function shareText(routeIndex) {
    var route = rt();
    var stops = route.state.routes[routeIndex] || [];
    var mins = route.estimateRouteMinutes(route.state.depot, stops);
    var t = "Маршрут курьера · " + stops.length + " точек\n";
    /* GB-43: для __geo__ в тексте «Выезд» — «Моё местоположение», без normalize адреса. */
    t += "Выезд: " + (String(depotId) === "__geo__"
      ? (depotName || "Моё местоположение")
      : route.normalizeAddressForMaps(depotAddr)) + "\n";
    t += "Ориентир по длине: " + route.formatMinutes(mins) + " (точнее смотри Яндекс)\n";
    t += "Порядок зафиксирован. В Яндексе НЕ жми Оптимизировать.\n\n";
    stops.forEach(function (s, i) {
      t += (i + 1) + ". " + s.name;
      if (s.deliveryLabel) t += " (" + s.deliveryLabel + ")";
      t += "\n" + (s.address || "") + "\n\n";
    });
    var url = maps() && maps().buildYandexRouteUrl ? maps().buildYandexRouteUrl(pointsOf(routeIndex)) : "";
    if (url) t += "Яндекс.Карты:\n" + url;
    return t.trim();
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {}
    return false;
  }

  function openLink(url) {
    var tg = root.Telegram && root.Telegram.WebApp;
    try {
      if (tg && typeof tg.openLink === "function") {
        tg.openLink(url, { try_instant_view: false });
        return;
      }
    } catch (e) {}
    window.open(url, "_blank", "noopener");
  }

  async function sendRoute(routeIndex) {
    var text = shareText(routeIndex);
    if (!text || !(rt().state.routes[routeIndex] || []).length) {
      sh().toast("Сначала соберите маршруты");
      return;
    }
    var res = null;
    try { res = await api().apiGet({ action: "getCouriers" }, { timeoutMs: 20000, cacheTtlMs: 0 }); } catch (e) {}
    var couriers = (res && res.couriers) || [];
    if (!couriers.length) {
      sh().toast("Пока никого в списке. Пусть курьер напишет боту /start");
      return;
    }
    var picked = await sh().choice({
      title: "Кому отправить маршрут",
      text: "Бот пришлёт маршрут в личку.",
      options: couriers.map(function (c, i) {
        return { label: (c.name || c.username || ("id " + c.id)), value: String(i) };
      }).concat([{ label: "Закрыть", value: "cancel" }])
    });
    if (picked == null || picked === "cancel") return;
    var c = couriers[Number(picked)];
    if (!c) return;
    var id = String(c.id || "").trim();
    var ticket = "r" + Date.now() + "_" + Math.floor(Math.random() * 1e6);
    try { await api().apiPost({ action: "prepareCourierRoute", ticket: ticket, text: text }); } catch (ePrep) {}
    await new Promise(function (r) { setTimeout(r, 350); });
    var sendRes = null;
    try {
      sendRes = await api().apiGet({ action: "sendCourierRoute", telegramId: id, ticket: ticket }, { timeoutMs: 20000, cacheTtlMs: 0 });
    } catch (eSend) {}
    if (!sendRes || sendRes.status !== "success") {
      var shortText = text.length > 850 ? (text.slice(0, 850) + "\n…") : text;
      try {
        sendRes = await api().apiGet({ action: "sendCourierRoute", telegramId: id, text: shortText }, { timeoutMs: 20000, cacheTtlMs: 0 });
      } catch (eShort) {}
    }
    if (sendRes && sendRes.status === "success") sh().toast("Отправлено: " + (c.name || id));
    else sh().toast("Не дошло: " + ((sendRes && sendRes.message) || "ошибка"));
  }

  function mailPayAsk(c) {
    if (!c || !c.delivered) return false;
    var logic = root.BoinyaWeekLogic;
    var mail = (logic && logic.courierMailMethod && logic.courierMailMethod(c)) || c.mailMethod || "";
    if (!mail && !c.mailTrack) return false;
    var p = String(c.paid || "").toLowerCase();
    return p !== "yes" && p !== "no";
  }

  function mailPaidLabel(c) {
    if (!c || !c.delivered) return "";
    var logic = root.BoinyaWeekLogic;
    var mail = (logic && logic.courierMailMethod && logic.courierMailMethod(c)) || c.mailMethod || "";
    if (!mail && !c.mailTrack) return "";
    var p = String(c.paid || "").toLowerCase();
    if (p === "yes") return "Оплачено";
    if (p === "no") return "Не оплачено";
    return "";
  }

  /* courier-req-h1: платящие (есть сумма к сбору) — копировать реквизиты + открыть IG */
  function showPayReq(c) {
    var logic = root.BoinyaWeekLogic;
    if (logic && logic.courierShowRequisites) return !!logic.courierShowRequisites(c);
    if (!c || c.delivered) return false;
    var due = cardMoney(c);
    return Number(due) > 0;
  }

  async function loadPayTpl() {
    if (payTplCache.at && Date.now() - payTplCache.at < 60000 && payTplCache.text) return payTplCache.text;
    var logic = root.BoinyaWeekLogic;
    /* GB-40 п.12: единый запасной текст с реквизитами (как в worker/week-logic). */
    var fallback = logic && logic.defaultPayRequisitesTemplate
      ? logic.defaultPayRequisitesTemplate()
      : "Здравствуйте! К оплате {amount} BYN.\n\nРеквизиты для оплаты:\n[укажите реквизиты в Настройках]";
    try {
      var res = await api().apiGet({ action: "getPayRequisitesTemplate", _: String(Date.now()) }, { timeoutMs: 8000, cacheTtlMs: 30000 });
      if (res && res.status === "success" && res.template) {
        payTplCache = { text: String(res.template), at: Date.now() };
        return payTplCache.text;
      }
    } catch (eTpl) {}
    payTplCache = { text: fallback, at: Date.now() };
    return fallback;
  }

  async function sendPayRequisites(index) {
    var client = cour[index];
    if (!client || !showPayReq(client)) return;
    var logic = root.BoinyaWeekLogic;
    var due = cardMoney(client);
    var tpl = await loadPayTpl();
    var text = logic && logic.fillPayRequisitesTemplate
      ? logic.fillPayRequisitesTemplate(tpl, due)
      : String(tpl).replace(/\{amount\}/gi, String(due || "0"));
    var ok = false;
    try { ok = await copyText(text); } catch (eCopy) { ok = false; }
    var nick = String(client.name || "").split(/\s*[·•]\s*/).pop() || client.name || "";
    var url = logic && logic.igDmUrl ? logic.igDmUrl(nick) : ("https://ig.me/m/" + encodeURIComponent(String(nick).replace(/^@+/, "")));
    openLink(url);
    sh().toast(ok ? "Реквизиты скопированы · Instagram" : "Скопируйте вручную · Instagram");
  }

  async function markMailPaid(index) {
    var day = currentDay("nxCourDay", "route");
    var client = cour[index];
    if (!client || !mailPayAsk(client)) return;
    var picked = await sh().choice({
      title: "Оплата почтой",
      text: "Клиент " + client.name + ". Оплачено?",
      options: [
        { label: "Да, оплачено", value: "yes" },
        { label: "Нет", value: "no" },
        { label: "Отмена", value: "cancel" }
      ]
    });
    if (!picked || picked === "cancel") return;
    var prev = client.paid;
    client.paid = picked;
    paintRoute();
    try {
      var body = {
        action: "setDelivered",
        day: day,
        client: client.name,
        delivered: true,
        paid: picked
      };
      if (cour && cour._date) body.date = cour._date;
      if (client.matchKey) body.matchKey = client.matchKey;
      if (client.phone) body.phone = client.phone;
      // GB-50: order_id в deliveries — одна строка на заказ
      if (client.orderId || client.id) body.orderId = String(client.orderId || client.id);
      var logic = root.BoinyaWeekLogic;
      var mail = (logic && logic.courierMailMethod && logic.courierMailMethod(client)) || client.mailMethod || "";
      if (mail) body.mail = mail;
      var delRes = await api().apiPost(body);
      if (!delRes || (delRes.status !== "success" && delRes.status !== "sent_opaque")) throw new Error("save");
      sh().toast(picked === "yes" ? "Оплачено" : "Не оплачено");
    } catch (e) {
      client.paid = prev;
      paintRoute();
      sh().toast("Не закрепилось");
    }
  }

  async function toggleDelivered(index, delivered) {
    var day = currentDay("nxCourDay", "route");
    var client = cour[index];
    if (!client) return;
    var logic = root.BoinyaWeekLogic;
    var mail = logic && logic.courierMailMethod ? logic.courierMailMethod(client) : "";
    var paidAnswer = null;
    var track = "";
    if (delivered && mail) {
      var mailTitle = mail === "euro" ? "Европочта" : mail === "bel" ? "Белпочта" : "Почта";
      var entered = null;
      if (sh().askTrackCode) {
        entered = await sh().askTrackCode({
          title: mailTitle,
          text: "Клиент " + client.name + ". Трек-код отправления. Оплату не спрашиваем."
        });
      } else {
        entered = await sh().prompt({ title: mailTitle, text: "Трек-код", ok: "Доставлено" });
      }
      if (entered == null) { paintRoute(); return; }
      track = String(entered).trim();
      if (!track) { paintRoute(); sh().toast("Нужен трек-код"); return; }
    } else if (delivered && logic && logic.courierShouldAskPaid && logic.courierShouldAskPaid(client)) {
      var picked = await sh().choice({
        title: "Оплата",
        text: "Клиент " + client.name + ". Оплачено?",
        options: [
          { label: "Да, оплачено", value: "yes" },
          { label: "Нет", value: "no" },
          { label: "Отмена", value: "cancel" }
        ]
      });
      if (!picked || picked === "cancel") { paintRoute(); return; }
      paidAnswer = picked;
    }
    client.delivered = !!delivered;
    if (paidAnswer) client.paid = paidAnswer;
    if (track) client.mailTrack = track;
    if (mail) client.mailMethod = mail;
    courFlags[String(client.name || "").trim().toUpperCase()] = { delivered: !!delivered, ts: Date.now() };
    if (!delivered) courDetail = true;
    paintRoute();
    try {
      var body = { action: "setDelivered", day: day, client: client.name, delivered: !!delivered };
      if (paidAnswer) body.paid = paidAnswer;
      if (track) body.track = track;
      if (mail) body.mail = mail;
      var trackPhoto = sh().takeTrackPhoto ? sh().takeTrackPhoto() : "";
      if (trackPhoto) body.photoBase64 = trackPhoto;
      if (cour && cour._date) body.date = cour._date;
      if (client.matchKey) body.matchKey = client.matchKey;
      if (client.phone) body.phone = client.phone;
      // GB-50: order_id в deliveries — одна строка на заказ
      if (client.orderId || client.id) body.orderId = String(client.orderId || client.id);
      var delRes = await api().apiPost(body);
      if (!delRes || (delRes.status !== "success" && delRes.status !== "sent_opaque")) throw new Error("save");
    } catch (e) {
      client.delivered = !delivered;
      courFlags[String(client.name || "").trim().toUpperCase()] = { delivered: !delivered, ts: Date.now() };
      sh().toast("Не закрепилось, вернул как было");
      paintRoute();
    }
  }

  function isPreviewHost_() {
    try {
      if (root.__BOINYA_PREVIEW__) return true;
      var h = String((root.location && root.location.hostname) || "");
      var href = String((root.location && root.location.href) || "");
      if (/localhost|127\.0\.0\.1|pages\.dev|preview/i.test(h)) return true;
      if (/[?&]preview=1\b/i.test(href)) return true;
    } catch (e) {}
    return false;
  }

  /* ceh-pack-h1.63: текст пуша менеджеру (не клиенту). */
  function missedPushText_(client, day, dateText, reason, creatorName, segment) {
    return "🚚 Не получил доставку\n" +
      "Клиент: " + String((client && client.name) || "") + "\n" +
      "Тип: " + (segment || "—") + "\n" +
      "День: " + (day || dateText || "—") + (dateText ? (" · " + dateText) : "") + "\n" +
      "Причина: " + (reason || "не получил") + "\n" +
      (creatorName ? ("От курьера: " + creatorName + "\n") : "") +
      "\nВ Переносах у менеджера, пока не выставят новую дату.";
  }

  async function missed(index) {
    var client = cour[index];
    var day = currentDay("nxCourDay", "route");
    if (!client || client.delivered) { sh().toast("Уже отмечен доставленным"); return; }
    var reason = await sh().choice({
      title: "Не получил · " + client.name,
      text: "Коротко: почему не вручили? Менеджер получит задачу на перенос.",
      options: [
        { label: "Не открыл / не дома", value: "не дома" },
        { label: "Перенос по просьбе", value: "просил перенос" },
        { label: "Другое", value: "другое" },
        { label: "Отмена", value: "cancel" }
      ]
    });
    if (!reason || reason === "cancel") return;
    if (reason === "другое") {
      var custom = await sh().prompt({ title: "Причина", text: "например: звонок не берёт", ok: "Отправить" });
      if (custom == null) return;
      reason = String(custom || "").trim() || "другое";
    }
    var u = api().telegramUser() || {};
    var tid = String(u.id || "");
    var creatorName = [u.first_name, u.last_name].filter(Boolean).join(" ");
    var dateText = cour._date || "";
    var pushText = missedPushText_(client, day, dateText, reason, creatorName, client.segment || "");
    // courier-notgot-h1 + ceh-pack-h1.63: всегда park в Переносы; пуш менеджеру один раз через GAS.
    // Preview: park + stub текста (не early-return до park — иначе клиент останется в Курьере).
    if (!isPreviewHost_() && !tid) { sh().toast("Нужен Telegram ID"); return; }
    var dueMiss = cardMoney(client);
    var body = {
      action: "notifyMissedDelivery",
      telegramId: tid || "650923866",
      client: client.name,
      day: day,
      date: dateText,
      reason: reason,
      segment: client.segment || "",
      matchKey: client.matchKey || "",
      basket: client.basket || [],
      address: client.address || "",
      phone: client.phone || "",
      note: client.note || "",
      orderPrice: dueMiss != null ? dueMiss : (client.orderPrice != null ? client.orderPrice : ""),
      createdByName: creatorName,
      pushText: pushText
    };
    function ok(r) {
      return !!(r && (r.status === "success" || r.status === "accepted" || r.status === "sent_opaque" || r.d1Verified || r.parked));
    }
    var res = null;
    try {
      res = await api().apiGet(Object.assign({}, body, { basket: JSON.stringify(client.basket || []), _: String(Date.now()) }), { timeoutMs: 12000, cacheTtlMs: 0 });
    } catch (eGet) {}
    if (!ok(res)) {
      try { res = await api().apiPost(body); } catch (ePost) {}
    }
    if (!ok(res)) { sh().toast("Не удалось: " + ((res && res.message) || "ошибка")); return; }
    cour.splice(index, 1);
    sh().toast("Снят с дня · только в Переносах");
    paintRoute();
    if (isPreviewHost_()) {
      sh().openSheet({
        title: "Preview · пуш менеджеру",
        html: '<p class="b-note">Не отправлено (preview). Текст:</p><pre style="white-space:pre-wrap;margin:8px 0 0">' +
          esc(pushText) + "</pre>"
      });
    }
  }

  async function openMap(index) {
    var c = cour[index];
    if (!c) return;
    var route = rt();
    var saved = c.geo || route.parseGeoFromNote(c.note || "");
    var street = mapStreet(c);
    var point = { address: street };
    if (saved && saved.lat != null) point = { lat: Number(saved.lat), lon: Number(saved.lon), address: street };
    else {
      var geo = await route.geocodeAddress(route.normalizeAddressForMaps(street), true);
      if (geo) point = { lat: geo.lat, lon: geo.lon, address: street };
    }
    var url = maps() && maps().buildYandexPointUrl ? maps().buildYandexPointUrl(point) : "";
    if (url) openLink(url);
  }

  // ceh-pack-h1.70: «Все адреса на карте» убрано (мёртвый код).

  function paint() {
    sh().dock("");
    if (seg === "pack") return paintAsm();
    if (seg === "route") return paintRoute();
    paintCut();
  }

  async function show(next) {
    var items = segItems();
    if (!items.some(function (s) { return s.id === next; })) next = (items[0] && items[0].id) || "cut";
    var ticket = ++showTicket;
    seg = next;
    if (seg !== "cut" && cutSession.timer) { clearInterval(cutSession.timer); cutSession.timer = null; }
    if (next !== "route") stopCourAsmPoll();
    /* multi-day-cut-h1: подтянуть слоты до forceSmartDay, чтобы стык недель не открывал чужой Пн. */
    try {
      var countsRes = await api().apiGet({ action: "getWeekDayCounts" }, { timeoutMs: 12000, cacheTtlMs: 20000 });
      if (countsRes && Array.isArray(countsRes.items)) cehDayCounts = countsRes.items;
    } catch (eCnt) {}
    // ceh-pack-h1.8: умный день при каждом входе во вкладку + скелет до load.
    forceSmartDay(seg === "cut" ? "cut" : "route");
    if (seg === "cut") {
      cutExtraDays = loadExtraDays("cut");
      sh().main(segBar() + dayField("nxCutDay", dayOf("cut")) + sh().skeleton(3));
      await loadCut(ticket);
    } else if (seg === "pack") {
      asmExtraDays = loadExtraDays("pack");
      sh().main(segBar() + dayField("nxAsmDay", dayOf("pack")) + assemblerLineHtml() + sh().skeleton(3));
      await loadAsm(false, ticket);
    } else {
      sh().main(segBar() + dayField("nxCourDay", dayOf("route")) + sh().skeleton(3));
      await loadCour(false, ticket);
    }
  }

  function onAct(act, node, ev) {
    /* t722: открыть мини-шит доп. дней (нарезка/сборка). */
    if (act === "pr-extra-days-open") {
      var kindOpen = node && node.getAttribute("data-kind") === "cut" ? "cut" : "pack";
      var dayEl = document.getElementById(kindOpen === "cut" ? "nxCutDay" : "nxAsmDay");
      var primaryOpen = (dayEl && dayEl.value) || dayOf(kindOpen === "cut" ? "cut" : "pack");
      sh().openSheet({
        title: "Ещё дни",
        html: extraDaysSheetHtml(kindOpen, primaryOpen),
        id: "extra-days"
      });
      return true;
    }
    if (act === "pr-extra-days-done") {
      var kindDone = node && node.getAttribute("data-kind") === "cut" ? "cut" : "pack";
      sh().closeTop("ok");
      if (kindDone === "cut") { cutDone = null; loadCut(); }
      else { asm = null; asmDaySeen = ""; loadAsm(true); }
      return true;
    }
    if (act === "change") {
      var id = node && node.id;
      if (id === "nxCutDay") {
        /* multi-day-cut-h1: при смене основного дня чистим доп. дни вне «следующих». */
        var primaryCut = node.value;
        var allowCut = (wl() && wl().followingWeekDays_) ? wl().followingWeekDays_(primaryCut, days()) : [];
        saveExtraDays("cut", loadExtraDays("cut").filter(function (d) { return allowCut.indexOf(d) >= 0; }));
        cutDone = null; cutDetail = false; loadCut(); return true;
      }
      if (id === "nxAsmDay") {
        var primaryAsm = node.value;
        var allowAsm = (wl() && wl().followingWeekDays_) ? wl().followingWeekDays_(primaryAsm, days()) : [];
        saveExtraDays("pack", loadExtraDays("pack").filter(function (d) { return allowAsm.indexOf(d) >= 0; }));
        asm = null; asmDaySeen = ""; loadAsm(true); return true;
      }
      if (id === "nxCourDay") { planHtml = ""; loadCour(true); return true; }
      /* multi-day-cut-h1 */
      if (node && node.getAttribute && node.getAttribute("data-act") === "pr-extra-day") {
        var kindX = node.getAttribute("data-kind") === "cut" ? "cut" : "pack";
        var dayX = node.getAttribute("data-day") || "";
        var cur = loadExtraDays(kindX).slice();
        var on = !!node.checked;
        var ix = cur.indexOf(dayX);
        if (on && ix < 0) cur.push(dayX);
        if (!on && ix >= 0) cur.splice(ix, 1);
        saveExtraDays(kindX, cur);
        /* t722: в мини-шите только сохраняем выбор; пересчёт — по «Готово». */
        if (node.getAttribute("data-sheet") === "1") return true;
        if (kindX === "cut") { cutDone = null; loadCut(); }
        else { asm = null; asmDaySeen = ""; loadAsm(true); }
        return true;
      }
      if (node && node.getAttribute && node.getAttribute("data-act") === "pr-laid") {
        var itL = findCut(node.getAttribute("data-key"));
        if (!itL) return true;
        var prevL = !!itL.laid;
        itL.laid = !!node.checked;
        sortCut();
        paintCut();
        persistCut(itL, { laid: !!itL.laid }).then(function (ok) {
          if (!ok) { itL.laid = prevL; paintCut(); }
        });
        return true;
      }
      if (node && node.getAttribute && node.getAttribute("data-act") === "pr-done") {
        var itD = findCut(node.getAttribute("data-key"));
        if (!itD) return true;
        var prevD = !!itD.done;
        itD.done = !!node.checked;
        sortCut();
        paintCut();
        persistCut(itD, { done: !!itD.done }).then(function (ok) {
          if (!ok) { itD.done = prevD; paintCut(); return; }
          if (itD.done && cutSession.active && cutItems.every(function (x) { return x.done; })) {
            sh().confirm({ title: "Нарезка", text: "Все позиции отмечены. Завершить нарезку?", ok: "Завершить" }).then(function (go) {
              if (go) finishCut();
            });
          }
        });
        return true;
      }
      if (node && node.getAttribute && node.getAttribute("data-act") === "pr-asm") {
        setAsmFlag(node.getAttribute("data-name"), { assembled: !!node.checked });
        return true;
      }
      if (node && node.getAttribute && node.getAttribute("data-act") === "pr-del") {
        toggleDelivered(Number(node.getAttribute("data-i")), !!node.checked);
        return true;
      }
      return false;
    }
    if (!act || String(act).indexOf("pr-") !== 0) return false;
    if (act === "pr-laid" || act === "pr-done") {
      var flag = act === "pr-laid" ? "laid" : "done";
      var itF = findCut(node.getAttribute("data-key"));
      if (!itF) return true;
      var prevF = !!itF[flag];
      itF[flag] = !prevF;
      sortCut();
      paintCut();
      var patch = {};
      patch[flag] = !!itF[flag];
      persistCut(itF, patch).then(function (ok) {
        if (!ok) { itF[flag] = prevF; paintCut(); return; }
        if (flag === "done" && itF.done && cutSession.active && cutItems.every(function (x) { return x.done; })) {
          sh().confirm({ title: "Нарезка", text: "Все позиции отмечены. Завершить нарезку?", ok: "Завершить" }).then(function (go) {
            if (go) finishCut();
          });
        }
      });
      return true;
    }
    if (act === "pr-dep-open") { openDepot(); return true; }
    /* GB-43: выбор «Моё местоположение» в листе точки выезда. */
    if (act === "pr-dep-geo") { pickMyLocation(); return true; }
    if (act === "pr-dep") { setDepot(node.getAttribute("data-id")); return true; }
    if (act === "pr-cutter-ok") {
      var manual = document.getElementById("nxCutterManual");
      var manualName = manual ? String(manual.value || "").trim() : "";
      var sel = document.getElementById("nxCutterPick");
      var id = sel ? String(sel.value || "") : "";
      var name = manualName;
      if (!name && sel && sel.options && sel.selectedIndex >= 0) name = String(sel.options[sel.selectedIndex].text || "");
      if (manualName) id = "";
      var donePick = cutterWait;
      cutterWait = null;
      sh().closeTop("ok");
      if (donePick) donePick({ id: id, name: name });
      return true;
    }
    if (act === "pr-cutter") {
      var dayNow = currentDay("nxCutDay", "cut");
      askCutter().then(function (picked) {
        if (!picked || (!picked.id && !picked.name)) return;
        return saveCutter(dayNow, picked).then(function (saved) {
          if (!saved) { sh().toast("Не записалось, кто режет"); return; }
          cutCutter = saved;
          sh().toast("Сегодня режет " + (saved.name || saved.id));
          paintCut();
        });
      });
      return true;
    }
    if (act === "pr-assembler") {
      // ceh-pack-h1.12
      var dayAsm = currentDay("nxAsmDay", "pack");
      askAssembler().then(function (picked) {
        if (!picked || (!picked.id && !picked.name)) return;
        return saveAssembler(dayAsm, picked).then(function (saved) {
          if (!saved) { sh().toast("Не записалось, кто собирает"); return; }
          asmAssembler = saved;
          sh().toast("Сегодня собирает " + (saved.name || saved.id));
          paintAsm();
        });
      });
      return true;
    }
    if (act === "pr-dry-toggle") {
      // ceh-pack-h1.27
      dryOpen = !dryOpen;
      paintAsm();
      return true;
    }
    if (act === "pr-cut-start") { startCut(); return true; }
    if (act === "pr-cut-finish") { finishCut(); return true; }
    if (act === "pr-cut-more") { cutDetail = true; paintCut(); return true; }
    if (act === "pr-cut-back") { cutDetail = false; paintCut(); return true; }
    if (act === "pr-surplus-open") {
      var sk = node.getAttribute("data-k");
      var srow = findCut(sk);
      if (!srow || !isChewCut_(srow)) return true;
      sh().openSheet({
        title: srow.name || "Позиция",
        html: '<label class="b-field"><span class="b-note">Излишек</span><input class="b-field__input" id="surplus_' + esc(sk) + '" inputmode="decimal" value="' + esc(String(srow.surplus || 0)) + '"></label>',
        foot: '<button type="button" class="b-btn b-btn--main" data-act="pr-surplus" data-k="' + esc(sk) + '">Сохранить излишек</button>'
      });
      return true;
    }
    if (act === "pr-bang") {
      var it = findCut(node.getAttribute("data-k"));
      if (!it) return true;
      var next = !it.outNext;
      sh().confirm({
        title: shownProduct_(it.name),
        text: next ? "Пометить: на эту нарезку хватает, на следующую — уже нет?" : "Снять пометку дефицита на следующую нарезку?",
        ok: "Да"
      }).then(function (ok) {
        if (!ok) return;
        var prev = !!it.outNext;
        it.outNext = next;
        paintCut();
        persistCut(it, { outNext: next }).then(function (saved) {
          if (!saved) { it.outNext = prev; paintCut(); }
          else sh().toast(next ? "Помечено: нет на следующую" : "Пометка снята");
        });
      });
      return true;
    }
    if (act === "pr-surplus") {
      var key = node.getAttribute("data-k");
      var row = findCut(key);
      if (!row || !isChewCut_(row)) return true;
      var el = document.getElementById("surplus_" + key);
      var surplus = Number(String(el && el.value || "").replace(",", ".")) || 0;
      if (surplus < 0) surplus = 0;
      var prevSurplus = row.surplus;
      row.surplus = surplus;
      paintCut();
      persistCut(row, { surplus: surplus }).then(function (ok) {
        if (ok) { sh().closeTop("ok"); sh().toast("Излишек сохранён"); }
        else { row.surplus = prevSurplus; paintCut(); }
      });
      return true;
    }
    if (act === "pr-dry-save") { saveAsmDry(node.getAttribute("data-k")); return true; }
    if (act === "pr-asm-reload") { loadAsm(true); return true; }
    if (act === "pr-asm-more") { asmDetail = true; paintAsm(); return true; }
    if (act === "pr-asm-back") { asmDetail = false; paintAsm(); return true; }
    if (act === "pr-pack") {
      var k = node.getAttribute("data-k");
      packOn[k] = packOn[k] === false;
      paintAsm();
      return true;
    }
    if (act === "pr-print") {
      var name = node.getAttribute("data-name");
      var client = findAsm(name);
      setAsmFlag(name, { printed: !(client && client.printed) });
      return true;
    }
    if (act === "pr-cour-reload") { planHtml = ""; loadCour(true); return true; }
    if (act === "pr-cour-more") { courDetail = true; paintRoute(); return true; }
    if (act === "pr-cour-back") { courDetail = false; paintRoute(); return true; }
    if (act === "pr-cn") { couriersN = node.getAttribute("data-n") === "2" ? 2 : 1; readDepot(); paintRoute(); return true; }
    if (act === "pr-build") { buildPlan(); return true; }
    if (act === "pr-open") { var i = Number(node.getAttribute("data-i")); courOpen[i] = !courOpen[i]; paintRoute(); return true; }
    if (act === "pr-tel") { dialPhone(node.getAttribute("data-phone") || "", ev); return true; }
    if (act === "pr-map") { openMap(Number(node.getAttribute("data-i"))); return true; }
    if (act === "pr-miss") { missed(Number(node.getAttribute("data-i"))); return true; }
    if (act === "pr-pay-req") { sendPayRequisites(Number(node.getAttribute("data-i"))); return true; }
    if (act === "pr-mail-pay") { markMailPaid(Number(node.getAttribute("data-i"))); return true; }
    if (act === "pr-ymap") {
      var url = maps() && maps().buildYandexRouteUrl ? maps().buildYandexRouteUrl(pointsOf(Number(node.getAttribute("data-r")))) : "";
      if (url) openLink(url);
      return true;
    }
    if (act === "pr-send") { sendRoute(Number(node.getAttribute("data-r"))); return true; }
    /* courier-mail-info-h1: копировать данные почты из тегов note. */
    if (act === "pr-mail-copy") {
      var rM = Number(node.getAttribute("data-r"));
      var iM = Number(node.getAttribute("data-i"));
      var stopM = (rt().state.routes[rM] || [])[iM];
      var payM = root.BoinyaOrderPayload;
      /* courier-mail-info-h1: копирование только если stop.delivery — почта. */
      if (!payM || !payM.isActiveMailDelivery_ || !payM.isActiveMailDelivery_(stopM && stopM.delivery)) {
        sh().toast("Нет данных почты");
        return true;
      }
      var mailM = stopM && stopM.mailInfo;
      if ((!mailM || !mailM.mailOn) && stopM && stopM.clientIndex != null && cour[stopM.clientIndex]) {
        mailM = payM.mailFromNote_ ? payM.mailFromNote_(cour[stopM.clientIndex].note || "") : null;
      }
      var mailText = payM.mailInfoText_ ? payM.mailInfoText_(mailM) : "";
      if (!mailText) { sh().toast("Нет данных почты"); return true; }
      copyText(mailText).then(function (ok) { sh().toast(ok ? "Почта скопирована" : mailText); });
      return true;
    }
    if (act === "pr-ig") {
      var r = Number(node.getAttribute("data-r"));
      var si = Number(node.getAttribute("data-i"));
      var stops = rt().state.routes[r] || [];
      var text = rt().igMessageForStop(rt().state.depot, stops, si);
      copyText(text).then(function (ok) { sh().toast(ok ? "Скопировано" : text); });
      return true;
    }
    if (act === "pr-move") {
      var from = Number(node.getAttribute("data-r"));
      var idx = Number(node.getAttribute("data-i"));
      rt().moveStopBetweenRoutes(from, idx, from === 0 ? 1 : 0);
      planHtml = renderPlan();
      paintRoute();
      return true;
    }
    return false;
  }

  root.BoinyaProduction = {
    bind: function (a) { access = a; },
    show: show,
    onAct: onAct,
    seg: function () { return seg; },
    needCutterAsk_: needCutterAsk_,
    dryRawKg_: dryRawKg_,
    previewDryHtml_: function (rows) {
      var prev = asm;
      asm = { dryWeights: rows || [] };
      var html = dryWeightsHtml();
      asm = prev;
      return html;
    },
    previewCutterLine_: function (cutter) {
      var prev = cutCutter;
      cutCutter = cutter || null;
      var html = cutterLineHtml();
      cutCutter = prev;
      return html;
    },
    isChewCut_: isChewCut_,
    previewCutRow_: function (it, readonly) {
      return paintCutRow(it || {}, !!readonly);
    },
    cutVolumes_: cutVolumes_,
    cutterWage_: cutterWage_,
    cutOnlyWage_: cutOnlyWage_,
    assemblyOnlyWage_: assemblyOnlyWage_,
    missedPushText_: missedPushText_,
    slotLabel: slotLabel,
    clientTypeLabel: clientTypeLabel,
    depotHasCoords: depotHasCoords,
    windowLabel: windowLabel,
    previewRoutePay_: function (list) {
      return routePayHtml(list || []);
    },
    pauseBackground: pauseBackground,
    resumeBackground: resumeBackground,
    warm: warm,
    previewCardMoney_: cardMoney,
    previewCourierAddr_: courierAddressLine,
    refreshQuiet: function () {
      var a = document.activeElement;
      if (a && a.closest && a.closest("#nxMain") && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT")) return;
      if (seg === "cut" && document.getElementById("nxCutDay")) loadCut();
      else if (seg === "pack" && document.getElementById("nxAsmDay")) loadAsm(true);
      else if (seg === "route" && document.getElementById("nxCourDay")) loadCour(true);
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
