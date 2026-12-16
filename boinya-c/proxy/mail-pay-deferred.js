/**
 * t731: одна задача «Оплата почтой» на отправление; при срабатывании — всем notify-ids.
 * Вынесено из worker, чтобы тестировать без Telegram/D1.
 */

/** t731: стабильный id — повторный saveDeferred заменяет, не плодит _1/_2. */
function mailPayDeferredId_(token) {
  return ("mailpay_" + String(token || "").trim() + "_0").slice(0, 80);
}

/**
 * t731: кому слать при срабатывании.
 * Новые задачи (mailPayNotifyAll) → все текущие notifyIds.
 * Старые mailpay_<token>_1/_2 без флага → только свой target (не ломаем).
 */
function mailPayFireRecipients_(payload, item, notifyIds) {
  const p = payload || {};
  const fan =
    p.mailPayNotifyAll === true ||
    p.mailPayNotifyAll === 1 ||
    p.mailPayNotifyAll === "1";
  /* t731: mailPayNotifyIds в payload — только для preview/тестов (фейковые chat id). */
  const override = Array.isArray(p.mailPayNotifyIds) ? p.mailPayNotifyIds : null;
  const pool = override && override.length ? override : notifyIds;
  if (fan && Array.isArray(pool) && pool.length) {
    const out = [];
    const seen = Object.create(null);
    for (let i = 0; i < pool.length; i++) {
      const id = String(pool[i] || "").trim();
      if (!id || seen[id]) continue;
      seen[id] = true;
      out.push(id);
    }
    if (out.length) return out;
  }
  const one = String(
    p.targetTelegramId ||
      p.forTelegramId ||
      (item && (item.targetTelegramId || item.telegramId)) ||
      ""
  ).trim();
  return one ? [one] : [];
}

/**
 * t731: план одной deferred-задачи на отправление.
 * ids — mailTrackNotifyIds_; tid0 только якорь списка, рассылка при fire — всем.
 */
function buildMailPayOneTaskPlan_(opts) {
  opts = opts || {};
  const token = String(opts.token || "").trim();
  const ids = Array.isArray(opts.notifyIds) ? opts.notifyIds : [];
  const tid0 = ids.length ? String(ids[0] || "").trim() : "";
  const client = String(opts.client || "").trim();
  const track = String(opts.track || "").trim();
  const remindAt = Number(opts.remindAtMs) || 0;
  const payText =
    String(opts.payText || "").trim() ||
    ("Оплата почтой\nКлиент: " +
      (client || "—") +
      "\nТрек: " +
      track +
      "\nПрошло 2 дня. Клиент оплатил?");
  const id = mailPayDeferredId_(token);
  const payload = {
    mode: "remind",
    title: payText,
    remindAtMs: remindAt,
    targetTelegramId: tid0,
    forTelegramId: tid0,
    track: track,
    mailPayCheck: true,
    mailPayText: payText,
    mailTrackToken: token,
    /* t731: stageN шлёт всем mailTrackNotifyIds_, не только tid0 */
    mailPayNotifyAll: true,
    client: client,
    matchKey: String(opts.matchKey || "").trim(),
    dateIso: String(opts.dateIso || "").trim(),
    skipAck: "1"
  };
  return {
    id: id,
    telegramId: tid0,
    targetTelegramId: tid0,
    title: payText,
    client: client,
    remindAtMs: remindAt,
    payload: payload
  };
}

export { mailPayDeferredId_, mailPayFireRecipients_, buildMailPayOneTaskPlan_ };
