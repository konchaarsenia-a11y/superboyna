/* native-shell: макет приложения, на сайте класс не ставится */
(function (global) {
  "use strict";

  var THEME_KEY = "goodboy_theme";
  var VOLUMES = ["small", "regular", "large"];
  var RATIONS = [
    { id: "Говядина + рубец", icon: "check" },
    { id: "Без курицы", icon: "leaf" },
    { id: "Рыба и рубец", icon: "heart" },
    { id: "Сушёное ассорти", icon: "gift" }
  ];
  var FREQS = [
    { id: "weekly", label: "Раз в неделю", home: "Раз в неделю" },
    { id: "biweekly", label: "Раз в 2 недели", home: "Каждые 2 недели" },
    { id: "monthly", label: "Раз в месяц", home: "Раз в месяц" }
  ];
  var MONTHS = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
  var DAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  var PATHS = {
    cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="3.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    scale: '<path d="M5 8.5h14l1 11H4l1-11Z"/><path d="M9 8.5a3 3 0 0 1 6 0"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 0 1-13 5M4.5 12a7.5 7.5 0 0 1 13-5"/>',
    card: '<rect x="3" y="6" width="18" height="12.5" rx="3"/><path d="M3 10.5h18"/>',
    edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/>',
    pause: '<path d="M9 6.5v11M15 6.5v11"/>',
    play: '<path d="M8 6v12l10-6-10-6Z"/>',
    home: '<path d="M4 11.2 12 4l8 7.2V20h-5v-6H9v6H4v-8.8Z"/>',
    box: '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
    paw: '<circle cx="7" cy="10" r="1.6"/><circle cx="10.5" cy="6.4" r="1.6"/><circle cx="15" cy="6.4" r="1.6"/><circle cx="18.2" cy="10" r="1.6"/><path d="M8.2 12.2c0 2.6 1.6 5.2 3.8 5.2s3.8-2.6 3.8-5.2-1.7-3.2-3.8-3.2-3.8.6-3.8 3.2Z"/>',
    bag: '<path d="M5.5 8h13l-1 12h-11l-1-12Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    user: '<circle cx="12" cy="8.5" r="3.2"/><path d="M5.5 19.5c.8-3.2 3.2-5 6.5-5s5.7 1.8 6.5 5"/>',
    back: '<path d="m14.5 6-6 6 6 6"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    leaf: '<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14Z"/>',
    heart: '<path d="M12 19s-6.5-4-6.5-8.5A3.5 3.5 0 0 1 12 8a3.5 3.5 0 0 1 6.5 2.5C18.5 15 12 19 12 19Z"/>',
    gift: '<rect x="4" y="9" width="16" height="10" rx="2"/><path d="M4 9h16M12 9v10"/>',
    pin: '<path d="M12 21s6-5 6-10a6 6 0 1 0-12 0c0 5 6 10 6 10Z"/><circle cx="12" cy="11" r="2"/>',
    minus: '<path d="M5 12h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    wifi: '<path d="M4 4l16 16M8 10a8 8 0 0 1 3-1"/><circle cx="12" cy="18" r="1"/>',
    send: '<path d="m20 4-16 7 6 2.5L12 20l8-16Z"/>'
  };

  function wantShell() {
    try {
      if (global.Capacitor && global.Capacitor.isNativePlatform && global.Capacitor.isNativePlatform()) return true;
      var q = new URLSearchParams(global.location.search);
      if (q.get("gbnative") === "1" || q.get("gbshot")) return true;
    } catch (e) {}
    return false;
  }

  function ico(name) {
    return '<svg class="ns-ic" viewBox="0 0 24 24" aria-hidden="true">' + (PATHS[name] || "") + "</svg>";
  }

  function parseDate(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function isoOf(d) {
    var z = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate());
  }

  function addDays(d, n) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }

  function formatShort(iso) {
    var d = parseDate(iso);
    if (!d) return "Дата";
    return DAYS[d.getDay()] + ", " + d.getDate() + " " + MONTHS[d.getMonth()];
  }

  function formatLong(iso) {
    var d = parseDate(iso);
    if (!d) return "";
    var full = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
    return d.getDate() + " " + full[d.getMonth()];
  }

  function dayWord(n) {
    var a = Math.abs(n) % 100;
    var b = a % 10;
    if (a > 10 && a < 20) return "дней";
    if (b === 1) return "день";
    if (b > 1 && b < 5) return "дня";
    return "дней";
  }

  function moneyOf(text) {
    var m = String(text || "").match(/(\d+(?:[.,]\d+)?)\s*BYN/i);
    return m ? m[1].replace(".", ",") + " BYN" : "";
  }

  function freqMeta(id) {
    for (var i = 0; i < FREQS.length; i++) if (FREQS[i].id === id) return FREQS[i];
    return FREQS[2];
  }

  function linesOf(delivery) {
    return (delivery && delivery.lines) || [];
  }

  function gramsSum(lines) {
    var sum = 0;
    (lines || []).forEach(function (it) {
      var g = it && (it.grams != null ? it.grams : it.val);
      var n = Number(String(g || "").replace(",", "."));
      if (n) sum += n;
    });
    return sum;
  }

  function massLabel(grams) {
    if (!grams) return "—";
    if (grams >= 1000) return (grams / 1000).toFixed(1).replace(".", ",") + " кг";
    return Math.round(grams) + " г";
  }

  function statusOf(cab) {
    var plan = (cab && cab.plan) || {};
    var sheet = String((cab && cab.sheet) || "").toUpperCase();
    if (plan.status === "cancelled") return { id: "cancelled", label: "Отменена" };
    if (plan.status === "paused" || sheet === "АФК" || sheet === "AFK") return { id: "paused", label: "На паузе" };
    if (cab && cab.linked) return { id: "active", label: "Активна" };
    return { id: "unlinked", label: "Не привязана" };
  }

  function nearestOf(cab) {
    var list = (cab && cab.deliveries) || [];
    var found = null;
    list.forEach(function (d) { if (d && d.nearest) found = d; });
    return found || list[0] || null;
  }

  function petName() {
    var pet = global.GBStore && global.GBStore.activePet && global.GBStore.activePet();
    return (pet && pet.name) || "";
  }

  function pref() {
    try {
      var q = new URLSearchParams(global.location.search).get("gbtheme");
      if (q === "light" || q === "dark" || q === "system") return q;
    } catch (e) {}
    try { return localStorage.getItem(THEME_KEY) || "system"; } catch (e2) { return "system"; }
  }

  function applyTheme() {
    var mode = pref();
    var dark = mode === "dark" || (mode !== "light" && global.matchMedia && global.matchMedia("(prefers-color-scheme: dark)").matches);
    document.body.setAttribute("data-gb-theme", dark ? "dark" : "light");
    document.body.setAttribute("data-gb-theme-pref", mode);
  }

  function ensureCss() {
    if (document.getElementById("nsCss")) return;
    var link = document.createElement("link");
    link.id = "nsCss";
    link.rel = "stylesheet";
    link.href = "css/native-shell.css?v=045";
    document.head.appendChild(link);
  }

  function tabsHtml() {
    var tabs = [
      { id: "home", icon: "home", label: "" },
      { id: "sub", icon: "box", label: "Подписка" },
      { id: "pet", icon: "paw", label: "" },
      { id: "shop", icon: "bag", label: "" },
      { id: "me", icon: "user", label: "" }
    ];
    return tabs.map(function (t) {
      return '<button type="button" data-native-tab="' + t.id + '">' + ico(t.icon) + (t.label ? "<span>" + t.label + "</span>" : "") + "</button>";
    }).join("");
  }

  function sync() {
    if (!document.body.classList.contains("gb-native")) return;
    var host = document.getElementById("cabinet");
    if (!host) return;
    var bar = document.getElementById("nsTabs");
    if (!bar) {
      bar = document.createElement("nav");
      bar.id = "nsTabs";
      bar.className = "ns-tabs";
      bar.setAttribute("aria-label", "Разделы");
      bar.innerHTML = tabsHtml();
      host.appendChild(bar);
    }
    var st = (global.GBStore && global.GBStore.get()) || {};
    var tab = "home";
    if (st.page === "subscription") tab = "sub";
    else if (st.page === "partners") tab = "shop";
    else if (st.page === "map") tab = "home";
    else if (st.nativeTab === "pet" || st.nativeTab === "me" || st.nativeTab === "home") tab = st.nativeTab;
    bar.querySelectorAll("[data-native-tab]").forEach(function (btn) {
      var on = btn.getAttribute("data-native-tab") === tab;
      btn.classList.toggle("on", on);
      if (on && btn.getAttribute("data-native-tab") === "sub" && !btn.querySelector("span")) {
        btn.insertAdjacentHTML("beforeend", "<span>Подписка</span>");
      }
      if (!on) {
        var span = btn.querySelector("span");
        if (span && btn.getAttribute("data-native-tab") !== "sub") span.remove();
      }
    });
    var subBtn = bar.querySelector('[data-native-tab="sub"]');
    if (subBtn) subBtn.innerHTML = ico("box") + (tab === "sub" ? "<span>Подписка</span>" : "");
    document.body.setAttribute("data-subview", st.subView || "home");
  }

  function themeBlock() {
    var mode = pref();
    function btn(id, label) {
      return '<button type="button" class="ns-theme-btn' + (mode === id ? " is-on" : "") + '" data-theme-pref="' + id + '">' + label + "</button>";
    }
    return '<div class="ns-theme"><p class="ns-theme-k">Тема</p><div class="ns-theme-row">' +
      btn("system", "Системная") + btn("light", "Светлая") + btn("dark", "Тёмная") + "</div></div>";
  }

  function subscription(st, esc) {
    var cab = st.cabinet || {};
    var view = st.subView || "home";
    if (view === "edit") return editView(st, cab, esc);
    if (view === "queue") return queueView(cab, esc);
    return homeView(cab, esc);
  }

  function homeView(cab, esc) {
    var pet = petName();
    var near = nearestOf(cab);
    var when = near && near.date;
    var today = new Date();
    var target = parseDate(when);
    var days = target ? Math.round((target - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000) : null;
    var plan = cab.plan || {};
    var status = statusOf(cab);
    var lines = linesOf(near);
    var ration = plan.ration || lines.map(function (it) { return it.name; }).filter(Boolean).slice(0, 2).join(" + ") || "Состав заказа";
    var freq = freqMeta(plan.frequency || "monthly");
    var pay = (near && near.payText) || "Списание уточняется";
    var price = moneyOf(near && near.payText);
    if (price) pay = pay.replace(price, "").replace(/\s*·\s*$/, "").trim();
    var charge = target ? addDays(target, -1) : null;
    var order = target ? addDays(target, -7) : null;
    function step(cls, title, d) {
      var label = d ? (d.getDate() + " " + MONTHS[d.getMonth()]) : "—";
      return '<div class="' + cls + '"><b>' + title + "</b>" + esc(label) + "</div>";
    }
    return (
      '<div class="ns-top"><div><div class="ns-kick">GOOD BOY</div><h1 class="ns-h">Подписка</h1></div>' +
        '<span class="ns-chip"><i></i>' + esc(status.label) + "</span></div>" +
      '<div class="ns-hero"><div class="k">' + esc(pet ? "ДО КОРОБКИ " + pet.toUpperCase() : "ДО КОРОБКИ") + "</div>" +
        '<div class="n">' + (days == null ? "—" : String(days)) + '</div><div class="u">' + (days == null ? "" : dayWord(days)) + "</div>" +
        '<div class="dt">' + ico("cal") + esc(formatShort(when)) + '</div><div class="ns-ph" role="img" aria-label="' + esc(pet || "Питомец") + '"></div>' +
        '<div class="ns-prog">' + step("on", "Заказ", order) + step("cur", "Списание", charge) + step("", "Сборка", target) + step("", "Курьер", target) + "</div></div>" +
      '<div class="ns-bento"><div class="ns-bc ns-b1"><small>Рацион</small><b>' + esc(ration) + "</b></div>" +
        '<div class="ns-bc ns-b2">' + ico("scale") + "<small>Объём</small><b>" + esc(massLabel(gramsSum(lines))) + "</b></div>" +
        '<div class="ns-bc ns-b3">' + ico("refresh") + "<small>Частота</small><b>" + esc(freq.home) + "</b></div></div>" +
      '<button type="button" class="ns-pay" id="openQueue"><span class="o">' + ico("card") + "</span><span>" + esc(pay) + "</span>" +
        (price ? "<em>" + esc(price) + "</em>" : "") + "</button>" +
      '<div class="ns-acts"><button type="button" class="ns-btn grow" id="subEdit">' + ico("edit") + "Изменить подписку</button>" +
        (status.id === "paused" || status.id === "cancelled"
          ? '<button type="button" class="ns-btn sq" id="resumeSub" aria-label="Возобновить">' + ico("play") + "</button>"
          : '<button type="button" class="ns-btn sq" id="pauseSub" aria-label="Пауза">' + ico("pause") + "</button>") +
      "</div>"
    );
  }

  function editView(st, cab, esc) {
    var plan = cab.plan || {};
    var near = nearestOf(cab);
    var addr = cab.address || {};
    var ration = plan.ration || "Говядина + рубец";
    var volume = plan.volume || "regular";
    var frequency = plan.frequency || "monthly";
    var lines = linesOf(near);
    var text = lines.map(function (it) {
      var g = it.grams != null ? it.grams : it.val;
      return (it.name || "Позиция") + (g ? " " + g + " г" : "");
    }).join("\n");
    var price = moneyOf(near && near.payText);
    var ops = RATIONS.map(function (r) {
      return '<button type="button" class="ns-op' + (r.id === ration ? " is-on" : "") + '" data-sub-choice="ration" data-value="' + esc(r.id) + '"><span class="o">' + ico(r.icon) + "</span>" + esc(r.id) + "</button>";
    }).join("");
    var vols = VOLUMES.map(function (id) {
      return '<button type="button" class="ns-sr' + (id === volume ? " is-on" : "") + '" data-sub-choice="volume" data-value="' + id + '"></button>';
    }).join("");
    var fqs = FREQS.map(function (f) {
      return '<button type="button" class="ns-fq-btn' + (f.id === frequency ? " is-on" : "") + '" data-sub-choice="frequency" data-value="' + f.id + '">' + esc(f.label) + "</button>";
    }).join("");
    var status = statusOf(cab);
    return (
      '<form id="orderForm">' +
        '<div class="ns-nav"><button type="button" class="bk" id="subBack" aria-label="Назад">' + ico("back") + '</button><div class="ns-h">Изменить подписку</div></div>' +
        '<div class="ns-lab">Рацион</div><div class="ns-og">' + ops + "</div>" +
        '<div class="ns-lab">Объём набора</div>' +
        '<div class="ns-vol"><button type="button" class="rb" data-vol="minus" aria-label="Меньше">' + ico("minus") + '</button>' +
          '<div class="mid"><b data-vol-label>' + esc(massLabel(gramsSum(lines))) + "</b><small>" + esc(price || "по заказу") + "</small></div>" +
          '<button type="button" class="rb plus" data-vol="plus" aria-label="Больше">' + ico("plus") + "</button></div>" +
        '<div class="ns-trk"><span>меньше</span><span>как сейчас</span><span>больше</span></div>' +
        vols +
        '<div class="ns-lab">Частота</div><div class="ns-fq">' + fqs + "</div>" +
        '<div class="ns-lab">Когда и куда</div><div class="ns-dg">' +
          '<label class="ns-dc g"><small>' + ico("cal") + 'Дата</small><b id="orderDateLabel">' + esc(formatShort(near && near.date)) + '</b><input id="orderDate" type="date" value="' + esc((near && near.date) || "") + '"></label>' +
          '<label class="ns-dc w"><small>' + ico("pin") + 'Адрес</small><input id="addrStreet" type="text" value="' + esc(addr.street || addr.line || "") + '"></label></div>' +
        '<input type="hidden" id="addrEntrance" value="' + esc(addr.entrance || "") + '">' +
        '<input type="hidden" id="addrDoor" value="' + esc(addr.doorCode || "") + '">' +
        '<input type="hidden" id="addrFloor" value="' + esc(addr.floor || "") + '">' +
        '<input type="hidden" id="addrFlat" value="' + esc(addr.flat || "") + '">' +
        '<input type="hidden" id="orderId" value="' + esc((near && near.id) || "") + '">' +
        '<textarea id="orderBasket" class="ns-sr">' + esc(text) + "</textarea>" +
        '<input id="confirmOnly" type="checkbox" class="ns-sr">' +
        '<div class="ns-mg">' +
          (status.id === "paused"
            ? '<button type="button" class="ps" id="resumeSub">' + ico("play") + "Снова</button>"
            : '<button type="button" class="ps" id="pauseSub">' + ico("pause") + "Пауза</button>") +
          '<button type="button" class="cx" id="cancelSub">Отменить подписку</button></div>' +
        '<button type="submit" class="ns-save">Сохранить' + (price ? "<em>" + esc(price) + "</em>" : "<em>OK</em>") + "</button>" +
      "</form>"
    );
  }

  function queueView(cab, esc) {
    var pet = petName();
    var items = (global.GBOffline && global.GBOffline.items) ? global.GBOffline.items() : [];
    var offline = global.GBOffline && !global.GBOffline.isOnline();
    var cards = items.slice(0, 4).map(function (item) {
      var p = item.payload || {};
      var title = p.summary || p.op || "Изменение";
      var kind = p.frequency ? "Частота" : (p.volume ? "Объём" : (p.action === "gbCabinetSave" ? "Заказ" : "Подписка"));
      return '<div class="ns-qd a"><small>' + esc(kind) + "</small><b>" + esc(title) + '</b><span class="ns-qchip">ожидает отправки</span></div>';
    }).join("");
    var deliveries = (cab.deliveries || []).map(function (d) {
      var names = linesOf(d).map(function (it) { return it.name; }).filter(Boolean).join(" + ");
      var price = moneyOf(d.payText);
      return '<div class="ns-hc"><div class="th"></div><div><b>' + esc(formatLong(d.date) || d.date || "Доставка") + "</b><small>" +
        esc(names || d.type || "") + "</small></div>" + (price ? "<em>" + esc(price) + "</em>" : "") +
        '<div class="ns-ok">' + ico("check") + "</div></div>";
    }).join("");
    return (
      '<div class="ns-top"><div><div class="ns-kick">' + esc(pet ? "ПОДПИСКА " + pet.toUpperCase() : "ПОДПИСКА") + '</div><h1 class="ns-h">Очередь</h1></div>' +
        (items.length ? '<span class="ns-chip q">' + items.length + " ожидают</span>" : "") + "</div>" +
      (offline || items.length
        ? '<div class="ns-ban"><div class="dog"></div><div><b>' + (offline ? "Нет сети · изменения ожидают отправки" : "Изменения ждут отправки") + '</b><small>' + ico("wifi") + "Всё сохранено, отправим сами</small></div></div>"
        : "") +
      (cards ? '<div class="ns-qs">' + cards + "</div>" : "") +
      (items.length ? '<button type="button" class="ns-send" id="flushQueue">' + ico("send") + (offline ? "Отправить, когда появится сеть" : "Отправить сейчас") + "</button>" : "") +
      '<div class="ns-hh">Доставки</div><div class="ns-hs">' + (deliveries || '<p class="cabinet-hint">Пока нет доставок.</p>') + "</div>" +
      '<button type="button" class="ns-send" id="subBack">К подписке</button>'
    );
  }

  function onClick(e) {
    var theme = e.target.closest("[data-theme-pref]");
    if (theme && document.body.classList.contains("gb-native")) {
      try { localStorage.setItem(THEME_KEY, theme.getAttribute("data-theme-pref")); } catch (err) {}
      applyTheme();
      if (global.GBUI) global.GBUI.render();
      return;
    }
    var tab = e.target.closest("[data-native-tab]");
    if (!tab || !global.GBStore || !global.GBUI) return;
    var id = tab.getAttribute("data-native-tab");
    var page = id === "sub" ? "subscription" : id === "shop" ? "partners" : "profile";
    global.GBStore.set({ page: page, nativeTab: id, subView: "home" });
    global.GBUI.render();
  }

  function boot() {
    if (!wantShell()) return;
    document.body.classList.add("gb-native");
    ensureCss();
    applyTheme();
    if (global.matchMedia) {
      var mq = global.matchMedia("(prefers-color-scheme: dark)");
      var listen = function () { if (pref() === "system") applyTheme(); };
      if (mq.addEventListener) mq.addEventListener("change", listen);
    }
    document.addEventListener("click", onClick);
  }

  boot();

  global.GBNativeUI = {
    subscription: subscription,
    themeBlock: themeBlock,
    sync: sync,
    formatShort: formatShort,
    massLabel: massLabel,
    gramsSum: gramsSum,
    ico: ico
  };
})(window);
