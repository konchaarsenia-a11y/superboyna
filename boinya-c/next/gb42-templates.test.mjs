/* GB-42: Шаблоны — права UI, delete без retry, listTemplates canon, b64, validation. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const templatesSrc = fs.readFileSync(path.resolve(here, "templates.js"), "utf8");
const peopleSrc = fs.readFileSync(path.resolve(here, "people.js"), "utf8");
const workerSrc = fs.readFileSync(path.resolve(here, "../proxy/worker.js"), "utf8");

test("GB-42 п.3: скрыть Изменить/Удалить без texts; подпись Ещё ▸ Шаблоны", () => {
  assert.match(templatesSrc, /function canEditTemplates\(\)/);
  assert.match(templatesSrc, /templatesScreen\.texts/);
  assert.match(templatesSrc, /orderScreen/);
  assert.match(templatesSrc, /canEditTemplates\(\)/);
  assert.match(templatesSrc, /GB-42 п\.3/);
  assert.match(peopleSrc, /Ещё ▸ Шаблоны/);
  assert.doesNotMatch(peopleSrc, /\["templatesScreen",\s*"Заказы ▸ Шаблоны"\]/);
});

test("GB-42 п.6: deleteTemplate без повторного запроса без telegramId", () => {
  assert.match(templatesSrc, /GB-42 п\.6/);
  assert.match(templatesSrc, /action: "deleteTemplate"/);
  const delFn = templatesSrc.match(/async function del\(i\) \{[\s\S]*?^  \}/m);
  assert.ok(delFn, "del() найден");
  assert.doesNotMatch(
    delFn[0],
    /deleteTemplate[\s\S]{0,200}forbidden[\s\S]{0,200}deleteTemplate/
  );
  assert.equal(
    (delFn[0].match(/action:\s*"deleteTemplate"/g) || []).length,
    1,
    "ровно один вызов deleteTemplate"
  );
});

test("GB-42 п.9: decodeUtf8B64_ для titleB64/bodyB64 в mutateTemplates_", () => {
  assert.match(workerSrc, /function decodeUtf8B64_/);
  assert.match(workerSrc, /GB-42 п\.9/);
  assert.match(workerSrc, /params\.titleB64/);
  assert.match(workerSrc, /params\.bodyB64/);
  assert.match(workerSrc, /TextDecoder\("utf-8"\)/);
  const mut = workerSrc.match(/async function mutateTemplates_\([\s\S]*?^async function /m);
  assert.ok(mut, "mutateTemplates_ найден");
  assert.match(mut[0], /decodeUtf8B64_\(params\.titleB64\)/);
  assert.match(mut[0], /decodeUtf8B64_\(params\.bodyB64\)/);
});

test("GB-42 п.10/11/16/19: единый ключ listTemplates + фильтр kind", () => {
  assert.match(workerSrc, /async function listTemplatesSnap_/);
  assert.match(workerSrc, /GB-42 п\.10/);
  assert.match(workerSrc, /const snapKey = "listTemplates"/);
  assert.match(workerSrc, /listTemplates:survey/);
  assert.match(workerSrc, /GB-42 п\.19/);
  assert.match(workerSrc, /listTemplatesSnap_\(env, \{ kind: "survey" \}\)/);
  assert.match(workerSrc, /не писать в listTemplates:<kind>/);
  /* mutate больше не строит listTemplates: + kind как ключ записи */
  assert.doesNotMatch(
    workerSrc,
    /async function mutateTemplates_[\s\S]{0,200}listTemplates:" \+ String\(params\.kind\)/
  );
});

test("GB-42 п.13: валидация body / kind / лимитов", () => {
  assert.match(workerSrc, /GB-42 п\.13/);
  assert.match(workerSrc, /Пустой текст шаблона/);
  assert.match(workerSrc, /Недопустимый тип шаблона \(text\/survey\/product\)/);
  assert.match(workerSrc, /Название длиннее 200 символов/);
  assert.match(workerSrc, /Текст длиннее 8000 символов/);
});

test("GB-42 п.14: listTemplates без sandbox:true — source d1 + updatedAt", () => {
  assert.match(workerSrc, /GB-42 п\.14/);
  assert.match(workerSrc, /snapKey === "listTemplates"/);
  assert.match(workerSrc, /list\.source = "d1"/);
  assert.match(workerSrc, /list\.updatedAt = new Date\(\)\.toISOString\(\)/);
  const upsert = workerSrc.match(/async function upsertInList_\([\s\S]*?^async function deleteFromList_/m);
  assert.ok(upsert);
  assert.match(upsert[0], /if \(snapKey === "listTemplates"\)/);
  assert.match(upsert[0], /delete list\.sandbox/);
});

test("GB-42 п.15: stage-N не импортирует listTemplates", () => {
  assert.match(workerSrc, /GB-42 п\.15/);
  const ensure = workerSrc.match(/async function stageNEnsure_\([\s\S]*?^function stageNDeferredText_/m);
  assert.ok(ensure, "stageNEnsure_ найден");
  assert.doesNotMatch(ensure[0], /await empty\("listTemplates"/);
  assert.doesNotMatch(ensure[0], /else if \(key === "listTemplates"\)/);
  assert.doesNotMatch(ensure[0], /putSnap_\(env, "listTemplates:survey"/);
});
