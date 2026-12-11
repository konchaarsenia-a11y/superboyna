(function (global) {
  "use strict";

  function cap() {
    return global.Capacitor || null;
  }

  function nativeOn() {
    var c = cap();
    try {
      return !!(c && typeof c.isNativePlatform === "function" && c.isNativePlatform());
    } catch (e) {
      return false;
    }
  }

  function plugin(name) {
    var c = cap();
    if (!c) return null;
    try {
      if (c.Plugins && c.Plugins[name]) return c.Plugins[name];
      if (typeof c.registerPlugin === "function") return c.registerPlugin(name);
    } catch (e2) {}
    return null;
  }

  function wirePush(push) {
    if (!push || typeof push.addListener !== "function") return;
    try {
      push.addListener("registrationError", function () {});
      push.addListener("pushNotificationReceived", function (note) {
        var title = (note && (note.title || (note.data && note.data.title))) || "GOOD BOY";
        var body = (note && (note.body || (note.data && note.data.body))) || "";
        if (global.GBUI && global.GBUI.toast) global.GBUI.toast(body ? title + ": " + body : title);
      });
      push.addListener("pushNotificationActionPerformed", function (event) {
        var data = event && event.notification && event.notification.data;
        if (data && data.page && global.GBUI && global.GBUI.setPage) global.GBUI.setPage(String(data.page));
      });
      var ask = push.requestPermissions ? push.requestPermissions() : Promise.resolve({ receive: "granted" });
      Promise.resolve(ask).then(function (perm) {
        if (perm && perm.receive && perm.receive !== "granted" && perm.receive !== "prompt") return;
        if (typeof push.register === "function") return push.register();
      }).catch(function () {});
    } catch (e3) {}
  }

  function boot() {
    if (!nativeOn()) return;
    document.body.classList.add("is-native");
    var bar = plugin("StatusBar");
    if (bar && bar.setBackgroundColor) bar.setBackgroundColor({ color: "#1e2421" }).catch(function () {});
    if (bar && bar.setStyle) bar.setStyle({ style: "DARK" }).catch(function () {});
    var splash = plugin("SplashScreen");
    if (splash && splash.hide) splash.hide().catch(function () {});
    var app = plugin("App");
    if (app && app.addListener) {
      app.addListener("backButton", function () {
        var handled = false;
        if (global.GBBoot && global.GBBoot.handleBack) handled = !!global.GBBoot.handleBack();
        else if (global.GBUI && global.GBUI.handleBack) handled = !!global.GBUI.handleBack();
        if (!handled && app.exitApp) app.exitApp();
      });
    }
    var net = plugin("Network");
    if (net && global.GBOffline) {
      if (net.addListener) {
        net.addListener("networkStatusChange", function (status) {
          global.GBOffline.setOnline(!(status && status.connected === false));
        });
      }
      if (net.getStatus) {
        net.getStatus().then(function (status) {
          global.GBOffline.setOnline(!(status && status.connected === false));
        }).catch(function () {});
      }
    }
    wirePush(plugin("PushNotifications"));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  global.GBNative = { boot: boot, isNative: nativeOn };
})(window);
