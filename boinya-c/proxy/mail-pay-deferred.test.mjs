/**
 * t731: одно отправление почтой → одна задача mailpay_<token>_0;
 * при fire с mailPayNotifyAll — всем recipients.
 */
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  mailPayDeferredId_,
  mailPayFireRecipients_,
  buildMailPayOneTaskPlan_
} from "./mail-pay-deferred.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerSrc = fs.readFileSync(path.join(here, "worker.js"), "utf8");

const RECIPS = ["762080386", "827494606", "8971437538"];

test("t731: mailPayDeferredId_ всегда _0", () => {
  assert.equal(mailPayDeferredId_("abcTok12"), "mailpay_abcTok12_0");
  assert.equal(mailPayDeferredId_("x"), "mailpay_x_0");
});

test("t731: одно отправление → один план / один id (не N задач)", () => {
  const plan = buildMailPayOneTaskPlan_({
    token: "tokTest1",
    notifyIds: RECIPS,
    client: "zzz_test_mail",
    track: "BY123",
    matchKey: "ZZZ_TEST_MAIL",
    dateIso: "2026-12-16",
    remindAtMs: 1_700_000_000_000,
    payText: "Оплата почтой\nКлиент: zzz_test_mail\nТрек: BY123\nПрошло 2 дня. Клиент оплатил?"
  });
  assert.equal(plan.id, "mailpay_tokTest1_0");
  assert.equal(plan.payload.mailPayNotifyAll, true);
  assert.equal(plan.payload.mailPayCheck, true);
  assert.equal(plan.payload.mailTrackToken, "tokTest1");
  assert.equal(plan.telegramId, RECIPS[0]);
  // повторный план с тем же token — тот же id (saveDeferred заменит, не добавит)
  const again = buildMailPayOneTaskPlan_({
    token: "tokTest1",
    notifyIds: RECIPS,
    client: "zzz_test_mail",
    track: "BY123",
    remindAtMs: 1_700_000_000_100
  });
  assert.equal(again.id, plan.id);
});

test("t731: fire с mailPayNotifyAll шлёт всем; без флага — только target", () => {
  const all = mailPayFireRecipients_(
    { mailPayNotifyAll: true, targetTelegramId: RECIPS[0] },
    { id: "mailpay_tok_0" },
    RECIPS
  );
  assert.deepEqual(all, RECIPS);

  const legacy = mailPayFireRecipients_(
    { mailPayCheck: true, targetTelegramId: RECIPS[1] },
    { id: "mailpay_tok_1", targetTelegramId: RECIPS[1] },
    RECIPS
  );
  assert.deepEqual(legacy, [RECIPS[1]]);

  const legacy2 = mailPayFireRecipients_(
    { mailPayCheck: true, targetTelegramId: RECIPS[2] },
    { id: "mailpay_tok_2" },
    RECIPS
  );
  assert.deepEqual(legacy2, [RECIPS[2]]);

  // preview override: фейковые id, не трогаем живых людей
  const fake = ["900001731", "900002731", "900003731"];
  const ov = mailPayFireRecipients_(
    { mailPayNotifyAll: true, mailPayNotifyIds: fake, targetTelegramId: fake[0] },
    { id: "mailpay_tok_0" },
    RECIPS
  );
  assert.deepEqual(ov, fake);
});

test("t731: симуляция listDeferred — 3 recipients → 1 open mailpay задача", () => {
  const plan = buildMailPayOneTaskPlan_({
    token: "shipOne",
    notifyIds: RECIPS,
    client: "zzz_t731",
    track: "TRK1",
    remindAtMs: Date.now() + 86400000
  });
  // как saveDeferredD1_: upsert by id
  let items = [];
  function upsert(item) {
    const ix = items.findIndex((it) => String(it.id) === item.id);
    if (ix >= 0) items[ix] = item;
    else items.unshift(item);
  }
  // раньше было 3 итерации — теперь один upsert, повтор не плодит
  upsert({ id: plan.id, status: "open", payload: plan.payload, title: plan.title });
  upsert({ id: plan.id, status: "open", payload: plan.payload, title: plan.title });
  upsert({ id: plan.id, status: "open", payload: plan.payload, title: plan.title });
  const openMail = items.filter(
    (it) =>
      String(it.status) === "open" &&
      String(it.id || "").indexOf("mailpay_shipOne_") === 0
  );
  assert.equal(openMail.length, 1);
  assert.equal(openMail[0].id, "mailpay_shipOne_0");
});

test("t731: worker wired (одна задача + fan-out)", () => {
  assert.match(workerSrc, /t731/);
  assert.match(workerSrc, /buildMailPayOneTaskPlan_/);
  assert.match(workerSrc, /mailPayFireRecipients_/);
  assert.match(workerSrc, /previewTestMailPayT731_/);
  // старый цикл mailpay_ + j убран из notifyMailTrackAndRemind_
  const notifyFn = workerSrc.match(
    /async function notifyMailTrackAndRemind_[\s\S]*?^async function telegramAnswerCallbackWorker_/m
  );
  assert.ok(notifyFn, "notifyMailTrackAndRemind_ found");
  assert.doesNotMatch(notifyFn[0], /mailpay_" \+ token \+ "_" \+ String\(j\)/);
  assert.match(notifyFn[0], /buildMailPayOneTaskPlan_/);
  const stageFn = workerSrc.match(/async function stageNDeferred_[\s\S]*?^async function stageNDeficit_/m);
  assert.ok(stageFn, "stageNDeferred_ found");
  assert.match(stageFn[0], /mailPayFireRecipients_/);
  assert.match(stageFn[0], /mailTrackNotifyIds_/);
});
