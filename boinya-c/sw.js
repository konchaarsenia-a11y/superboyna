/**
 * Бойня C — SW.
 * ВАЖНО: next.html / next/*.js / bridge / config — только сеть (no-store).
 * Старый cache-first + ignoreSearch залипал на мёртвом JS → delete/move / PP coef «не работают».
 */
/* courier-mail-info-h1: VER lock sync with next.html */
const SW_VER = "boinya-c-sw-v18-71125484"; /* courier-mail-info-h1 */
const SHELL = "boinya-c-shell-v18-71125484"; /* courier-mail-info-h1 */
const API_CACHE = "boinya-c-api-v18-71125484"; /* courier-mail-info-h1 */

const PRECACHE = ["./sw.js"];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches
      .open(SHELL)
      .then(function (c) {
        return c.addAll(
          PRECACHE.map(function (u) {
            return new Request(u, { cache: "reload" });
          })
        );
      })
      .then(function () {
        return self.skipWaiting();
      })
      .catch(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (k) {
            if (k === SHELL || k === API_CACHE) return null;
            if (k.indexOf("boinya-c") === 0 || k.indexOf("boinya-fast") === 0) {
              return caches.delete(k);
            }
            return null;
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

function isAppShellPath_(path) {
  return (
    /\/boinya-c\/?$/.test(path) ||
    /\/boinya-c\/(index|app)\.html/.test(path) ||
    /\/boinya-c\/(app\.main|seed-inline|bridge|sw)\.js/.test(path) ||
    /\/boinya-c\/client\//.test(path)
  );
}

/** JS/HTML приложения — всегда сеть; иначе TG вечно на старом delete/move / PP. */
function isCriticalAppAsset_(path) {
  return (
    /\/boinya-c\/(index|app|next|reset)\.html$/.test(path) ||
    /\/boinya-c\/next\//.test(path) ||
    /\/boinya-c\/(app\.main|bridge|seed-inline|sw)\.js$/.test(path) ||
    /\/boinya-c\/client\/config\.js$/.test(path) ||
    /\/boinya-c\/(ds|courier-maps|courier-asm)\.(css|js)$/.test(path)
  );
}

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;

  var url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  var path = url.pathname || "";

  // Критичные файлы UI: только сеть (без ignoreSearch-cache)
  if (isCriticalAppAsset_(path) && url.origin === self.location.origin) {
    event.respondWith(
      fetch(new Request(req, { cache: "no-store" }))
        .then(function (res) {
          return res;
        })
        .catch(function () {
          return caches.open(SHELL).then(function (cache) {
            return cache.match(req).then(function (hit) {
              return hit || Response.error();
            });
          });
        })
    );
    return;
  }

  // прочая статика / data — stale-while-revalidate
  var isShell =
    isAppShellPath_(path) || /\/boinya-c\/data\//.test(path);

  if (isShell && url.origin === self.location.origin) {
    event.respondWith(
      caches.open(SHELL).then(function (cache) {
        return cache.match(req).then(function (hit) {
          var fetchPromise = fetch(req)
            .then(function (res) {
              if (res && res.ok) cache.put(req, res.clone());
              return res;
            })
            .catch(function () {
              return hit;
            });
          return hit || fetchPromise;
        });
      })
    );
    return;
  }

  // JSONP: кэш со старым callback вешает boot, колбэк нового запроса не вызывается.
  if (/[?&]callback=/.test(url.search)) return;

  // GAS: НЕ кэшировать getClients/getViewCompare — иначе удалённые «возвращаются»
  if (url.href.indexOf("script.google.com/macros") !== -1) {
    if (
      /[?&]action=(save|delete|move|update|finish|cancel|enroll|set|close|pull|materialize|remove)/i.test(
        url.search
      )
    ) {
      return;
    }
    if (/[?&]action=(getClients|getViewCompare|getWeekDayCounts|getMonthOverview|getCalendarMonthPeople)/i.test(url.search)) {
      return; // всегда сеть: месяц нельзя отдавать из cache-first
    }
    event.respondWith(
      caches.open(API_CACHE).then(function (cache) {
        return cache.match(req).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          });
        });
      })
    );
  }
});
