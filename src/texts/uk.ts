// Bot texts, Ukrainian. Keys and wording: docs/04-flows.md (MSG-START.text → "msg.start.text");
// BotFather texts: docs/03-brand.md §1. HTML parse mode: **bold** in the docs → <b>, _italic_ → <i>.

export const uk = {
  // Commands (04-flows §1)
  "cmd.start": "Почати",
  "menu.button": "Магазин",

  "cmd.shop": "Відкрити магазин",
  "cmd.orders": "Мої замовлення",
  "cmd.mia": "Запитати Мію",
  "cmd.help": "Допомога",
  "cmd.lang": "Мова / Language",
  "cmd.admin": "Адмінка",

  "msg.start_back.text": "З поверненням, {first_name}!",
  "msg.start_back.order": "Замовлення {order_no}: {status_short}.",
  "start.cart.one": "У кошику чекає {n} товар.",
  "start.cart.few": "У кошику чекають {n} товари.",
  "start.cart.many": "У кошику чекають {n} товарів.",
  "msg.shop.text": "Каталог, кошик і оформлення — в застосунку.",
  "btn.shop": "🛍 Відкрити магазин",
  "msg.orders.text": "Ваші замовлення й статуси доставки — тут.",
  "btn.orders": "📦 Мої замовлення",
  "btn.mia": "💧 Чат з Мією",
  "msg.help.text": "<b>{shop_name}</b> у Telegram.\n/shop — магазин\n/orders — мої замовлення\n/mia — запитати консультантку\n/lang — мова\nБудь-яке питання можна просто написати в чат — відповість Мія, AI-консультантка.",
  "btn.help": "🛍 Магазин",
  "msg.lang.text": "Оберіть мову:",
  "msg.lang_ok.text": "Готово, тепер українською.",
  "lang.uk": "Українська",
  "lang.en": "English",
  "demo.full": "Демо сьогодні дуже популярне — вільні місця закінчились. Спробуйте завтра або напишіть розробнику, він покаже наживо.",

  "order.no": "№ {no}",
  "order.item": "{name} × {qty}",
  "order.more.one": "… ще {n} товар",
  "order.more.few": "… ще {n} товари",
  "order.more.many": "… ще {n} товарів",
  "order.delivery.np": "Нова пошта: {city}, {warehouse}",
  "order.delivery.pickup": "Самовивіз: {pickup_address}",
  "order.open": "Відкрити замовлення",
  "order.status.pending_payment": "Очікує оплати",
  "order.status.new": "Прийнято",
  "order.status.confirmed": "Підтверджено",
  "order.status.shipped": "В дорозі",
  "order.status.completed": "Виконано",
  "order.status.cancelled": "Скасовано",
  "order.status.expired": "Час оплати минув",
  "msg.order_new_cod.title": "Замовлення {order_no} прийнято",
  "msg.order_new_cod.text": "Оплата при отриманні: {total}. Менеджер скоро підтвердить.",
  "msg.order_cancelled.title": "Замовлення {order_no} скасовано",
  "order.cancelled.reason": "Причина: {reason}.",
  "order.reason.request": "на ваше прохання",
  "adm.new_order.title": "Нове замовлення {order_no} · {total}",
  "msg.adm_new_order.cod": "💵 Оплата при отриманні — підтвердіть замовлення",
  "msg.adm_new_order.paid": "✅ Оплачено карткою",
  "msg.order_paid.title": "Замовлення {order_no} оплачено 💧",
  "order.news.paid": "Оплачено карткою: {total}",
  "msg.order_confirmed.title": "Замовлення {order_no} підтверджено",
  "msg.order_confirmed.text": "Готуємо до відправки.",
  "msg.order_shipped.title": "Посилка в дорозі 📦",
  "order.news.shipped": "ТТН: {ttn}",
  "msg.order_pickup_ready.title": "Замовлення {order_no} чекає на вас",
  "order.news.pickup_ready": "{pickup_address}, {pickup_hours}. Зберігаємо до {date}.",
  "msg.order_completed.title": "Замовлення {order_no} виконано ✨",
  "msg.order_completed.text": "Дякуємо, що обрали {shop_name}! Коли засоби закінчаться — повторіть замовлення в один дотик.",
  "msg.order_expired.title": "Час оплати замовлення {order_no} минув",
  "msg.order_expired.text": "Товари повернулися в кошик — оформити можна знову.",
  "msg.order_refunded.title": "Гроші за {order_no} повернуто",
  "msg.order_refunded.text": "{amount} повернуто на картку.",
  "msg.order_too_late.text": "Оплата за {order_no} надійшла, але товар уже закінчився. Ми повернули {total} на вашу картку.",
  "msg.order_cancelled.money": "Гроші повернуться на картку протягом 1–3 робочих днів.",
  "order.reason.out_of_stock": "товару немає в наявності",
  "order.reason.no_contact": "не вдалося зв'язатися",
  "order.reason.other": "інше: {text}",
  "order.again_button": "Повторити замовлення",
  "order.checkout_again": "Оформити знову",
  "msg.refund_failed.text": "⚠️ Не вдалося повернути {total} за {order_no}. Зробіть повернення вручну в кабінеті monobank.",
  "adm.mismatch": "⚠️ Банк повідомив про оплату {order_no} на іншу суму, ніж {total}. Замовлення не підтверджено — перевірте платіж у кабінеті monobank.",
  "pay.purpose": "Замовлення {order_no} у {shop_name}",
  "btn.adm_open": "Відкрити",
  "btn.adm_confirm": "✅ Підтвердити",
  "adm.confirmed_by": "Підтвердив {manager_name}, {time}",
  "adm.already": "Замовлення {order_no} вже має статус «{status}».",
  "order.track": "Відстежити",
  "msg.admin.text": "Ваш демо-магазин: замовлення, товари, статистика, база знань Мії. Змінюйте сміливо — ці дані бачите лише ви.",
  "btn.admin.demo": "⚙️ Увійти як адмін (демо)",
  "adm.enter.text": "Замовлення й залишки магазину — в адмінці.",
  "btn.admin": "⚙️ Відкрити адмінку",
  "msg.invite_ok.text": "Ви в команді <b>{shop_name}</b> як менеджер. Нові замовлення й питання покупців приходитимуть сюди.",
  "btn.news_off": "Відписатися від новин",
  "btn.news_on": "Підписатися знову",
  "msg.unsub.text": "Готово, новин більше не буде. Повідомлення про ваші замовлення приходитимуть як і раніше.",
  "news.on.text": "Готово, ви знову отримуватимете новини магазину.", // own

  "mia.chip.dry": "Підбери догляд для сухої шкіри",
  "mia.chip.pores": "Що допоможе з розширеними порами?",
  "mia.chip.delivery": "Скільки йде доставка?",
  "mia.chip.return": "Як повернути товар?",
  "mia.ready.dry": "У мене суха шкіра, що порадите?",
  "bot.mia.hello": "Привіт! Я Мія, AI-консультантка {shop_name} 💧 Допоможу підібрати догляд під вашу шкіру, розповім про доставку чи оплату. З чого почнемо?",
  "btn.ask_mia": "💧 Запитати Мію",
  "mia.refused": "Із цим я, на жаль, не допоможу — я знаюся лише на догляді за шкірою і нашому магазині. Можу підібрати засіб або розповісти про доставку?",
  "mia.unknown": "Точної відповіді в мене немає, а вигадувати не хочу. Передати питання менеджеру? Зазвичай відповідає протягом години в робочий час.",
  "mia.found": "Ось що є в магазині за вашим запитом. Ціна й наявність — на картках. Розповісти про якийсь засіб докладніше?", // own
  "mia.would_handover": "(Мія передала б цю розмову менеджеру.)", // own
  "msg.handover.text": "Передаю розмову менеджеру — він бачитиме все, про що ми говорили. Відповідь прийде сюди ж, зазвичай протягом години.",
  "msg.handover.closed": "Передаю розмову менеджеру. Зараз неробочий час, тож відповідь прийде {next_open} (з {open_time}).",
  "day.today": "сьогодні", // own
  "day.tomorrow": "завтра", // own
  "msg.human_joined.text": "👤 {manager_name} з {shop_name} на зв'язку.",
  "chat.manager": "{text}", // own
  "msg.back_to_ai.text": "Менеджер завершив розмову. Якщо будуть питання — пишіть, я на зв'язку 💧",
  "ai.back_late": "Вибачте, менеджер не встиг відповісти. Я знову на зв'язку — можу допомогти чи передати питання ще раз.",
  "msg.adm_handover.title": "<b>Покупець просить менеджера</b>",
  "adm.handover.quote": "<blockquote>{customer_name} · {lang}\n«{last_customer_messages}»</blockquote>",
  "adm.handover.mia": "Мія: «{ai_summary}»",
  "adm.handover.hint": "<i>Відповідайте на це повідомлення — покупець отримає відповідь від імені магазину.</i>",
  "btn.dialog": "Відкрити діалог",
  "btn.release": "Повернути Мії",
  "msg.adm_relay.text": "💬 {customer_name}: {text}",
  "msg.adm_sent.text": "Надіслано покупцю",
  "adm.app_only": "Покупець заблокував бота. Відповідь видно лише в чаті застосунку.", // own
  "adm.released": "Розмову повернуто Мії", // own
  "adm.released.before": "Розмова вже в Мії", // own
  "msg.ai_limit_user.text": "На сьогодні ліміт питань до Мії вичерпано. Менеджер із радістю відповість — покликати? Завтра я знову на зв'язку.",
  "msg.ai_limit_shop.text": "Зараз у мене забагато розмов. Передаю ваше питання менеджеру — відповідь прийде сюди.",
  "msg.ai_slow.text": "Ще трохи, збираю відповідь…",
  "msg.ai_fail.text": "Не вдалося відповісти — схоже, збій зв'язку. Спробуйте ще раз або покличте менеджера.",
  "btn.human": "👤 Покликати менеджера",
  "btn.add": "+ У кошик",
  "btn.more": "Детальніше",
  "btn.in_cart": "✓ У кошику · Оформити",
  "btn.show_all": "Показати всі {n}",
  "chat.added": "Додано в кошик", // own
  "chat.sold_out": "немає в наявності", // own
  "chat.left": "залишилось {n}", // own
  "chat.more_cards": "І ще товарів: {n}", // own
  "chat.text_only": "Поки що я розумію лише текст. Опишіть, будь ласка, словами.",
  "chat.too_fast": "Забагато повідомлень поспіль. Спробуйте за хвилину.", // own

  // Google Sheets (F-A10)
  "sheet.tab": "Замовлення",
  "sheet.id": "ID",
  "sheet.no": "Номер",
  "sheet.date": "Дата",
  "sheet.status": "Статус",
  "sheet.name": "Покупець",
  "sheet.phone": "Телефон",
  "sheet.items": "Товари",
  "sheet.total": "Сума",
  "sheet.discount": "Знижка",
  "sheet.promo": "Промокод",
  "sheet.delivery": "Доставка",
  "sheet.city": "Місто",
  "sheet.warehouse": "Відділення",
  "sheet.ttn": "ТТН",
  "sheet.payment": "Оплата",
  "sheet.comment": "Коментар",
  "sheet.status.pending_payment": "Очікує оплати",
  "sheet.status.new": "Прийнято",
  "sheet.status.confirmed": "Підтверджено",
  "sheet.status.shipped": "В дорозі",
  "sheet.status.completed": "Виконано",
  "sheet.status.cancelled": "Скасовано",
  "sheet.status.expired": "Час оплати минув",
  "sheet.buyer": "Покупець",
  "sheet.delivery.np": "Нова пошта",
  "sheet.delivery.pickup": "Самовивіз",
  "sheet.pay.cod": "При отриманні",
  "sheet.pay.paid": "Карткою, оплачено",
  "sheet.pay.none": "Карткою, не оплачено",
  "sheet.pay.refunded": "Гроші повернено",

  // MSG-CART-REMIND (F-B8)
  "cart.remind.text": "Ваш кошик чекає 💧\n{items}{more} — разом {total}.",
  "msg.cart_remind.free": "До безкоштовної доставки бракує лише {amount}.",
  "cart.remind.more": " та ще {n}",
  "cart.remind.off": "Добре, про кошик більше не нагадуватимемо. Повідомлення про ваші замовлення приходитимуть як і раніше.", // own
  "btn.checkout": "Оформити",
  "btn.remind_off": "Більше не нагадувати",

  // The developer's daily report (09-quality §5)
  "report.title": "Rosynka · звіт за {date}",
  "report.sandboxes": "Нових демо-магазинів: {n}",
  "report.orders": "Замовлень: {n}",
  "report.payments": "Оплат карткою: {n} на {amount}",
  "report.mia": "Питань до Мії: {n} · передано менеджеру: {handed} · без відповіді: {unknown}",
  "report.neurons": "Нейрони: {n} ({pct}% денного запасу)",
  "report.d1": "База: записано {written} ({written_pct}%), прочитано {read} ({read_pct}%)",
  "report.d1_off": "База: немає ключа CF_ANALYTICS_TOKEN, ліміти не видно",
  "report.d1_fail": "База: Cloudflare не відповів",
  "report.errors": "Помилок у журналі: {n}",

  // MSG-DEV (F-D4)
  "msg.dev.text":
    "Цей магазин — демо Telegram-магазину з AI-консультантом. Такий самий можна запустити для вашого бізнесу: ваші товари, оплата, доставка, база знань.\nНапишіть розробнику — обговоримо задачу.",
  "btn.dev": "💬 Хочу такий магазин",
  "btn.dev_write": "✉️ Написати розробнику",

  "err.invite": "Запрошення недійсне або вже використане. Попросіть нове у власника.",
  "err.no_access": "Цей розділ доступний лише команді магазину.",
  "demo.manager": "<i>Демо: так отримає менеджер магазину.</i>",

  // MSG-START (F-B1)
  "msg.start.text":
    "Привіт, {first_name}! Це <b>{shop_name}</b> — догляд за шкірою в Telegram 💧\nОберіть засоби самі або запитайте Мію, нашу AI-консультантку: вона підбере догляд під вашу шкіру за хвилину.",
  "msg.start.demo": "<i>Це демо-магазин: оплата тестова, гроші не списуються. Спробуйте купити, поставити питання Мії й зазирнути в адмінку.</i>",
  "msg.start.shop": "🛍 Відкрити магазин",

  // GET /pay/return (08-payments)
  "pay.return.title": "Перевіряємо оплату",
  "pay.return.text": "Поверніться в Telegram",
  "pay.return.button": "Відкрити Telegram",

  // BotFather (03-brand §1)
  "bot.name": "Rosynka — догляд за шкірою",
  "bot.about": "Догляд за шкірою в Telegram: каталог, AI-консультантка Мія, оплата й доставка Новою поштою.",
  "bot.description":
    "Підберемо догляд під вашу шкіру за хвилину. Запитайте Мію — AI-консультантку, яка знає кожен засіб у каталозі, — або оберіть самі. Оплата карткою чи при отриманні, доставка Новою поштою, статус замовлення — прямо в чаті. Це демо-магазин: оплата тестова, гроші не списуються.",
} as const;

export type TextKey = keyof typeof uk;
