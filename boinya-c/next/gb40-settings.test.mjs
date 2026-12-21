/* GB-40: Настройки — created_by, owner-only warehouses/req, единый запасной текст реквизитов. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const week = require("./week-logic.js");
const here = path.dirname(fileURLToPath(import.meta.url));
const workerSrc = fs.readFileSync(path.resolve(here, "../proxy/worker.js"), "utf8");
const peopleSrc = fs.readFileSync(path.resolve(here, "people.js"), "utf8");
const productionSrc = fs.readFileSync(path.resolve(here, "production.js"), "utf8");

const FULL_FALLBACK =
  "Здравствуйте! К оплате {amount} BYN.\n\nРеквизиты для оплаты:\n[укажите реквизиты в Настройках]";

test("GB-40 п.7: saveWarehouse_ created_by из actor.tid / _actorTid", () => {
  assert.match(workerSrc, /async function saveWarehouse_\(params, actor, env\)/);
  assert.match(workerSrc, /GB-40 п\.7/);
  assert.match(
    workerSrc,
    /actor && \(actor\.tid \|\| actor\.telegramId\)[\s\S]{0,120}_actorTid \|\| params\.actorId \|\| params\.telegramId/
  );
  /* resolveActor_ отдаёт tid — это канон идентификатора */
  assert.match(workerSrc, /return \{\s*tid:\s*tid,/);
});

test("GB-40 п.9: deleteWarehouse_ / setDepartureWarehouse_ — actor + owner check", () => {
  assert.match(workerSrc, /deleteWarehouse_\(params, env, actor\)/);
  assert.match(workerSrc, /setDepartureWarehouse_\(params, env, actor\)/);
  assert.match(workerSrc, /return deleteWarehouse_\(params, env, actor\)/);
  assert.match(workerSrc, /return setDepartureWarehouse_\(params, env, actor\)/);
  assert.match(workerSrc, /GB-40 п\.9/);
  const delFn = workerSrc.match(
    /async function deleteWarehouse_\(params, env, actor\) \{[\s\S]{0,400}?if \(!\(actor && \(actor\.isOwner \|\| actor\.role === "owner"\)\)\)/
  );
  const depFn = workerSrc.match(
    /async function setDepartureWarehouse_\(params, env, actor\) \{[\s\S]{0,400}?if \(!\(actor && \(actor\.isOwner \|\| actor\.role === "owner"\)\)\)/
  );
  assert.ok(delFn, "deleteWarehouse_ проверяет владельца внутри");
  assert.ok(depFn, "setDepartureWarehouse_ проверяет владельца внутри");
});

test("GB-40 п.11: savePayRequisitesTemplate_ только owner (+ AUTH_OWNER_RE)", () => {
  assert.match(workerSrc, /savePayRequisitesTemplate/);
  assert.match(workerSrc, /AUTH_OWNER_RE[\s\S]{0,800}?savePayRequisitesTemplate/);
  assert.match(workerSrc, /GB-40 п\.11/);
  const fn = workerSrc.match(
    /async function savePayRequisitesTemplate_\(params, actor, env\) \{[\s\S]{0,500}?if \(!\(actor && \(actor\.isOwner \|\| actor\.role === "owner"\)\)\)/
  );
  assert.ok(fn, "внутри функции — только owner");
  assert.doesNotMatch(
    workerSrc,
    /async function savePayRequisitesTemplate_\(params, actor, env\) \{[\s\S]{0,300}actor\.role === "manager"/
  );
});

test("GB-40 п.12: единый запасной текст реквизитов (worker / week-logic / фронт)", () => {
  assert.equal(week.defaultPayRequisitesTemplate(), FULL_FALLBACK);
  assert.match(workerSrc, /\[укажите реквизиты в Настройках\]/);
  assert.match(peopleSrc, /GB-40 п\.12/);
  assert.match(productionSrc, /GB-40 п\.12/);
  /* В исходниках \n экранированы — ищем тот же литерал, что в worker. */
  const lit =
    'Здравствуйте! К оплате {amount} BYN.\\n\\nРеквизиты для оплаты:\\n[укажите реквизиты в Настройках]';
  assert.ok(peopleSrc.includes(lit), "people.js запасной = полный");
  assert.ok(productionSrc.includes(lit), "production.js запасной = полный");
  assert.doesNotMatch(
    peopleSrc,
    /:\s*"Здравствуйте! К оплате \{amount\} BYN\.";/
  );
  assert.doesNotMatch(
    productionSrc,
    /:\s*"Здравствуйте! К оплате \{amount\} BYN\.";/
  );
});
