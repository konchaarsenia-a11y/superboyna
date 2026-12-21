/* GB-43: Курьер — точка выезда «Моё местоположение» (__geo__). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const productionSrc = fs.readFileSync(path.resolve(here, "production.js"), "utf8");

test("GB-43: кнопка «Моё местоположение» всегда в openDepot", () => {
  assert.match(productionSrc, /data-act="pr-dep-geo"/);
  assert.match(productionSrc, /Моё местоположение/);
  assert.match(productionSrc, /GB-43: «Моё местоположение» всегда/);
  assert.match(productionSrc, /function openDepot\(\)/);
  /* без складов лист всё равно открывается — нет раннего toast+return */
  const openFn = productionSrc.match(/function openDepot\(\) \{[\s\S]*?sh\(\)\.openSheet/);
  assert.ok(openFn, "openDepot открывает sheet");
  assert.doesNotMatch(
    openFn[0],
    /if \(!warehouses\.length\) \{\s*sh\(\)\.toast/
  );
});

test("GB-43: LocationManager + fallback navigator.geolocation", () => {
  assert.match(productionSrc, /function requestCourierGeo_/);
  assert.match(productionSrc, /LocationManager/);
  assert.match(productionSrc, /lm\.getLocation/);
  assert.match(productionSrc, /lm\.init/);
  assert.match(productionSrc, /navigator\.geolocation\.getCurrentPosition/);
  assert.match(productionSrc, /enableHighAccuracy:\s*true/);
  assert.match(productionSrc, /timeout:\s*10000/);
  assert.match(productionSrc, /Доступ к геолокации запрещён/);
  assert.match(productionSrc, /Определяю местоположение/);
});

test("GB-43: __geo__ не сбрасывается listWarehouses; склад — force", () => {
  assert.match(productionSrc, /depotId = "__geo__"/);
  assert.match(productionSrc, /listWarehouses не сбрасывает __geo__/);
  assert.match(
    productionSrc,
    /!\(opts && opts\.force\) && String\(depotId\) === "__geo__"/
  );
  assert.match(productionSrc, /applyDeparture\(res, \{ force: true \}\)/);
  assert.match(productionSrc, /pickMyLocation/);
  assert.match(productionSrc, /pr-dep-geo/);
});

test("GB-43: координаты в depot / route.state / Яндекс / Выезд", () => {
  assert.match(productionSrc, /function applyMyLocation_/);
  assert.match(productionSrc, /depotName = "Моё местоположение"/);
  assert.match(
    productionSrc,
    /depotAddr = "Моё местоположение \(" \+ Number\(lat\)\.toFixed\(5\)/
  );
  assert.match(productionSrc, /route\.state\.depot = \{ lat: depotLat, lon: depotLon \}/);
  assert.match(productionSrc, /await buildPlan\(\)/);
  assert.match(
    productionSrc,
    /String\(depotId\) === "__geo__"[\s\S]{0,80}depotName \|\| "Моё местоположение"/
  );
  /* pointsOf по-прежнему берёт lat/lon из route.state.depot */
  assert.match(productionSrc, /if \(depot && depot\.lat != null\) points\.push\(\{ lat: Number\(depot\.lat\), lon: Number\(depot\.lon\) \}\)/);
});
