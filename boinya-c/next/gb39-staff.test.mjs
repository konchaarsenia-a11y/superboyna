/* GB-39: сотрудники — роли, whitelist, confirms, дефициты, без resync. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const week = require("./week-logic.js");
const here = path.dirname(fileURLToPath(import.meta.url));
const peopleSrc = fs.readFileSync(path.resolve(here, "people.js"), "utf8");
const appSrc = fs.readFileSync(path.resolve(here, "app.js"), "utf8");
const accessSrc = fs.readFileSync(path.resolve(here, "access.js"), "utf8");
const workerSrc = fs.readFileSync(path.resolve(here, "../proxy/worker.js"), "utf8");

const ALLOWED = [
  "owner", "manager", "all", "cutter", "courier", "logistics", "partner", "pending", "denied", "none"
];

/** Как personNotifyEffective / personSeesDeficits в people.js. */
function personNotifyEffective_(p) {
  p = p || {};
  if (Array.isArray(p.notifyEffective) && p.notifyEffective.length) return p.notifyEffective.slice();
  var defs = (p.notifyDefaults && p.notifyDefaults.length)
    ? p.notifyDefaults
    : (week.NOTIFY_DEFAULTS[p.role] || []);
  var over = String(p.notify || "");
  return week.NOTIFY_KEYS.filter(function (k) {
    var on = defs.indexOf(k) >= 0;
    if (over.indexOf("+" + k) >= 0) on = true;
    if (over.indexOf("-" + k) >= 0) on = false;
    return on;
  });
}

function personSeesDeficits_(p) {
  var eff = personNotifyEffective_(p);
  return eff.indexOf("cut_deficit") >= 0 || eff.indexOf("wh_buy") >= 0;
}

test("GB-39 п.3: partner в ROLES / AUTH_ROLE_PRESETS / access", () => {
  assert.match(peopleSrc, /partner/);
  assert.match(peopleSrc, /GB-39: partner в списке ролей/);
  assert.match(workerSrc, /partner:\s*\["partnerHubScreen"/);
  assert.match(accessSrc, /partner:\s*\["partnerHubScreen",\s*"deferredScreen"\]/);
  assert.match(peopleSrc, /roleKnown/);
  assert.match(peopleSrc, /неизвестная роль не откатывается на первую опцию owner/);
  assert.match(peopleSrc, /selected disabled/);
});

test("GB-39 п.4: whitelist ролей в mutateAccess_", () => {
  assert.match(workerSrc, /AUTH_ALLOWED_ROLES/);
  ALLOWED.forEach(function (r) {
    assert.ok(workerSrc.indexOf('"' + r + '"') >= 0, "allowed has " + r);
  });
  assert.match(workerSrc, /Неизвестная роль/);
  assert.match(workerSrc, /GB-39: whitelist роли/);
});

test("GB-39 п.5: confirm при выдаче owner", () => {
  assert.match(peopleSrc, /Назначить владельцем/);
  assert.match(peopleSrc, /role === "owner" && String\(p\.role\) !== "owner"/);
  assert.match(peopleSrc, /GB-39: confirm при выдаче owner/);
});

test("GB-39 п.6: нельзя снять с себя owner / закрыть себе доступ", () => {
  assert.match(workerSrc, /Нельзя снять с себя роль владельца/);
  assert.match(workerSrc, /Нельзя закрыть доступ самому себе/);
  assert.match(peopleSrc, /Нельзя снять с себя роль владельца/);
  assert.match(peopleSrc, /Нельзя закрыть доступ самому себе/);
  assert.match(peopleSrc, /GB-39: фронт-защита от само-блокировки/);
});

test("GB-39 п.10–11: confirm Отклонить / Закрыть доступ", () => {
  assert.match(peopleSrc, /Отклонить заявку/);
  assert.match(peopleSrc, /Закрыть доступ/);
  assert.match(peopleSrc, /denyTitle/);
  assert.match(peopleSrc, /GB-39: нельзя закрыть доступ себе; confirm/);
});

test("GB-39 п.12: дефициты только при cut_deficit / wh_buy", () => {
  assert.equal(personSeesDeficits_({ role: "courier" }), false);
  assert.equal(personSeesDeficits_({ role: "cutter" }), true);
  assert.equal(personSeesDeficits_({ role: "manager" }), true); // wh_buy
  assert.equal(personSeesDeficits_({ role: "cutter", notify: "-cut_deficit,-out_next,-cut_increase" }), false);
  assert.equal(personSeesDeficits_({ role: "courier", notify: "+cut_deficit" }), true);
  assert.equal(personSeesDeficits_({ role: "manager", notify: "-wh_buy" }), false);
  assert.match(peopleSrc, /personSeesDeficits/);
  assert.match(peopleSrc, /не всем подряд/);
});

test("GB-39 п.15: нет кнопки Синхронизировать с листом / p-resync", () => {
  assert.equal(/data-act="p-resync"/.test(peopleSrc), false);
  assert.equal(/data-act="p-resync"/.test(appSrc), false);
  assert.equal(/forceWeekD1Resync/.test(peopleSrc), false);
  assert.equal(/act === "p-resync"/.test(peopleSrc), false);
  assert.match(appSrc, /GB-39 п\.15/);
  assert.match(peopleSrc, /GB-39 п\.15/);
});
