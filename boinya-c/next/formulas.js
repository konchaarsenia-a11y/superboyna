/* Формулы. Актуальный канон: artifacts/product-costs/PRICING-2026-10-09.md
   Подписка: себес = сырьё + 3.30/100г + 0.80/шт + 7.60×N + пакеты.
   Розница: 3.90/100г + 0.90/шт + доставка 9 (порог 80). Старые карточки не переписываются. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.BoinyaFormulas = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /* Выплата курьеру = строка «Дорога»: 4 BYN на каждую отвезено доставку. */
  var COURIER_PAY_PER_ = 4;

  function kopeck_(n) {
    var x = Number(n);
    if (!isFinite(x)) return 0;
    return Math.round((x + Number.EPSILON) * 100) / 100;
  }

  function num_(v) {
    var x = Number(v);
    return isFinite(x) ? x : 0;
  }

  function formulaParts_(input) {
    input = input || {};
    var S = num_(input.S);
    var G = num_(input.G);
    var P = num_(input.P);
    var N = num_(input.N);
    var packs = num_(input.packages);
    var g = G / 100;
    var raw = kopeck_(S);
    var cut = kopeck_(2.5 * g + 0.5 * P);
    var assembly = kopeck_(3 * N);
    var light = kopeck_(0.8 * g + 0.3 * P);
    var road = kopeck_(COURIER_PAY_PER_ * N);
    var cleanSlice = kopeck_(0.6 * N);
    var pack = kopeck_(packs);
    var recover = kopeck_(cut + light);
    var delivery = kopeck_(road + assembly + cleanSlice);
    var cost = kopeck_(raw + recover + delivery + pack);
    var wage = kopeck_(cut + assembly);
    return {
      S: raw, G: G, P: P, N: N,
      raw: raw, cut: cut, assembly: assembly, light: light, pack: pack, road: road,
      cleanSlice: cleanSlice, recover: recover, delivery: delivery,
      cost: cost, wage: wage
    };
  }

  function formulaRetail_(input) {
    input = input || {};
    var S = num_(input.S);
    var G = num_(input.G);
    var P = num_(input.P);
    var N = num_(input.N);
    var R = num_(input.R);
    var g = G / 100;
    var raw = kopeck_(S);
    var cut = kopeck_(2.5 * g + 0.5 * P);
    var light = kopeck_(0.8 * g + 0.3 * P);
    var packIn = kopeck_(0.6 * g + 0.1 * P);
    var recover = kopeck_(3.9 * g + 0.9 * P);
    var per = N > 0 ? R / N : R;
    var delivery = R > 0 && per < 80 ? kopeck_(9 * N) : 0;
    var cost = kopeck_(raw + recover + delivery);
    var price = kopeck_(R + delivery);
    var margin = kopeck_(price - cost);
    return {
      S: raw, G: G, P: P, N: N,
      raw: raw, cut: cut, assembly: kopeck_(3 * N), light: light, pack: packIn, road: kopeck_(COURIER_PAY_PER_ * N),
      cost: cost, wage: kopeck_(cut + 3 * N), recover: recover,
      R: kopeck_(R), delivery: delivery, price: price, margin: margin
    };
  }

  function formulaSub_(input) {
    input = input || {};
    var parts = formulaParts_(input);
    var R = num_(input.R);
    var F = num_(input.F);
    var packs = num_(input.packages);
    var mIn = num_(input.M != null ? input.M : input.coef);
    var M = mIn > 0 ? mIn : 2.6;
    var g = parts.G / 100;
    var n = parts.N > 0 ? parts.N : 0;
    var goodsRaw = kopeck_(kopeck_(parts.S * M) + kopeck_(3.3 * g) + kopeck_(0.8 * parts.P));
    var per = n > 0 ? R / n : R;
    var retailDelivery = R > 0 && per < 80 ? kopeck_(9 * n) : 0;
    var rDisplay = kopeck_(R + retailDelivery);
    var cap = rDisplay > 0 ? kopeck_(0.92 * rDisplay) : 0;
    var uncapped = kopeck_(goodsRaw + kopeck_(7.6 * n) + F + packs);
    var price = cap > 0 && uncapped > cap ? cap : uncapped;
    var ceiling = uncapped > price ? kopeck_(uncapped - price) : 0;
    var statedIn = input.stated;
    var stated = (statedIn != null && statedIn !== "" && isFinite(Number(statedIn)))
      ? kopeck_(statedIn)
      : Math.round(price);
    var margin = kopeck_(stated - parts.cost);
    var marginCheck = kopeck_(kopeck_((M - 1) * parts.S) + F + packs - ceiling);
    return {
      S: parts.S, G: parts.G, P: parts.P, N: parts.N, M: M,
      raw: parts.raw, cut: parts.cut, assembly: parts.assembly,
      light: parts.light, pack: parts.pack, road: parts.road,
      cleanSlice: parts.cleanSlice, recover: parts.recover, delivery: parts.delivery,
      cost: parts.cost, wage: parts.wage,
      R: kopeck_(R), F: kopeck_(F), rDisplay: rDisplay, retailDelivery: retailDelivery,
      goods: goodsRaw, goodsRaw: goodsRaw, cap: cap, ceiling: ceiling,
      price: price, stated: stated, margin: margin, marginCheck: marginCheck
    };
  }

  /* Курьеров 1 и 2 сумму не множат: ставка на доставку, не на человека. */
  function courierDayPay_(deliveredN) {
    var n = Math.floor(Number(deliveredN));
    if (!isFinite(n) || n < 0) n = 0;
    return kopeck_(COURIER_PAY_PER_ * n);
  }

  function courierDayPayOf_(list) {
    var n = 0;
    (list || []).forEach(function (c) {
      if (c && c.delivered) n++;
    });
    return courierDayPay_(n);
  }

  function bill_(v) {
    if (v == null || v === "") return { value: 0, entered: false };
    var n = Number(v);
    if (!isFinite(n)) return { value: 0, entered: false };
    return { value: kopeck_(n), entered: true };
  }

  function formulaMonth_(input) {
    input = input || {};
    var parts = formulaParts_(input);
    var revenue = kopeck_(input.revenue);
    var gross = kopeck_(revenue - parts.cost);
    // GB-38: noRent → аренда 0; иначе как раньше (пусто = 0)
    var noRent = !!(input.noRent || input.no_rent);
    var rentEntered = !noRent && !(input.rent == null || input.rent === "");
    var rent = rentEntered ? kopeck_(input.rent) : 0;
    var lightBill = bill_(input.lightBill);
    var packBill = bill_(input.packBill);
    var amort = bill_(input.amort);
    var smm = bill_(input.smm);
    var other = bill_(input.other);
    var lightGap = lightBill.entered ? kopeck_(lightBill.value - parts.light) : 0;
    var packGap = packBill.entered ? kopeck_(packBill.value - parts.pack) : 0;
    var profit = kopeck_(gross - rent - lightGap - packGap - amort.value - smm.value - other.value);
    return {
      S: parts.S, G: parts.G, P: parts.P, N: parts.N,
      raw: parts.raw, cut: parts.cut, assembly: parts.assembly,
      light: parts.light, pack: parts.pack, road: parts.road,
      cost: parts.cost, wage: parts.wage,
      revenue: revenue, gross: gross,
      rent: rent, rentDefault: !rentEntered,
      lightBill: lightBill, packBill: packBill, amort: amort, smm: smm, other: other,
      lightGap: lightGap, packGap: packGap, profit: profit
    };
  }

  function monthLastIso_(mk) {
    if (!/^\d{4}-\d{2}$/.test(String(mk || ""))) return "";
    var y = Number(mk.slice(0, 4));
    var m = Number(mk.slice(5, 7));
    var last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return mk + "-" + (last < 10 ? "0" : "") + last;
  }

  function blankAgg_() {
    return { revenue: 0, S: 0, G: 0, P: 0, N: 0, missingBasket: 0 };
  }

  function addUnits_(agg, S, G, P, n, missing) {
    agg.S = kopeck_(agg.S + num_(S));
    agg.G += num_(G);
    agg.P += num_(P);
    agg.N += num_(n);
    if (missing) agg.missingBasket += missing;
  }

  function ymdOf_(converted, ck) {
    if (!converted || !Object.prototype.hasOwnProperty.call(converted, ck)) return null;
    var v = converted[ck];
    if (v == null || v === false) return null;
    var s = String(v);
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    return "";
  }

  function settlePp_(list) {
    var yes = [];
    var rest = [];
    var gi;
    for (gi = 0; gi < list.length; gi++) {
      if (list[gi].paid === "yes") yes.push(list[gi]);
      else rest.push(list[gi]);
    }
    var pool = (yes.length ? yes : rest).slice().sort(function (x, y) {
      var xs = x.slot >= 1 ? x.slot : (yes.length ? 9 : 0);
      var ys = y.slot >= 1 ? y.slot : (yes.length ? 9 : 0);
      if (xs !== ys) return yes.length ? xs - ys : ys - xs;
      return String(x.iso) < String(y.iso) ? (yes.length ? -1 : 1) : (yes.length ? 1 : -1);
    });
    var pay = pool.length ? pool[0] : null;
    var got = [];
    for (gi = 0; gi < list.length; gi++) if (list[gi].delivered) got.push(list[gi]);
    var out = { revenue: 0, S: 0, G: 0, P: 0, N: got.length, missingBasket: 0 };
    if (!got.length) return out;
    var sig = got[0].sig;
    var same = !!sig;
    for (gi = 1; gi < got.length; gi++) {
      if (!got[gi].sig || got[gi].sig !== sig) same = false;
    }
    if (same) {
      out.S = got[0].S;
      out.G = got[0].G;
      out.P = got[0].P;
      if (got[0].missingBasket) out.missingBasket = got.length;
    } else {
      for (gi = 0; gi < got.length; gi++) {
        out.S = kopeck_(out.S + got[gi].S);
        out.G += got[gi].G;
        out.P += got[gi].P;
        if (got[gi].missingBasket) out.missingBasket++;
      }
    }
    if (pay && pay.delivered && pay.price > 0) out.revenue = pay.price;
    return out;
  }

  function freshBucket_() {
    return {
      trials: {},
      converted: {},
      spent: blankAgg_(),
      net: blankAgg_(),
      bpInNet: blankAgg_(),
      covered: blankAgg_()
    };
  }

  /* GB-50: себес БП без доставки = сырьё + нарезка + свет + пакеты (без road/assembly). */
  function bpSpentParts_(agg) {
    var p = formulaParts_(agg);
    return kopeck_(p.raw + p.cut + p.light + p.pack);
  }

  function finishBucket_(bucket) {
    var netCost = formulaParts_(bucket.net).cost;
    var net = kopeck_(bucket.net.revenue - netCost);
    var spent = bpSpentParts_(bucket.spent);
    var inNet = bpSpentParts_(bucket.bpInNet);
    var outside = kopeck_(spent - inNet);
    return {
      trials: Object.keys(bucket.trials).length,
      converted: Object.keys(bucket.converted).length,
      spent: spent,
      net: net,
      outside: outside,
      // GB-50: окупаемость партнёров не считаем (отложено)
      payback: null,
      covered: bpSpentParts_(bucket.covered),
      missingBasket: bucket.net.missingBasket
    };
  }

  function bucketAlive_(bucket) {
    return Object.keys(bucket.trials).length > 0 ||
      bucket.spent.N > 0 || bucket.net.N > 0 || bucket.covered.N > 0 || bucket.net.revenue > 0;
  }

  var ECONOMY_ATTR_ = "Партнёр точки берётся из поля партнёра на строке БП, кто привёл. На ПП и розницу имя не копируется: клиент остаётся у партнёра первой БП. Если имён несколько, остаётся самое раннее. Заказы типа «Партнёр» в блок не входят.";

  /**
   * Чистые перешедших и партнёры.
   * rows: {ck,name,iso,src,delivered,price,S,G,P,sig,missingBasket,slot,paid,partner,partnerPays}
   * opts.converted: ck -> YYYY-MM-DD, или "" если перешёл, но даты нет.
   * Чистые = выручка − себес §3 по всем отвезено доставкам перешедшего, включая его БП.
   * Окупаемость = чистые − себес БП тех, кто не вошёл в чистые. БП перешедших второй раз не вычитается.
   */
  function formulaEconomy_(rows, opts) {
    rows = rows || [];
    opts = opts || {};
    var monthKey = String(opts.monthKey || "").slice(0, 7);
    var monthLast = monthLastIso_(monthKey);
    var converted = opts.converted || {};
    var coverage = {
      rows: rows.length,
      delivered: 0,
      notDelivered: 0,
      missingBasket: 0,
      mixedPartner: 0,
      bpWithoutPartner: 0,
      convertDateUnknown: 0
    };
    var clients = {};
    function ensure_(ck, name) {
      if (!clients[ck]) {
        clients[ck] = {
          ck: ck, name: name || ck, partner: "", partnerIso: "", partnerPays: false, mixed: false,
          pp: {}, retail: [], bp: []
        };
      } else if (name && clients[ck].name === clients[ck].ck) clients[ck].name = name;
      return clients[ck];
    }
    var i;
    for (i = 0; i < rows.length; i++) {
      var row = rows[i] || {};
      var ck = String(row.ck || "").trim();
      var src = String(row.src || "");
      var iso = String(row.iso || "").slice(0, 10);
      if (!ck || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
      if (src !== "pp" && src !== "retail" && src !== "bp") continue;
      var cl = ensure_(ck, row.name);
      if (row.delivered) coverage.delivered++;
      else coverage.notDelivered++;
      if (row.delivered && row.missingBasket) coverage.missingBasket++;
      if (src === "bp") {
        var pname = String(row.partner || "").trim();
        if (pname) {
          if (!cl.partner) {
            cl.partner = pname;
            cl.partnerIso = iso;
            cl.partnerPays = !!row.partnerPays;
          } else if (cl.partner.toLowerCase() !== pname.toLowerCase()) {
            if (iso < cl.partnerIso) {
              cl.partner = pname;
              cl.partnerIso = iso;
              cl.partnerPays = !!row.partnerPays;
            }
            if (!cl.mixed) {
              cl.mixed = true;
              coverage.mixedPartner++;
            }
          }
        }
        cl.bp.push({
          iso: iso, delivered: !!row.delivered,
          S: num_(row.S), G: num_(row.G), P: num_(row.P),
          missingBasket: !!row.missingBasket, partnerPays: !!row.partnerPays
        });
      } else if (src === "pp") {
        var mk = iso.slice(0, 7);
        if (!cl.pp[mk]) cl.pp[mk] = [];
        cl.pp[mk].push({
          iso: iso, slot: Number(row.slot) || 0, price: num_(row.price),
          delivered: !!row.delivered, paid: String(row.paid || ""),
          S: num_(row.S), G: num_(row.G), P: num_(row.P),
          sig: String(row.sig || ""), missingBasket: !!row.missingBasket
        });
      } else {
        cl.retail.push({
          iso: iso, delivered: !!row.delivered, price: num_(row.price),
          S: num_(row.S), G: num_(row.G), P: num_(row.P), missingBasket: !!row.missingBasket
        });
      }
    }

    function addBp_(bucket, row) {
      // «Платит себестоимость» снят с UI. Дальше себес всегда в spent.
      // Сырьё partnerPays не переписываем и в расчёте не учитываем.
      addUnits_(bucket.spent, row.S, row.G, row.P, 1, row.missingBasket ? 1 : 0);
    }
    function pushNet_(bucket, piece, bpPiece) {
      addUnits_(bucket.net, piece.S, piece.G, piece.P, piece.N, piece.missingBasket || 0);
      bucket.net.revenue = kopeck_(bucket.net.revenue + num_(piece.revenue));
      if (bpPiece) addUnits_(bucket.bpInNet, bpPiece.S, bpPiece.G, bpPiece.P, bpPiece.N, bpPiece.missingBasket || 0);
    }

    var life = freshBucket_();
    var month = freshBucket_();
    var partners = {};
    function partnerBucket_(name) {
      var key = String(name || "").toLowerCase();
      if (!partners[key]) {
        partners[key] = { name: name, paysCost: false, life: freshBucket_(), month: freshBucket_() };
      }
      return partners[key];
    }
    var noPartner = {};
    var keys = Object.keys(clients);
    for (i = 0; i < keys.length; i++) {
      var c = clients[keys[i]];
      var ymd = ymdOf_(converted, c.ck);
      var convLife = ymd != null;
      var convMonth = !!(monthKey && convLife && (ymd === "" || ymd <= monthLast));
      if (ymd === "") coverage.convertDateUnknown++;
      var pb = c.partner ? partnerBucket_(c.partner) : null;
      var hadBp = false;
      var hadBpMonth = false;
      var bi;
      for (bi = 0; bi < c.bp.length; bi++) {
        var b = c.bp[bi];
        if (!b.delivered) continue;
        hadBp = true;
        var inMonth = !!(monthKey && b.iso.slice(0, 7) === monthKey);
        if (inMonth) hadBpMonth = true;
        addBp_(life, b);
        if (inMonth) addBp_(month, b);
        if (pb) {
          addBp_(pb.life, b);
          if (inMonth) addBp_(pb.month, b);
        }
      }
      if (hadBp && !c.partner) noPartner[c.ck] = true;
      if (hadBp) life.trials[c.ck] = true;
      if (hadBp && convLife) life.converted[c.ck] = true;
      if (hadBpMonth) month.trials[c.ck] = true;
      if (hadBpMonth && convMonth) month.converted[c.ck] = true;
      if (pb && hadBp) pb.life.trials[c.ck] = true;
      if (pb && hadBp && convLife) pb.life.converted[c.ck] = true;
      if (pb && hadBpMonth) pb.month.trials[c.ck] = true;
      if (pb && hadBpMonth && convMonth) pb.month.converted[c.ck] = true;
      if (!convLife && !convMonth) continue;
      var ppFlat = [];
      var ppMonths = Object.keys(c.pp);
      var mi;
      for (mi = 0; mi < ppMonths.length; mi++) ppFlat = ppFlat.concat(c.pp[ppMonths[mi]]);
      var shares = formulaPpClientMonths_(ppFlat);
      var shareKeys = Object.keys(shares);
      for (mi = 0; mi < shareKeys.length; mi++) {
        var settled = shares[shareKeys[mi]];
        if (!(settled.N > 0)) continue;
        var piece = {
          S: settled.S, G: settled.G, P: settled.P, N: settled.N,
          revenue: settled.revenue, missingBasket: settled.missingBasket
        };
        if (convLife) {
          pushNet_(life, piece, null);
          if (pb) pushNet_(pb.life, piece, null);
        }
        if (convMonth && shareKeys[mi] === monthKey) {
          pushNet_(month, piece, null);
          if (pb) pushNet_(pb.month, piece, null);
        }
      }
      var ri;
      for (ri = 0; ri < c.retail.length; ri++) {
        var rt = c.retail[ri];
        if (!rt.delivered) continue;
        var rp = { S: rt.S, G: rt.G, P: rt.P, N: 1, revenue: rt.price, missingBasket: rt.missingBasket ? 1 : 0 };
        if (convLife) {
          pushNet_(life, rp, null);
          if (pb) pushNet_(pb.life, rp, null);
        }
        if (convMonth && monthKey && rt.iso.slice(0, 7) === monthKey) {
          pushNet_(month, rp, null);
          if (pb) pushNet_(pb.month, rp, null);
        }
      }
      for (bi = 0; bi < c.bp.length; bi++) {
        var br = c.bp[bi];
        if (!br.delivered) continue;
        var bpPiece = { S: br.S, G: br.G, P: br.P, N: 1, revenue: 0, missingBasket: br.missingBasket ? 1 : 0 };
        if (convLife) {
          pushNet_(life, bpPiece, bpPiece);
          if (pb) pushNet_(pb.life, bpPiece, bpPiece);
        }
        if (convMonth && monthKey && br.iso.slice(0, 7) === monthKey) {
          pushNet_(month, bpPiece, bpPiece);
          if (pb) pushNet_(pb.month, bpPiece, bpPiece);
        }
      }
    }
    coverage.bpWithoutPartner = Object.keys(noPartner).length;
    var note = "В чистые входят только доставки с отметкой «отвёз».";
    if (coverage.missingBasket > 0) {
      note += " Без состава " + coverage.missingBasket + ": сырьё и граммы по ним нули, доставка и цена остаются.";
    }
    if (coverage.notDelivered > 0) note += " Без отметки «отвёз», не в деньгах: " + coverage.notDelivered + ".";
    if (coverage.convertDateUnknown > 0) note += " Без даты перехода: " + coverage.convertDateUnknown + ", они в месяце и за всё время.";
    if (coverage.mixedPartner > 0) note += " Несколько партнёров у клиента: " + coverage.mixedPartner + ", оставлено раннее имя.";
    var listLife = [];
    var listMonth = [];
    var pkeys = Object.keys(partners);
    for (i = 0; i < pkeys.length; i++) {
      var p = partners[pkeys[i]];
      if (bucketAlive_(p.life)) listLife.push(Object.assign({ name: p.name, paysCost: !!p.paysCost }, finishBucket_(p.life)));
      if (monthKey && bucketAlive_(p.month)) listMonth.push(Object.assign({ name: p.name, paysCost: !!p.paysCost }, finishBucket_(p.month)));
    }
    function byPay_(a, b) { return (b.payback || 0) - (a.payback || 0); }
    listLife.sort(byPay_);
    listMonth.sort(byPay_);
    return {
      ok: true,
      monthKey: monthKey,
      attribution: ECONOMY_ATTR_,
      coverage: coverage,
      note: note,
      bp: { month: finishBucket_(month), life: finishBucket_(life) },
      partners: { month: listMonth, life: listLife }
    };
  }

  function isoDay_(iso) {
    return String(iso || "").slice(0, 10);
  }

  function daysBetweenIso_(a, b) {
    var pa = isoDay_(a).split("-");
    var pb = isoDay_(b).split("-");
    if (pa.length < 3 || pb.length < 3) return 0;
    var ua = Date.UTC(Number(pa[0]), Number(pa[1]) - 1, Number(pa[2]));
    var ub = Date.UTC(Number(pb[0]), Number(pb[1]) - 1, Number(pb[2]));
    return Math.round((ub - ua) / 86400000);
  }

  function addDaysIso_(iso, n) {
    var p = isoDay_(iso).split("-");
    var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
    d.setUTCDate(d.getUTCDate() + (Number(n) || 0));
    var m = d.getUTCMonth() + 1;
    var day = d.getUTCDate();
    return d.getUTCFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }

  function monthBoundsIso_(mk) {
    var y = Number(String(mk).slice(0, 4));
    var m = Number(String(mk).slice(5, 7));
    var last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: mk + "-01", to: mk + "-" + (last < 10 ? "0" : "") + last };
  }

  function ppSlot_(row) {
    return Number(row && row.slot) || 0;
  }

  function ppStartsCycle_(prev, row) {
    var slot = ppSlot_(row);
    var prevSlot = ppSlot_(prev);
    var gap = daysBetweenIso_(prev.iso, row.iso);
    if (slot === 1) return true;
    if (slot >= 1 && prevSlot >= 1 && slot < prevSlot) return true;
    if (gap >= 18) return true;
    return false;
  }

  function ppSplitCycles_(rows) {
    var list = (rows || []).slice().sort(function (a, b) {
      if (a.iso !== b.iso) return a.iso < b.iso ? -1 : 1;
      return ppSlot_(a) - ppSlot_(b);
    });
    var cycles = [];
    var cur = [];
    var prev = null;
    var i;
    for (i = 0; i < list.length; i++) {
      if (prev && ppStartsCycle_(prev, list[i])) {
        cycles.push(cur);
        cur = [];
      }
      cur.push(list[i]);
      prev = list[i];
    }
    if (cur.length) cycles.push(cur);
    return cycles;
  }

  function ppRowCopy_(row, price) {
    var copy = {};
    var k;
    for (k in row) {
      if (Object.prototype.hasOwnProperty.call(row, k)) copy[k] = row[k];
    }
    copy.price = price;
    return copy;
  }

  /* Неоплата ПП1 + ПП2 того же месяца: сумма один раз на ПП2.
     payDue важнее. Нет второй в месяце — сумма остаётся на ПП1.
     payMoved без второй в этом окне не считается здесь (она на ПП2). */
  function ppMovedCarrier_(cycle) {
    var due = null;
    var i;
    for (i = 0; i < cycle.length; i++) {
      var d = Number(cycle[i].payDue);
      if (isFinite(d) && d > 0) {
        due = cycle[i];
        break;
      }
    }
    if (due) return { row: due, amount: Math.round(Number(due.payDue) * 100) / 100 };
    var yes = false;
    var first = null;
    var second = null;
    for (i = 0; i < cycle.length; i++) {
      var row = cycle[i];
      var paid = String(row.paid || "");
      if (paid === "yes") yes = true;
      var slot = ppSlot_(row);
      if (!first && slot < 2 && paid === "no") first = row;
      if (!second && slot >= 2) second = row;
    }
    if (yes || !first) return null;
    var amount = num_(first.price);
    if (!(amount > 0)) return null;
    var fm = isoDay_(first.iso).slice(0, 7);
    var sm = second ? isoDay_(second.iso).slice(0, 7) : "";
    if (second && fm && fm === sm) return { row: second, amount: amount };
    if (String(first.payMoved || "") === "pp2") return null;
    return { row: first, amount: amount };
  }

  function ppPayRow_(cycle) {
    var moved = ppMovedCarrier_(cycle);
    if (moved) return ppRowCopy_(moved.row, moved.amount);
    var yes = [];
    var open = [];
    var i;
    for (i = 0; i < cycle.length; i++) {
      var row = cycle[i];
      var paid = String(row.paid || "");
      if (paid === "yes") yes.push(row);
      else if (paid !== "no") {
        var slot = ppSlot_(row);
        if (slot >= 2) continue;
        if (slot === 0 && row !== cycle[0]) continue;
        open.push(row);
      }
    }
    var pool = (yes.length ? yes : open).slice().sort(function (a, b) {
      var as = ppSlot_(a) >= 1 ? ppSlot_(a) : 9;
      var bs = ppSlot_(b) >= 1 ? ppSlot_(b) : 9;
      if (as !== bs) return as - bs;
      return a.iso < b.iso ? -1 : 1;
    });
    return pool.length ? pool[0] : null;
  }

  function ppMonthCarrier_(cycle, from, to) {
    function inn(iso) {
      iso = isoDay_(iso);
      return (!from || iso >= from) && (!to || iso <= to);
    }
    var pay = ppPayRow_(cycle);
    if (pay && inn(pay.iso)) return pay;
    var pick = null;
    var i;
    for (i = 0; i < (cycle || []).length; i++) {
      var row = cycle[i];
      if (!row.delivered || !inn(row.iso)) continue;
      var slot = ppSlot_(row);
      if (slot >= 2 && String(row.paid || "") !== "yes") continue;
      if (!pick || isoDay_(row.iso) < isoDay_(pick.iso)) pick = row;
    }
    return pick;
  }

  function blankShare_() {
    return { revenue: 0, S: 0, G: 0, P: 0, N: 0, missingBasket: 0 };
  }

  function formulaPpClientMonths_(rows) {
    var cycles = ppSplitCycles_(rows || []);
    var by = {};
    function bucket(mk) {
      if (!by[mk]) by[mk] = blankShare_();
      return by[mk];
    }
    var ci;
    for (ci = 0; ci < cycles.length; ci++) {
      var cycle = cycles[ci];
      var seen = {};
      var ri;
      for (ri = 0; ri < cycle.length; ri++) {
        var row = cycle[ri];
        var mk = isoDay_(row.iso).slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(mk)) continue;
        if (row.missingBasket && row.delivered) bucket(mk).missingBasket++;
        if (!row.delivered) continue;
        var b = bucket(mk);
        if (!seen[mk]) seen[mk] = {};
        var sig = String(row.sig || "");
        if (!(sig && seen[mk][sig])) {
          b.S = kopeck_(b.S + num_(row.S));
          b.G += num_(row.G);
          b.P += num_(row.P);
        }
        b.N += 1;
        if (sig) seen[mk][sig] = true;
      }
      var movedPay = ppMovedCarrier_(cycle);
      if (movedPay) {
        var mrow = movedPay.row;
        if (mrow.delivered && movedPay.amount > 0) {
          var mmk = isoDay_(mrow.iso).slice(0, 7);
          if (/^\d{4}-\d{2}$/.test(mmk)) bucket(mmk).revenue = kopeck_(bucket(mmk).revenue + movedPay.amount);
        }
      } else {
      var priced = {};
      for (ri = 0; ri < cycle.length; ri++) {
        var prow = cycle[ri];
        if (!prow.delivered || !(num_(prow.price) > 0)) continue;
        var pslot = ppSlot_(prow);
        var ppayed = String(prow.paid || "");
        if (pslot >= 2 && ppayed !== "yes") continue;
        var pmk = isoDay_(prow.iso).slice(0, 7);
        if (!priced[pmk]) priced[pmk] = prow;
      }
      var pkeys = Object.keys(priced);
      var pi;
      for (pi = 0; pi < pkeys.length; pi++) {
        bucket(pkeys[pi]).revenue = kopeck_(bucket(pkeys[pi]).revenue + num_(priced[pkeys[pi]].price));
      }
      }
    }
    return by;
  }

  function formulaRollup_(rows, opts) {
    opts = opts || {};
    var from = isoDay_(opts.fromIso);
    var to = isoDay_(opts.toIso);
    if (!from && !to && /^\d{4}-\d{2}$/.test(String(opts.monthKey || ""))) {
      var bounds = monthBoundsIso_(String(opts.monthKey));
      from = bounds.from;
      to = bounds.to;
    }
    var look = from ? addDaysIso_(from, -35) : "";
    var out = {
      ok: true,
      deliveredOnly: true,
      from: from,
      to: to,
      S: 0, G: 0, P: 0, N: 0,
      revenue: 0,
      ppRevenue: 0,
      retailRevenue: 0,
      pp: { S: 0, G: 0, P: 0, N: 0, revenue: 0 },
      retail: { S: 0, G: 0, P: 0, N: 0, revenue: 0 },
      bp: { S: 0, G: 0, P: 0, N: 0 },
      partner: { S: 0, G: 0, P: 0, N: 0, revenue: 0 },
      partnerRevenue: 0,
      mailN: 0,
      pending: { revenue: 0, N: 0, ppRevenue: 0, retailRevenue: 0, partnerRevenue: 0 },
      skippedPartner: 0,
      missingBasket: 0,
      missingPrice: 0,
      wageSplit: false,
      wageNote: "В памяти доставок нет, кто нарезал каждую строку. Вся сумма за период у выбранного нарезчика-сборщика."
    };
    function inside(iso) {
      return (!from || iso >= from) && (!to || iso <= to);
    }
    function looked(iso) {
      return !!(look && iso >= look && from && iso < from);
    }
    function addU(bucket, S, G, P, n) {
      bucket.S = kopeck_(bucket.S + num_(S));
      bucket.G += num_(G);
      bucket.P += num_(P);
      bucket.N += num_(n);
    }
    var pp = {};
    var rest = [];
    var i;
    for (i = 0; i < (rows || []).length; i++) {
      var row = rows[i] || {};
      var iso = isoDay_(row.iso);
      var src = String(row.src || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
      if (src === "pp") {
        if (!inside(iso) && !looked(iso)) continue;
        var ck = String(row.ck || "");
        if (!ck) continue;
        if (!pp[ck]) pp[ck] = [];
        pp[ck].push(row);
        continue;
      }
      if (!inside(iso)) continue;
      if (src !== "retail" && src !== "bp" && src !== "partner") continue;
      rest.push(row);
    }
    for (i = 0; i < rest.length; i++) {
      var one = rest[i];
      var price = num_(one.price);
      if (String(one.src) === "partner") {
        if (one.missingBasket) out.missingBasket++;
        addU(out, one.S, one.G, one.P, 1);
        addU(out.partner, one.S, one.G, one.P, 1);
        if (one.viaMail) out.mailN += 1;
        if (price > 0) {
          out.revenue = kopeck_(out.revenue + price);
          out.partnerRevenue = kopeck_(out.partnerRevenue + price);
          out.partner.revenue = kopeck_(out.partner.revenue + price);
        }
        continue;
      }
      if (one.delivered && one.missingBasket) out.missingBasket++;
      if (one.delivered) {
        addU(out, one.S, one.G, one.P, 1);
        if (one.viaMail) out.mailN += 1;
        if (String(one.src) === "bp") addU(out.bp, one.S, one.G, one.P, 1);
        else {
          addU(out.retail, one.S, one.G, one.P, 1);
          if (price > 0) {
            out.revenue = kopeck_(out.revenue + price);
            out.retailRevenue = kopeck_(out.retailRevenue + price);
            out.retail.revenue = kopeck_(out.retail.revenue + price);
          } else out.missingPrice++;
        }
      } else {
        out.pending.N += 1;
        if (price > 0 && String(one.src) !== "bp") {
          out.pending.revenue = kopeck_(out.pending.revenue + price);
          if (String(one.src) === "partner") {
            out.pending.partnerRevenue = kopeck_(out.pending.partnerRevenue + price);
          } else {
            out.pending.retailRevenue = kopeck_(out.pending.retailRevenue + price);
          }
        }
      }
    }
    var keys = Object.keys(pp);
    for (i = 0; i < keys.length; i++) {
      var cycles = ppSplitCycles_(pp[keys[i]]);
      var ci;
      for (ci = 0; ci < cycles.length; ci++) {
        var cycle = cycles[ci];
        var pay = ppMonthCarrier_(cycle, from, to);
        var seen = {};
        var ri;
        for (ri = 0; ri < cycle.length; ri++) {
          var slotRow = cycle[ri];
          var slotIso = isoDay_(slotRow.iso);
        if (!inside(slotIso)) continue;
        if (slotRow.delivered && slotRow.missingBasket) out.missingBasket++;
        if (slotRow.delivered) {
            var sig = String(slotRow.sig || "");
            if (!(sig && seen[sig])) addU(out, slotRow.S, slotRow.G, slotRow.P, 0);
            if (!(sig && seen[sig])) addU(out.pp, slotRow.S, slotRow.G, slotRow.P, 0);
            addU(out, 0, 0, 0, 1);
            addU(out.pp, 0, 0, 0, 1);
            if (slotRow.viaMail) out.mailN += 1;
            if (sig) seen[sig] = true;
          } else out.pending.N += 1;
        }
        if (!pay) continue;
        var payIso = isoDay_(pay.iso);
        var payPrice = num_(pay.price);
        if (!inside(payIso)) continue;
        if (pay.delivered && payPrice > 0) {
          out.revenue = kopeck_(out.revenue + payPrice);
          out.ppRevenue = kopeck_(out.ppRevenue + payPrice);
          out.pp.revenue = kopeck_(out.pp.revenue + payPrice);
        } else if (!pay.delivered && payPrice > 0) {
          out.pending.revenue = kopeck_(out.pending.revenue + payPrice);
          out.pending.ppRevenue = kopeck_(out.pending.ppRevenue + payPrice);
        } else if (pay.delivered && !(payPrice > 0)) out.missingPrice++;
      }
    }
    return out;
  }

  /* Чистые каждого дня: тот же роллап, что статистика, день = from=to. Валовая = выручка − себес. */
  function formulaDayMap_(rows, fromIso, toIso) {
    var from = isoDay_(fromIso);
    var to = isoDay_(toIso);
    var out = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return out;
    var iso = from;
    var guard = 0;
    while (iso <= to && guard < 45) {
      var roll = formulaRollup_(rows, { fromIso: iso, toIso: iso });
      var month = formulaMonth_({
        revenue: roll.revenue,
        S: roll.S,
        G: roll.G,
        P: roll.P,
        N: roll.N
      });
      if (roll.N > 0 || roll.revenue > 0 || (roll.pending && roll.pending.N > 0)) {
        out[iso] = {
          revenue: month.revenue,
          cost: month.cost,
          clean: month.gross,
          S: roll.S,
          G: roll.G,
          P: roll.P,
          N: roll.N
        };
      }
      iso = addDaysIso_(iso, 1);
      guard++;
    }
    return out;
  }

  var TAX_RATE_ = 0.2;
  var DELIVERY_REST_ = 0.6;
  var RENT_DEFAULT_ = 0;

  function reconBand_(allowance) {
    var pct = kopeck_(Math.abs(num_(allowance)) * 0.05);
    return pct > 5 ? pct : 5;
  }

  function reconcile_(allowance, paid, entered, name) {
    var allow = kopeck_(allowance);
    if (!entered) {
      return { key: name || "", state: "empty", allowance: allow, paid: 0, gap: 0, text: "" };
    }
    var real = kopeck_(paid);
    var diff = kopeck_(allow - real);
    var band = reconBand_(allow);
    if (Math.abs(diff) <= band) {
      return { key: name || "", state: "close", allowance: allow, paid: real, gap: 0, text: "" };
    }
    var title = name || "статью";
    if (diff > 0) {
      return {
        key: name || "",
        state: "under",
        allowance: allow,
        paid: real,
        gap: diff,
        text: "На " + title + " потрачено меньше заложенного, +" + diff.toFixed(2) + " BYN в чистое"
      };
    }
    var over = kopeck_(Math.abs(diff));
    return {
      key: name || "",
      state: "over",
      allowance: allow,
      paid: real,
      gap: diff,
      text: "На " + title + " уходит больше, чем заложено: перерасход " + over.toFixed(2) + " BYN"
    };
  }

  function isoUtc_(iso) {
    var p = String(iso || "").slice(0, 10).split("-");
    if (p.length < 3) return NaN;
    return Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function daysBetween_(a, b) {
    var n = Math.round((isoUtc_(b) - isoUtc_(a)) / 86400000);
    return isFinite(n) ? n : 0;
  }

  function pad2_(n) { return n < 10 ? "0" + n : String(n); }

  function addMonthsIso_(iso, months) {
    var p = String(iso || "").slice(0, 10).split("-");
    var y = Number(p[0]);
    var m0 = Number(p[1]) - 1 + months;
    var d = Number(p[2]);
    var dt = new Date(Date.UTC(y, m0, 1));
    var last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
    if (d > last) d = last;
    return dt.getUTCFullYear() + "-" + pad2_(dt.getUTCMonth() + 1) + "-" + pad2_(d);
  }

  function overlapDays_(start, end, from, to) {
    var a = start > from ? start : from;
    var b = end < to ? end : to;
    var n = daysBetween_(a, b);
    return n > 0 ? n : 0;
  }

  function amortMonth_(repairs, monthKey) {
    var mk = String(monthKey || "").slice(0, 7);
    var out = { amount: 0, forward: false, note: "" };
    if (!/^\d{4}-\d{2}$/.test(mk)) return out;
    // GB-50: ровно 1/12 в каждый из 12 календарных месяцев начиная с месяца покупки
    var sum = 0;
    var i;
    for (i = 0; i < (repairs || []).length; i++) {
      var r = repairs[i] || {};
      if (r.personal) continue;
      var date = String(r.date || "").slice(0, 10);
      var amount = num_(r.amount);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(amount > 0)) continue;
      var startMk = date.slice(0, 7);
      var endMk = addMonthsIso_(date, 12).slice(0, 7);
      // месяцы [startMk, endMk): 12 штук; endMk не включаем
      if (mk < startMk || mk >= endMk) continue;
      sum += amount / 12;
    }
    out.amount = kopeck_(sum);
    out.forward = true;
    out.note = "Каждая покупка списывается по 1/12 в течение 12 месяцев";
    return out;
  }

  function expenseBucket_(rows, monthKey) {
    var mk = String(monthKey || "").slice(0, 7);
    var paid = { light: 0, raw: 0, pack: 0, wage: 0, fuel: 0, amort: 0 };
    var entered = { light: false, raw: false, pack: false, wage: false, fuel: false, amort: false };
    var project = { coupon: 0, tool: 0, smm: 0, other: 0 };
    var rent = 0;
    var rentEntered = false;
    var i;
    for (i = 0; i < (rows || []).length; i++) {
      var r = rows[i] || {};
      if (r.personal) continue;
      if (String(r.date || "").slice(0, 7) !== mk) continue;
      var amount = num_(r.amount);
      var cat = String(r.category || "");
      if (cat === "rent") {
        rent = kopeck_(rent + amount);
        rentEntered = true;
      } else if (Object.prototype.hasOwnProperty.call(paid, cat)) {
        paid[cat] = kopeck_(paid[cat] + amount);
        entered[cat] = true;
      } else if (Object.prototype.hasOwnProperty.call(project, cat)) {
        project[cat] = kopeck_(project[cat] + amount);
      }
    }
    return { paid: paid, entered: entered, project: project, rent: rent, rentEntered: rentEntered };
  }

  function formulaClose_(input) {
    input = input || {};
    var parts = formulaParts_(input);
    var revenue = kopeck_(input.revenue);
    var gross = kopeck_(revenue - parts.cost);
    var deliveryRest = kopeck_(DELIVERY_REST_ * parts.N);
    var bucket = input.bucket || expenseBucket_(input.rows, input.monthKey);
    var amort = input.amort || amortMonth_(input.repairs, input.monthKey);
    // GB-38: noRent обнуляет аренду; setupRent приоритетнее расходов
    var noRent = !!(input.noRent || input.no_rent);
    var rentEntered = !!bucket.rentEntered;
    var rent = rentEntered ? kopeck_(bucket.rent) : RENT_DEFAULT_;
    if (noRent) {
      rentEntered = false;
      rent = 0;
    } else if (input.setupRentEntered) {
      rentEntered = true;
      rent = kopeck_(input.setupRent);
    }
    // GB-50: счета stats_month_money как в formulaMonth_ (свет/пакеты заменяют план, остальное вычитается)
    var lightBill = bill_(input.lightBill);
    var packBill = bill_(input.packBill);
    var amortBill = bill_(input.amortBill != null ? input.amortBill : input.setupAmort);
    var smmBill = bill_(input.smmBill != null ? input.smmBill : input.smm);
    var otherBill = bill_(input.otherBill != null ? input.otherBill : input.other);
    if (amortBill.entered) amort = { amount: amortBill.value, forward: false, note: "Счёт амортизации за месяц" };
    var lightGap = lightBill.entered ? kopeck_(lightBill.value - parts.light) : 0;
    var packGap = packBill.entered ? kopeck_(packBill.value - parts.pack) : 0;
    var spec = [
      ["light", "свет", parts.light],
      ["raw", "сырьё", parts.raw],
      ["pack", "пакеты", parts.pack],
      ["wage", "зарплаты", parts.wage],
      ["fuel", "заправки", parts.road]
      // GB-50: amort не в reconcile — только 1/12, без полного списания в месяц оплаты
    ];
    var recon = [];
    var gapSum = 0;
    var si;
    for (si = 0; si < spec.length; si++) {
      var key = spec[si][0];
      // если есть счёт за свет/пакеты — сверку по формуле пропускаем (счёт уже в lightGap/packGap)
      if (key === "light" && lightBill.entered) {
        recon.push({ key: key, state: "bill", allowance: parts.light, paid: lightBill.value, gap: 0, text: "" });
        continue;
      }
      if (key === "pack" && packBill.entered) {
        recon.push({ key: key, state: "bill", allowance: parts.pack, paid: packBill.value, gap: 0, text: "" });
        continue;
      }
      var row = reconcile_(spec[si][2], bucket.paid[key], bucket.entered[key], spec[si][1]);
      row.key = key;
      recon.push(row);
      gapSum = kopeck_(gapSum + row.gap);
    }
    var projectSum = kopeck_(bucket.project.coupon + bucket.project.tool + bucket.project.smm + bucket.project.other);
    if (smmBill.entered) {
      projectSum = kopeck_(projectSum - bucket.project.smm + smmBill.value);
      bucket.project.smm = smmBill.value;
    }
    if (otherBill.entered) {
      projectSum = kopeck_(projectSum - bucket.project.other + otherBill.value);
      bucket.project.other = otherBill.value;
    }
    // GB-50 п.6: пропорция для неполного периода
    var periodFactor = 1;
    if (input.periodDays != null && input.monthDays != null) {
      var pd = Number(input.periodDays) || 0;
      var md = Number(input.monthDays) || 0;
      if (pd > 0 && md > 0 && pd < md) periodFactor = pd / md;
    }
    var rentAdj = kopeck_(rent * periodFactor);
    var amortAdj = kopeck_(amort.amount * periodFactor);
    var projectAdj = kopeck_(projectSum * periodFactor);
    var lightGapAdj = kopeck_(lightGap * periodFactor);
    var packGapAdj = kopeck_(packGap * periodFactor);
    var profit = kopeck_(gross - rentAdj + gapSum - projectAdj - amortAdj - lightGapAdj - packGapAdj);
    // GB-50: реклама ДО налога
    var ads = kopeck_(input.adsAmount || 0);
    if (periodFactor < 1) ads = kopeck_(ads * periodFactor);
    var profitBeforeTax = kopeck_(profit - ads);
    // GB-50: налог 0% по умолчанию; 20% только если флаг выключен (noTax=false явно)
    var noTax = input.noTax != null || input.no_tax != null
      ? !!(input.noTax || input.no_tax)
      : true;
    var taxRate = noTax ? 0 : TAX_RATE_;
    var tax = !noTax && profitBeforeTax > 0 ? kopeck_(profitBeforeTax * TAX_RATE_) : 0;
    var afterTax = noTax ? profitBeforeTax : kopeck_(profitBeforeTax - tax);
    return {
      revenue: revenue,
      gross: gross,
      cost: parts.cost,
      raw: parts.raw,
      cut: parts.cut,
      assembly: parts.assembly,
      light: parts.light,
      pack: parts.pack,
      road: parts.road,
      wage: parts.wage,
      N: parts.N,
      deliveryRest: deliveryRest,
      rent: rentAdj,
      rentDefault: !rentEntered,
      recon: recon,
      project: bucket.project,
      projectSum: projectAdj,
      amort: amortAdj,
      amortNote: amort.note,
      amortForward: amort.forward,
      ads: ads,
      profit: profitBeforeTax,
      profitBeforeAds: profit,
      noTax: noTax,
      taxRate: taxRate,
      tax: tax,
      taxLabel: noTax ? "не облагается" : "",
      afterTax: afterTax,
      periodFactor: periodFactor
    };
  }

  return {
    kopeck_: kopeck_,
    formulaParts_: formulaParts_,
    formulaRetail_: formulaRetail_,
    formulaSub_: formulaSub_,
    formulaMonth_: formulaMonth_,
    formulaEconomy_: formulaEconomy_,
    taxRate_: TAX_RATE_,
    reconcile_: reconcile_,
    amortMonth_: amortMonth_,
    expenseBucket_: expenseBucket_,
    formulaClose_: formulaClose_,
    courierPayPer_: COURIER_PAY_PER_,
    courierDayPay_: courierDayPay_,
    courierDayPayOf_: courierDayPayOf_,
    formulaRollup_: formulaRollup_,
    formulaDayMap_: formulaDayMap_,
    formulaPpClientMonths_: formulaPpClientMonths_,
    monthBoundsIso_: monthBoundsIso_
  };
});
