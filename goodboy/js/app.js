(function (global) {
  "use strict";

  var wired = false;

  function showGate(view) {
    var gate = document.getElementById("gate");
    var cabinet = document.getElementById("cabinet");
    if (gate) {
      gate.hidden = false;
      gate.style.display = "";
    }
    if (cabinet) {
      cabinet.hidden = true;
      cabinet.style.display = "none";
    }
    setGateView(view || "welcome");
    refreshTelegramBlock();
  }

  function showCabinet() {
    var gate = document.getElementById("gate");
    var cabinet = document.getElementById("cabinet");
    if (gate) {
      gate.hidden = true;
      gate.style.display = "none";
    }
    if (cabinet) {
      cabinet.hidden = false;
      cabinet.style.display = "";
    }
  }

  function setGateView(name) {
    document.querySelectorAll(".gate-panel").forEach(function (panel) {
      var on = panel.getAttribute("data-gate-view") === name;
      panel.hidden = !on;
    });
    ["gateLoginError", "gateRegisterError"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.hidden = true;
        el.textContent = "";
      }
    });
  }

  function refreshTelegramBlock() {
    var block = document.getElementById("gateTgBlock");
    var btn = document.getElementById("enterTelegram");
    var hint = document.getElementById("gateTgHint");
    if (!block || !btn) return;
    var tg = GBAuth.readTelegramUser();
    if (tg) {
      block.hidden = false;
      btn.textContent = "Продолжить как " + (tg.name || "Telegram");
      if (hint) {
        hint.hidden = false;
        hint.textContent = tg.username ? "@" + tg.username : "Вход через Telegram Mini App";
      }
    } else {
      block.hidden = true;
    }
  }

  function pageForIntent(intent, access) {
    if (access === "city" || intent === "city") return "map";
    if (intent === "pp") return "subscription";
    if (access === "limited") return "profile";
    return "profile";
  }

  function accessOf(user) {
    if (!user) return "full";
    if (user.access) return user.access;
    if (user.isGuest || user.intent === "city") return "city";
    if (user.hasSubscription === false || user.intent === "limited") return "limited";
    return "full";
  }

  function enterWithUser(user, opts) {
    opts = opts || {};
    var intent = user.intent || opts.intent || "";
    var access = accessOf(user);
    if (opts.bootstrap && opts.bootstrap.status === "success") {
      applyBootstrap(opts.bootstrap, { user: user });
      showCabinet();
      if (opts.needsLink && (user.phone || user.username) && !(opts.bootstrap.link && opts.bootstrap.link.status === "linked" && opts.bootstrap.link.segment)) {
        GBApi.postJson(cabinetAuth({
          action: "gbCabinetLink",
          phone: user.phone || "",
          nick: user.username || ""
        })).then(function (linkRes) {
          if (linkRes && linkRes.status === "success") applyCabinet(linkRes);
          else if (linkRes && linkRes.message) GBUI.toast(linkRes.message);
        });
      }
      return;
    }
    GBStore.set({
      user: user,
      demo: !!user.isDemo || !!user.isGuest || ((GB_CONFIG && GB_CONFIG.mode) !== "live"),
      intent: intent,
      access: access,
      page: opts.page || pageForIntent(intent, access)
    });
    showCabinet();
    loadCabinet(user, opts);
  }

  function applyBootstrap(payload, session) {
    var prev = global.GBStore.get() || {};
    var user = Object.assign({}, session.user, payload.user || {});
    var intent = user.intent || prev.intent || "";
    var access = accessOf(user);
    var page = prev.page || pageForIntent(intent, access);
    if (access === "city") page = "map";
    global.GBStore.set({
      demo: !!(payload && payload.demo) || !!user.isGuest || !!user.isDemo || ((global.GB_CONFIG && global.GB_CONFIG.mode) !== "live"),
      user: user,
      pets: payload.pets || [],
      activePetId: payload.activePetId || (payload.pets && payload.pets[0] && payload.pets[0].id) || null,
      subscription: payload.subscription || null,
      partners: payload.partners || [],
      privilege: payload.privilege || null,
      link: payload.link || null,
      bootError: "",
      intent: intent,
      access: access,
      page: page,
      mapFilter: prev.mapFilter || "all",
      mapPlaceId: prev.mapPlaceId || "p2"
    });
    GBUI.render();
  }

  function loadCabinet(user, opts) {
    opts = opts || {};
    GBApi.get({
      action: "gbMe",
      telegramId: user.telegramId || "",
      name: user.name || "",
      username: user.username || ""
    }).then(function (res) {
      if (!res || res.status !== "success") {
        throw new Error((res && res.message) || "gbMe failed");
      }
      applyBootstrap(res, { user: user });
      refreshCabinet();
      if (opts.needsLink && (user.phone || user.username)) {
        return GBApi.postJson(cabinetAuth({
          action: "gbCabinetLink",
          phone: user.phone || "",
          nick: user.username || ""
        })).then(function (linkRes) {
          if (linkRes && linkRes.status === "success") {
            applyCabinet(linkRes);
            GBUI.toast(linkRes.link && linkRes.link.clientNick
              ? "Подписка: " + linkRes.link.clientNick
              : "Вход выполнен");
          } else if (linkRes && linkRes.message) GBUI.toast(linkRes.message);
        });
      }
    }).catch(function (err) {
      var offline = (global.GBOffline && !global.GBOffline.isOnline()) || String(err && err.message || "") === "offline";
      if (offline && (GBStore.get().cabinet || GBStore.get().user)) {
        GBUI.toast("Нет сети · показаны сохранённые данные");
        GBUI.render();
        return;
      }
      GBStore.set({ bootError: String(err && err.message || err) });
      GBUI.toast("Не удалось загрузить кабинет");
    });
  }

  function draftTid() {
    var st = GBStore.get();
    if (st.user && st.user.telegramId) return String(st.user.telegramId);
    return "web_" + Math.random().toString(36).slice(2, 10);
  }

  function readDogs(form) {
    var dogs = [];
    [1, 2].forEach(function (n) {
      var name = String((form.elements["dog" + n + "name"] || {}).value || "").trim();
      var breed = String((form.elements["dog" + n + "breed"] || {}).value || "").trim();
      var weight = String((form.elements["dog" + n + "weight"] || {}).value || "").trim();
      var allergies = String((form.elements["dog" + n + "allergies"] || {}).value || "").trim();
      if (!name && !breed && !weight && !allergies) return;
      dogs.push({ name: name, breed: breed, weight: weight, allergies: allergies });
    });
    return dogs;
  }

  function cabinetAuth(extra) {
    var body = Object.assign({}, extra || {});
    var init = rawInitData();
    if (init) body.initData = init;
    else {
      var st = GBStore.get();
      body.telegramId = (st.user && st.user.telegramId) || "";
    }
    return body;
  }

  function applyCabinet(res) {
    if (!res || (res.status !== "success" && res.status !== "warn")) return;
    var patch = { cabinet: res.status === "success" ? res : (GBStore.get().cabinet || null) };
    if (res.link) patch.link = res.link;
    if (res.dogs && res.dogs.length) {
      var pets = (GBStore.get().pets || []).slice();
      res.dogs.forEach(function (d, i) {
        if (!d || !d.name) return;
        if (pets[i]) pets[i] = Object.assign({}, pets[i], { name: d.name });
        else pets.push({ id: "dog_" + d.slot, name: d.name });
      });
      patch.pets = pets;
      if (!GBStore.get().activePetId && pets[0]) patch.activePetId = pets[0].id;
    }
    if (res.status === "warn") patch.stockWarn = res.message || "";
    else patch.stockWarn = "";
    GBStore.set(patch);
    GBUI.render();
  }

  function refreshCabinet() {
    return GBApi.postJson(cabinetAuth({ action: "gbCabinet" })).then(function (res) {
      if (res && res.status === "success") applyCabinet(res);
    }).catch(function () {});
  }

  function parseBasketLines(text) {
    return String(text || "").split(/\n/).map(function (line) {
      var raw = String(line || "").trim();
      if (!raw) return null;
      var m = raw.match(/^(.*?)(?:\s·\s|\s+)(\d+(?:[.,]\d+)?)\s*(г|гр|шт)?\s*$/i);
      if (!m) return { name: raw, grams: "", unit: "г" };
      return { name: m[1].trim(), grams: Number(String(m[2]).replace(",", ".")), unit: /шт/i.test(m[3] || "") ? "шт" : "г" };
    }).filter(Boolean);
  }

  function choiceValue(group) {
    // native-shell: выбранный чип макета, не только .sub-chip
    var on = document.querySelector('[data-sub-choice="' + group + '"].is-on');
    return on ? (on.getAttribute("data-value") || "") : "";
  }

  function paintQuote() {
    if (!document.body.classList.contains("gb-native") || !global.GBNativeUI || !global.GBNativeUI.quote) return;
    var q = global.GBNativeUI.quote(choiceValue("volume") || "regular", choiceValue("frequency") || "biweekly", choiceValue("ration"));
    var note = document.querySelector("[data-vol-note]");
    var em = document.querySelector("#subSave em");
    if (note) note.textContent = q.note;
    if (em && q.price) em.textContent = q.price;
  }

  function optimisticPlan(payload) {
    var st = GBStore.get();
    var cab = Object.assign({}, st.cabinet || {});
    var plan = Object.assign({ history: [] }, cab.plan || {});
    if (payload.action === "gbCabinetPause" || payload.op === "pause") plan.status = "paused";
    if (payload.action === "gbCabinetResume" || payload.op === "resume") plan.status = "active";
    if (payload.op === "cancel") plan.status = "cancelled";
    if (payload.ration) plan.ration = payload.ration;
    if (payload.volume) plan.volume = payload.volume;
    if (payload.frequency) plan.frequency = payload.frequency;
    plan.history = [{
      id: payload.clientChangeId || ("local_" + Date.now()),
      at: new Date().toISOString(),
      summary: payload.summary || "Изменение подписки",
      sync: "pending"
    }].concat(plan.history || []).slice(0, 30);
    cab.plan = plan;
    cab.syncState = "pending";
    if (payload.newDate) {
      var deliveries = (cab.deliveries || []).slice();
      if (deliveries[0]) deliveries[0] = Object.assign({}, deliveries[0], { date: payload.newDate });
      cab.deliveries = deliveries;
    }
    if (payload.street) {
      cab.address = Object.assign({}, cab.address || {}, {
        street: payload.street,
        entrance: payload.entrance || "",
        doorCode: payload.doorCode || "",
        floor: payload.floor || "",
        flat: payload.flat || "",
        line: payload.street
      });
    }
    GBStore.set({ cabinet: cab, subView: "home" });
    if (global.GBUI) GBUI.render();
  }

  function sendCabinet(body) {
    var payload = cabinetAuth(body);
    if (!payload.clientChangeId) payload.clientChangeId = "chg_" + Date.now().toString(36);
    if (global.GBOffline && !global.GBOffline.isOnline()) {
      global.GBOffline.enqueue(payload);
      optimisticPlan(payload);
      GBUI.toast("Нет сети · ожидает отправки");
      return Promise.resolve({ status: "queued" });
    }
    return GBApi.postJson(payload).then(function (res) {
      return res;
    }).catch(function () {
      if (global.GBOffline) {
        global.GBOffline.enqueue(payload);
        optimisticPlan(payload);
        GBUI.toast("Нет сети · ожидает отправки");
        return { status: "queued" };
      }
      return { status: "error", message: "Нет сети" };
    });
  }

  function saveCabinetOrder(extra) {
    var basket = parseBasketLines((document.getElementById("orderBasket") || {}).value || "");
    var body = Object.assign({
      action: "gbCabinetSave",
      orderId: (document.getElementById("orderId") || {}).value || "",
      newDate: (document.getElementById("orderDate") || {}).value || "",
      basketJson: JSON.stringify(basket),
      confirmOnly: (document.getElementById("confirmOnly") || {}).checked ? "1" : "0",
      street: (document.getElementById("addrStreet") || {}).value || "",
      entrance: (document.getElementById("addrEntrance") || {}).value || "",
      doorCode: (document.getElementById("addrDoor") || {}).value || "",
      floor: (document.getElementById("addrFloor") || {}).value || "",
      flat: (document.getElementById("addrFlat") || {}).value || "",
      summary: "Состав и доставка обновлены"
    }, extra || {});
    return sendCabinet(body).then(function (res) {
      if (!res || res.status === "queued") return;
      if (res && res.status === "warn") {
        GBStore.set({ stockWarn: res.message || "" });
        GBUI.render();
        GBUI.toast(res.message || "Позиции сейчас нет");
        return;
      }
      if (!res || res.status !== "success") {
        GBUI.toast((res && res.message) || "Не сохранилось");
        return;
      }
      applyCabinet(res);
      GBUI.toast(res.message || (res.applied === false ? "менеджер свяжется с вами" : "Сохранено"));
    });
  }

  function rawInitData() {
    try {
      var tg = global.Telegram && global.Telegram.WebApp;
      return tg && tg.initData ? String(tg.initData) : "";
    } catch (e) {
      return "";
    }
  }

  function enterFromPayload(res) {
    if (!res || res.status !== "success" || !res.user) return false;
    var lead = String(res.user.access || "") === "lead";
    var user = GBAuth.userFromApi(res, { intent: lead ? "try" : "pp", access: lead ? "lead" : "" });
    if (lead) {
      user.access = "lead";
      user.intent = "try";
      user.isGuest = true;
      user.hasSubscription = false;
    }
    applyBootstrap(res, { user: user });
    showCabinet();
    return true;
  }

  function showBotLogin(res) {
    showGate("login");
    var err = document.getElementById("gateLoginError");
    var msg = res && res.message ? String(res.message) : "";
    if (err && msg) {
      err.hidden = false;
      err.textContent = msg;
    }
  }

  function bootstrapFromBot() {
    showCabinet();
    GBApi.postJson({
      action: "gbTelegramEnter",
      initData: rawInitData()
    }).then(function (res) {
      if (enterFromPayload(res)) {
      if (String(res.user.access || "") !== "lead") refreshCabinet();
      return;
    }
      showBotLogin(res);
    }).catch(function () {
      showBotLogin({ message: "Не удалось войти" });
    });
  }

  function bootstrap() {
    if (rawInitData()) {
      bootstrapFromBot();
      return;
    }
    var session = GBAuth.resolveSession();
    if (!session.user) {
      showGate("welcome");
      return;
    }
    if (session.user.access === "lead" || session.user.intent === "try") {
      GBStore.set({
        user: session.user,
        access: "lead",
        intent: "try",
        page: "profile",
        demo: false,
        subscription: null,
        link: null
      });
      showCabinet();
      if (global.GBUI) GBUI.render();
      return;
    }
    showCabinet();
    loadCabinet(session.user);
  }

  function savePetFromForm(ev) {
    ev.preventDefault();
    var form = ev.target;
    var st = GBStore.get();
    var pet = GBStore.activePet() || { id: "pet_" + Date.now() };
    var next = {
      id: pet.id,
      name: String(form.name.value || "").trim(),
      breed: String(form.breed.value || "").trim(),
      weightKg: Number(form.weightKg.value) || 0,
      ageYears: Number(form.ageYears.value) || 0,
      allergies: String(form.allergies.value || "").trim(),
      notes: String(form.notes.value || "").trim(),
      sex: pet.sex || ""
    };
    if (!next.name) {
      GBUI.toast("Укажите кличку");
      return;
    }

    GBApi.get({
      action: "gbSavePet",
      telegramId: (st.user && st.user.telegramId) || "",
      petJson: JSON.stringify(next)
    }).then(function (res) {
      if (!res || res.status !== "success") {
        GBUI.toast((res && res.message) || "Не сохранилось");
        return;
      }
      var saved = res.pet || next;
      var pets = (st.pets || []).slice();
      var found = false;
      for (var i = 0; i < pets.length; i++) {
        if (pets[i].id === pet.id || pets[i].id === saved.id) {
          pets[i] = saved;
          found = true;
          break;
        }
      }
      if (!found) pets.push(saved);
      GBStore.set({ pets: pets, activePetId: saved.id });
      GBUI.render();
      var details = document.getElementById("petEditDetails");
      if (details) details.open = false;
      GBUI.toast("Питомец сохранён");
    });
  }

  function linkByPhone(ev) {
    ev.preventDefault();
    var phone = String((document.getElementById("linkPhone") || {}).value || "").trim();
    var nick = String((document.getElementById("linkNick") || {}).value || "").trim();
    if (!phone && !nick) {
      GBUI.toast("Укажите ник или телефон");
      return;
    }
    var st = GBStore.get();
    var btn = ev.target.querySelector('button[type="submit"]');
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Ищем…";
    }
    GBApi.postJson(cabinetAuth({
      action: "gbCabinetLink",
      phone: phone,
      nick: nick
    })).then(function (res) {
      if (!res || res.status !== "success") {
        GBUI.toast((res && res.message) || "Клиент не найден");
        return;
      }
      applyCabinet(res);
      GBStore.set({ user: Object.assign({}, st.user, { phone: phone || (st.user && st.user.phone) || "" }) });
      GBUI.toast(res.link && res.link.clientNick ? "Привязано: " + res.link.clientNick : "Привязка обновлена");
    }).finally(function () {
      if (btn) {
        btn.disabled = false;
        btn.textContent = (GBStore.get().link && GBStore.get().link.status === "linked")
          ? "Обновить привязку" : "Найти и привязать";
      }
    });
  }

  function copyPrivilegeCode() {
    var st = GBStore.get();
    var pr = st.privilege || {};
    var code = pr.eligible && pr.code ? pr.code : "";
    if (!code) {
      GBUI.toast("Сначала привяжите подписку");
      return;
    }
    function ok() { GBUI.toast("Код скопирован"); }
    if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
      global.navigator.clipboard.writeText(code).then(ok).catch(function () {
        GBUI.toast(code);
      });
    } else {
      GBUI.toast(code);
    }
  }

  function wipeCabinetCache(keepOutbox) {
    try { localStorage.removeItem("goodboy_catalog_v1"); } catch (e) {}
    if (!keepOutbox) {
      try { localStorage.removeItem("goodboy_outbox_v1"); } catch (e2) {}
    }
  }

  function deleteAccount() {
    var sheet = document.getElementById("nsSheet");
    if (sheet) sheet.remove();
    sendCabinet({ action: "gbCabinetDelete", op: "delete", summary: "Аккаунт удалён" }).then(function (res) {
      if (!res || (res.status !== "success" && res.status !== "queued")) {
        GBUI.toast((res && res.message) || "Не удалось удалить аккаунт");
        return;
      }
      wipeCabinetCache(res.status === "queued");
      doLogout({ silent: true });
      GBUI.toast(res.status === "queued" ? "Удаление отправится, когда появится сеть" : "Аккаунт удалён");
    });
  }

  function doLogout(opts) {
    opts = opts || {};
    GBAuth.logout();
    showGate(opts.view || (rawInitData() ? "login" : "welcome"));
    if (!opts.silent) GBUI.toast("Вы вышли");
  }

  function initGate() {
    var root = document.getElementById("gbAppShell") || document;

    root.addEventListener("click", function (e) {
      var pathBtn = e.target.closest("[data-gate-path]");
      if (pathBtn) {
        var path = pathBtn.getAttribute("data-gate-path");
        if (path === "pp") setGateView("login");
        else if (path === "register") setGateView("register");
        else if (path === "try") {
          global.location.href = "try.html";
          return;
        }
        return;
      }

      if (e.target.closest("[data-gate-back]")) {
        setGateView(rawInitData() ? "login" : "welcome");
        return;
      }

      if (e.target.id === "enterTelegram" || e.target.closest("#enterTelegram")) {
        if (rawInitData()) {
          bootstrapFromBot();
          return;
        }
        var tg = GBAuth.readTelegramUser();
        if (!tg) {
          GBUI.toast("Откройте кабинет из Telegram");
          return;
        }
        tg.hasSubscription = true;
        tg.access = "full";
        enterWithUser(tg, { page: "profile" });
      }
    });

    var loginForm = document.getElementById("gateLoginForm");
    if (loginForm) {
      loginForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var err = document.getElementById("gateLoginError");
        var btn = loginForm.querySelector('button[type="submit"]');
        if (btn) {
          btn.disabled = true;
          btn.textContent = "Входим…";
        }
        var loginCall = rawInitData()
          ? GBApi.postJson({
              action: "gbBindTelegram",
              initData: rawInitData(),
              phone: loginForm.phone.value,
              nick: loginForm.nick.value
            }).then(function (payload) {
              if (!payload || payload.status !== "success" || !payload.user) {
                return { ok: false, message: (payload && payload.message) || "Кабинет не найден" };
              }
              return { ok: true, user: GBAuth.userFromApi(payload, { intent: "pp" }), bootstrap: payload };
            })
          : (function () {
              var tid = draftTid();
              var body = cabinetAuth({
                action: "gbCabinetLink",
                phone: loginForm.phone.value,
                nick: loginForm.nick.value
              });
              body.telegramId = tid;
              return GBApi.postJson(body).then(function (payload) {
              if (!payload || payload.status !== "success") {
                return { ok: false, message: (payload && payload.message) || "Подписка не найдена" };
              }
              return {
                ok: true,
                user: {
                  telegramId: (payload.user && payload.user.telegramId) || tid,
                  name: (payload.user && payload.user.name) || payload.nick || "Подписчик",
                  username: String(loginForm.nick.value || "").replace(/^@/, ""),
                  phone: loginForm.phone.value,
                  access: "full",
                  hasSubscription: true,
                  intent: "pp"
                },
                cabinet: payload
              };
            });
            })();
        loginCall.catch(function () {
          return { ok: false, message: "Не удалось войти" };
        }).then(function (res) {
          if (!res.ok) {
            if (err) {
              err.hidden = false;
              err.textContent = res.message;
            }
            return;
          }
          enterWithUser(res.user, {
            page: "subscription",
            needsLink: !!res.needsLink,
            bootstrap: res.bootstrap || null
          });
          if (res.cabinet) applyCabinet(res.cabinet);
          else refreshCabinet();
          GBUI.toast("Вход выполнен");
        }).finally(function () {
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Войти";
          }
        });
      });
    }

    var registerForm = document.getElementById("gateRegisterForm");
    if (registerForm) {
      registerForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var err = document.getElementById("gateRegisterError");
        var dogs = readDogs(registerForm);
        var dogOk = dogs.length > 0;
        for (var di = 0; di < dogs.length; di++) {
          if (!dogs[di].name || !dogs[di].breed || !dogs[di].weight) dogOk = false;
        }
        if (!String(registerForm.name.value || "").trim() || !String(registerForm.phone.value || "").trim() || !String(registerForm.nick.value || "").trim() || !dogOk) {
          if (err) {
            err.hidden = false;
            err.textContent = "Укажите имя, телефон, ник и собаку: кличка, порода, вес";
          }
          return;
        }
        var btn = registerForm.querySelector('button[type="submit"]');
        if (btn) {
          btn.disabled = true;
          btn.textContent = "Создаём…";
        }
        var registerBody = {
          action: "gbCabinetRegister",
          name: registerForm.name.value,
          phone: registerForm.phone.value,
          nick: registerForm.nick.value,
          dogsJson: JSON.stringify(dogs)
        };
        if (rawInitData()) registerBody.initData = rawInitData();
        else registerBody.telegramId = draftTid();
        GBApi.postJson(registerBody).catch(function () {
          return { status: "error", message: "Не удалось зарегистрироваться" };
        }).then(function (payload) {
          if (payload && payload.status === "accepted") {
            showGate("accepted");
            return;
          }
          if (!payload || payload.status !== "success") {
            if (err) {
              err.hidden = false;
              err.textContent = (payload && payload.message) || "Не удалось зарегистрироваться";
            }
            return;
          }
          var user = {
            telegramId: (payload.user && payload.user.telegramId) || registerBody.telegramId || "",
            name: registerForm.name.value,
            username: String(registerForm.nick.value || "").replace(/^@/, ""),
            phone: registerForm.phone.value,
            access: "full",
            hasSubscription: true,
            intent: "pp"
          };
          if (rawInitData()) {
            user = GBAuth.userFromApi({ user: payload.user || user }, { intent: "pp" });
          }
          enterWithUser(user, { page: "subscription" });
          applyCabinet(payload);
          GBUI.toast("Подписка найдена");
        }).finally(function () {
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Создать аккаунт";
          }
        });
      });
    }
  }

  function initNavigation() {
    document.querySelectorAll(".cabinet-nav [data-page]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        GBUI.setPage(btn.getAttribute("data-page"));
      });
    });
  }

  function initDelegatedActions() {
    var root = document.getElementById("gbAppShell") || document;
    root.addEventListener("click", function (e) {
      var routeLink = e.target.closest("[data-route]");
      if (routeLink) {
        if (global.GBMap && global.GBMap.openRoute) {
          e.preventDefault();
          global.GBMap.openRoute(routeLink);
        }
        return;
      }
      var filterBtn = e.target.closest("[data-map-filter]");
      if (filterBtn) {
        GBStore.set({ mapFilter: filterBtn.getAttribute("data-map-filter"), mapPlaceId: "" });
        if (global.GBMap && document.getElementById("cabinetMap")) global.GBMap.sync({ refit: true });
        else GBUI.render();
        return;
      }
      var placeBtn = e.target.closest("[data-place]");
      if (placeBtn) {
        GBStore.set({ mapPlaceId: placeBtn.getAttribute("data-place") });
        if (global.GBMap && document.getElementById("cabinetMap")) global.GBMap.sync({ refit: false, pan: true });
        else GBUI.render();
        return;
      }
      if (e.target.id === "copyPrivilege" || e.target.closest("#copyPrivilege")) {
        copyPrivilegeCode();
        return;
      }
      if (e.target.id === "gbLogout" || e.target.closest("#gbLogout")) {
        doLogout();
        return;
      }
      if (e.target.id === "deleteAccount" || e.target.closest("#deleteAccount")) {
        if (global.GBNativeUI && global.GBNativeUI.openDelete) global.GBNativeUI.openDelete(1);
        return;
      }
      if (e.target.id === "deleteAccountGo" || e.target.closest("#deleteAccountGo")) {
        deleteAccount();
        return;
      }
      if (e.target.id === "lockGoLogin" || e.target.closest("#lockGoLogin")) {
        doLogout({ view: "login", silent: true });
        return;
      }
      if (e.target.id === "pauseSub" || e.target.closest("#pauseSub")) {
        sendCabinet({ action: "gbCabinetPause", op: "pause", summary: "Пауза подписки" }).then(function (res) {
          if (!res || res.status === "queued") return;
          if (res.status !== "success") {
            GBUI.toast(res.message || "Пауза не записалась");
            return;
          }
          applyCabinet(res);
          GBUI.toast("Пауза записана");
        });
        return;
      }
      if (e.target.id === "resumeSub" || e.target.closest("#resumeSub")) {
        sendCabinet({ action: "gbCabinetResume", op: "resume", summary: "Подписка снова активна" }).then(function (res) {
          if (!res || res.status === "queued") return;
          if (res.status !== "success") {
            GBUI.toast(res.message || "Не удалось возобновить");
            return;
          }
          applyCabinet(res);
          GBUI.toast("Подписка снова активна");
        });
        return;
      }
      if (e.target.id === "cancelSub" || e.target.closest("#cancelSub")) {
        if (!global.confirm("Отменить подписку? Будущие доставки снимутся.")) return;
        var sheet = String((GBStore.get().cabinet && GBStore.get().cabinet.sheet) || "").toUpperCase();
        var chain = (sheet === "АФК" || sheet === "AFK")
          ? Promise.resolve({ status: "success" })
          : sendCabinet({ action: "gbCabinetPause", op: "pause", summary: "Пауза перед отменой" });
        chain.then(function (res) {
          if (res && res.status === "success") applyCabinet(res);
          return sendCabinet({ action: "gbCabinetPlan", op: "cancel", summary: "Подписка отменена" });
        }).then(function (res) {
          if (!res || res.status === "queued") return;
          if (res.status !== "success") {
            GBUI.toast(res.message || "Отмена не записалась");
            return;
          }
          applyCabinet(res);
          GBUI.toast("Подписка отменена");
        });
        return;
      }
      if (e.target.id === "subEdit" || e.target.closest("#subEdit")) {
        GBStore.set({ subView: "edit" });
        GBUI.render();
        return;
      }
      if (e.target.id === "subBack" || e.target.closest("#subBack")) {
        GBStore.set({ subView: "home" });
        GBUI.render();
        return;
      }
      // native-shell: очередь, объём, отправка
      if (e.target.id === "openQueue" || e.target.closest("#openQueue")) {
        GBStore.set({ subView: "queue", page: "subscription" });
        GBUI.render();
        return;
      }
      if (e.target.id === "flushQueue" || e.target.closest("#flushQueue")) {
        if (global.GBOffline && global.GBOffline.isOnline()) global.GBOffline.flush();
        else GBUI.toast("Нет сети · ожидает отправки");
        return;
      }
      var vol = e.target.closest("[data-vol]");
      if (vol) {
        var order = ["small", "regular", "large"];
        var cur = choiceValue("volume") || "regular";
        var vi = order.indexOf(cur);
        if (vi < 0) vi = 1;
        vi = vol.getAttribute("data-vol") === "plus" ? Math.min(2, vi + 1) : Math.max(0, vi - 1);
        document.querySelectorAll('[data-sub-choice="volume"]').forEach(function (btn) {
          btn.classList.toggle("is-on", btn.getAttribute("data-value") === order[vi]);
        });
        var areaV = document.getElementById("orderBasket");
        var namesV = GBUI.rationPreset(choiceValue("ration") || "Говядина + рубец");
        var gramsV = GBUI.volumeGrams(order[vi]);
        if (areaV) areaV.value = namesV.map(function (name) { return name + " " + gramsV + " г"; }).join("\n");
        var volLabel = document.querySelector("[data-vol-label]");
        if (volLabel && global.GBNativeUI) volLabel.textContent = document.body.classList.contains("gb-native") && GBNativeUI.kgLabel ? GBNativeUI.kgLabel(order[vi]) : GBNativeUI.massLabel(namesV.length * gramsV);
        paintQuote();
        return;
      }
      var chip = e.target.closest("[data-sub-choice]");
      if (chip) {
        var group = chip.getAttribute("data-sub-choice");
        document.querySelectorAll("[data-sub-choice=\"" + group + "\"]").forEach(function (btn) {
          var on = btn === chip;
          btn.classList.toggle("is-on", on);
          // native-shell: классы макета
          btn.classList.toggle("sel", on);
          btn.classList.toggle("on", on);
        });
        if (group === "ration" || group === "volume") {
          var area = document.getElementById("orderBasket");
          var names = GBUI.rationPreset(choiceValue("ration") || "Сушёное ассорти");
          var grams = GBUI.volumeGrams(choiceValue("volume") || "regular");
          if (area) area.value = names.map(function (name) { return name + " " + grams + " г"; }).join("\n");
        }
        if (group === "frequency" || group === "ration") paintQuote();
        return;
      }
      if (e.target.id === "keepMissing" || e.target.closest("#keepMissing")) {
        saveCabinetOrder({ keepMissing: "1" });
      }
    });

    root.addEventListener("submit", function (e) {
      if (e.target && e.target.id === "petForm") savePetFromForm(e);
      if (e.target && e.target.id === "linkForm") linkByPhone(e);
      if (e.target && e.target.id === "orderForm") {
        e.preventDefault();
        var ration = choiceValue("ration");
        var volume = choiceValue("volume") || "regular";
        var frequency = choiceValue("frequency") || "monthly";
        saveCabinetOrder().then(function () {
          return sendCabinet({
            action: "gbCabinetPlan",
            op: "update",
            ration: ration,
            volume: volume,
            frequency: frequency,
            summary: [ration, volume, frequency].filter(Boolean).join(" · ") || "Подписка обновлена"
          });
        }).then(function (res) {
          if (!res || res.status === "queued") return;
          if (res.status === "success") {
            applyCabinet(res);
            GBStore.set({ subView: "home" });
            GBUI.render();
          }
        });
      }
    });
  }

  function wire() {
    if (wired) return;
    wired = true;
    initGate();
    initNavigation();
    initDelegatedActions();
  }

  function shotMode() {
    try { return new URLSearchParams(global.location.search).get("gbshot") || ""; } catch (e) { return ""; }
  }

  function seedShot(mode) {
    var pending = mode === "offline";
    var iso = "2026-12-18";
    GBStore.set({
      user: { telegramId: "web_shot", name: "Аня", access: "full", phone: "+375291112233" },
      access: "full",
      page: "subscription",
      subView: mode === "edit" ? "edit" : (mode === "offline" ? "queue" : "home"),
      demo: false,
      pets: [{ id: "pet_shot", name: "Бадди", breed: "Корги", weightKg: 12 }],
      activePetId: "pet_shot",
      link: { status: "linked", clientNick: "anya" },
      cabinet: {
        status: "success",
        linked: true,
        nick: "anya",
        sheet: "ПП",
        syncState: pending ? "pending" : "",
        cardMask: "•• 4417",
        address: { street: "Минск, Немига, 5", line: "Минск, Немига, 5", entrance: "2", floor: "4", flat: "12", doorCode: "123" },
        plan: {
          status: "active",
          ration: "Говядина + рубец",
          volume: "regular",
          frequency: "biweekly",
          history: [{
            id: "h1",
            at: "2026-12-01T10:00:00.000Z",
            summary: pending ? "Адрес: Минск, ул. Немига, 5" : "Адрес обновлён",
            sync: pending ? "pending" : "synced"
          }]
        },
        deliveries: [{
          id: "ord_d1",
          date: "2026-12-04",
          type: "подписка",
          payText: "96 BYN",
          address: "Минск, Немига, 5",
          lines: [{ name: "Говядина + рубец", grams: 2400, unit: "г" }]
        }, {
          id: "ord_d2",
          date: "2026-11-20",
          type: "подписка",
          payText: "96 BYN",
          address: "Минск, Немига, 5",
          lines: [{ name: "Говядина + рубец", grams: 2400, unit: "г" }]
        }, {
          id: "ord_d3",
          date: "2026-11-06",
          type: "подписка",
          payText: "96 BYN",
          address: "Минск, Немига, 5",
          lines: [{ name: "Без курицы", grams: 2400, unit: "г" }]
        }, {
          id: "ord_shot",
          date: iso,
          nearest: true,
          type: "подписка",
          payText: "96 BYN",
          address: "Минск, Немига, 5",
          lines: [
            { name: "Лёгкое говяжье", grams: 100, unit: "г" },
            { name: "Рубец", grams: 80, unit: "г" },
            { name: "Треска сушёная", grams: 60, unit: "г" }
          ]
        }]
      }
    });
    if (pending && global.GBOffline) {
      GBOffline.seedPending({
        action: "gbCabinetPlan",
        op: "update",
        frequency: "weekly",
        summary: "Раз в неделю",
        previous: "каждые 2 недели",
        clientChangeId: "shot_queue"
      });
      GBOffline.enqueue({
        action: "gbCabinetPlan",
        op: "update",
        volume: "large",
        summary: "3,6 кг",
        previous: "2,4 кг · +42 BYN",
        clientChangeId: "shot_queue_2"
      });
    }
  }

  function handleBack() {
    var gate = document.getElementById("gate");
    if (gate && !gate.hidden) {
      var welcome = document.querySelector(".gate-panel[data-gate-view=\"welcome\"]");
      if (welcome && welcome.hidden) {
        setGateView("welcome");
        return true;
      }
      return false;
    }
    if (global.GBUI && global.GBUI.handleBack) return !!global.GBUI.handleBack();
    return false;
  }

  function start() {
    wire();
    var shot = shotMode();
    if (shot) {
      seedShot(shot);
      showCabinet();
      GBUI.render();
      if (global.GBOffline) global.GBOffline.render();
      return;
    }
    if (global.GBOffline) global.GBOffline.boot();
    var st = GBStore.get();
    if (!st.page) GBStore.set({ page: "profile" });
    bootstrap();
  }

  global.GBBoot = {
    start: start,
    bootstrap: bootstrap,
    showGate: showGate,
    logout: doLogout,
    handleBack: handleBack
  };
})(window);
