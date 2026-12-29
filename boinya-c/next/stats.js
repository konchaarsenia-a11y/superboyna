/* Статистика владельца: полки по формулам, getStats только на чтение. */
(function (root) {
  "use strict";

  var access = null;
  var monthKey = "";
  var view = { mode: "month", from: "", to: "" };
  var cache = Object.create(null);
  var loadGen = 0;
  var statsStale = false;
  // GB-38: локально сняли «Аренды нет», ещё не сохранили сумму
  var rentUnlocked = false;

  function sh() { return root.BoinyaShell; }
  function api() { return root.BoinyaApi; }
  function L() { return root.BoinyaStatsLogic; }
  function esc(s) { return sh().esc(s); }

  function ensureMonth() {
    if (!/^\d{4}-\d{2}$/.test(monthKey)) monthKey = L().currentStatsMonthKey_();
    return monthKey;
  }

  function cacheKey() {
    if (view.mode === "range") return "r:" + view.from + ":" + view.to;
    return "m:" + ensureMonth();
  }

  function moneyText(v) {
    if (v == null || v === "") return "нет данных";
    return sh().money(v) + " BYN";
  }

  function countText(v) {
    if (v == null || v === "") return "нет данных";
    return String(v);
  }

  // hot-fix: длинный b-note → ?
  function helpBtn(key) {
    return '<button type="button" class="nx-help-btn" data-act="nx-help" data-help="' + esc(key) + '" aria-label="Справка">?</button>';
  }

  function line(label, value, helpKey) {
    var help = helpKey ? " " + helpBtn(helpKey) : "";
    return '<div class="nx-line"><span>' + esc(label) + help + '</span><b class="nx-stat__num">' + esc(String(value)) + "</b></div>";
  }

  function shelfMoney(label, amount, prevAmount, wait, helpKey) {
    var known = amount != null && amount !== "" && isFinite(Number(amount));
    var val = known ? moneyText(amount) : "нет данных";
    var d = known && prevAmount != null && isFinite(Number(prevAmount)) ? L().statsPctDelta_(amount, prevAmount) : null;
    var delta = d && d.text ? ' <span class="nx-stat__delta nx-stat__delta--' + esc(d.dir || "flat") + '">' + esc(d.text) + "</span>" : "";
    var help = helpKey ? " " + helpBtn(helpKey) : "";
    return '<div class="nx-line' + (wait ? " nx-line--wait" : "") + '"><span>' + esc(label) + help + '</span><b class="nx-stat__num">' + esc(val) + delta + "</b></div>";
  }

  function shelfCount(label, amount, prevAmount, wait) {
    var known = amount != null && amount !== "" && isFinite(Number(amount));
    var val = known ? String(amount) : "нет данных";
    var d = known && prevAmount != null && isFinite(Number(prevAmount)) ? L().statsPctDelta_(amount, prevAmount) : null;
    var delta = d && d.text ? ' <span class="nx-stat__delta nx-stat__delta--' + esc(d.dir || "flat") + '">' + esc(d.text) + "</span>" : "";
    return '<div class="nx-line' + (wait ? " nx-line--wait" : "") + '"><span>' + esc(label) + '</span><b class="nx-stat__num">' + esc(val) + delta + "</b></div>";
  }

  function closeOf(roll, pack, monthKey, setup, extra) {
    try {
      if (!roll || roll.ok === false || roll.revenue == null || !formulas() || !formulas().formulaClose_) return null;
      setup = setup || {};
      extra = extra || {};
      // GB-38: no_rent / аренда из setup месяца статистики
      // GB-50: счета light/pack/amort/smm/other как formulaMonth_; реклама до налога
      return formulas().formulaClose_({
        monthKey: monthKey || "",
        revenue: roll.revenue,
        S: roll.S, G: roll.G, P: roll.P, N: roll.N,
        rows: (pack && pack.expenses) || [],
        repairs: (pack && pack.amort) || [],
        noRent: L().statsNoRentActive_ ? L().statsNoRentActive_(setup) : !!(setup.noRent || setup.no_rent),
        noTax: L().statsNoTaxActive_ ? L().statsNoTaxActive_(setup) : true,
        setupRentEntered: !!(setup.rentEntered && !(setup.noRent || setup.no_rent)),
        setupRent: setup.rent,
        lightBill: setup.lightBill,
        packBill: setup.packBill,
        amortBill: setup.amort,
        smm: setup.smm,
        other: setup.other,
        adsAmount: extra.adsAmount || 0,
        periodDays: extra.periodDays,
        monthDays: extra.monthDays
      });
    } catch (eClose) { return null; }
  }

  function convText(conv) {
    conv = conv || {};
    if (conv.missing || !conv.text) return "нет данных";
    return conv.pct ? (conv.text + ", " + conv.pct) : conv.text;
  }

  function bpBlock(title, block) {
    block = block || {};
    var html = '<p class="b-lbl">' + esc(title) + "</p>" +
      line("Переход в ПП", convText(block.conv)) +
      line("Потрачено на БП", moneyText(block.spent)) +
      line("Чистые с перешедших", moneyText(block.net)) +
      line("БП без перехода", moneyText(block.outside));
    // GB-50: окупаемость партнёров не показываем (отложено)
    return html;
  }

  function economyOf(res) {
    var raw = res && res.formulaEconomy;
    if (!raw || raw.ok === false) return null;
    if (raw.rows && formulas() && formulas().formulaEconomy_) {
      try {
        return formulas().formulaEconomy_(raw.rows, {
          monthKey: raw.monthKey || "",
          converted: raw.converted || {}
        });
      } catch (eE) { return null; }
    }
    if (raw.bp) return raw;
    return null;
  }

  function fromEconomy(block) {
    if (!block) return null;
    return {
      conv: L().statsConvLine_(block.trials, block.converted),
      spent: block.spent,
      net: block.net,
      outside: block.outside,
      payback: block.payback,
      covered: block.covered,
      paysCost: !!block.paysCost,
      name: block.name || ""
    };
  }

  function formulas() { return root.BoinyaFormulas; }

  function monthOf(roll, setup) {
    try {
      roll = roll || {};
      setup = setup || {};
      if (!formulas() || roll.ok === false || roll.revenue == null) return null;
      // GB-38: no_rent → аренда 0; иначе rent из setup при rentEntered
      var noRent = L().statsNoRentActive_ ? L().statsNoRentActive_(setup) : !!(setup.noRent || setup.no_rent);
      return formulas().formulaMonth_({
        revenue: roll.revenue,
        S: roll.S, G: roll.G, P: roll.P, N: roll.N,
        noRent: noRent,
        rent: noRent ? "" : (setup.rentEntered ? setup.rent : ""),
        lightBill: setup.lightBill,
        packBill: setup.packBill,
        amort: setup.amort,
        smm: setup.smm,
        other: setup.other
      });
    } catch (eMonth) { return null; }
  }

  function renderScreen(periodRes, prevRes, meta) {
    periodRes = periodRes || {};
    meta = meta || {};
    var roll = periodRes.formula || null;
    var prevRoll = prevRes && prevRes.formula ? prevRes.formula : null;
    var now = monthOf(roll, meta.setup);
    var before = monthOf(prevRoll, meta.prevSetup);
    // GB-50: свой период — пропорция дней; реклама уходит в formulaClose_ до налога
    var adsAmount = meta.adsEntered ? Number(meta.adsAmount) || 0 : 0;
    var adsPrevAmount = meta.prevAdsEntered ? Number(meta.prevAdsAmount) || 0 : 0;
    var periodDays = meta.periodDays != null ? Number(meta.periodDays) : null;
    var monthDays = meta.monthDays != null ? Number(meta.monthDays) : null;
    var closed = closeOf(roll, meta.expenses, meta.billMonth, meta.setup, {
      adsAmount: adsAmount,
      periodDays: periodDays,
      monthDays: monthDays
    });
    var beforeClose = closeOf(prevRoll, meta.prevExpenses, meta.prevBillMonth, meta.prevSetup, {
      adsAmount: adsPrevAmount
    });
    var legacy = L().statsScreen_(periodRes, null);
    if (meta.bpSource && meta.bpSource !== periodRes) {
      var bpScreen = L().statsScreen_(meta.bpSource, null);
      legacy.bpMonth = bpScreen.bpMonth;
      legacy.bpLife = bpScreen.bpLife;
    }
    var html = '<div class="nx-statpage">';
    if (meta.stale) {
      html += '<article class="b-card" style="margin-bottom:12px"><p class="b-note">Бэкенд без среза факта, цифры могут быть старыми.</p></article>';
    }
    /* GB-50: прибыль уже с рекламой до налога внутри close */
    var profitShown = closed ? closed.afterTax : (now ? now.profit : null);
    var profitPrevShown = beforeClose ? beforeClose.afterTax : (before ? before.profit : null);
    html += '<article class="b-card"><p class="b-lbl" style="margin-top:0">Главное ' + helpBtn("st-main-pct") + helpBtn("st-main-trip") + "</p>";
    if (meta.compare) html += '<p class="b-note">' + esc(meta.compare) + "</p>";
    if (!now) {
      html += line("Оборот", "нет данных") + line("Прибыль", "нет данных") + line("Себестоимость", "нет данных") + line("Доставки", "нет данных");
    } else {
      html += shelfMoney("Оборот", now.revenue, before ? before.revenue : null);
      html += shelfMoney("Прибыль", profitShown, profitPrevShown);
      html += shelfMoney("Себестоимость", now.cost, before ? before.cost : null);
      html += shelfCount("Доставки", now.N, before ? before.N : null);
      if (roll && Number(roll.mailN) > 0) html += line("Из них почта", String(roll.mailN));
      if (roll && roll.partner && Number(roll.partner.N) > 0) html += line("Из них партнёры", String(roll.partner.N));
      if (roll && Number(roll.missingBasket) > 0) {
        html += line("Без состава", String(roll.missingBasket) + ", цена в обороте");
      }
      if (roll && Number(roll.missingPrice) > 0) {
        html += line("Без цены", String(roll.missingPrice) + " не в обороте");
      }
      if (roll.pending && (Number(roll.pending.revenue) > 0 || Number(roll.pending.N) > 0)) {
        html += shelfMoney("Ожидается", roll.pending.revenue, null, true);
        html += shelfCount("Ожидается доставок", roll.pending.N, null, true);
      }
    }
    html += "</article>";

    html += '<article class="b-card" style="margin-top:12px"><p class="b-lbl" style="margin-top:0">Откуда деньги</p>';
    if (!roll || roll.ok === false) {
      html += line("ПП", "нет данных") + line("Розница", "нет данных");
    } else {
      html += shelfMoney("ПП", roll.ppRevenue, prevRoll ? prevRoll.ppRevenue : null, false, "st-pp");
      html += '<p class="b-note">Розница, разовые заказы</p>';
      html += shelfMoney("Розница", roll.retailRevenue, prevRoll ? prevRoll.retailRevenue : null);
      html += shelfMoney("Партнёры", roll.partnerRevenue || 0, prevRoll ? prevRoll.partnerRevenue : null, false, "st-partner");
      var bigger = "нет данных";
      var ppR = Number(roll.ppRevenue) || 0;
      var rtR = Number(roll.retailRevenue) || 0;
      var ptR = Number(roll.partnerRevenue) || 0;
      if (ppR > rtR && ppR > ptR) bigger = "ПП";
      else if (rtR > ppR && rtR > ptR) bigger = "Розница";
      else if (ptR > ppR && ptR > rtR) bigger = "Партнёры";
      else if (ppR > 0 || rtR > 0 || ptR > 0) bigger = "Поровну";
      html += line("Что больше принесло", bigger);
    }
    html += "</article>";

    html += '<article class="b-card" style="margin-top:12px"><p class="b-lbl" style="margin-top:0">Себестоимость</p>';
    if (!now) html += line("Сырьё", "нет данных");
    else {
      html += line("Сырьё", moneyText(now.raw));
      html += line("ЗП нарезка", moneyText(now.cut));
      html += line("ЗП сборка", moneyText(now.assembly));
      html += line("Свет по формуле", moneyText(now.light));
      html += line("Упаковка", moneyText(now.pack));
      html += line("Дорога", moneyText(now.road));
      html += line("Валовая маржа", moneyText(now.gross));
    }
    html += "</article>";

    html += '<article class="b-card" style="margin-top:12px"><p class="b-lbl" style="margin-top:0">Расходы месяца ' + helpBtn("st-bills") + "</p>";
    // GB-50: неполный период — аренда/амортизация/реклама пропорционально дням
    if (meta.rangeBills && periodDays && monthDays && periodDays < monthDays) {
      html += '<p class="b-note">Свой период: аренда, месячные расходы, амортизация и реклама × ' +
        esc(String(periodDays)) + "/" + esc(String(monthDays)) + " дней.</p>";
    } else if (meta.rangeBills) {
      html += '<p class="b-note">Суммы за месяц целиком, диапазон дат их не делит.</p>';
    }
    /* GB-38: галочка «Аренды нет» + ввод аренды через saveStatsMonthMoney */
    var setupRent = meta.setup || {};
    var noRentOn = L().statsNoRentCheckboxOn_ ? L().statsNoRentCheckboxOn_(setupRent) : (!setupRent.rentEntered || !!(setupRent.noRent || setupRent.no_rent));
    if (rentUnlocked) noRentOn = false;
    html += '<label class="b-note" style="display:flex;gap:8px;align-items:center;margin:8px 0 6px">' +
      '<input type="checkbox" id="statsNoRent" data-act="st-no-rent"' + (noRentOn ? " checked" : "") + '> Аренды нет</label>';
    /* GB-50: налог 0% по умолчанию; галочка «Без налога» включена, пока не снимут. */
    var noTaxOn = L().statsNoTaxActive_ ? L().statsNoTaxActive_(setupRent) : true;
    html += '<label class="b-note" style="display:flex;gap:8px;align-items:center;margin:8px 0 6px">' +
      '<input type="checkbox" id="statsNoTax" data-act="st-no-tax"' + (noTaxOn ? " checked" : "") + '> Без налога</label>';
    if (!noRentOn) {
      html += '<label class="b-field"><span class="b-field__label">Аренда, BYN</span>' +
        '<input class="b-field__input" type="number" inputmode="decimal" step="0.01" min="0" id="statsRentAmount" value="' +
        esc(setupRent.rentEntered ? String(setupRent.rent) : "") + '"></label>';
      html += '<div class="nx-actions" style="margin-top:8px">' +
        '<button type="button" class="b-btn b-btn--sec" data-act="st-rent-save">Сохранить аренду</button></div>';
    }
    if (!closed) {
      html += line("Аренда", "нет данных");
    } else {
      html += line("Аренда", closed.rentDefault ? "не введено" : moneyText(closed.rent));
      if (closed.project.coupon > 0) html += line("Купоны", moneyText(closed.project.coupon));
      if (closed.project.tool > 0) html += line("Инструмент", moneyText(closed.project.tool));
      if (closed.project.smm > 0) html += line("SMM", moneyText(closed.project.smm));
      else html += line("SMM", "не введено");
      if (closed.project.other > 0) html += line("Прочее", moneyText(closed.project.other));
      html += line("Амортизация", moneyText(closed.amort));
      if (closed.amortNote) html += '<p class="b-note">' + esc(closed.amortNote) + "</p>";
      html += line("Остаток доставки в чистое", moneyText(closed.deliveryRest), "st-delivery-rest");
      /* GB-50: реклама до налога */
      html += line("Реклама", meta.adsEntered ? moneyText(closed.ads != null ? closed.ads : adsAmount) : "не введено", "st-ads");
      html += line("Прибыль до налога", moneyText(closed.profit));
      if (closed.noTax || closed.taxLabel === "не облагается") {
        html += line("Налог", "не облагается");
      } else {
        html += line("Налог 20%", moneyText(closed.tax));
      }
      html += line("Прибыль после налога", moneyText(closed.afterTax));
      html += '<label class="b-field"><span class="b-field__label">Реклама, BYN</span>' +
        '<input class="b-field__input" type="number" inputmode="decimal" step="0.01" min="0" id="statsAdsAmount" value="' +
        esc(meta.adsEntered ? String(adsAmount) : "") + '"></label>';
      html += '<div class="nx-actions" style="margin-top:8px">' +
        '<button type="button" class="b-btn b-btn--sec" data-act="st-ads-save">Сохранить рекламу</button></div>';
    }
    html += "</article>";
    html += '<article class="b-card" style="margin-top:12px"><p class="b-lbl" style="margin-top:0">Сверка с расходами</p>';
    if (!closed) html += line("Сверка", "нет данных");
    else {
      var shownRecon = 0;
      var ri;
      for (ri = 0; ri < closed.recon.length; ri++) {
        if (!closed.recon[ri].text) continue;
        shownRecon++;
        html += '<p class="b-note">' + esc(closed.recon[ri].text) + "</p>";
      }
      if (!shownRecon) html += '<p class="b-note">Расхождения нет, либо оплата не введена.</p>';
    }
    html += "</article>";

    var setup = meta.setup || {};
    html += '<article class="b-card" style="margin-top:12px"><p class="b-lbl" style="margin-top:0">Зарплата ' + helpBtn("st-wage") + "</p>";
    /* GB-41: реальные ЗП > 0 из getStats.staff (нарезка+сборка+курьер), без фикс. слотов. */
    var staffList = Array.isArray(periodRes.staff) ? periodRes.staff.filter(function (s) {
      return s && Number(s.wage) > 0;
    }) : [];
    if (!staffList.length) {
      html += line("Начисления", "нет данных");
    } else {
      var si;
      for (si = 0; si < staffList.length; si++) {
        var st = staffList[si] || {};
        html += line(st.name || "Сотрудник", moneyText(st.wage));
      }
      if (periodRes.staffCost != null) html += line("Всего ЗП", moneyText(periodRes.staffCost));
    }
    html += '<p class="b-note">' + esc((roll && roll.wageNote) || "Показаны только сотрудники с начислением больше нуля.") + "</p>";
    html += "</article>";

    // GB-50: Мой доход = прибыль владельца + ЗП ролей Арсения Хотько
    var ownerWage = 0;
    for (var ow = 0; ow < staffList.length; ow++) {
      var ost = staffList[ow] || {};
      if (L().statsIsOwnerPerson_ && L().statsIsOwnerPerson_(ost.name, ost.id)) {
        ownerWage += Number(ost.wage) || 0;
      }
    }
    ownerWage = Math.round(ownerWage * 100) / 100;
    var ownerProfit = closed && closed.afterTax != null ? Number(closed.afterTax) : null;
    var ownerTotal = ownerProfit != null ? Math.round((ownerProfit + ownerWage) * 100) / 100 : null;
    html += '<article class="b-card" style="margin-top:12px"><p class="b-lbl" style="margin-top:0">Мой доход</p>';
    html += line("Прибыль владельца", moneyText(ownerProfit));
    html += line("ЗП ролей владельца", moneyText(ownerWage));
    html += line("Итого у владельца", moneyText(ownerTotal));
    html += '<p class="b-note">ЗП нарезчика, сборщика и курьера, если эти роли выполнял Арсений Хотько.</p>';
    html += "</article>";

    // GB-50 CAC: с янв 2027 при заполненном источнике
    var cac = periodRes.cac || meta.cac || null;
    html += '<article class="b-card" style="margin-top:12px"><p class="b-lbl" style="margin-top:0">Стоимость клиента из рекламы</p>';
    if (!L().statsCacReady_ || !L().statsCacReady_(meta.billMonth || periodRes.monthKey)) {
      html += line("CAC", "нет данных");
      html += '<p class="b-note">Считается с января 2027 для клиентов с заполненным источником.</p>';
    } else if (!cac || cac.noData) {
      html += line("CAC", "нет данных");
    } else {
      html += line("Расходы на рекламу", moneyText(cac.ads));
      html += line("БП из рекламы", String(cac.bpAds != null ? cac.bpAds : "нет данных"));
      html += line("Стоимость одного БП", moneyText(cac.costPerBp));
      html += line("Перешли в ПП", cac.toPp != null ? (String(cac.toPp) + (cac.toPpPct ? ", " + cac.toPpPct : "")) : "нет данных");
      html += line("CAC", moneyText(cac.cac));
    }
    html += "</article>";

    var econ = economyOf(meta.bpSource) || economyOf(periodRes);
    var monthTitle = meta.bpTitle || "Этот месяц";
    var monthBp = econ ? fromEconomy(econ.bp && econ.bp.month) : null;
    var lifeBp = econ ? fromEconomy(econ.bp && econ.bp.life) : null;
    html += '<article class="b-card" style="margin-top:12px"><p class="b-lbl" style="margin-top:0">БП ' + helpBtn("st-bp") + "</p>" +
      bpBlock(monthTitle, monthBp || legacy.bpMonth) +
      bpBlock("За всё время", lifeBp || legacy.bpLife);
    var bpInfo = periodRes.bp || {};
    var bpClients = (Number(bpInfo.bp1) || 0) + (Number(bpInfo.bp2) || 0) + (Number(bpInfo.final) || 0);
    var weekClients = (Number(bpInfo.oneWeek) || 0) + (Number(bpInfo.extended) || 0) + (Number(bpInfo.toPp) || 0) + (Number(bpInfo.doneWeek) || 0);
    if (bpClients || weekClients) html += line("Клиенты БП", String(bpClients || weekClients));
    if (Number(bpInfo.toPp) > 0) html += line("Перешёл в ПП", String(bpInfo.toPp));
    if (Number(bpInfo.doneWeek) > 0) html += line("Завершён", String(bpInfo.doneWeek));
    if (econ && econ.note) html += '<p class="b-note">' + esc(econ.note) + "</p>";
    else html += '<p class="b-note">Чистые появятся, когда бэкенд пришлёт состав доставок. Пока их нет, это не ноль.</p>';
    html += "</article>";

    html += '<article class="b-card" style="margin-top:12px"><p class="b-lbl" style="margin-top:0">Партнёры</p>';
    html += '<p class="b-note">' + esc((econ && econ.attribution) || "Партнёр точки берётся из поля партнёра на строке БП, кто привёл.") + "</p>";
    html += partnerShelf(monthTitle, econ && econ.partners ? econ.partners.month : null);
    html += partnerShelf("За всё время", econ && econ.partners ? econ.partners.life : null);
    if (econ && econ.coverage && econ.coverage.bpWithoutPartner > 0) {
      html += '<p class="b-note">БП без имени партнёра: ' + esc(String(econ.coverage.bpWithoutPartner)) + "</p>";
    }
    html += "</article></div>";
    return html;
  }

  function partnerShelf(title, list) {
    var html = '<p class="b-lbl">' + esc(title) + "</p>";
    if (!list) return html + line("Точки", "нет данных");
    if (!list.length) return html + line("Точки", "нет данных");
    var i;
    for (i = 0; i < list.length; i++) {
      var p = fromEconomy(list[i]) || {};
      html += line(p.name || "Точка", convText(p.conv));
      html += line("Потрачено", moneyText(p.spent));
      html += line("Чистые с перешедших", moneyText(p.net));
      // GB-50: строку «Прибыль/Убыток» точки убрали, она бралась из отложенной окупаемости и всегда была пустой
      if (p.paysCost && Number(p.covered) > 0) html += line("Закрыла точка", moneyText(p.covered));
    }
    return html;
  }

  function periodTitle() {
    if (view.mode === "range" && view.from && view.to) {
      return L().statsFmtDay_(view.from) + "–" + L().statsFmtDay_(view.to);
    }
    return L().statsMonthLabelRu_(ensureMonth());
  }

  function shell() {
    sh().dock('<button type="button" class="b-btn b-btn--main" data-act="st-range-open">Расчёт по датам</button>');
    sh().main(
      '<button type="button" class="nx-link" data-act="more-back">← Ещё</button>' +
      '<article class="b-card">' +
        '<p class="b-lbl" style="margin-top:0">Статистика ' + helpBtn("st-intro") + "</p>" +
        '<div class="nx-cut-head" style="justify-content:space-between">' +
          '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="st-prev" aria-label="Предыдущий месяц">‹</button>' +
          '<b id="statsMonthLabel">' + esc(periodTitle()) + "</b>" +
          '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="st-next" aria-label="Следующий месяц">›</button>' +
        "</div>" +
        '<div class="nx-actions" style="margin-top:12px">' +
          '<button type="button" class="b-btn b-btn--sec" data-act="st-reload">Обновить</button>' +
          '<button type="button" class="b-btn b-btn--sec" data-act="st-export">Экспорт TSV</button>' +
        "</div></article>" +
      '<div id="statsContainer"><p class="b-note">—</p></div>'
    );
  }

  function openRange() {
    var bounds = L().statsMonthBounds_();
    var from = view.mode === "range" && view.from ? view.from : bounds.from;
    var to = view.mode === "range" && view.to ? view.to : bounds.to;
    sh().openSheet({
      title: "Расчёт по датам",
      id: "stats-range",
      html: '<p class="b-lbl" style="margin-top:0">Период ' + helpBtn("st-range") + "</p>" +
        '<div class="nx-pair">' +
          '<div><p class="b-note">С</p><label class="b-field"><input class="b-field__input" type="date" id="statsExpectFrom" value="' + esc(from) + '"></label></div>' +
          '<div><p class="b-note">По</p><label class="b-field"><input class="b-field__input" type="date" id="statsExpectTo" value="' + esc(to) + '"></label></div>' +
        "</div>" +
        '<div id="statsExpectBox"></div>',
      foot: '<button type="button" class="b-btn b-btn--main" data-act="st-range">Посчитать</button>'
    });
  }

  function prevPack(res) {
    if (!res || res.status !== "success") return null;
    var flat = res.fact || res;
    return {
      revenue: flat.revenue != null ? flat.revenue : res.revenue,
      cost: flat.cost != null ? flat.cost : res.cost,
      deliveries: flat.deliveries != null ? flat.deliveries : res.deliveries,
      clean: flat.clean != null ? flat.clean : res.clean
    };
  }

  function compareCaption(win) {
    if (!win) return "";
    var a = L().statsFmtDay_(win.from);
    var b = L().statsFmtDay_(win.to);
    if (!a || !b) return "";
    return "Сравнение с " + a + "–" + b;
  }

  function paint(periodRes, prev, meta) {
    var box = document.getElementById("statsContainer");
    if (!box) return;
    var key = cacheKey();
    var html = "";
    try { html = renderScreen(periodRes, prev, meta); }
    catch (ePaint) {
      if (cache[key]) { box.innerHTML = cache[key]; return; }
      html = '<p class="b-note">Часть статистики не посчиталась.</p>';
    }
    cache[key] = html;
    var lab = document.getElementById("statsMonthLabel");
    if (lab) lab.textContent = meta.title || periodTitle();
    box.innerHTML = html;
  }

  async function pullExpenses(month) {
    if (!/^\d{4}-\d{2}$/.test(String(month || ""))) return null;
    try {
      return await api().apiGet({
        action: "listOwnerExpenses",
        month: month,
        _: String(Date.now())
      }, { timeoutMs: 15000, cacheTtlMs: 0 });
    } catch (eE) { return null; }
  }

  async function pullSetup(month) {
    if (!/^\d{4}-\d{2}$/.test(String(month || ""))) return null;
    try {
      return await api().apiGet({
        action: "getStatsMonthSetup",
        month: month,
        _: String(Date.now())
      }, { timeoutMs: 15000, cacheTtlMs: 0 });
    } catch (eS) { return null; }
  }

  /* stats-ads-expense-h1: сумма рекламы из отдельной D1-таблицы. */
  async function pullAds(month) {
    if (!/^\d{4}-\d{2}$/.test(String(month || ""))) return null;
    try {
      return await api().apiGet({
        action: "getStatsAdsExpense",
        month: month,
        _: String(Date.now())
      }, { timeoutMs: 15000, cacheTtlMs: 0 });
    } catch (eAds) { return null; }
  }

  function adsMeta_(pack, prevPack) {
    pack = pack || {};
    prevPack = prevPack || {};
    return {
      adsAmount: pack.entered ? Number(pack.amount) || 0 : 0,
      adsEntered: !!pack.entered,
      prevAdsAmount: prevPack.entered ? Number(prevPack.amount) || 0 : 0,
      prevAdsEntered: !!prevPack.entered
    };
  }

  async function pullExpected(from, to) {
    var res = null;
    try {
      res = await api().apiGet({
        action: "getStats",
        mode: "expected",
        dateFrom: from,
        dateTo: to,
        force: "1",
        _: String(Date.now())
      }, { timeoutMs: 45000, cacheTtlMs: 0 });
    } catch (e1) { res = null; }
    if (res && res.status === "success") return res;
    try {
      res = await api().apiGet({
        action: "getExpectedProfit",
        fromDate: from,
        toDate: to,
        _: String(Date.now())
      }, { timeoutMs: 45000, cacheTtlMs: 0 });
    } catch (e2) { res = null; }
    return (res && res.status === "success") ? res : null;
  }

  async function pullMonth(key, force) {
    var q = { action: "getStats", period: "month", month: key };
    if (force) { q.force = "1"; q._ = String(Date.now()); }
    try {
      return await api().apiGet(q, { timeoutMs: force ? 90000 : 20000, cacheTtlMs: force ? 0 : 120000 });
    } catch (e) { return null; }
  }

  function allSettled(list) {
    return Promise.all(list.map(function (p) { return p || Promise.resolve(null); }));
  }

  async function load(opts) {
    opts = opts || {};
    var box = document.getElementById("statsContainer");
    if (!box) return;
    var ticket = ++loadGen;
    var key = cacheKey();
    var lab = document.getElementById("statsMonthLabel");
    if (lab) lab.textContent = periodTitle();
    if (cache[key]) box.innerHTML = cache[key];
    if (view.mode === "range") {
      if (!cache[key]) box.innerHTML = '<p class="b-note">Считаю ' + esc(view.from) + "–" + esc(view.to) + "…</p>";
      var rangePrev = L().statsPrevEqualPeriod_(view.from, view.to);
      var rangeBill = String(view.to || "").slice(0, 7);
      var prevBill = rangePrev ? String(rangePrev.to || "").slice(0, 7) : "";
      var rangeGot = await allSettled([
        pullExpected(view.from, view.to),
        rangePrev ? pullExpected(rangePrev.from, rangePrev.to) : null,
        pullMonth(L().currentStatsMonthKey_(), !!opts.force),
        pullSetup(rangeBill),
        prevBill ? pullSetup(prevBill) : null,
        pullExpenses(rangeBill),
        prevBill ? pullExpenses(prevBill) : null,
        pullAds(rangeBill),
        prevBill ? pullAds(prevBill) : null
      ]);
      if (ticket !== loadGen || !document.getElementById("statsContainer")) return;
      var ranged = rangeGot[0];
      if (!ranged) {
        var rangeBox = document.getElementById("statsContainer");
        if (cache[key] && rangeBox) rangeBox.innerHTML = cache[key];
        else if (rangeBox) rangeBox.innerHTML = '<p class="b-note">Не удалось посчитать период.</p>';
        return;
      }
      var monthNow = rangeGot[2];
      var rangeAds = adsMeta_(rangeGot[7], rangeGot[8]);
      // GB-50: пропорция дней периода к дням месяца счёта
      var periodDaysN = L().statsInclusiveDays_ ? L().statsInclusiveDays_(view.from, view.to) : 0;
      var monthDaysN = 0;
      if (/^\d{4}-\d{2}$/.test(rangeBill)) {
        var lastD = new Date(Date.UTC(Number(rangeBill.slice(0, 4)), Number(rangeBill.slice(5, 7)), 0)).getUTCDate();
        monthDaysN = lastD || 0;
      }
      paint(ranged, rangeGot[1], {
        title: L().statsFmtDay_(view.from) + "–" + L().statsFmtDay_(view.to),
        compare: rangeGot[1] ? compareCaption(rangePrev) : "",
        bpSource: (monthNow && monthNow.status === "success") ? monthNow : null,
        bpTitle: "Этот месяц",
        setup: rangeGot[3],
        prevSetup: rangeGot[4],
        billMonth: rangeBill,
        prevBillMonth: prevBill,
        expenses: rangeGot[5],
        prevExpenses: rangeGot[6],
        rangeBills: true,
        periodDays: periodDaysN,
        monthDays: monthDaysN,
        adsAmount: rangeAds.adsAmount,
        adsEntered: rangeAds.adsEntered,
        prevAdsAmount: rangeAds.prevAdsAmount,
        prevAdsEntered: rangeAds.prevAdsEntered
      });
      return;
    }
    var mk = ensureMonth();
    if (!cache[key]) box.innerHTML = '<p class="b-note">Считаю ' + esc(mk) + "…</p>";
    var prevWin = L().statsPrevCalendarMonth_(mk, new Date());
    var prevBillMonth = prevWin ? String(prevWin.to || "").slice(0, 7) : "";
    var monthFirst = await pullMonth(mk, false);
    if (ticket !== loadGen || !document.getElementById("statsContainer")) return;
    paintMonth(monthFirst, [monthFirst, null, null, null, null, null, null, null]);
    function paintMonth(res, pack) {
      if (ticket !== loadGen || !document.getElementById("statsContainer")) return false;
      if (!res || res.status !== "success") return false;
      var resMonth = String(res.monthKey || "").trim();
      if (resMonth && /^\d{4}-\d{2}$/.test(resMonth) && resMonth !== mk) return false;
      if (view.mode !== "month" || ensureMonth() !== mk) return false;
      var monthAds = adsMeta_(pack[6], pack[7]);
      paint(res, pack[1], {
        title: res.monthLabel || L().statsMonthLabelRu_(mk),
        compare: pack[1] ? compareCaption(prevWin) : "",
        bpTitle: mk === L().currentStatsMonthKey_() ? "Этот месяц" : (res.monthLabel || L().statsMonthLabelRu_(mk)),
        stale: !res.factCutoff,
        setup: pack[2],
        prevSetup: pack[3],
        billMonth: mk,
        prevBillMonth: prevBillMonth,
        expenses: pack[4],
        prevExpenses: pack[5],
        adsAmount: monthAds.adsAmount,
        adsEntered: monthAds.adsEntered,
        prevAdsAmount: monthAds.prevAdsAmount,
        prevAdsEntered: monthAds.prevAdsEntered
      });
      return true;
    }
    var got = await allSettled([
      pullMonth(mk, !!opts.force),
      prevWin ? pullExpected(prevWin.from, prevWin.to) : null,
      pullSetup(mk),
      prevBillMonth ? pullSetup(prevBillMonth) : null,
      pullExpenses(mk),
      prevBillMonth ? pullExpenses(prevBillMonth) : null,
      pullAds(mk),
      prevBillMonth ? pullAds(prevBillMonth) : null
    ]);
    if (ticket !== loadGen || !document.getElementById("statsContainer")) return;
    if (!paintMonth(got[0], got)) {
      var miss = document.getElementById("statsContainer");
      if (cache[key] && miss) miss.innerHTML = cache[key];
      else if (miss) miss.innerHTML = '<p class="b-note">Нет данных</p>';
      return;
    }
  }

  function shift(delta) {
    var step = L().shiftStatsMonthKey_(ensureMonth(), delta, new Date());
    if (!step.ok) { sh().toast(step.toast); return; }
    view = { mode: "month", from: "", to: "" };
    monthKey = step.next;
    load({});
  }

  async function exportTsv() {
    try {
      var res = await api().apiGet({
        action: "exportStats",
        format: "accountant",
        month: ensureMonth(),
        onlyPast: "1",
        force: "1",
        _: String(Date.now())
      }, { timeoutMs: 45000, cacheTtlMs: 0 });
      if (res && res.status === "success") {
        sh().toast(res.message || "Экспорт готов");
        if (res.tsv) {
          var copied = false;
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              await navigator.clipboard.writeText(res.tsv);
              copied = true;
            }
          } catch (e2) { copied = false; }
          sh().toast(copied ? "TSV скопирован" : "Нет буфера");
          if (!copied) await sh().alert({ title: "TSV", text: String(res.tsv).slice(0, 800) });
        } else sh().toast("Нет TSV");
      } else sh().toast("Экспорт не вышел");
    } catch (e) { sh().toast("Ошибка экспорта"); }
  }

  async function range() {
    var box = document.getElementById("statsExpectBox");
    var from = (document.getElementById("statsExpectFrom") || {}).value || "";
    var to = (document.getElementById("statsExpectTo") || {}).value || "";
    if (!from || !to || to < from) {
      if (box) box.innerHTML = '<p class="b-note">Укажите даты с и по</p>';
      return;
    }
    view = { mode: "range", from: from, to: to };
    sh().closeAll();
    load({ force: true });
  }

  function show() {
    shell();
    var opts = {};
    if (statsStale) {
      statsStale = false;
      opts.force = true;
    }
    load(opts);
  }

  /* stats-ads-expense-h1: сохранить сумму рекламы за месяц счёта. */
  async function saveAds() {
    var bill = view.mode === "range" ? String(view.to || "").slice(0, 7) : ensureMonth();
    if (!/^\d{4}-\d{2}$/.test(bill)) {
      sh().toast("Нет месяца");
      return;
    }
    var inp = document.getElementById("statsAdsAmount");
    var raw = inp ? String(inp.value || "").trim() : "";
    try {
      var res = await api().apiPost({
        action: "saveStatsAdsExpense",
        month: bill,
        amount: raw === "" ? "" : raw
      });
      if (!res || res.status !== "success") {
        sh().toast((res && res.message) || "Не сохранилось");
        return;
      }
      sh().toast(res.entered ? ("Реклама " + res.amount + " BYN") : "Реклама очищена");
      delete cache[cacheKey()];
      load({ force: true });
    } catch (eSaveAds) {
      sh().toast("Ошибка сохранения");
    }
  }

  /* GB-38: сохранить аренду / no_rent за месяц счёта. */
  async function saveRent(opts) {
    opts = opts || {};
    var bill = view.mode === "range" ? String(view.to || "").slice(0, 7) : ensureMonth();
    if (!/^\d{4}-\d{2}$/.test(bill)) {
      sh().toast("Нет месяца");
      return;
    }
    var noRent = !!opts.noRent;
    var rentRaw = "";
    if (!noRent) {
      var inp = document.getElementById("statsRentAmount");
      rentRaw = inp ? String(inp.value || "").trim() : "";
    }
    try {
      var payload = {
        action: "saveStatsMonthMoney",
        month: bill,
        noRent: noRent ? 1 : 0
      };
      if (!noRent) payload.rent = rentRaw === "" ? "" : rentRaw;
      /* GB-41: при сохранении аренды не сбрасывать no_tax. */
      var taxCb = document.getElementById("statsNoTax");
      if (taxCb) payload.noTax = taxCb.checked ? 1 : 0;
      var res = await api().apiPost(payload);
      if (!res || res.status !== "success") {
        sh().toast((res && res.message) || "Не сохранилось");
        return;
      }
      rentUnlocked = false;
      sh().toast(noRent ? "Аренды нет" : (res.rentEntered ? ("Аренда " + res.rent + " BYN") : "Аренда очищена"));
      delete cache[cacheKey()];
      load({ force: true });
    } catch (eSaveRent) {
      sh().toast("Ошибка сохранения");
    }
  }

  /* GB-41: сохранить флаг no_tax. */
  async function saveNoTax(on) {
    var bill = view.mode === "range" ? String(view.to || "").slice(0, 7) : ensureMonth();
    if (!/^\d{4}-\d{2}$/.test(bill)) {
      sh().toast("Нет месяца");
      return;
    }
    try {
      var payload = {
        action: "saveStatsMonthMoney",
        month: bill,
        noTax: on ? 1 : 0
      };
      var rentCb = document.getElementById("statsNoRent");
      if (rentCb) payload.noRent = rentCb.checked ? 1 : 0;
      if (rentCb && !rentCb.checked) {
        var rentInp = document.getElementById("statsRentAmount");
        if (rentInp) payload.rent = String(rentInp.value || "").trim();
      }
      var res = await api().apiPost(payload);
      if (!res || res.status !== "success") {
        sh().toast((res && res.message) || "Не сохранилось");
        return;
      }
      sh().toast(on ? "Без налога" : "Налог 20%");
      delete cache[cacheKey()];
      load({ force: true });
    } catch (eTax) {
      sh().toast("Ошибка сохранения");
    }
  }

  function onAct(act) {
    if (act === "st-prev") { rentUnlocked = false; shift(-1); return true; }
    if (act === "st-next") { rentUnlocked = false; shift(1); return true; }
    if (act === "st-reload") { load({ force: true }); return true; }
    if (act === "st-export") { exportTsv(); return true; }
    if (act === "st-range-open") { openRange(); return true; }
    if (act === "st-range") { range(); return true; }
    if (act === "st-ads-save") { saveAds(); return true; }
    // GB-38: галочка «Аренды нет» / сохранение суммы
    if (act === "st-no-rent") {
      var cb = document.getElementById("statsNoRent");
      if (cb && cb.checked) {
        rentUnlocked = false;
        saveRent({ noRent: true });
      } else {
        rentUnlocked = true;
        delete cache[cacheKey()];
        load({ force: true });
      }
      return true;
    }
    if (act === "st-rent-save") { saveRent({ noRent: false }); return true; }
    /* GB-41: галочка «Без налога». */
    if (act === "st-no-tax") {
      var taxEl = document.getElementById("statsNoTax");
      saveNoTax(!!(taxEl && taxEl.checked));
      return true;
    }
    return false;
  }

  function refreshQuiet() {
    var box = document.getElementById("statsContainer");
    var a = document.activeElement;
    if (!box) {
      statsStale = true;
      return;
    }
    if (a && box.contains(a)) return;
    load({});
  }

  root.BoinyaStats = {
    bind: function (a) { access = a; },
    show: show,
    onAct: onAct,
    refreshQuiet: refreshQuiet,
    preview: renderScreen
  };
})(typeof window !== "undefined" ? window : globalThis);
