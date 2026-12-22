/* Партнёры: те же запросы, что partner hub. Сид сетей не переносим. */
(function (root) {
  "use strict";

  var access = null;
  var tab = "orders";
  var hub = null;
  var suggests = [];
  var requests = [];
  var deferred = [];
  var cardId = "";
  var prompted = false;
  var VARKa = "https://konchaarsenia-a11y.github.io/superboyna/varka/";

  function sh() { return root.BoinyaShell; }
  function api() { return root.BoinyaApi; }
  function ax() { return root.BoinyaAccess; }
  function L() { return root.BoinyaPartnersLogic; }
  function esc(s) { return sh().esc(s); }

  function tid() {
    var u = api().telegramUser() || {};
    return String((access && access.telegramId) || u.id || "");
  }

  function tabs() {
    var afkN = 0;
    ((hub && hub.points) || []).forEach(function (p) {
      if (L().partnerPointAfkVisible_ ? L().partnerPointAfkVisible_(p) : (p && p.afk)) afkN++;
    });
    var labels = { orders: "Заказы", points: "Точки", afk: "АФК" + (afkN ? (" " + afkN) : "") };
    var legacy = ["people", "nets", "notify", "bp"];
    function allowed(id) {
      if (!access || access.role === "owner") return true;
      if (ax().tabHas(access, "partnerHubScreen")) return true;
      if (ax().tabHas(access, "partnerHubScreen." + id)) return true;
      if (id === "afk" && ax().tabHas(access, "partnerHubScreen.points")) return true;
      for (var i = 0; i < legacy.length; i++) {
        if (ax().tabHas(access, "partnerHubScreen." + legacy[i])) return true;
      }
      return false;
    }
    var list = [];
    ["orders", "points", "afk"].forEach(function (id) {
      if (allowed(id)) list.push({ id: id, label: labels[id] });
    });
    if (!list.length) {
      list = [{ id: "orders", label: "Заказы" }, { id: "points", label: "Точки" }, { id: "afk", label: labels.afk }];
    }
    return list;
  }

  function segBar() {
    return '<div class="b-seg" style="margin-top:12px">' + tabs().map(function (s) {
      return '<button type="button" class="b-seg__item' + (s.id === tab ? " b-seg__item--on" : "") + '" data-act="ph-tab" data-seg="' + s.id + '">' + esc(s.label) + "</button>";
    }).join("") + "</div>";
  }

  function shortDm(iso) {
    var p = String(iso || "").slice(0, 10).split("-");
    if (p.length < 3 || !p[2]) return "";
    return p[2] + "." + p[1];
  }

  function miniHref() {
    return (hub && hub.miniAppUrl) || VARKa;
  }

  function paintMaintBanner_() {
    // maintenance-mode 2026-12-22
    var slot = document.getElementById("phMaintSlot");
    if (!slot) return;
    if (hub && hub.maintenanceOn === true) {
      slot.innerHTML = '<p class="b-note" id="phMaintBanner" style="margin:0 0 10px;padding:10px 12px;border:1px solid var(--b-line);border-radius:14px">В Партнёрке включены техработы (доступ только у владельца)</p>';
    } else {
      slot.innerHTML = "";
    }
  }

  function paintChrome() {
    sh().dock("");
    sh().main(
      '<button type="button" class="nx-link" data-act="more-back">← Ещё</button>' +
      '<div id="phMaintSlot"></div>' + // maintenance-mode 2026-12-22
      '<article class="b-card">' +
        '<div class="nx-cut-head" style="justify-content:space-between">' +
          '<p class="b-lbl" style="margin:0">Партнёры</p>' +
          '<div class="nx-actions" style="margin:0">' +
            '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="ph-reload" aria-label="Обновить">↻</button>' +
            '<a class="b-btn b-btn--main b-btn--sm" id="partnerHubOpenLink" href="' + esc(miniHref()) + '" target="_blank" rel="noopener">Мини-апп</a>' +
          "</div></div>" +
        segBar() +
      "</article>" +
      '<div id="phBody"></div>'
    );
    paintMaintBanner_(); // maintenance-mode 2026-12-22
    paintBody();
  }

  function paintSuggest() {
    var box = document.getElementById("phSuggestList");
    var badge = document.getElementById("phSuggestBadge");
    if (!box) return;
    var fresh = 0;
    suggests.forEach(function (it) { if (it && String(it.status || "") === "новое") fresh++; });
    if (badge) badge.textContent = String(fresh);
    if (!suggests.length) { box.innerHTML = '<p class="b-note">Предложений пока нет</p>'; return; }
    box.innerHTML = suggests.map(function (it) {
      var st = L().partnerSuggestStatusRu_(it.status);
      var who = it.authorNick ? ("@" + String(it.authorNick).replace(/^@/, "")) : (it.authorName || it.authorTid || "");
      var where = [it.pointName, it.networkName].filter(Boolean).join(", ");
      return '<article class="b-card" style="margin-top:8px' + (st === "отклонено" ? ";opacity:.55" : "") + '">' +
        "<b>" + esc(it.typeLabel || it.type || "Предложение") + "</b>, " + esc(it.name || "") +
        '<p class="b-note">' + esc(it.cityAddress || "") + (it.contact ? (", " + esc(it.contact)) : "") + "</p>" +
        (it.comment ? ('<p>' + esc(it.comment) + "</p>") : "") +
        '<p class="b-note">от ' + esc(who) + (where ? (", " + esc(where)) : "") + ", " + esc(st) + "</p>" +
        (canManagePartners()
          ? ('<div class="nx-actions">' +
            ["просмотрено", "в работе", "отклонено"].map(function (s) {
              return '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="ph-st" data-id="' + esc(it.id) + '" data-st="' + esc(s) + '"' +
                (st === s ? ' aria-pressed="true"' : "") + ">" + esc(s) + "</button>";
            }).join("") + "</div>")
          : "") +
        "</article>";
    }).join("");
  }

  function netOptions(prefer) {
    var nets = ((hub && hub.networks) || []).filter(function (n) { return n.active !== false; });
    return nets.map(function (n) {
      return '<option value="' + esc(n.id) + '"' + (prefer && prefer === n.id ? " selected" : "") + ">" + esc(n.name) + "</option>";
    }).join("");
  }

  function paintOrders() {
    var items = L().partnerHubOrders_(deferred);
    if (!items.length) return '<p class="b-note">Заявок пока нет</p>';
    var manage = canManagePartners(); // GB-45 п.2: кнопки заявок только менеджерам
    return items.map(function (it) {
      var pl = it.payload || {};
      var dateIso = String(pl.deliverDateIso || "").trim();
      var need = !dateIso;
      var lines = (pl.basket || []).map(function (b) {
        return esc(b.name || b.id) + " × " + esc(String(b.qty)) + (b.unit && b.unit !== "г" ? (" " + esc(b.unit)) : "");
      }).join("<br>");
      var st = String(pl.orderStatus || "new").toLowerCase();
      var stRu = st === "in_transit" ? "в пути" : (st === "delivered" ? "доставлено" : (need ? "нужна дата" : "дата есть"));
      var html = '<article class="b-card" style="margin-top:8px"><b>' + esc(it.title || pl.locationName || "Партнёр") + "</b>" +
        '<p class="b-note">' + esc(stRu) +
        (pl.partnerName || pl.partnerUsername ? (", " + esc(pl.partnerName || ("@" + pl.partnerUsername))) : "") + "</p>" +
        (lines ? ('<p class="b-note">' + lines + "</p>") : "") +
        (String(pl.note || pl.partnerNote || "").trim() ? ('<p>' + esc(String(pl.note || pl.partnerNote)) + "</p>") : "");
      if (manage && need && st !== "delivered") {
        html += '<div class="nx-actions" style="margin-top:8px">' +
          '<button type="button" class="b-btn b-btn--main" data-act="ph-slot" data-id="' + esc(it.id) + '" data-po="' + esc(pl.partnerOrderId || "") + '" data-title="' + esc(it.title || pl.locationName || "Заявка партнёра") + '">Назначить дату</button>' +
          '<button type="button" class="b-btn b-btn--sec" data-act="ph-del" data-id="' + esc(it.id) + '" data-po="' + esc(pl.partnerOrderId || "") + '">Удалить</button></div>';
      } else if (manage && st !== "delivered") {
        html += '<p class="b-note">Дата ' + esc(shortDm(pl.deliverDateIso)) + "</p>";
        html += '<div class="nx-actions" style="margin-top:8px">';
        html += '<button type="button" class="b-btn b-btn--sec" data-act="ph-move" data-id="' + esc(it.id) + '" data-po="' + esc(pl.partnerOrderId || "") + '" data-date="' + esc(pl.deliverDateIso || "") + '" data-title="' + esc(it.title || pl.locationName || "Заявка партнёра") + '">Перенести</button>';
        if (st !== "in_transit") html += '<button type="button" class="b-btn b-btn--sec" data-act="ph-transit" data-id="' + esc(it.id) + '" data-po="' + esc(pl.partnerOrderId || "") + '">В пути</button>';
        html += '<button type="button" class="b-btn b-btn--sec" data-act="ph-done" data-id="' + esc(it.id) + '" data-po="' + esc(pl.partnerOrderId || "") + '">Доставлено</button>' +
          '<button type="button" class="b-btn b-btn--sec" data-act="ph-del" data-id="' + esc(it.id) + '" data-po="' + esc(pl.partnerOrderId || "") + '">Удалить</button></div>';
      } else if (!need && st !== "delivered") {
        html += '<p class="b-note">Дата ' + esc(shortDm(pl.deliverDateIso)) + "</p>";
      }
      return html + "</article>";
    }).join("");
  }

  function pointById(id) {
    return ((hub && hub.points) || []).filter(function (p) { return p && p.id === id; })[0] || null;
  }

  function accessOnPoint(pid, role) {
    return ((hub && hub.access) || []).filter(function (a) {
      if (!a || a.status === "revoked" || a.active === false) return false;
      if (String(a.role || "partner") !== role) return false;
      return (a.pointIds || []).indexOf(pid) >= 0;
    });
  }

  /* partner-afk-h1: на вкладке АФК показываем и отозванные доступы */
  function accessOnPointAll_(pid) {
    return ((hub && hub.access) || []).filter(function (a) {
      if (!a) return false;
      if (String(a.role || "").toLowerCase() === "owner") return false;
      return (a.pointIds || []).indexOf(pid) >= 0;
    });
  }

  function accessWho_(a) {
    if (!a) return "";
    if (a.username) return "@" + String(a.username).replace(/^@/, "");
    return a.name || a.telegramId || a.id || "";
  }

  /* partner-remove-h1 + GB-45 п.2: пока права не загружены / роль partner — нельзя управлять */
  function canManagePartners() {
    if (!access) return false;
    var r = String(access.role || "").toLowerCase();
    if (r === "partner" || r === "staff") return false;
    return r === "owner" || r === "manager" || r === "all";
  }

  /* GB-45 п.3: при сохранении хозяина не терять остальные его pointIds */
  function mergePointIds_(existing, pointId) {
    var ids = Array.isArray(existing) ? existing.slice() : [];
    var want = String(pointId || "");
    if (want && ids.indexOf(want) < 0) ids.push(want);
    return ids;
  }

  function paintPointList() {
    // partner-remove-h1: soft-deleted (active:false) скрыты из списка
    var pts = ((hub && hub.points) || []).filter(function (p) {
      return L().partnerPointListVisible_ ? L().partnerPointListVisible_(p) : (p && !L().partnerPointHidden_(p) && p.active !== false);
    });
    var nets = (hub && hub.networks) || [];
    var manage = canManagePartners();
    var list = pts.length ? pts.map(function (p) {
      var face = L().partnerPointFace_(p);
      var net = nets.filter(function (n) { return n.id === p.networkId; })[0];
      return '<div class="nx-line" style="align-items:flex-start">' +
        '<button type="button" class="b-grow" data-act="ph-pt-open" data-id="' + esc(p.id) + '" style="text-align:left;background:transparent;border:0;color:inherit;padding:8px 0">' +
        "<b>" + esc(face.name) + "</b>" +
        '<div class="b-note">' + esc((net && net.name) || "") + (face.address ? (", " + esc(face.address)) : "") + "</div></button>" +
        (manage
          ? '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="ph-pt-afk" data-id="' + esc(p.id) + '">В АФК</button>' +
            '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="ph-pt-del" data-id="' + esc(p.id) + '" data-name="' + esc(face.name || p.name || "") + '">Убрать</button>'
          : "") +
        "</div>";
    }).join("") : '<p class="b-note">Нет точек</p>';
    return '<div class="nx-cut-head" style="justify-content:space-between"><p class="b-note" style="margin:0">Точки</p>' +
      (manage ? '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="ph-pt-new">+ Точка</button>' : "") +
      "</div>" + list;
  }

  function paintAfkList() {
    // partner-afk-h1: отдельный лист неактивных / приостановленных точек
    var pts = ((hub && hub.points) || []).filter(function (p) {
      return L().partnerPointAfkVisible_ ? L().partnerPointAfkVisible_(p) : !!(p && p.afk);
    });
    var nets = (hub && hub.networks) || [];
    var manage = canManagePartners();
    var list = pts.length ? pts.map(function (p) {
      var face = L().partnerPointFace_(p);
      var net = nets.filter(function (n) { return n.id === p.networkId; })[0];
      var acc = accessOnPointAll_(p.id);
      var accLab = acc.length ? acc.map(function (a) {
        var st = String(a.status || "active").toLowerCase();
        return accessWho_(a) + (st === "revoked" || a.active === false ? " (отозван)" : "");
      }).join(", ") : "доступа нет";
      var consent = L().partnerConsentRu_ ? L().partnerConsentRu_(p.paidConsent) : String(p.paidConsent || "pending");
      return '<div class="nx-line" style="align-items:flex-start">' +
        '<button type="button" class="b-grow" data-act="ph-pt-open" data-id="' + esc(p.id) + '" style="text-align:left;background:transparent;border:0;color:inherit;padding:8px 0">' +
        "<b>" + esc(face.name) + "</b>" +
        '<div class="b-note">' + esc((net && net.name) || "") + (face.address ? (", " + esc(face.address)) : "") + "</div>" +
        '<div class="b-note">АФК · ' + esc(consent) + "</div>" +
        '<div class="b-note">' + esc(accLab) + "</div></button>" +
        (manage
          ? '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="ph-pt-unafk" data-id="' + esc(p.id) + '">Вернуть из АФК</button>'
          : "") +
        "</div>";
    }).join("") : '<p class="b-note">В АФК пока никого нет</p>';
    return '<p class="b-note" style="margin:0 0 8px">Неактивные и приостановленные точки. В общем списке их нет.</p>' + list;
  }

  function paintPointCard() {
    var p = cardId && cardId !== "new" ? pointById(cardId) : null;
    var face = p ? L().partnerPointFace_(p) : { name: "", address: "" };
    var netId = p ? (p.networkId || "") : "";
    var net = ((hub && hub.networks) || []).filter(function (n) { return n.id === netId; })[0];
    // GB-45 п.6: все хозяева точки, не только первый
    var owners = p ? accessOnPoint(p.id, "partner") : [];
    var owner = owners[0] || null;
    var staff = p ? accessOnPoint(p.id, "staff") : [];
    var consent = String((p && p.paidConsent) || "pending");
    var inactive = !!(p && (p.active === false || (L().partnerPointIsAfk_ && L().partnerPointIsAfk_(p))));
    var manage = canManagePartners();
    var ownersHtml = owners.length > 1
      ? ('<p class="b-note" style="margin-top:6px">Ещё хозяева: ' + owners.slice(1).map(function (a) {
          return esc(accessWho_(a) || a.id || "");
        }).join(", ") + "</p>")
      : "";
    var staffHtml = staff.length ? staff.map(function (a) {
      var who = a.username ? ("@" + String(a.username).replace(/^@/, "")) : (a.name || a.telegramId || a.id);
      return '<div class="nx-line"><div class="b-grow"><b>' + esc(who) + "</b>" +
        (a.name ? (' <span class="b-note">' + esc(a.name) + "</span>") : "") +
        (a.telegramId ? ('<div class="b-note">' + esc(a.telegramId) + "</div>") : "") +
        "</div>" +
        (manage
          ? '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="ph-staff-x" data-id="' + esc(a.id) + '" data-user="' + esc(String(a.username || "").replace(/^@/, "")) + '" data-tid="' + esc(a.telegramId || "") + '">Убрать</button>'
          : "") +
        "</div>";
    }).join("") : '<p class="b-note">Сотрудников точки нет</p>';
    return '<button type="button" class="nx-link" data-act="ph-pt-list">← К точкам</button>' +
      '<p class="b-lbl">' + (p ? "Точка" : "Новая точка") + "</p>" +
      '<input type="hidden" id="phCardId" value="' + esc(p ? p.id : "") + '">' +
      '<input type="hidden" id="phCardOrigNet" value="' + esc(netId) + '">' +
      '<label class="b-field"><span class="b-note">Название</span><input class="b-field__input" id="phCardName" value="' + esc(face.name || "") + '"></label>' +
      '<label class="b-field" style="margin-top:8px"><span class="b-note">Адрес</span><input class="b-field__input" id="phCardAddr" value="' + esc(face.address || "") + '"></label>' +
      '<label class="b-field" style="margin-top:8px"><span class="b-note">Сеть</span><select class="b-field__input" id="phCardNet">' +
        netOptions(netId) +
        '<option value="__new"' + (!netId ? " selected" : "") + ">+ новая сеть</option></select></label>" +
      '<label class="b-field" style="margin-top:8px"><span class="b-note">Название сети</span><input class="b-field__input" id="phCardNetName" value="' + esc((net && net.name) || "") + '" placeholder="для новой или переименования"></label>' +
      '<p class="b-lbl" style="margin-top:14px">Хозяин точки</p>' +
      '<input type="hidden" id="phOwnId" value="' + esc(owner ? (owner.id || "") : "") + '">' +
      '<label class="b-field"><span class="b-note">@username</span><input class="b-field__input" id="phOwnUser" value="' + esc(owner ? (owner.username || "") : "") + '" autocomplete="off"></label>' +
      '<label class="b-field" style="margin-top:8px"><span class="b-note">Имя</span><input class="b-field__input" id="phOwnName" value="' + esc(owner ? (owner.name || "") : "") + '"></label>' +
      '<label class="b-field" style="margin-top:8px"><span class="b-note">Telegram ID</span><input class="b-field__input" id="phOwnTid" inputmode="numeric" value="' + esc(owner ? (owner.telegramId || "") : "") + '"></label>' +
      ownersHtml +
      '<p class="b-lbl" style="margin-top:14px">Сотрудники точки</p>' + staffHtml +
      '<label class="b-field" style="margin-top:8px"><span class="b-note">Новый сотрудник, @username</span><input class="b-field__input" id="phStaffUser" autocomplete="off"></label>' +
      '<label class="b-field" style="margin-top:8px"><span class="b-note">Имя</span><input class="b-field__input" id="phStaffName"></label>' +
      '<label class="b-field" style="margin-top:8px"><span class="b-note">Telegram ID</span><input class="b-field__input" id="phStaffTid" inputmode="numeric"></label>' +
      '<label class="b-field" style="margin-top:14px"><span class="b-note">Согласие на платные лакомства</span><select class="b-field__input" id="phCardConsent">' +
        '<option value="pending"' + (consent === "pending" ? " selected" : "") + ">Ещё не ответили</option>" +
        '<option value="accepted"' + (consent === "accepted" ? " selected" : "") + ">Согласны</option>" +
        '<option value="declined"' + (consent === "declined" ? " selected" : "") + ">Отказались</option></select></label>" +
      '<div class="nx-actions" style="margin-top:12px">' +
        (manage ? '<button type="button" class="b-btn b-btn--main" data-act="ph-card-save">Сохранить</button>' : "") +
        // GB-45 п.6: Вернуть из АФК достижим на карточке
        (manage && p && inactive ? '<button type="button" class="b-btn b-btn--sec" data-act="ph-pt-unafk" data-id="' + esc(p.id) + '">Вернуть</button>' : "") +
        (manage && p && !inactive ? '<button type="button" class="b-btn b-btn--sec" data-act="ph-pt-afk" data-id="' + esc(p.id) + '">В АФК</button>' : "") +
        (manage && p && !inactive ? '<button type="button" class="b-btn b-btn--sec" data-act="ph-pt-del" data-id="' + esc(p.id) + '" data-name="' + esc(face.name || p.name || "") + '">Убрать</button>' : "") +
      "</div>";
  }

  function paintRequests() {
    var rows = (requests || []).filter(function (r) {
      var st = String((r && r.status) || "new");
      return st === "new" || st === "pending";
    });
    if (!rows.length) return '<p class="b-note">Новых запросов нет</p>';
    var manage = canManagePartners(); // GB-45 п.2
    return rows.map(function (r) {
      var who = r.username ? ("@" + String(r.username).replace(/^@/, "")) : (r.name || r.telegramId || "");
      return '<article class="b-card" style="margin-top:8px"><b>' + esc(r.venueName || "Точка") + "</b>" +
        '<p class="b-note">' + esc(r.address || "") + "</p>" +
        '<p class="b-note">' + esc(who) + (r.name ? (", " + esc(r.name)) : "") + (r.phone ? (", " + esc(r.phone)) : "") + "</p>" +
        (manage
          ? ('<div class="nx-actions">' +
            '<button type="button" class="b-btn b-btn--main b-btn--sm" data-act="ph-req-ok" data-id="' + esc(r.id) + '">Подключить</button>' +
            '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="ph-req-no" data-id="' + esc(r.id) + '">Отклонить</button>' +
          "</div>")
          : "") +
        "</article>";
    }).join("");
  }

  function paintBody() {
    var box = document.getElementById("phBody");
    if (!box) return;
    var inner = "";
    if (tab === "points") {
      inner = cardId ? paintPointCard() : paintPointList();
    } else if (tab === "afk") {
      inner = cardId ? paintPointCard() : paintAfkList();
    } else {
      var fresh = 0;
      suggests.forEach(function (it) { if (it && String(it.status || "") === "новое") fresh++; });
      inner = '<p class="b-lbl">Заявки</p>' + paintOrders() +
        '<p class="b-lbl" style="margin-top:16px">Запросы на подключение</p>' + paintRequests() +
        '<div class="nx-cut-head" style="justify-content:space-between;margin-top:16px"><p class="b-lbl" style="margin:0">Предложения <b id="phSuggestBadge">' + fresh + "</b></p>" +
        '<button type="button" class="b-btn b-btn--sec b-btn--sm" data-act="ph-sug" aria-label="Обновить предложения">↻</button></div>' +
        '<div id="phSuggestList"></div>';
    }
    box.innerHTML = '<article class="b-card" style="margin-top:12px">' + inner + "</article>";
    if (tab !== "points") paintSuggest();
    sh().dock("");
  }

  async function loadHub(opts) {
    opts = opts || {};
    try {
      var res = await api().apiGet({
        action: "partnerListAdmin",
        telegramId: tid(),
        force: opts.force ? "1" : undefined,
        _: String(Date.now())
      }, { timeoutMs: 35000, cacheTtlMs: 0 });
      if (res && res.status === "success") hub = res;
    } catch (e) {}
    paintMaintBanner_(); // maintenance-mode 2026-12-22
    if (document.getElementById("phBody")) {
      var link = document.getElementById("partnerHubOpenLink");
      if (link) link.href = miniHref();
      // GB-45 п.11: тихий refresh не перерисовывает открытую карточку
      if (opts.keepCard && cardId) return;
      paintBody();
    }
  }

  async function loadSuggest(opts) {
    opts = opts || {};
    var box = document.getElementById("phSuggestList");
    if (box && !opts.soft && !suggests.length) box.innerHTML = '<p class="b-note">Загрузка…</p>';
    try {
      var res = await api().apiGet({
        action: "partnerListSuggestions",
        telegramId: tid(),
        force: opts.force ? "1" : undefined,
        _: String(Date.now())
      }, { timeoutMs: 25000, cacheTtlMs: 0 });
      if (!res || res.status !== "success") {
        if (box && !suggests.length) box.innerHTML = '<p class="b-note">' + esc((res && res.message) || "Не загрузилось") + "</p>";
        return;
      }
      suggests = res.suggestions || [];
      paintSuggest();
    } catch (e) {
      if (box && !suggests.length) box.innerHTML = '<p class="b-note">Ошибка загрузки</p>';
    }
  }

  async function loadRequests(opts) {
    opts = opts || {};
    try {
      var res = await api().apiGet({
        action: "partnerAccessRequestList",
        telegramId: tid(),
        force: opts.force ? "1" : undefined,
        _: String(Date.now())
      }, { timeoutMs: 20000, cacheTtlMs: 0 });
      if (res && res.status === "success") requests = res.rows || res.requests || [];
    } catch (e) {}
    if (tab === "orders" && document.getElementById("phBody")) paintBody();
  }

  function fieldVal(id) {
    return String((document.getElementById(id) || {}).value || "").trim();
  }

  async function saveCard() {
    // GB-45 п.2/3/4/6: права, pointIds merge, сеть, ошибки хозяина/сотрудника
    if (!canManagePartners()) { sh().toast("Нужны права владельца или менеджера"); return; }
    var name = fieldVal("phCardName");
    var address = fieldVal("phCardAddr");
    var netSel = fieldVal("phCardNet");
    var netName = fieldVal("phCardNetName");
    var origNet = fieldVal("phCardOrigNet");
    if (!name) { sh().toast("Название точки"); return; }
    var networkId = netSel;
    if (!networkId || networkId === "__new") {
      if (!netName) { sh().toast("Название сети"); return; }
      var made = await api().apiGet({
        action: "partnerSaveNetwork",
        telegramId: tid(),
        name: netName,
        _: String(Date.now())
      }, { timeoutMs: 20000, cacheTtlMs: 0 });
      if (!made || made.status !== "success" || !made.id) {
        sh().toast((made && made.message) || "Сеть не сохранилась");
        return;
      }
      networkId = made.id;
    } else if (netName && networkId === origNet) {
      // GB-45 п.4: переименовывать только текущую сеть, не при смене networkId
      var curNet = ((hub && hub.networks) || []).filter(function (n) { return n.id === networkId; })[0];
      if (!curNet || String(curNet.name || "") !== netName) {
        var renamed = await api().apiGet({
          action: "partnerSaveNetwork",
          telegramId: tid(),
          id: networkId,
          name: netName,
          _: String(Date.now())
        }, { timeoutMs: 20000, cacheTtlMs: 0 });
        if (!renamed || renamed.status !== "success") {
          sh().toast((renamed && renamed.message) || "Сеть не переименовалась");
          return;
        }
      }
    }
    var pointRes = await api().apiGet({
      action: "partnerSavePoint",
      telegramId: tid(),
      id: fieldVal("phCardId"),
      networkId: networkId,
      name: name,
      address: address,
      paidConsent: fieldVal("phCardConsent") || "pending",
      active: (function () {
        var cur = pointById(fieldVal("phCardId"));
        if (cur && L().partnerPointIsAfk_ && L().partnerPointIsAfk_(cur)) return "no";
        return "yes";
      })(),
      afk: (function () {
        var cur = pointById(fieldVal("phCardId"));
        return cur && L().partnerPointIsAfk_ && L().partnerPointIsAfk_(cur) ? "yes" : "no";
      })(),
      _: String(Date.now())
    }, { timeoutMs: 20000, cacheTtlMs: 0 });
    if (!pointRes || pointRes.status !== "success") {
      sh().toast((pointRes && pointRes.message) || "Точка не сохранилась");
      return;
    }
    var pointId = pointRes.id || fieldVal("phCardId");
    var ownUser = fieldVal("phOwnUser").replace(/^@/, "");
    var ownTid = fieldVal("phOwnTid");
    var ownName = fieldVal("phOwnName");
    var ownId = fieldVal("phOwnId");
    if (!ownUser && !ownTid && ownId) {
      // GB-45 п.6: очистка @username / Telegram ID отзывает доступ
      var revOwn = await api().apiGet({
        action: "partnerRevokeAccess",
        telegramId: tid(),
        id: ownId,
        _: String(Date.now())
      }, { timeoutMs: 15000, cacheTtlMs: 0 });
      if (!revOwn || revOwn.status !== "success") {
        sh().toast((revOwn && revOwn.message) || "Хозяин не отозвался");
        return;
      }
    } else if (ownUser || ownTid) {
      var prevOwn = ((hub && hub.access) || []).filter(function (a) { return a && String(a.id) === ownId; })[0];
      var ownRes = await api().apiGet({
        action: "partnerSaveAccess",
        telegramId: tid(),
        id: ownId,
        username: ownUser,
        targetTelegramId: ownTid,
        name: ownName,
        networkId: networkId,
        pointIds: JSON.stringify(mergePointIds_(prevOwn && prevOwn.pointIds, pointId)),
        role: "partner",
        status: "active",
        _: String(Date.now())
      }, { timeoutMs: 20000, cacheTtlMs: 0 });
      if (!ownRes || ownRes.status !== "success") {
        sh().toast((ownRes && ownRes.message) || "Хозяин не сохранился");
        return;
      }
    }
    var staffUser = fieldVal("phStaffUser").replace(/^@/, "");
    var staffTid = fieldVal("phStaffTid");
    if (staffUser || staffTid) {
      var staffRes = await api().apiGet({
        action: "partnerSaveAccess",
        telegramId: tid(),
        username: staffUser,
        targetTelegramId: staffTid,
        name: fieldVal("phStaffName"),
        networkId: networkId,
        pointIds: JSON.stringify([pointId]),
        role: "staff",
        status: "active",
        _: String(Date.now())
      }, { timeoutMs: 20000, cacheTtlMs: 0 });
      if (!staffRes || staffRes.status !== "success") {
        sh().toast((staffRes && staffRes.message) || "Сотрудник не сохранился");
        return;
      }
    }
    sh().toast("Точка сохранена");
    cardId = pointId || cardId;
    hub = null;
    await loadHub({ force: 1 });
    if (cardId) paintBody();
  }

  async function declineRequest(id) {
    var ok = await sh().confirm({ title: "Запрос", text: "Отклонить запрос на подключение?", ok: "Отклонить" });
    if (!ok) return;
    var res = await api().apiGet({
      action: "partnerAccessRequestResolve",
      telegramId: tid(),
      id: id,
      decision: "decline",
      _: String(Date.now())
    }, { timeoutMs: 20000, cacheTtlMs: 0 });
    if (!res || res.status !== "success") { sh().toast((res && res.message) || "Не отклонилось"); return; }
    sh().toast("Отклонено");
    await loadRequests({ force: 1 });
  }

  async function connectRequest(id) {
    var req = (requests || []).filter(function (r) { return r && String(r.id) === String(id); })[0];
    if (!req) return;
    var nets = ((hub && hub.networks) || []).filter(function (n) { return n && n.active !== false; });
    var opts = nets.map(function (n) {
      return '<option value="' + esc(n.id) + '">' + esc(n.name) + "</option>";
    }).join("") + '<option value="__new">+ новая сеть</option>';
    sh().openSheet({
      title: "Подключить точку",
      html: '<p class="b-note">' + esc(req.venueName || "") + ", " + esc(req.address || "") + "</p>" +
        '<label class="b-field"><span class="b-note">Сеть</span><select class="b-field__input" id="phReqNet">' + opts + "</select></label>" +
        '<label class="b-field" style="margin-top:8px"><span class="b-note">Новая сеть</span><input class="b-field__input" id="phReqNetName" placeholder="если выбрана новая"></label>' +
        '<input type="hidden" id="phReqId" value="' + esc(req.id) + '">',
      foot: '<button type="button" class="b-btn b-btn--main" data-act="ph-req-go">Создать точку</button>'
    });
  }

  async function finishConnect() {
    var id = fieldVal("phReqId");
    var req = (requests || []).filter(function (r) { return r && String(r.id) === String(id); })[0];
    if (!req) { sh().toast("Запрос не найден"); return; }
    var netSel = fieldVal("phReqNet");
    var netName = fieldVal("phReqNetName");
    var networkId = netSel;
    if (!networkId || networkId === "__new") {
      if (!netName) { sh().toast("Название сети"); return; }
      var made = await api().apiGet({
        action: "partnerSaveNetwork",
        telegramId: tid(),
        name: netName,
        _: String(Date.now())
      }, { timeoutMs: 20000, cacheTtlMs: 0 });
      if (!made || made.status !== "success" || !made.id) {
        sh().toast((made && made.message) || "Сеть не сохранилась");
        return;
      }
      networkId = made.id;
    }
    var pointRes = await api().apiGet({
      action: "partnerSavePoint",
      telegramId: tid(),
      networkId: networkId,
      name: req.venueName || "Точка",
      address: req.address || "",
      active: "yes",
      _: String(Date.now())
    }, { timeoutMs: 20000, cacheTtlMs: 0 });
    if (!pointRes || pointRes.status !== "success" || !pointRes.id) {
      sh().toast((pointRes && pointRes.message) || "Точка не создалась");
      return;
    }
    var accRes = await api().apiGet({
      action: "partnerSaveAccess",
      telegramId: tid(),
      username: String(req.username || "").replace(/^@/, ""),
      targetTelegramId: req.telegramId || "",
      name: req.name || "",
      networkId: networkId,
      pointIds: JSON.stringify([pointRes.id]),
      role: "partner",
      status: "active",
      _: String(Date.now())
    }, { timeoutMs: 20000, cacheTtlMs: 0 });
    if (!accRes || accRes.status !== "success") {
      sh().toast((accRes && accRes.message) || "Доступ не выдан");
      return;
    }
    var done = await api().apiGet({
      action: "partnerAccessRequestResolve",
      telegramId: tid(),
      id: id,
      decision: "connect",
      networkId: networkId,
      pointId: pointRes.id,
      _: String(Date.now())
    }, { timeoutMs: 20000, cacheTtlMs: 0 });
    if (!done || done.status !== "success") {
      sh().toast((done && done.message) || "Статус запроса не обновился");
      return;
    }
    try { sh().closeTop("ok"); } catch (e) {}
    sh().toast("Точка подключена");
    hub = null;
    await loadHub({ force: 1 });
    await loadRequests({ force: 1 });
  }

  async function loadOrders(opts) {
    opts = opts || {};
    try {
      var res = await api().apiGet({
        action: "listDeferred",
        telegramId: tid(),
        status: "open",
        light: "1",
        force: opts.force ? "1" : undefined,
        _: String(Date.now())
      }, { timeoutMs: 20000, cacheTtlMs: 0 });
      deferred = (res && (res.items || res.deferred)) || [];
    } catch (e) { deferred = []; }
    if (tab === "orders") paintBody();
    if (access && !prompted && (access.role === "owner" || access.role === "manager" || access.role === "all")) {
      var pending = L().partnerHubOrders_(deferred).filter(L().partnerOrderNeedsDate_);
      if (pending.length) {
        prompted = true;
        var pl = (pending[0] && pending[0].payload) || {};
        sh().toast("Заявка от " + (pl.locationName || pending[0].title || "партнёра") + " — назначьте дату");
      }
    }
  }

  function show(nextTab) {
    var allowed = tabs();
    if (nextTab && allowed.some(function (s) { return s.id === nextTab; })) tab = nextTab;
    if (!allowed.some(function (s) { return s.id === tab; })) tab = (allowed[0] && allowed[0].id) || "orders";
    paintChrome();
    loadHub({ soft: true });
    loadSuggest({ soft: true });
    loadRequests({});
    if (tab === "orders") loadOrders({});
  }

  function setTab(next) {
    tab = next;
    if (tab !== "points" && tab !== "afk") cardId = "";
    paintChrome();
    if (tab === "orders") {
      loadOrders({ soft: true });
      loadSuggest({ soft: true });
      loadRequests({});
    }
    if (tab === "points" || tab === "afk") loadHub({ soft: true });
  }

  async function setSuggest(id, status) {
    if (!tid()) { sh().toast("Нужен Telegram"); return; }
    var prev = suggests.slice();
    suggests = suggests.map(function (it) {
      if (!it || String(it.id) !== String(id)) return it;
      var copy = {};
      Object.keys(it).forEach(function (k) { copy[k] = it[k]; });
      copy.status = status;
      return copy;
    });
    paintSuggest();
    try {
      var res = await api().apiGet({ action: "partnerSetSuggestionStatus", telegramId: tid(), id: id, status: status, _: String(Date.now()) }, { timeoutMs: 25000, cacheTtlMs: 0 });
      if (!res || res.status !== "success") {
        suggests = prev;
        paintSuggest();
        sh().toast((res && res.message) || "Не сохранился статус");
        return;
      }
      sh().toast(status === "отклонено" ? "Отклонено" : (status === "в работе" ? "В работе" : "Просмотрено"));
    } catch (e) {
      suggests = prev;
      paintSuggest();
      sh().toast("Сеть недоступна"); // GB-45 п.10: без устаревших GAS-тостов
    }
  }

  async function assignSlot(id, po, opts) {
    if (!canManagePartners()) { sh().toast("Нужны права владельца или менеджера"); return; }
    opts = opts || {};
    var dateIso = await sh().pickDate({
      title: "Дата",
      lead: opts.lead || "Заявка партнёра",
      value: opts.value || "",
      verb: opts.verb || "Назначить",
      loadMonth: function (key) {
        return api().apiGet({ action: "getMonthOverview", month: key }, { timeoutMs: 15000, cacheTtlMs: 20000 });
      }
    });
    if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return;
    if (!tid()) { sh().toast("Нужен Telegram"); return; }
    var res = await api().apiGet({
      action: "partnerSetOrderSlot",
      telegramId: tid(),
      deferredId: id || "",
      partnerOrderId: po || "",
      id: po || id || "",
      deliverDateIso: dateIso,
      deliverTimeFrom: "19:00",
      deliverTimeTo: "22:00",
      _: String(Date.now())
    }, { timeoutMs: 25000, cacheTtlMs: 0 });
    if (!res || res.status !== "success") { sh().toast((res && res.message) || "Не сохранилась дата"); return; }
    sh().toast("Дата назначена, партнёру ушло уведомление");
    loadOrders({ force: true });
    try { if (root.BoinyaTasks && root.BoinyaTasks.refresh) await root.BoinyaTasks.refresh(); } catch (e) {}
  }

  async function orderStatus(id, po, status) {
    if (!canManagePartners()) { sh().toast("Нужны права владельца или менеджера"); return; }
    if (status === "cancelled") {
      var ok = await sh().confirm({ title: "Заявка", text: "Удалить партнёрскую заявку?", ok: "Удалить" });
      if (!ok) return;
    }
    if (!tid()) { sh().toast("Нужен Telegram"); return; }
    var res = await api().apiGet({
      action: "partnerSetOrderStatus",
      telegramId: tid(),
      deferredId: id || "",
      partnerOrderId: po || "",
      id: po || id || "",
      orderStatus: status,
      status: status,
      _: String(Date.now())
    }, { timeoutMs: 25000, cacheTtlMs: 0 });
    if (!res || res.status !== "success") { sh().toast((res && res.message) || "Не обновилось"); return; }
    sh().toast(status === "cancelled" ? "Заявка удалена" : (status === "delivered" ? "Доставлено, партнёру ушло" : "В пути, партнёру ушло"));
    loadOrders({ force: true });
  }

  async function revoke(node) {
    if (!canManagePartners()) { sh().toast("Нужны права владельца или менеджера"); return; }
    var ok = await sh().confirm({ title: "Доступ", text: "Отозвать доступ?", ok: "Отозвать" });
    if (!ok) return;
    var res = await api().apiGet({
      action: "partnerRevokeAccess",
      telegramId: tid(),
      id: node.getAttribute("data-id") || "",
      username: node.getAttribute("data-user") || "",
      targetTelegramId: node.getAttribute("data-tid") || "",
      _: String(Date.now())
    }, { timeoutMs: 15000, cacheTtlMs: 0 });
    if (!res || res.status !== "success") { sh().toast((res && res.message) || "Не отозвалось"); return; }
    sh().toast("Отозвано");
    hub = null;
    await loadHub({ force: 1 });
  }

  async function deletePoint(id) {
    // partner-remove-h1: soft-delete + confirm с именем и числом будущих активных
    if (!canManagePartners()) { sh().toast("Нужны права владельца или менеджера"); return; }
    var p = ((hub && hub.points) || []).filter(function (x) { return x.id === id; })[0];
    var face = p ? L().partnerPointFace_(p) : { name: id };
    var name = face.name || (p && p.name) || id;
    var future = { futureOrders: 0, futureSubs: 0, futureActive: 0 };
    try {
      var dry = await api().apiGet({
        action: "partnerDeletePoint",
        telegramId: tid(),
        id: id,
        dry: "1",
        _: String(Date.now())
      }, { timeoutMs: 15000, cacheTtlMs: 0 });
      if (dry && dry.status === "success") {
        future = {
          futureOrders: Number(dry.futureOrders) || 0,
          futureSubs: Number(dry.futureSubs) || 0,
          futureActive: Number(dry.futureActive) || 0
        };
      }
    } catch (eDry) {}
    var text = L().partnerRemoveConfirmText_
      ? L().partnerRemoveConfirmText_(name, future)
      : ("Убрать партнёра «" + name + "»?");
    var ok = await sh().confirm({ title: "Партнёр", text: text, ok: "Убрать" });
    if (!ok) return;
    var res = await api().apiGet({
      action: "partnerDeletePoint",
      telegramId: tid(),
      id: id,
      _: String(Date.now())
    }, { timeoutMs: 15000, cacheTtlMs: 0 });
    if (!res || res.status !== "success") {
      sh().toast((res && res.message) || "Не убралось");
      return;
    }
    sh().toast("Партнёр убран");
    cardId = "";
    hub = null;
    await loadHub({ force: 1 });
  }

  async function restorePoint(id) {
    // GB-45 п.6: права + paidConsent при возврате
    if (!canManagePartners()) { sh().toast("Нужны права владельца или менеджера"); return; }
    var p = ((hub && hub.points) || []).filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    var res = await api().apiGet({
      action: "partnerSavePoint",
      telegramId: tid(),
      id: p.id,
      networkId: p.networkId || "",
      name: p.name || "",
      address: p.address || "",
      paidConsent: p.paidConsent || "pending",
      active: "yes",
      afk: "no",
      _: String(Date.now())
    }, { timeoutMs: 20000, cacheTtlMs: 0 });
    if (!res || res.status !== "success") { sh().toast((res && res.message) || "Не вернулось"); return; }
    sh().toast("Точка возвращена");
    hub = null;
    await loadHub({ force: 1 });
  }

  async function movePointAfk(id) {
    // partner-afk-h1: afk:true + active:false; при открытом доступе спрашиваем отзыв
    if (!canManagePartners()) { sh().toast("Нужны права владельца или менеджера"); return; }
    var p = pointById(id);
    if (!p) return;
    var face = L().partnerPointFace_(p);
    var openAcc = accessOnPoint(p.id, "partner").concat(accessOnPoint(p.id, "staff"));
    var text = L().partnerAfkConfirmText_
      ? L().partnerAfkConfirmText_(face.name || p.name || id, openAcc.length)
      : ("Перенести «" + (face.name || id) + "» в АФК?");
    var ok = await sh().confirm({ title: "АФК", text: text, ok: openAcc.length ? "В АФК и отозвать" : "В АФК" });
    if (!ok) return;
    var res = await api().apiGet({
      action: "partnerSavePoint",
      telegramId: tid(),
      id: p.id,
      networkId: p.networkId || "",
      name: p.name || "",
      address: p.address || "",
      paidConsent: p.paidConsent || "pending",
      active: "no",
      afk: "yes",
      _: String(Date.now())
    }, { timeoutMs: 20000, cacheTtlMs: 0 });
    if (!res || res.status !== "success") { sh().toast((res && res.message) || "Не перенеслось"); return; }
    if (openAcc.length) {
      for (var i = 0; i < openAcc.length; i++) {
        var a = openAcc[i];
        var ids = (a.pointIds || []).filter(function (pid) { return String(pid) !== String(p.id); });
        try {
          if (!ids.length) {
            await api().apiGet({
              action: "partnerRevokeAccess",
              telegramId: tid(),
              id: a.id || "",
              username: String(a.username || "").replace(/^@/, ""),
              targetTelegramId: a.telegramId || "",
              _: String(Date.now())
            }, { timeoutMs: 15000, cacheTtlMs: 0 });
          } else {
            await api().apiGet({
              action: "partnerSaveAccess",
              telegramId: tid(),
              id: a.id || "",
              username: String(a.username || "").replace(/^@/, ""),
              targetTelegramId: a.telegramId || "",
              name: a.name || "",
              networkId: a.networkId || p.networkId || "",
              pointIds: JSON.stringify(ids),
              role: a.role || "partner",
              status: a.status || "active",
              _: String(Date.now())
            }, { timeoutMs: 15000, cacheTtlMs: 0 });
          }
        } catch (eRev) {}
      }
    }
    sh().toast("Точка в АФК");
    cardId = "";
    tab = "afk";
    hub = null;
    await loadHub({ force: 1 });
    paintChrome();
  }

  async function restorePointFromAfk(id) {
    if (!canManagePartners()) { sh().toast("Нужны права владельца или менеджера"); return; }
    var p = pointById(id);
    if (!p) return;
    var face = L().partnerPointFace_(p);
    var ok = await sh().confirm({
      title: "АФК",
      text: "Вернуть точку «" + (face.name || p.name || id) + "» в активный список?",
      ok: "Вернуть"
    });
    if (!ok) return;
    await restorePoint(id);
    tab = "points";
    paintChrome();
  }

  function syncCardNetName_() {
    // GB-45 п.4: при выборе сети подставляем её название
    var sel = document.getElementById("phCardNet");
    var nameEl = document.getElementById("phCardNetName");
    if (!sel || !nameEl) return;
    var v = String(sel.value || "");
    if (!v || v === "__new") {
      if (v === "__new") nameEl.value = "";
      return;
    }
    var net = ((hub && hub.networks) || []).filter(function (n) { return n && n.id === v; })[0];
    nameEl.value = (net && net.name) || "";
  }

  function onAct(act, node) {
    // GB-45 п.4: shell шлёт act="change" на select, не data-act
    if (act === "change" && node && node.id === "phCardNet") { syncCardNetName_(); return true; }
    if (act === "ph-tab") { setTab(node.getAttribute("data-seg")); return true; }
    if (act === "ph-reload") {
      loadHub({ force: 1 });
      if (tab === "orders") { loadOrders({ force: 1 }); loadSuggest({ force: 1 }); loadRequests({ force: 1 }); }
      return true;
    }
    if (act === "ph-sug") { loadSuggest({ force: 1 }); return true; }
    if (act === "ph-st") {
      if (!canManagePartners()) { sh().toast("Нужны права владельца или менеджера"); return true; }
      setSuggest(node.getAttribute("data-id"), node.getAttribute("data-st"));
      return true;
    }
    if (act === "ph-slot" || act === "ph-move") {
      assignSlot(node.getAttribute("data-id"), node.getAttribute("data-po"), {
        lead: node.getAttribute("data-title") || "Заявка партнёра",
        value: node.getAttribute("data-date") || "",
        verb: act === "ph-move" ? "Перенести" : "Назначить"
      });
      return true;
    }
    if (act === "ph-del") { orderStatus(node.getAttribute("data-id"), node.getAttribute("data-po"), "cancelled"); return true; }
    if (act === "ph-transit") { orderStatus(node.getAttribute("data-id"), node.getAttribute("data-po"), "in_transit"); return true; }
    if (act === "ph-done") { orderStatus(node.getAttribute("data-id"), node.getAttribute("data-po"), "delivered"); return true; }
    if (act === "ph-pt-new") {
      if (!canManagePartners()) { sh().toast("Нужны права владельца или менеджера"); return true; }
      cardId = "new";
      paintBody();
      return true;
    }
    if (act === "ph-pt-list") { cardId = ""; paintBody(); return true; }
    if (act === "ph-pt-open") { cardId = node.getAttribute("data-id") || ""; paintBody(); return true; }
    if (act === "ph-card-save") { saveCard(); return true; }
    if (act === "ph-staff-x") { revoke(node); return true; }
    if (act === "ph-req-ok") {
      if (!canManagePartners()) { sh().toast("Нужны права владельца или менеджера"); return true; }
      connectRequest(node.getAttribute("data-id"));
      return true;
    }
    if (act === "ph-req-no") {
      if (!canManagePartners()) { sh().toast("Нужны права владельца или менеджера"); return true; }
      declineRequest(node.getAttribute("data-id"));
      return true;
    }
    if (act === "ph-req-go") { finishConnect(); return true; }
    if (act === "ph-pt-del") { deletePoint(node.getAttribute("data-id")); return true; }
    if (act === "ph-pt-back") { restorePoint(node.getAttribute("data-id")); return true; }
    if (act === "ph-pt-afk") { movePointAfk(node.getAttribute("data-id")); return true; }
    if (act === "ph-pt-unafk") { restorePointFromAfk(node.getAttribute("data-id")); return true; }
    return false;
  }

  function refreshQuiet() {
    // GB-45 п.11: не стирать несохранённый ввод в карточке и не гонять параллельные paint
    if (!document.getElementById("phBody")) return;
    if (cardId) return;
    var a = document.activeElement;
    var box = document.getElementById("phBody");
    if (a && box && box.contains(a)) return;
    loadHub({ force: true, keepCard: true });
    loadSuggest({ force: true });
    loadRequests({ force: true });
    if (tab === "orders") loadOrders({ force: true });
  }

  root.BoinyaPartners = {
    bind: function (a) { access = a; },
    show: show,
    refreshQuiet: refreshQuiet,
    onAct: onAct
  };
})(typeof window !== "undefined" ? window : globalThis);
