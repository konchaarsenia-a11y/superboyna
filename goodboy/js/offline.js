(function (global) {
  "use strict";

  var KEY = "goodboy_outbox_v1";
  var online = typeof navigator === "undefined" ? true : navigator.onLine !== false;
  var flushing = false;

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      var items = raw ? JSON.parse(raw) : [];
      return Array.isArray(items) ? items : [];
    } catch (e) {
      return [];
    }
  }

  function save(items) {
    try { localStorage.setItem(KEY, JSON.stringify(items || [])); } catch (e2) {}
  }

  function count() { return load().length; }
  function items() { return load(); } /* native-shell: очередь на экране */
  function isOnline() { return !!online; }

  function render() {
    var bar = document.getElementById("gbNetBar");
    var host = document.getElementById("cabinet");
    if (!bar && host) {
      bar = document.createElement("div");
      bar.id = "gbNetBar";
      bar.className = "gb-netbar";
      bar.setAttribute("role", "status");
      var header = host.querySelector(".cabinet-header");
      if (header && header.nextSibling) host.insertBefore(bar, header.nextSibling);
      else host.insertBefore(bar, host.firstChild);
    }
    if (!bar) return;
    var n = count();
    var text = "";
    if (!online && n) text = "Нет сети · изменения ожидают отправки";
    else if (!online) text = "Нет сети · показаны сохранённые данные";
    else if (n) text = "Ожидает отправки";
    bar.hidden = !text;
    bar.textContent = text;
    bar.classList.toggle("is-pending", n > 0);
  }

  function enqueue(payload) {
    var items = load();
    var id = String((payload && payload.clientChangeId) || "");
    var row = { id: id || ("q_" + Date.now().toString(36)), payload: payload, at: new Date().toISOString() };
    var replaced = false;
    if (id) {
      for (var i = 0; i < items.length; i++) {
        if (items[i].id === id) {
          items[i] = row;
          replaced = true;
          break;
        }
      }
    }
    if (!replaced) items.push(row);
    save(items);
    render();
  }

  function flush() {
    if (!online || flushing || !global.GBApi || !global.GBApi.postJson) return;
    var items = load();
    if (!items.length) return;
    flushing = true;
    var rest = items.slice();
    function step() {
      if (!online || !rest.length) {
        if (!rest.length) save([]);
        else save(rest);
        flushing = false;
        render();
        return;
      }
      var item = rest[0];
      global.GBApi.postJson(item.payload).then(function (res) {
        if (!res || (res.status !== "success" && res.status !== "warn")) {
          flushing = false;
          render();
          return;
        }
        if (res.status === "success" && global.GBStore) {
          var patch = { cabinet: res };
          if (res.link) patch.link = res.link;
          if (res.plan) {
            patch.cabinet = Object.assign({}, res, { syncState: "" });
          }
          global.GBStore.set(patch);
          if (global.GBUI) global.GBUI.render();
        }
        rest.shift();
        save(rest);
        step();
      }).catch(function () {
        flushing = false;
        render();
      });
    }
    step();
  }

  function setOnline(v) {
    var next = !!v;
    if (next === online) {
      render();
      return;
    }
    online = next;
    render();
    if (online) flush();
  }

  function boot() {
    global.addEventListener("online", function () { setOnline(true); });
    global.addEventListener("offline", function () { setOnline(false); });
    render();
    if (online) flush();
  }

  function seedPending(payload) {
    online = false;
    enqueue(payload || { action: "gbCabinetPlan", op: "update", summary: "Смена адреса", clientChangeId: "shot_queue" });
  }

  global.GBOffline = {
    isOnline: isOnline,
    setOnline: setOnline,
    enqueue: enqueue,
    flush: flush,
    count: count,
    items: items,
    render: render,
    boot: boot,
    seedPending: seedPending
  };
})(window);
