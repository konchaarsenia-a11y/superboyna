/* native-shell: макет приложения, на сайте класс не ставится */
(function (global) {
  "use strict";
  var SPRITE = '<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0" aria-hidden="true"><defs>'
+'<symbol id="s-sig" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></symbol>'
+'<symbol id="s-wifi" viewBox="0 0 17 12"><path d="M8.5 2.4c2.3 0 4.4.9 6 2.4l1-1.1A10.5 10.5 0 0 0 8.5.9C5.7.9 3.1 2 1.2 3.8l1 1.1a8.9 8.9 0 0 1 6.3-2.5Z"/><path d="M8.5 5.9c1.4 0 2.6.5 3.6 1.4l1-1.1a7 7 0 0 0-9.2 0l1 1.1c1-.9 2.2-1.4 3.6-1.4Z"/><circle cx="8.5" cy="10" r="1.6"/></symbol>'
+'<symbol id="s-bat" viewBox="0 0 27 12"><rect x=".5" y=".5" width="22" height="11" rx="3.2" fill="none" stroke="currentColor" opacity=".45"/><rect x="2" y="2" width="19" height="8" rx="2"/><rect x="24" y="4" width="2" height="4" rx="1" opacity=".5"/></symbol>'
+'<symbol id="i-home" viewBox="0 0 24 24"><path d="M4 11.2 12 4l8 7.2V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1v-7.8Z"/></symbol>'
+'<symbol id="i-box" viewBox="0 0 24 24"><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/></symbol>'
+'<symbol id="i-paw" viewBox="0 0 24 24"><circle cx="6.8" cy="10.2" r="1.9"/><circle cx="10.6" cy="6.2" r="1.9"/><circle cx="15.4" cy="6.2" r="1.9"/><circle cx="19" cy="10.2" r="1.9"/><path d="M12.9 11.4c-2.7 0-5.4 3.1-5.4 5.5 0 1.8 1.4 2.5 2.8 2.2 1.1-.3 1.7-.5 2.6-.5s1.5.2 2.6.5c1.4.3 2.8-.4 2.8-2.2 0-2.4-2.7-5.5-5.4-5.5Z" transform="translate(-.9 0)"/></symbol>'
+'<symbol id="i-bag" viewBox="0 0 24 24"><path d="M5.5 8h13l-1 12h-11l-1-12Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></symbol>'
+'<symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5"/></symbol>'
+'<symbol id="i-bell" viewBox="0 0 24 24"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5Z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></symbol>'
+'<symbol id="i-chr" viewBox="0 0 24 24"><path d="m9.5 6 6 6-6 6"/></symbol>'
+'<symbol id="i-chl" viewBox="0 0 24 24"><path d="m14.5 6-6 6 6 6"/></symbol>'
+'<symbol id="i-chd" viewBox="0 0 24 24"><path d="m6 9.5 6 6 6-6"/></symbol>'
+'<symbol id="i-check" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></symbol>'
+'<symbol id="i-truck" viewBox="0 0 24 24"><path d="M3 6.5h11v9.5H3zM14 9.5h4l3 3V16h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></symbol>'
+'<symbol id="i-cal" viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14.5" rx="3.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></symbol>'
+'<symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 21s6.5-5.6 6.5-11A6.5 6.5 0 0 0 5.5 10c0 5.4 6.5 11 6.5 11Z"/><circle cx="12" cy="10" r="2.3"/></symbol>'
+'<symbol id="i-pause" viewBox="0 0 24 24"><path d="M9 6.5v11M15 6.5v11"/></symbol>'
+'<symbol id="i-play" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5-11-6.5Z"/></symbol>'
+'<symbol id="i-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></symbol>'
+'<symbol id="i-wifioff" viewBox="0 0 24 24"><path d="M3.5 3.5l17 17M5.2 10.2a11 11 0 0 1 3-1.7M10.2 6.3A11 11 0 0 1 19 10.2M8.6 13.8a6 6 0 0 1 2.4-1.5M15.4 13.8a6 6 0 0 0-1.3-1"/><circle cx="12" cy="18" r=".9"/></symbol>'
+'<symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></symbol>'
+'<symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>'
+'<symbol id="i-minus" viewBox="0 0 24 24"><path d="M5 12h14"/></symbol>'
+'<symbol id="i-edit" viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></symbol>'
+'<symbol id="i-card" viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12.5" rx="3"/><path d="M3 10.5h18M7 15h3"/></symbol>'
+'<symbol id="i-send" viewBox="0 0 24 24"><path d="m20.5 4-17 7 6.5 2.5L12.5 20l8-16Z"/></symbol>'
+'<symbol id="i-spark" viewBox="0 0 24 24"><path d="M12 3.5 13.8 10 20.5 12l-6.7 2L12 20.5 10.2 14 3.5 12l6.7-2L12 3.5Z"/></symbol>'
+'<symbol id="i-bars" viewBox="0 0 24 24"><path d="M6 20v-8M12 20V5M18 20v-5"/></symbol>'
+'<symbol id="i-list" viewBox="0 0 24 24"><path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/></symbol>'
+'<symbol id="i-leaf" viewBox="0 0 24 24"><path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14Z"/><path d="M5 19c3-4 6-6.500 9-8"/></symbol>'
+'<symbol id="i-heart" viewBox="0 0 24 24"><path d="M12 20s-7.500-4.500-7.500-10A4.200 4.200 0 0 1 12 7.500 4.200 4.200 0 0 1 19.500 10c0 5.500-7.500 10-7.500 10Z"/></symbol>'
+'<symbol id="i-scale" viewBox="0 0 24 24"><path d="M5 8.500h14l1 11H4l1-11Z"/><path d="M9 8.500a3 3 0 0 1 6 0M12 12.500v2.500"/></symbol>'
+'<symbol id="i-refresh" viewBox="0 0 24 24"><path d="M19.500 12a7.500 7.500 0 0 1-13 5M4.500 12a7.500 7.500 0 0 1 13-5M17.500 3.500v3.800H13.700M6.500 20.500v-3.800h3.800"/></symbol>'
+'<symbol id="i-gift" viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="11" rx="2"/><path d="M3.500 9h17v-2.500h-17zM12 6.500V20M12 6.500c-1-3-5-3-4.500-.5M12 6.500c1-3 5-3 4.500-.5"/></symbol>'
+'<symbol id="i-bone" viewBox="0 0 24 24"><path d="M7.500 9.500a2.500 2.500 0 1 1-1.700-4.300A2.500 2.500 0 0 1 10 5.700l8.300 8.300a2.500 2.500 0 0 1 .5 4 2.500 2.500 0 0 1-4.300-1.700Z" transform="rotate(0)"/></symbol>'
+'<symbol id="i-receipt" viewBox="0 0 24 24"><path d="M6 3.500h12v17l-3-2-3 2-3-2-3 2v-17Z"/><path d="M9 8.500h6M9 12h6"/></symbol>'
+'</defs></svg>';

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
    link.href = "css/native-shell.css?v=047";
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

  function use(id) {
    return '<svg class="ic"><use href="#i-' + id + '"/></svg>';
  }

  function statusBar() {
    return '<div class="sb"><span>9:41</span><i class="isl"></i><span class="r"><svg width="18" height="12"><use href="#s-sig"/></svg><svg width="17" height="12"><use href="#s-wifi"/></svg><svg width="27" height="12"><use href="#s-bat"/></svg></span></div>';
  }

  function tabs(active) {
    var rows = [["home", "home", ""], ["sub", "box", "Подписка"], ["pet", "paw", ""], ["shop", "bag", ""], ["me", "user", ""]];
    return '<div class="tabs">' + rows.map(function (r) {
      var on = r[0] === active;
      return '<a href="#" data-native-tab="' + r[0] + '"' + (on ? ' class="on"' : "") + ">" + use(r[1]) + (on && r[2] ? r[2] : "") + "</a>";
    }).join("") + "</div>";
  }

  function kgLabel(id) {
    if (id === "small") return "1,2 кг";
    if (id === "large") return "3,6 кг";
    return "2,4 кг";
  }

  function dailyNote(volume, frequency, price) {
    var grams = volume === "small" ? 1200 : volume === "large" ? 3600 : 2400;
    var days = frequency === "weekly" ? 7 : frequency === "monthly" ? 30 : 14;
    var per = "около " + Math.round(grams / days) + " г в день";
    return price ? price + " · " + per : per;
  }

  function dayWord(n) {
    var a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return "дней";
    if (b === 1) return "день";
    if (b > 1 && b < 5) return "дня";
    return "дней";
  }

  var FULL = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  var SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
  var WDAY = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

  function fmt(iso, months) {
    var d = parseDate(iso);
    if (!d) return "—";
    return WDAY[d.getDay()] + ", " + d.getDate() + " " + months[d.getMonth()];
  }

  function fmtDay(iso) {
    var d = parseDate(iso);
    if (!d) return "—";
    return d.getDate() + " " + FULL[d.getMonth()];
  }

  function dshort(d) {
    if (!d) return "—";
    return d.getDate() + " " + SHORT[d.getMonth()];
  }

  function dot(d) {
    if (!d) return "";
    var z = function (n) { return (n < 10 ? "0" : "") + n; };
    return z(d.getDate()) + "." + z(d.getMonth() + 1);
  }

  function dailyNote(volume, frequency, price) {
    var grams = volume === "small" ? 1200 : volume === "large" ? 3600 : 2400;
    var days = frequency === "weekly" ? 7 : frequency === "monthly" ? 30 : 14;
    var per = "около " + Math.round(grams / days) + " г в день";
    return price ? price + " · " + per : per;
  }

  function todayStamp() {
    try {
      if (new URLSearchParams(global.location.search).get("gbshot")) return new Date(2026, 11, 11);
    } catch (e) {}
    var t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate());
  }

  function htmlEsc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function subscription(st, esc) {
    var cab = st.cabinet || {};
    var view = st.subView || "home";
    if (view === "edit") return editView(cab, esc);
    if (view === "queue") return queueView(cab, esc);
    return homeView(cab, esc);
  }

  function homeView(cab, esc) {
    var pet = petName() || "—";
    var near = nearestOf(cab);
    var when = near && near.date;
    var target = parseDate(when);
    var today = todayStamp();
    var days = target ? Math.round((target - today) / 86400000) : null;
    var plan = cab.plan || {};
    var status = statusOf(cab);
    var ration = plan.ration || "—";
    var freq = freqMeta(plan.frequency || "biweekly");
    var price = moneyOf(near && near.payText) || "—";
    var charge = target ? addDays(target, -1) : null;
    var ordered = target ? addDays(target, -7) : null;
    var paySpan = "Списание " + (charge ? dot(charge) : "—") + (cab.cardMask ? " · " + cab.cardMask : "");
    return '<div class="screen" data-s="home">' + statusBar() +
      '<div class="body">' +
      '<div class="top"><div><div class="kick">GOOD BOY</div><div class="t1">Подписка</div></div><span class="chip"><i></i>' + esc(status.label) + "</span></div>" +
      '<div class="hero"><div class="k">' + esc("ДО КОРОБКИ " + pet.toUpperCase()) + "</div>" +
      '<div class="n">' + (days == null ? "—" : String(days)) + "</div>" +
      '<div class="u">' + (days == null ? "дней" : dayWord(days)) + "</div>" +
      '<div class="dt">' + use("cal") + esc(fmt(when, FULL)) + "</div>" +
      '<div class="ph"></div>' +
      '<div class="prog"><div class="on"><b>Заказ</b>' + esc(dshort(ordered)) + "</div>" +
      '<div class="cur"><b>Списание</b>' + esc(dshort(charge)) + "</div>" +
      "<div><b>Сборка</b>" + esc(dshort(target)) + "</div>" +
      "<div><b>Курьер</b>12–16 ч</div></div></div>" +
      '<div class="bento"><div class="bc b1"><small>Рацион</small><b>' + esc(ration) + "</b></div>" +
      '<div class="bc b2">' + use("scale") + "<small>Объём</small><b>" + esc(kgLabel(plan.volume || "regular")) + "</b></div>" +
      '<div class="bc b3">' + use("refresh") + "<small>Частота</small><b>" + esc(freq.home) + "</b></div></div>" +
      '<div class="pay" id="openQueue"><div class="o">' + use("card") + "</div><span>" + esc(paySpan) + "</span><em>" + esc(price) + "</em></div>" +
      '<div class="acts"><div class="btn d" id="subEdit">' + use("edit") + "Изменить подписку</div>" +
      (status.id === "paused" || status.id === "cancelled"
        ? '<div class="btn w" id="resumeSub">' + use("play") + "</div>"
        : '<div class="btn w" id="pauseSub">' + use("pause") + "</div>") +
      "</div></div>" + tabs("sub") + '<div class="hi"></div></div>';
  }

  function editView(cab, esc) {
    var plan = cab.plan || {};
    var near = nearestOf(cab);
    var addr = cab.address || {};
    var ration = plan.ration || "Говядина + рубец";
    var volume = plan.volume || "regular";
    var frequency = plan.frequency || "biweekly";
    var price = moneyOf(near && near.payText) || "—";
    var street = addr.street || addr.line || "—";
    var rations = [
      ["Говядина + рубец", "check"],
      ["Без курицы", "leaf"],
      ["Рыба и рубец", "heart"],
      ["Сушёное ассорти", "gift"]
    ];
    var ops = rations.map(function (r) {
      var on = r[0] === ration;
      return '<div class="op' + (on ? " sel is-on" : "") + '" data-sub-choice="ration" data-value="' + esc(r[0]) + '"><div class="o">' + use(r[1]) + "</div>" + esc(r[0]) + "</div>";
    }).join("");
    var freqs = [
      ["weekly", "Раз в неделю"],
      ["biweekly", "Раз в 2 недели"],
      ["monthly", "Раз в месяц"]
    ];
    var fqs = freqs.map(function (f) {
      var on = f[0] === frequency;
      return '<div data-sub-choice="frequency" data-value="' + f[0] + '"' + (on ? ' class="on is-on"' : "") + ">" + esc(f[1]) + "</div>";
    }).join("");
    var vols = ["small", "regular", "large"].map(function (id) {
      return '<button type="button" hidden data-sub-choice="volume" data-value="' + id + '"' + (id === volume ? ' class="is-on"' : "") + "></button>";
    }).join("");
    var status = statusOf(cab);
    var lines = linesOf(near).map(function (it) {
      var g = it.grams != null ? it.grams : it.val;
      return (it.name || "") + (g ? " " + g + " г" : "");
    }).join("\n");
    var body = '<div class="nav"><div class="bk" id="subBack">' + use("chl") + '</div><div class="t1">Изменить подписку</div></div>' +
      '<div class="lab" style="margin-top:8px">Рацион</div><div class="og">' + ops + "</div>" +
      '<div class="lab">Объём набора</div>' +
      '<div class="vol"><div class="rb" data-vol="minus">' + use("minus") + '</div><div class="mid"><b data-vol-label>' + esc(kgLabel(volume)) + '</b><small data-vol-note>' + esc(dailyNote(volume, frequency, price === "—" ? "" : price)) + '</small></div><div class="rb p" data-vol="plus">' + use("plus") + "</div></div>" +
      '<div class="trk"><span>1,2</span><span>2,4</span><span>3,6 кг</span></div>' +
      '<div class="lab" style="margin-top:8px">Частота</div><div class="fq">' + fqs + "</div>" +
      '<div class="lab">Когда и куда</div><div class="dg">' +
      '<div class="dc g"><small>' + use("cal") + 'Дата</small><b id="orderDateLabel">' + esc(fmt(near && near.date, SHORT)) + '</b><input id="orderDate" type="date" value="' + esc((near && near.date) || "") + '"></div>' +
      '<div class="dc w"><small>' + use("pin") + 'Адрес</small><b id="addrShown">' + esc(street) + "</b></div></div>" +
      '<div class="mg">' +
      (status.id === "paused"
        ? '<div class="ps" id="resumeSub">' + use("play") + "Снова</div>"
        : '<div class="ps" id="pauseSub">' + use("pause") + "Пауза</div>") +
      '<div class="cx" id="cancelSub">Отменить подписку</div></div>' +
      '<input type="hidden" id="addrStreet" value="' + esc(addr.street || addr.line || "") + '">' +
      '<input type="hidden" id="addrEntrance" value="' + esc(addr.entrance || "") + '">' +
      '<input type="hidden" id="addrDoor" value="' + esc(addr.doorCode || "") + '">' +
      '<input type="hidden" id="addrFloor" value="' + esc(addr.floor || "") + '">' +
      '<input type="hidden" id="addrFlat" value="' + esc(addr.flat || "") + '">' +
      '<input type="hidden" id="orderId" value="' + esc((near && near.id) || "") + '">' +
      '<textarea id="orderBasket" hidden>' + esc(lines) + "</textarea>" +
      '<input id="confirmOnly" type="checkbox" hidden>' + vols;
    var save = '<div class="save" id="subSave">Сохранить<em>' + esc(price) + "</em></div>";
    return '<div class="screen" data-s="edit">' + statusBar() + '<form id="orderForm" class="body">' + body + "</form>" + save + '<div class="hi"></div></div>';
  }

  function queueView(cab, esc) {
    var pet = petName() || "—";
    var items = (global.GBOffline && global.GBOffline.items) ? global.GBOffline.items() : [];
    var offline = !(global.GBOffline && global.GBOffline.isOnline && global.GBOffline.isOnline());
    function card(item, cls) {
      var p = (item && item.payload) || {};
      var kind = p.frequency ? "Частота" : "Объём";
      var title = p.summary || "—";
      var prev = p.previous || "—";
      return '<div class="qd ' + cls + '"><small>' + esc(kind) + "</small><b>" + esc(title) + "</b><s>" + esc(prev) + '</s><span class="chip q">ожидает отправки</span></div>';
    }
    var a = card(items[0], "a");
    var b = card(items[1], "b");
    var px = ["36%", "60%", "90%"];
    var deliveries = (cab.deliveries || []).slice(0, 3).map(function (d, i) {
      var names = linesOf(d).map(function (it) { return it.name; }).filter(Boolean).join(" + ");
      var mass = kgLabel((cab.plan && cab.plan.volume) || "regular");
      var price = moneyOf(d.payText) || "—";
      return '<div class="hc" data-delivery="' + esc(d.id || i) + '"><div class="th" style="--px:' + px[i] + '"></div><div><b>' + esc(fmtDay(d.date)) + "</b><small>" +
        esc((names || "—") + " · " + mass) + "</small></div><em>" + esc(price) + '</em><div class="ok">' + use("check") + "</div></div>";
    }).join("");
    return '<div class="screen" data-s="extra">' + statusBar() + '<div class="body">' +
      '<div class="top"><div><div class="kick">ПОДПИСКА ' + esc(pet.toUpperCase()) + '</div><div class="t1">Очередь</div></div><span class="chip q" style="margin-bottom:3px">' + Math.max(items.length, 0) + " ожидают</span></div>" +
      '<div class="ban"><div class="dog"></div><div><b>' + (offline ? "Нет сети · изменения ожидают отправки" : "Изменения ожидают отправки") + "</b><small>" + use("wifioff") + "Всё сохранено, отправим сами</small></div></div>" +
      '<div class="qs">' + a + b + "</div>" +
      '<div class="sendb" id="flushQueue">' + use("send") + "Отправить, когда появится сеть</div>" +
      '<div class="hh">Доставки</div><div class="hs">' + deliveries + "</div></div>" +
      tabs("sub") + '<div class="hi"></div></div>';
  }

  function frame(title, kick, active, inner) {
    return '<div class="screen">' + statusBar() +
      '<div class="body more"><div class="top"><div><div class="kick">' + kick + '</div><div class="t1">' + title + '</div></div></div>' +
      inner + "</div>" + tabs(active) + '<div class="hi"></div></div>';
  }

  function profileScreen(st, esc) {
    if (typeof st === "function") { esc = st; st = {}; }
    st = st || {};
    esc = esc || htmlEsc;
    var user = st.user || {};
    var mode = pref();
    function cell(id, label) {
      return '<div data-theme-pref="' + id + '"' + (mode === id ? ' class="on"' : "") + ">" + esc(label) + "</div>";
    }
    var tg = false;
    try { tg = !!(global.Telegram && global.Telegram.WebApp && global.Telegram.WebApp.initData); } catch (e) {}
    return frame("Профиль", "GOOD BOY", "me",
      '<div class="hc"><div><b>' + esc(user.name || "Гость") + "</b><small>" + esc(user.phone || "телефон не указан") + "</small></div></div>" +
      '<div class="lab">Тема</div><div class="fq">' + cell("system", "Системная") + cell("light", "Светлая") + cell("dark", "Тёмная") + "</div>" +
      (tg ? "" : '<div class="btn d" id="gbLogout" style="margin-top:12px">Выйти</div>') +
      '<div class="mg" style="margin-top:12px"><div class="cx" id="deleteAccount">Удалить аккаунт</div></div>');
  }

  function petScreen(st, esc) {
    esc = esc || htmlEsc;
    var pet = (global.GBStore && global.GBStore.activePet && global.GBStore.activePet()) || {};
    function field(label, name, value, extra) {
      return '<label class="field"><span class="lab">' + label + '</span><input name="' + name + '" value="' + esc(value || "") + '"' + (extra || "") + "></label>";
    }
    return frame("Питомец", "GOOD BOY", "pet",
      '<form id="petForm" class="petf">' +
      field("Кличка", "name", pet.name, " required") +
      '<div class="row2">' + field("Порода", "breed", pet.breed) + field("Вес, кг", "weightKg", pet.weightKg, ' type="number" min="0" step="0.1"') + "</div>" +
      field("Возраст, лет", "ageYears", pet.ageYears, ' type="number" min="0" step="0.5"') +
      '<label class="field"><span class="lab">Аллергии</span><textarea name="allergies">' + esc(pet.allergies || "") + "</textarea></label>" +
      '<label class="field"><span class="lab">Заметки</span><textarea name="notes">' + esc(pet.notes || "") + "</textarea></label>" +
      '<button type="submit" class="btn d" style="margin-top:12px">Сохранить</button></form>');
  }

  function homeScreen(st, esc) {
    esc = esc || htmlEsc;
    var filter = (st && st.mapFilter) || "all";
    var filters = [
      ["all", "Все"], ["cafe", "Кафе"], ["shop", "Зоомагазины"], ["vet", "Вет"],
      ["groom", "Груминг"], ["play", "Площадки"], ["park", "Парки"], ["partner", "Партнёры"]
    ];
    var chips = filters.map(function (f) {
      return '<button type="button" data-map-filter="' + f[0] + '"' + (filter === f[0] ? ' class="is-on"' : "") + ">" + esc(f[1]) + "</button>";
    }).join("");
    return frame("Главная", "GOOD BOY", "home",
      '<div class="filters" role="tablist">' + chips + "</div>" +
      '<div class="mapbox" id="cabinetMap" role="application" aria-label="Карта Минска"></div>' +
      '<article class="place" id="cabinetPlaceCard"><p class="cabinet-hint">Открываем места…</p></article>' +
      '<div id="cabinetPlaceList"></div>');
  }

  function catalogItems() {
    var list = (global.GB_CONFIG && global.GB_CONFIG.catalog) || [];
    try {
      if (list.length) localStorage.setItem("goodboy_catalog_v1", JSON.stringify(list));
      else list = JSON.parse(localStorage.getItem("goodboy_catalog_v1") || "[]");
    } catch (e) {}
    return Array.isArray(list) ? list : [];
  }

  function shopScreen(st, esc) {
    esc = esc || htmlEsc;
    var rows = catalogItems().map(function (item) {
      var price = item.price ? esc(item.price) : esc(item.spec || "");
      var photo = item.photo ? "background-image:url(" + esc(item.photo) + ");background-position:" + esc(item.focus || "50% 50%") : "";
      return '<a class="hc cat" href="' + esc(item.href || "https://goodboy.by/subscription.html") + '" target="_blank" rel="noopener noreferrer">' +
        '<div class="th" style="' + photo + '"></div><div><b>' + esc(item.name || "Товар") + "</b><small>" + price + "</small></div></a>";
    }).join("");
    return frame("Магазин", "GOOD BOY", "shop",
      '<div class="hh" style="margin-top:4px">Лакомства</div><div class="hs">' + (rows || '<div class="hc"><div><b>—</b><small>Каталог пуст</small></div></div>') + "</div>");
  }

  function lockScreen(title, text, tab, esc) {
    esc = esc || htmlEsc;
    return frame(title, "GOOD BOY", tab,
      '<div class="ban"><div><b>' + esc(title) + "</b><small>" + esc(text) + "</small></div></div>" +
      '<a class="btn d locka" href="try.html">Хочу попробовать</a>' +
      '<div class="sendb" id="lockGoLogin" style="margin-top:10px">У меня есть подписка — войти</div>');
  }

  function priceFromConfig(ration, volume) {
    var cfg = (global.GB_CONFIG && global.GB_CONFIG.prices) || {};
    var grid = cfg.grid || {};
    var row = grid[ration] || grid["Говядина + рубец"] || null;
    var n = row ? row[volume] : null;
    if (n == null && cfg.anchor && cfg.anchor.byn) {
      var kg = { small: 1.2, regular: 2.4, large: 3.6 };
      var baseVol = cfg.anchor.volume || "regular";
      n = Math.round(Number(cfg.anchor.byn) * (kg[volume] || 2.4) / (kg[baseVol] || 2.4));
    }
    return n ? n + " BYN" : "";
  }

  function quote(volume, frequency, ration) {
    var price = priceFromConfig(ration || "Говядина + рубец", volume || "regular");
    return { price: price, note: dailyNote(volume, frequency, price) };
  }

  function closeSheet() {
    var sheet = document.getElementById("nsSheet");
    if (sheet) sheet.remove();
  }

  function fieldVal(id) {
    var n = document.getElementById(id);
    return n ? n.value : "";
  }

  function openAddress() {
    closeSheet();
    var screen = document.querySelector(".screen");
    if (!screen) return;
    function row(label, id, value) {
      return '<label class="field"><span>' + label + '</span><input id="' + id + '" value="' + htmlEsc(value) + '"></label>';
    }
    var sheet = document.createElement("div");
    sheet.id = "nsSheet";
    sheet.className = "sheet";
    sheet.innerHTML = '<div class="lab">Адрес</div>' +
      row("Улица", "nsAddrStreet", fieldVal("addrStreet")) +
      row("Подъезд", "nsAddrEntrance", fieldVal("addrEntrance")) +
      row("Домофон", "nsAddrDoor", fieldVal("addrDoor")) +
      row("Этаж", "nsAddrFloor", fieldVal("addrFloor")) +
      row("Квартира", "nsAddrFlat", fieldVal("addrFlat")) +
      '<div class="acts"><div class="btn w" id="nsSheetClose">' + use("x") + '</div><div class="btn d" id="nsAddrApply">Готово</div></div>';
    screen.appendChild(sheet);
    var first = document.getElementById("nsAddrStreet");
    if (first) first.focus();
  }

  function applyAddress() {
    function put(from, to) {
      var n = document.getElementById(to);
      if (n) n.value = fieldVal(from);
    }
    put("nsAddrStreet", "addrStreet");
    put("nsAddrEntrance", "addrEntrance");
    put("nsAddrDoor", "addrDoor");
    put("nsAddrFloor", "addrFloor");
    put("nsAddrFlat", "addrFlat");
    var shown = document.getElementById("addrShown");
    if (shown) shown.textContent = fieldVal("nsAddrStreet") || "—";
    closeSheet();
  }

  function openDelete(step) {
    closeSheet();
    var screen = document.querySelector(".screen");
    if (!screen) return;
    var sheet = document.createElement("div");
    sheet.id = "nsSheet";
    sheet.className = "sheet";
    sheet.innerHTML = step === 2
      ? '<div class="lab">Ещё раз</div><div class="t1" style="font-size:24px">Точно удалить?</div><p class="line">Подписка отменится, данные кабинета удалятся. Это нельзя отменить.</p><div class="mg"><div class="ps" id="nsSheetClose">Оставить</div><div class="cx" id="deleteAccountGo">Да, удалить</div></div>'
      : '<div class="lab">Аккаунт</div><div class="t1" style="font-size:24px">Удалить аккаунт</div><p class="line">Подписка отменится. Имя, телефон и карточка питомца удалятся из кабинета и с этого устройства.</p><div class="mg"><div class="ps" id="nsSheetClose">Оставить</div><div class="cx" id="deleteAccountNext">Удалить</div></div>';
    screen.appendChild(sheet);
  }

  function openDelivery(id) {
    closeSheet();
    var st = (global.GBStore && global.GBStore.get && global.GBStore.get()) || {};
    var list = (st.cabinet && st.cabinet.deliveries) || [];
    var found = null;
    list.forEach(function (row, i) {
      if (String((row && row.id) || i) === String(id)) found = row;
    });
    if (!found) return;
    var lines = linesOf(found).map(function (it) {
      var g = it.grams != null ? it.grams : it.val;
      return (it.name || "Позиция") + (g ? " · " + g + " г" : "");
    });
    var screen = document.querySelector(".screen");
    if (!screen) return;
    var sheet = document.createElement("div");
    sheet.id = "nsSheet";
    sheet.className = "sheet";
    sheet.innerHTML = '<div class="lab">Доставка</div><div class="t1" style="font-size:24px">' + htmlEsc(fmtDay(found.date)) + "</div>" +
      lines.map(function (t) { return '<div class="line">' + htmlEsc(t) + "</div>"; }).join("") +
      '<div class="line">' + htmlEsc(moneyOf(found.payText) || "—") + "</div>" +
      (found.address ? '<div class="line">' + htmlEsc(found.address) + "</div>" : "") +
      '<div class="btn d" id="nsSheetClose" style="margin-top:12px">Закрыть</div>';
    screen.appendChild(sheet);
  }

  function themeBlock() {
    return "";
  }

  function onClick(e) {
    var theme = e.target.closest("[data-theme-pref]");
    if (theme && document.body.classList.contains("gb-native")) {
      try { localStorage.setItem(THEME_KEY, theme.getAttribute("data-theme-pref")); } catch (err) {}
      applyTheme();
      if (global.GBUI) global.GBUI.render();
      return;
    }
    if (e.target.closest && e.target.closest("#deleteAccountNext")) {
      openDelete(2);
      return;
    }
    if (e.target.closest && e.target.closest("#nsSheetClose")) {
      closeSheet();
      return;
    }
    if (e.target.closest && e.target.closest("#nsAddrApply")) {
      applyAddress();
      return;
    }
    if (e.target.closest && e.target.closest(".dc.w")) {
      openAddress();
      return;
    }
    var delivery = e.target.closest && e.target.closest("[data-delivery]");
    if (delivery) {
      openDelivery(delivery.getAttribute("data-delivery"));
      return;
    }
    if (e.target.closest && e.target.closest("#subSave")) {
      var form = document.getElementById("orderForm");
      if (form && form.requestSubmit) form.requestSubmit();
      return;
    }
    var tab = e.target.closest("[data-native-tab]");
    if (!tab || !global.GBStore || !global.GBUI) return;
    if (e.preventDefault) e.preventDefault();
    var id = tab.getAttribute("data-native-tab");
    var page = id === "sub" ? "subscription" : id === "shop" ? "partners" : id === "home" ? "map" : "profile";
    var st = global.GBStore.get() || {};
    global.GBStore.set({ nativeTab: id, subView: "home" });
    if (st.page !== page && global.GBUI.setPage) global.GBUI.setPage(page);
    else global.GBUI.render();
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
    document.addEventListener("submit", function (ev) {
      var shown = document.getElementById("addrShown");
      var input = document.getElementById("addrStreet");
      if (shown && input && ev.target && ev.target.id === "orderForm") input.value = shown.textContent || "";
    }, true);
    document.addEventListener("change", function (ev) {
      if (!ev.target || ev.target.id !== "orderDate") return;
      var lab = document.getElementById("orderDateLabel");
      if (lab) lab.textContent = fmt(ev.target.value, SHORT);
    });
    ensureSprite();
  }

  function ensureSprite() {
    if (document.getElementById("nsSprite")) return;
    var wrap = document.createElement("div");
    wrap.id = "nsSprite";
    wrap.innerHTML = SPRITE;
    document.body.insertBefore(wrap, document.body.firstChild);
  }

  boot();

  global.GBNativeUI = {
    subscription: subscription,
    themeBlock: themeBlock,
    profileScreen: profileScreen,
    petScreen: petScreen,
    homeScreen: homeScreen,
    shopScreen: shopScreen,
    lockScreen: lockScreen,
    openDelete: openDelete,
    quote: quote,
    kgLabel: kgLabel,
    sync: sync,
    formatShort: formatShort,
    massLabel: massLabel,
    gramsSum: gramsSum,
    ico: ico
  };
})(window);
