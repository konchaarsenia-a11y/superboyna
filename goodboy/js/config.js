/* Goodboy — изолированный клиент. Конвейер Бойни не трогаем. */
window.GB_CONFIG = {
  version: "0.5.0",
  /**
   * live = webhook Apps Script (только gb* → листы GB_*; CRM read-only).
   * До Deploy Code.gs с gb* — fallback на demo (fallbackDemoOnUnknown).
   * Конвейер Бойни (getClients/saveOrder/…) этим режимом не затрагивается.
   */
  mode: "live",
  /** Бойня C Worker (D1-primary gb*); не сырой /exec */
  webhookUrl: "https://boinya-c.konchaarsenia.workers.dev",
  /** Заявки «Хочу попробовать» — тот же Worker (submitGoodboyTry → D1 + GAS) */
  leadWebhookUrl: "https://boinya-c.konchaarsenia.workers.dev",
  contactEmail: "hello@goodboy.by",
  partnerSlugVarok: "varok",
  storageKey: "goodboy_v1",
  /**
   * Прайс подписки: рацион × объём (small 1,2 / regular 2,4 / large 3,6 кг).
   * Сейчас все линейки = 96 BYN на 2,4 кг, соседние ступени пропорционально.
   * Цифры менять только здесь.
   */
  prices: {
    anchor: { byn: 96, volume: "regular" },
    grid: {
      "Говядина + рубец": { small: 48, regular: 96, large: 144 },
      "Без курицы": { small: 48, regular: 96, large: 144 },
      "Рыба и рубец": { small: 48, regular: 96, large: 144 },
      "Сушёное ассорти": { small: 48, regular: 96, large: 144 }
    }
  },
  /** Товары с лендинга (index.html, набор). Цен в BYN на сайте нет — карточка показывает вес. */
  catalog: [
    { id: "lung", name: "Лёгкое говяжье", spec: "100 г", photo: "assets/shelf-pouches.jpg", focus: "22% 50%", href: "https://goodboy.by/subscription.html" },
    { id: "tripe", name: "Рубец", spec: "80 г", photo: "assets/shelf-pouches.jpg", focus: "55% 62%", href: "https://goodboy.by/subscription.html" },
    { id: "cod", name: "Треска сушёная", spec: "60 г", photo: "assets/shelf-pouches.jpg", focus: "78% 40%", href: "https://goodboy.by/subscription.html" }
  ],
  /** Не входить автоматически в демо — сначала экран входа */
  allowDemoFallback: false,
  /** Если live webhook ещё без gb* (старый Deploy) — откат на demo */
  fallbackDemoOnUnknown: true
};
