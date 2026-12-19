// Mini App texts, Ukrainian. Wording: docs/04-flows.md. Texts marked «own» are not in the document.
export const uk = {
  "shop.name": "Rosynka",

  // Bottom navigation (S-HOME)
  "tab.home": "Головна",
  "tab.catalog": "Каталог",
  "tab.mia": "Мія",
  "tab.cart": "Кошик",
  "tab.profile": "Профіль",

  // Onboarding (F-B1)
  "onb.skip": "Пропустити",
  "onb.next": "Далі",
  "onb.start": "Спробувати",
  "onb.1.title": "Каталог, як у великому магазині",
  "onb.1.text": "Фільтри за типом шкіри, варіанти об'єму, обране — без реєстрації.",
  "onb.2.title": "Мія підбере догляд",
  "onb.2.text": "AI-консультантка знає кожен засіб і кладе його в кошик одним дотиком.",
  "onb.3.title": "Оплата й доставка за хвилину",
  "onb.3.text": "Карткою або при отриманні, Нова пошта, статус замовлення — у чаті.",

  // Home (F-B2)
  "home.search": "Пошук засобів",
  "home.mia": "Не знаєте, що обрати?",
  "mia.ask": "Запитати Мію",
  "home.categories": "Категорії",
  "home.hits": "Хіти продажів",
  "home.fresh": "Новинки",
  "home.all": "Усі", // own (board Forest)

  // Search
  "search.recent": "Недавні запити",
  "search.popular": "Популярне",
  "search.popular.1": "сироватка",
  "search.popular.2": "SPF",
  "search.popular.3": "суха шкіра",
  "search.found": "Знайдено {n}",
  "search.empty": "За запитом «{q}» нічого немає.",
  "search.empty.hint": "Опишіть Мії, що шукаєте, — вона підбере.",
  "search.clear": "Очистити", // own
  "mia.looking": "Шукаю: {q}",

  // Catalog
  "catalog.filters": "Фільтри",
  "catalog.filters.n": "Фільтри · {n}",
  "catalog.all": "Усі", // own
  "catalog.category": "Категорія",
  "catalog.skin": "Тип шкіри",
  "catalog.concern": "Проблема",
  "catalog.price": "Ціна",
  "catalog.price.from": "від", // own
  "catalog.price.to": "до", // own
  "catalog.in_stock": "Лише в наявності",
  "catalog.reset": "Скинути",
  "catalog.show.one": "Показати {n} товар",
  "catalog.show.few": "Показати {n} товари",
  "catalog.show.many": "Показати {n} товарів",
  "catalog.sort": "Сортування",
  "catalog.sort.popular": "Популярні",
  "catalog.sort.cheap": "Спершу дешевші",
  "catalog.sort.dear": "Спершу дорожчі",
  "catalog.sort.new": "Новинки",
  "catalog.empty": "Таких засобів немає.",
  "catalog.empty.hint": "Змініть фільтри або запитайте Мію.",

  "skin.dry": "Суха",
  "skin.normal": "Нормальна",
  "skin.combination": "Комбінована",
  "skin.oily": "Жирна",
  "skin.sensitive": "Чутлива",
  "concern.dehydration": "Зневоднення",
  "concern.dryness": "Сухість і лущення",
  "concern.redness": "Почервоніння",
  "concern.breakouts": "Висипання",
  "concern.pores": "Розширені пори",
  "concern.dullness": "Тьмяність",
  "concern.pigmentation": "Пігментація",
  "concern.wrinkles": "Зморшки",
  "concern.puffiness": "Набряки під очима",

  // Product
  "badge.hit": "Хіт",
  "badge.new": "Новинка",
  "badge.sale": "−{p}%",
  "product.sold_out": "Закінчився",
  "product.none": "Немає",
  "product.size": "Об'єм",
  "product.in_stock": "Є в наявності",
  "product.low": "Залишилось {n}",
  "product.per_ml": "{price} / 100 мл",
  "product.per_g": "{price} / 100 г",
  "product.free_delivery": "Безкоштовна доставка від {threshold}",
  "product.returns": "Повернення протягом 14 днів, якщо упаковка не відкрита",
  "product.terms": "Умови",
  "product.terms.text": "Косметику належної якості можна повернути протягом 14 днів, якщо упаковка не відкрита і є підтвердження покупки. Якщо товар пошкоджений або не той — напишіть нам, ми замінимо його або повернемо гроші.", // own, by 08-payments
  "product.desc": "Опис",
  "product.usage": "Як застосовувати",
  "product.ingredients": "Ключові компоненти",
  "product.cautions": "Застереження",
  "product.ask": "Запитати Мію про цей засіб",
  "product.similar": "Вам може сподобатись",
  "product.add": "Додати в кошик · {price}",
  "product.in_cart": "У кошику · Перейти",
  "product.alternative": "Підібрати аналог з Мією",
  "product.photo": "Фото {n}", // own, for screen readers
  "toast.added": "Додано в кошик",
  "toast.fav_on": "Додано в обране",
  "toast.fav_off": "Прибрано з обраного",
  "a11y.add": "Додати в кошик: {name}",
  "a11y.more": "Більше",
  "a11y.less": "Менше",
  "a11y.remove": "Прибрати: {name}",
  "a11y.fav": "Обране",
  "a11y.close": "Закрити",
  "stepper.max": "Більше немає",

  // Favorites
  "fav.title": "Обране",
  "fav.empty": "В обраному поки порожньо", // own
  "fav.empty.hint": "Торкніться серця на сторінці товару — і він збережеться тут.", // own
  "fav.empty.button": "До каталогу", // own

  // Cart (F-B3)
  "cart.title": "Кошик",
  "cart.title.n": "Кошик · {n}",
  "cart.empty": "Кошик порожній.",
  "cart.empty.hint": "Зазирніть у хіти або запитайте Мію.",
  "cart.to_hits": "До хітів",
  "cart.removed": "Товар прибрано",
  "cart.undo": "Повернути",
  "cart.remove": "Прибрати",
  "cart.gone": "Більше не продається",
  "cart.short": "Залишилось {n}",
  "cart.promo": "Промокод",
  "cart.promo.apply": "Застосувати", // own
  "cart.promo.ok": "Промокод {code}: −{discount}",
  "cart.promo.replaced": "Замінено на {code}",
  "cart.items": "Товари",
  "cart.discount": "Знижка",
  "cart.delivery": "Доставка",
  "cart.total": "До сплати",
  "cart.delivery.free": "Безкоштовно",
  "cart.delivery.rates": "За тарифами Нової пошти",
  "cart.to_free": "До безкоштовної доставки ще {amount}",
  "cart.unpaid.hold": "Товари з кошика зарезервовано для вас ще на {time}.", // own
  "cart.unpaid.back": "Змінити замовлення", // own
  "cart.checkout": "Оформити · {total}",

  "promo.not_found": "Такого промокоду немає. Перевірте написання.",
  "promo.expired": "Строк дії промокоду минув {date}.",
  "promo.min_total": "Промокод діє від {min}. Додайте товарів ще на {amount}.",
  "promo.category": "Промокод діє лише на «{category}».",
  "promo.already_used": "Ви вже використали цей промокод.",
  "promo.exhausted": "Цей промокод уже закінчився.",
  "promo.inactive": "Промокод зараз не діє.",

  // Checkout (F-B4)
  "co.title": "Оформлення",
  "co.contact": "Контакт",
  "co.name": "Ім'я та прізвище",
  "co.phone": "Телефон",
  "co.phone.take": "Взяти номер з Telegram",
  "co.phone.why": "Потрібен, щоб Нова пошта надіслала SMS про посилку.",
  "co.delivery": "Доставка",
  "co.np": "Нова пошта",
  "co.pickup": "Самовивіз",
  "co.city": "Місто",
  "co.warehouse": "Відділення або поштомат",
  "co.search_hint": "Почніть вводити назву або номер",
  "co.pickup.text": "{pickup_address} · {pickup_hours}. Зберігаємо 3 дні.",
  "co.eta": "Отримаєте орієнтовно {date_from}–{date_to}",
  "co.last_time": "Як минулого разу",
  "co.payment": "Оплата",
  "co.online": "Карткою онлайн",
  "co.online.hint": "Apple Pay, Google Pay",
  "co.cod": "При отриманні",
  "co.cod.fee": "Нова пошта бере комісію за накладений платіж.",
  "co.comment.add": "+ Додати коментар",
  "co.comment": "Коментар",
  "co.required": "обов'язково",
  "co.optional": "необов'язково",
  "co.sum.one": "{n} товар",
  "co.sum.few": "{n} товари",
  "co.sum.many": "{n} товарів",
  "co.terms": "Оформлюючи замовлення, ви погоджуєтесь з умовами магазину.",
  "co.pay": "Оплатити · {total}",
  "co.place": "Підтвердити замовлення",
  "co.demo": "Демо: оплата тестова, гроші не списуються.",
  "co.locker": "поштомат", // own
  "co.weight": "до {n} кг", // own
  "co.no_match": "Нічого не знайдено. Спробуйте інакше.", // own
  "co.manual": "Вписати вручну", // own
  "co.err.name": "Вкажіть ім'я та прізвище — так, як у документі.",
  "co.err.phone": "Номер має бути у форматі +380 XX XXX XX XX.",
  "co.err.city": "Оберіть місто зі списку.",
  "co.err.warehouse": "Оберіть відділення зі списку.",
  "co.np_down": "Пошук відділень тимчасово недоступний. Впишіть місто й номер відділення вручну — менеджер перевірить.",

  // Dialogs E-01…E-03
  "dlg.sold_out.title": "{product} щойно закінчився.",
  "dlg.sold_out.text": "Приберемо його з замовлення? Мія може підібрати аналог.",
  "dlg.sold_out.ok": "Прибрати й продовжити",
  "dlg.sold_out.mia": "Підібрати аналог",
  "dlg.short.title": "Залишилось лише {n} шт. {product}.",
  "dlg.short.text": "Замовити {n}?",
  "dlg.short.ok": "Так",
  "dlg.price.title": "Ціна змінилась",
  "dlg.price.item": "{product} — було {old}, тепер {new}.",
  "dlg.new_total": "Нова сума: {total}.",
  "dlg.price.ok": "Продовжити",
  "dlg.price.back": "Назад до кошика",
  "dlg.promo.title": "Промокод {code} більше не діє",
  "dlg.promo.ok": "Продовжити без нього",
  "dlg.promo.back": "Назад",

  // After the order (F-B5)
  "ok.title": "Дякуємо! Замовлення {order_no} прийнято",
  "ok.cod": "Менеджер підтвердить замовлення найближчим часом. Оплатите при отриманні.",
  "ok.online": "Оплату отримано. Ми напишемо в чат, щойно відправимо посилку.",
  "ok.details": "Деталі замовлення",
  "ok.continue": "Продовжити покупки",

  // Orders (F-B7)
  "orders.title": "Мої замовлення",
  "orders.empty": "Замовлень ще немає.",
  "orders.empty.hint": "Почніть з хітів — їх обирають найчастіше.",
  "order.no": "№\u00a0{no}",
  "order.title": "Замовлення №\u00a0{no}", // own
  "status.pending_payment": "Очікує оплати",
  "status.new": "Прийнято",
  "status.confirmed": "Підтверджено",
  "status.shipped": "В дорозі",
  "status.completed": "Виконано",
  "status.cancelled": "Скасовано",
  "status.expired": "Час оплати минув",
  "step.placed": "Оформлено",
  "step.paid": "Оплачено",
  "step.confirmed": "Підтверджено",
  "step.shipped": "Відправлено",
  "step.completed": "Отримано",
  "order.ttn": "ТТН {ttn}",
  "order.copy": "Скопіювати",
  "order.copied": "Скопійовано", // own
  "order.recipient": "Отримувач", // own
  "order.pay_cod": "При отриманні",
  "order.pay_online": "Карткою онлайн",
  "order.cancel": "Скасувати замовлення",
  "order.again": "Повторити замовлення",
  "order.question": "Питання щодо замовлення",
  "order.about": "Замовлення {order_no}", // own: what Mia is asked about
  "order.cancel.title": "Скасувати замовлення {order_no}?",
  "order.cancel.yes": "Так, скасувати",
  "order.cancel.no": "Ні",
  "order.locked": "Замовлення вже готують. Щоб скасувати — напишіть менеджеру.",
  "order.write": "Написати менеджеру",
  "reorder.added": "Додано {n} з {m}.",
  "reorder.sold_out": "{product} закінчився",
  "reorder.price": "ціна {product} змінилась: {old} → {new}",

  // Profile (F-B9)
  "profile.orders": "Мої замовлення",
  "profile.favorites": "Обране",
  "profile.lang": "Мова",
  "profile.news": "Новини магазину",
  "profile.about": "Про магазин",
  "profile.dev": "Хочете такий магазин?",
  "profile.dev.text": "Цей магазин — демо Telegram-магазину з AI-консультантом. Такий самий можна запустити для вашого бізнесу: ваші товари, оплата, доставка, база знань.",
  "profile.dev.write": "Написати розробнику",
  "lang.uk": "Українська",
  "lang.en": "English",
  "about.hours": "Менеджер на зв'язку", // own
  "about.pickup": "Самовивіз",

  // Mia: the chat itself comes later
  "mia.title": "Мія · AI-консультантка",
  "mia.soon": "Чат з Мією скоро відкриється тут.", // own, temporary (stage 8)
  "mia.soon.hint": "А поки загляньте в каталог: пошук розуміє тип шкіри, проблему й компоненти.", // own, temporary
  "mia.to_catalog": "До каталогу",

  // S-PAY-WAIT, S-PAY-FAIL, D-DEMO-PAY (F-B5, E-04)
  "pay.demo.title": "Демо-оплата",
  "pay.demo.text": "Гроші не списуються. На сторінці оплати введіть тестову картку: {test_card_hint}",
  "pay.demo.ok": "Перейти до оплати",
  "pay.demo.cancel": "Скасувати",
  "pay.wait.title": "Чекаємо підтвердження оплати",
  "pay.wait.text": "Зазвичай це кілька секунд. Можна закрити застосунок — ми напишемо в чат.",
  "pay.hold": "Товари зарезервовано ще на {time}",
  "pay.reopen": "Відкрити сторінку оплати ще раз",
  "pay.change": "Змінити спосіб оплати",
  "pay.change.title": "Оплатити при отриманні?", // own
  "pay.change.text": "Замовлення {order_no} лишиться таким самим, а сторінку оплати карткою ми закриємо.", // own
  "pay.fail.title": "Оплата не пройшла.",
  "pay.fail.hold": "Товари ще зарезервовано {time}.",
  "pay.fail.funds": "Недостатньо коштів.",
  "pay.fail.declined": "Банк відхилив платіж.",
  "pay.fail.cancelled": "Ви скасували оплату.",
  "pay.fail.page": "Платіжна сторінка не відповіла.",
  "pay.cod": "Оплатити при отриманні",
  "pay.expired.title": "Час оплати минув",
  "pay.expired.text": "Товари повернулися в кошик — оформити можна знову.",
  "pay.expired.button": "Оформити знову",
  "order.pay": "Оплатити · {total}",
  "order.cancel.short": "Скасувати",
  "order.cancel.money": "Гроші повернуться на картку протягом 1–3 робочих днів.",

  // Admin: entry, navigation, home (F-A1)
  "profile.admin": "Адмінка",
  "profile.admin.demo": "Увійти як адмін (демо)",
  "adm.tab.orders": "Замовлення",
  "adm.tab.stock": "Залишки",
  "adm.tab.more": "Ще", // own (05-design §5.2)
  "adm.demo.as": "Демо · Ви дивитесь як:",
  "adm.role.buyer": "Покупець",
  "adm.role.owner": "Власник",
  "adm.role.manager": "Менеджер",
  "adm.demo.now": "Тепер ви {role}. Бачите те, що бачить {role} магазину.",
  "adm.hello.morning": "Доброго ранку, {first_name}",
  "adm.hello.day": "Доброго дня, {first_name}",
  "adm.hello.evening": "Доброго вечора, {first_name}",
  "adm.waiting": "Чекає на вас",
  "adm.waiting.orders": "Нові замовлення",
  "adm.waiting.questions": "Питання від покупців",
  "adm.waiting.low": "Закінчуються",
  "adm.today": "Сьогодні",
  "adm.today.orders": "Замовлень",
  "adm.today.revenue": "Виручка",
  "adm.today.average": "Середній чек",
  "adm.to_shop": "Перейти в магазин", // own
  "adm.mia.soon": "Діалоги покупців з Мією з'являться тут.", // own, temporary (stage 7)
  "adm.mia.soon.hint": "Поки що Мія ще не відповідає покупцям.", // own, temporary

  // Admin: orders (F-A2)
  "adm.orders.search": "Номер, ім'я або телефон",
  "adm.orders.new": "Нові",
  "adm.orders.confirmed": "Підтверджені",
  "adm.orders.shipped": "Відправлені",
  "adm.orders.completed": "Виконані",
  "adm.orders.cancelled": "Скасовані",
  "adm.orders.pending_payment": "Очікують оплати",
  "adm.empty": "Тут поки порожньо",
  "adm.more": "Показати ще", // own
  "adm.order.write": "Написати",
  "adm.order.call": "Подзвонити",
  "adm.order.history": "Історія", // own
  "adm.order.unpaid": "ще не оплачено", // own
  "adm.order.reason": "Причина: {reason}",
  "adm.order.moved": "Статус змінено",
  "adm.do.confirm": "Підтвердити",
  "adm.do.ship": "Відправити",
  "adm.do.ready": "Готово до видачі",
  "adm.do.complete": "Позначити виконаним",
  "adm.ship.ttn": "Номер ТТН",
  "adm.ship.bad": "ТТН Нової пошти має 14 цифр",
  "adm.ship.hint": "{n} з 14 цифр", // own
  "adm.tell_buyer": "Покупець отримає повідомлення.",
  "adm.cancel.why": "Причина скасування", // own
  "adm.cancel.other": "Напишіть причину", // own
  "adm.cancel.money": "Гроші {total} повернуться покупцю автоматично.",
  "adm.reason.request": "На прохання покупця", // own: the buyer reads «на ваше прохання»
  "adm.reason.out_of_stock": "Товару немає в наявності",
  "adm.reason.no_contact": "Не вдалося зв'язатися",
  "adm.reason.other": "Інше",
  "adm.refund.pending": "Гроші повертаються покупцю", // own
  "adm.refund.done": "Гроші повернуто покупцю", // own
  "adm.refund.failed": "Не вдалося повернути гроші. Зробіть повернення вручну в кабінеті monobank.",

  // Admin: stock (F-A4)
  "adm.stock.all": "Усі",
  "adm.stock.low": "Закінчуються (≤ 3)",
  "adm.stock.sold_out": "Закінчились",
  "adm.stock.reserved": "у резерві {n}",
  "adm.stock.hidden": "приховано", // own
  "adm.stock.is.low": "Закінчується", // own
  "adm.stock.is.sold_out": "Закінчився", // own
  "adm.stock.saved": "Залишок оновлено",
  "adm.stock.reserve": "У резерві {n} шт. — менше поставити не можна.", // own

  // Errors (§7) and states
  "err.generic": "Щось пішло не так. Спробуйте ще раз.",
  "err.retry": "Спробувати ще раз",
  "err.load": "Не вдалося завантажити. Перевірте інтернет.",
  "err.refresh": "Оновити",
  "err.no_access": "Цей розділ доступний лише команді магазину.",
  "err.owner_only": "Цей розділ доступний лише власнику.",
  "err.rate": "Забагато дій за короткий час. Зачекайте хвилинку.",
  "err.not_found": "Такого товару або замовлення немає.",
  "err.home": "На головну",
  "err.offline": "Немає зв'язку. Повторимо, щойно інтернет повернеться.",
  "err.session": "Сесія застаріла. Відкрийте магазин ще раз із чату.",
  "err.close": "Закрити",
  "err.demo_full": "Демо сьогодні дуже популярне — вільні місця закінчились. Спробуйте завтра або напишіть розробнику, він покаже наживо.",
  "err.demo_limit": "На сьогодні змін у демо досить. Завтра можна продовжити, а переглядати магазин — будь-коли.", // own
  "err.out_of_stock": "Стільки вже немає — показуємо свіжий залишок.", // own
  "err.changed": "Дані щойно змінилися. Перевірте ще раз.", // own
  "err.validation": "Перевірте заповнені поля.", // own
} as const;

export type TextKey = keyof typeof uk;
