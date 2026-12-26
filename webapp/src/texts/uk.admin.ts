// Texts only the admin part shows, Ukrainian. Loaded with it (screens/admin/texts.ts). Texts marked «own» are not in the document.

export const ukAdmin = {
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
  "adm.stock.reserve": "У резерві {n} шт. — менше поставити не можна.", // own
  "adm.section": "Розділ", // own
  "adm.prod.count.one": "{n} товар", // own
  "adm.prod.count.few": "{n} товари", // own
  "adm.prod.count.many": "{n} товарів", // own
  "adm.prod.add": "Додати товар",
  "adm.prod.new": "Новий товар", // own
  "adm.prod.edit": "Товар", // own
  "adm.prod.search": "Назва товару", // own
  "adm.prod.all": "Усі",
  "adm.prod.stock": "{n} шт.",
  "adm.prod.from": "від {price}", // own
  "adm.prod.untranslated": "немає перекладу",
  "adm.prod.name": "Назва",
  "adm.prod.short": "Короткий опис",
  "adm.prod.desc": "Опис",
  "adm.prod.usage": "Як застосовувати",
  "adm.prod.cautions": "Застереження",
  "adm.prod.texts": "Тексти", // own
  "adm.prod.lang": "Мова текстів", // own
  "adm.prod.ingredients": "Компоненти",
  "adm.prod.ing.name": "Компонент", // own
  "adm.prod.ing.role": "Що робить", // own
  "adm.prod.ing.add": "Ще компонент", // own
  "adm.prod.props": "Властивості", // own
  "adm.prod.category": "Категорія",
  "adm.prod.skin": "Тип шкіри",
  "adm.prod.concerns": "Проблеми",
  "adm.prod.badges": "Позначки",
  "adm.prod.visible": "Показувати в магазині",
  "adm.prod.photos": "Фото",
  "adm.prod.photos.hint": "До 6. Утримайте й перетягніть, щоб змінити порядок. Перше — головне.", // own
  "adm.prod.photos.off": "Завантаження фото ще не підключено.", // own
  "adm.prod.photo.add": "Додати фото", // own
  "adm.prod.photo.n": "Фото {n}", // own
  "adm.prod.photo.main": "Зробити головним", // own
  "adm.prod.photo.remove": "Прибрати фото", // own
  "adm.prod.photo.uploading": "Завантажуємо… {p}%",
  "adm.prod.photo.big": "Фото більше 10 МБ — оберіть інше.",
  "adm.prod.photo.bad": "Це фото не відкривається — оберіть інше.", // own
  "adm.prod.photo.limit": "У демо можна завантажити 20 фото на день.", // own
  "adm.prod.variants": "Варіанти", // own
  "adm.prod.variant": "Варіант {n}",
  "adm.prod.variant.add": "Ще варіант",
  "adm.prod.variant.remove": "Прибрати варіант", // own
  "adm.prod.amount": "Об'єм",
  "adm.prod.unit": "Одиниця", // own
  "adm.prod.unit.ml": "мл", // own
  "adm.prod.unit.g": "г", // own
  "adm.prod.unit.pcs": "шт.", // own
  "adm.prod.price": "Ціна, ₴",
  "adm.prod.old": "Стара ціна, ₴",
  "adm.prod.left": "Залишок",
  "adm.prod.err.name": "Вкажіть назву українською",
  "adm.prod.err.amount": "Вкажіть об'єм цілим числом", // own
  "adm.prod.err.price": "Ціна має бути більшою за 0",
  "adm.prod.err.priceMax": "Найбільша ціна — 100 000 ₴", // own
  "adm.prod.err.oldPrice": "Стара ціна має бути більшою за нову",
  "adm.prod.err.oldPriceMax": "Найбільша ціна — 100 000 ₴", // own
  "adm.prod.old.hint": "Якщо знижки немає — очистіть це поле", // own
  "adm.prod.err.variant": "У неоплаченому замовленні є цей варіант — прибрати його поки не можна.", // own
  "adm.prod.err.none": "Спершу створіть категорію.", // own
  "adm.save": "Зберегти",
  "adm.leave": "Вийти без збереження?", // own
  "adm.leave.text": "Внесені зміни зникнуть.", // own
  "adm.leave.yes": "Вийти", // own
  "adm.leave.no": "Лишитись", // own
  "adm.stale": "Товар щойно змінився", // own
  "adm.stale.text": "Його зберегли на іншому пристрої, або хтось його щойно купив.", // own
  "adm.stale.fresh": "Показати свіжі дані", // own
  "adm.stale.stay": "Лишити мій текст", // own
  "adm.prod.hide": "Приховати «{name}» з магазину?",
  "adm.prod.hide.text": "Він зникне з каталогу й відповідей Мії, але лишиться в замовленнях.",
  "adm.prod.hide.yes": "Приховати", // own
  "adm.cat": "Категорії",
  "adm.cat.add": "Додати категорію", // own
  "adm.cat.new": "Нова категорія", // own
  "adm.cat.edit": "Категорія", // own
  "adm.cat.name_uk": "Назва українською", // own
  "adm.cat.name_en": "Назва англійською", // own
  "adm.cat.icon": "Іконка",
  "adm.cat.icon.n": "Іконка {n}", // own
  "adm.cat.up": "Вище: {name}", // own
  "adm.cat.down": "Нижче: {name}", // own
  "adm.cat.delete": "Видалити категорію", // own
  "adm.cat.busy": "Спершу перенесіть товари з цієї категорії",

  // Admin: settings and the team (F-A11)
  "adm.set": "Налаштування",
  "adm.set.shop": "Магазин",
  "adm.set.name": "Назва",
  "adm.set.desc_uk": "Опис українською", // own
  "adm.set.desc_en": "Опис англійською", // own
  "adm.set.contacts": "Контакти",
  "adm.set.phone": "Телефон", // own
  "adm.set.hours": "Графік роботи",
  "adm.set.from": "З", // own
  "adm.set.to": "До", // own
  "adm.set.pickup": "Самовивіз", // own
  "adm.set.pickup.on": "Покупці можуть забрати самі", // own
  "adm.set.addr_uk": "Адреса самовивозу українською", // own
  "adm.set.addr_en": "Адреса самовивозу англійською", // own
  "adm.set.rules": "Правила",
  "adm.set.free": "Безкоштовна доставка від, ₴",
  "adm.set.free.hint": "Порожньо — доставку завжди оплачує покупець.", // own
  "adm.set.cod": "Оплата при отриманні",
  "adm.set.remind": "Нагадування про кошик",
  "adm.set.mia": "Ліміт питань до Мії на добу",
  "adm.set.mia.hint": "На одного покупця, від 1 до 200.", // own
  "adm.set.bad.name": "Назва не може бути порожньою", // own
  "adm.set.bad.hours": "«До» має бути пізніше за «З»", // own
  "adm.set.bad.addr": "Вкажіть адресу", // own
  "adm.set.bad.number": "Перевірте число", // own
  "adm.team": "Команда",
  "adm.team.you": "це ви", // own
  "adm.team.invite": "Запросити менеджера",
  "adm.team.link": "Посилання діє 24 год і лише для однієї людини.",
  "adm.team.copy": "Скопіювати",
  "adm.team.copied": "Скопійовано", // own
  "adm.team.send": "Надіслати в Telegram", // own
  "adm.team.remove": "Вилучити",
  "adm.team.remove.q": "Вилучити {name} з команди?", // own
  "adm.team.demo": "У демо кожен має власний магазин, тому запросити когось не можна. Ролі можна приміряти перемикачем угорі.", // own

  // Admin: promo codes (F-A5)
  "adm.promo": "Промокоди",
  "adm.promo.add": "Новий промокод", // own
  "adm.promo.edit": "Промокод", // own
  "adm.promo.code": "Код",
  "adm.promo.type": "Тип",
  "adm.promo.percent": "Відсоток",
  "adm.promo.amount": "Сума",
  "adm.promo.value.percent": "Знижка, %", // own
  "adm.promo.value.amount": "Знижка, ₴", // own
  "adm.promo.min": "Мінімальна сума, ₴",
  "adm.promo.category": "Лише для категорії",
  "adm.promo.category.any": "Усі товари", // own
  "adm.promo.until": "Діє до",
  "adm.promo.limit": "Ліміт використань (загальний)",
  "adm.promo.once": "Один раз на покупця",
  "adm.promo.active": "Увімкнено",
  "adm.promo.off": "вимкнено", // own
  "adm.promo.over": "строк минув", // own
  "adm.promo.till": "до {date}", // own
  "adm.promo.from": "від {sum}", // own
  "adm.promo.used": "Використано {n} разів · замовлень на {sum}",
  "adm.promo.unused": "Ще не використовували", // own
  "adm.promo.bad.code": "Від 2 до 20 літер або цифр", // own
  "adm.promo.bad.taken": "Такий код уже є",
  "adm.promo.bad.percent": "Відсоток — від 1 до 90",
  "adm.promo.bad.date": "Дата в минулому",
  "adm.promo.bad.used": "Промокод уже використали, тому видалити його не можна. Його можна вимкнути.", // own
  "adm.delete": "Видалити", // own
  "adm.delete.promo": "Видалити промокод {code}?", // own

  // Admin: banners (F-A11)
  "adm.ban": "Банери",
  "adm.ban.add": "Новий банер", // own
  "adm.ban.edit": "Банер",
  "adm.ban.photo": "Фото",
  "adm.ban.photo.hint": "Найкраще широке фото, удвічі ширше за висоту.", // own
  "adm.ban.title_uk": "Заголовок українською", // own
  "adm.ban.title_en": "Заголовок англійською", // own
  "adm.ban.delete": "Видалити цей банер?", // own
  "adm.link": "Куди веде", // own
  "adm.link.home": "Головна", // own
  "adm.link.category": "Категорія", // own
  "adm.link.product": "Товар", // own
  "adm.link.mia": "Мія", // own
  "adm.link.choose": "Оберіть", // own
  "adm.link.bad": "Оберіть, що відкривати", // own

  // Admin: broadcasts (F-A8)
  "adm.news": "Розсилки",
  "adm.news.new": "Нова розсилка", // own
  "adm.news.step": "Крок {n} з 3", // own
  "adm.news.to": "Кому",
  "adm.news.all": "Усім підписаним",
  "adm.news.bought": "Хто купував",
  "adm.news.not_bought": "Хто не купував",
  "adm.news.has_cart": "З товарами в кошику",
  "adm.news.people.one": "{n} людина",
  "adm.news.people.few": "{n} людини",
  "adm.news.people.many": "{n} людей",
  "adm.news.consent": "Розсилку отримують лише ті, хто увімкнув «Новини магазину» у профілі.", // own
  "adm.news.nobody": "У цій групі поки нікого немає.", // own
  "adm.news.text_uk": "Текст українською", // own
  "adm.news.text_en": "Текст англійською", // own
  "adm.news.text_en.hint": "Порожньо — усі отримають український текст.", // own
  "adm.news.photo": "Фото (необов'язково)",
  "adm.news.button": "Кнопка",
  "adm.news.button.on": "Додати кнопку", // own
  "adm.news.label_uk": "Текст кнопки українською", // own
  "adm.news.label_en": "Текст кнопки англійською", // own
  "adm.news.next": "Далі",
  "adm.news.check": "Так побачать покупці", // own
  "adm.news.unsub": "Відписатися від новин",
  "adm.news.test": "Надіслати тест собі",
  "adm.news.test.ok": "Тест надіслано в чат із ботом", // own
  "adm.news.test.no": "Бот не може вам написати. Відкрийте чат із ним і натисніть «Старт».", // own
  "adm.news.send.one": "Надіслати {n} людині",
  "adm.news.send.few": "Надіслати {n} людям",
  "adm.news.send.many": "Надіслати {n} людям",
  "adm.news.sure.one": "Надіслати розсилку {n} людині?",
  "adm.news.sure.few": "Надіслати розсилку {n} людям?",
  "adm.news.sure.many": "Надіслати розсилку {n} людям?",
  "adm.news.sure.text": "Скасувати після запуску не можна.",
  "adm.news.yes": "Надіслати", // own
  "adm.news.started": "Розсилку запущено", // own
  "adm.news.soon": "Наступна розсилка — після {datetime}. Так покупці не відпишуться від надто частих повідомлень.",
  "adm.news.sent": "Надіслано {n}",
  "adm.news.failed": "Не доставлено {m} (заблокували бота)",
  "adm.news.clicks": "Переходів {k}",
  "adm.news.sending": "Надсилається… {n} з {total}", // own
  "adm.news.demo": "У демо розсилка приходить лише вам — як приклад того, що побачать покупці.",

  // Admin: statistics (F-A9)
  "adm.stats": "Статистика",
  "adm.stats.period": "Період", // own
  "adm.stats.today": "Сьогодні",
  "adm.stats.7d": "7 днів",
  "adm.stats.30d": "30 днів",
  "adm.stats.orders": "Замовлення",
  "adm.stats.revenue": "Виручка",
  "adm.stats.average": "Середній чек",
  "adm.stats.online": "Онлайн-оплати",
  "adm.stats.days": "Виручка по днях",
  "adm.stats.day": "Дата", // own
  "adm.stats.count": "{n} замовл.", // own
  "adm.stats.top": "Топ-5 товарів",
  "adm.stats.mia": "Мія",
  "adm.stats.mia.text": "Діалогів {n} · передано людині {p}%",
  "adm.stats.none": "Даних за цей період ще немає",

  // Knowledge base (F-A6)
  "adm.kb": "База знань Мії",
  "adm.kb.add": "Нова стаття", // own
  "adm.kb.edit": "Стаття", // own
  "adm.kb.hint": "Пишіть так, як пояснили б новому продавцю: коротко й конкретно. Мія відповідає лише тим, що тут написано, і даними каталогу.",
  "adm.kb.section": "Розділ", // own
  "adm.kb.section.delivery": "Доставка",
  "adm.kb.section.payment": "Оплата",
  "adm.kb.section.returns": "Повернення",
  "adm.kb.section.warranty": "Гарантія",
  "adm.kb.section.care": "Догляд",
  "adm.kb.section.about": "Про магазин",
  "adm.kb.section.offers": "Акції",
  "adm.kb.title.uk": "Заголовок українською", // own
  "adm.kb.title.en": "Заголовок англійською", // own
  "adm.kb.body.uk": "Текст українською", // own
  "adm.kb.body.en": "Текст англійською", // own
  "adm.kb.en_hint": "Порожньо — англійською Мія перекладе сама", // own
  "adm.kb.visible": "Показувати Мії",
  "adm.kb.hidden": "Приховано від Мії", // own
  "adm.kb.bad": "Напишіть хоча б щось", // own
  "adm.kb.saved": "Збережено — Мія вже знає",
  "adm.kb.test": "Перевірити відповідь",
  "adm.kb.test.question": "Питання покупця", // own
  "adm.kb.test.ask": "Запитати", // own
  "adm.kb.test.answer": "Мія відповіла б так:",
  "adm.delete.kb": "Видалити статтю «{title}»?", // own

  // Dialogs (F-A7)
  "adm.dlg.tab.handover": "Чекають на вас",
  "adm.dlg.tab.all": "Усі",
  "adm.dlg.tab.unknown": "Мія не знала",
  "adm.dlg.status.waiting_human": "Чекає менеджера",
  "adm.dlg.status.ai": "Мія",
  "adm.dlg.status.human": "Менеджер відповідає",
  "adm.dlg.none": "Ніхто не чекає. Гарна робота!", // own
  "adm.dlg.none.unknown": "Мія поки що знала всі відповіді", // own
  "adm.dlg.times": "Запитували: {n}", // own
  "adm.dlg.add_answer": "Додати відповідь у базу знань",
  "adm.dlg.reply": "Відповідь покупцю",
  "adm.dlg.release": "Повернути Мії",
  "adm.dlg.who.manager": "Менеджер", // own

  // S-ADM-SETTINGS: Google Sheets (F-A10)
  "adm.sheet": "Google-таблиця",
  "adm.sheet.link": "Посилання на таблицю",
  "adm.sheet.connect": "Підключити",
  "adm.sheet.hint": "Надайте доступ редактора адресі {service_email}, потім вставте посилання.",
  "adm.sheet.copy": "Скопіювати адресу", // own
  "adm.sheet.copied": "Адресу скопійовано", // own
  "adm.sheet.on": "Підключено",
  "adm.sheet.on_at": "Підключено · останнє оновлення {datetime}",
  "adm.sheet.open": "Відкрити таблицю",
  "adm.sheet.off": "Відключити", // own
  "adm.sheet.off.q": "Відключити таблицю? Записане в ній залишиться, нові замовлення не додаватимуться.", // own
  "adm.sheet.bad": "Вставте посилання на Google-таблицю.", // own
  "adm.sheet.demo": "У демо замовлення пишуться в спільну демо-таблицю (лише перегляд).",
  "adm.sheet.none": "Щоб замовлення з'являлися в таблиці, розробник має додати ключ Google.", // own
  "adm.sheet.late": "Google-таблиця оновлюється із затримкою. Дані не втрачено.",
} as const;
