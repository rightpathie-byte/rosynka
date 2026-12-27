# 08 — Платежі й доставка

Документацію monobank acquiring, Telegram Payments і Нової пошти, а також правила повернення косметики звірено 18.12.2026. Основа — перевірена реалізація Slotiva (`src/pay/*`, переноситься в `src/core/pay/`, `06-architecture.md` §3). Посилання — в кінці.

## 1. Принципи (як роблять професіонали)

1. **Рахунок створює лише сервер**, сума — з бази (`shop/pricing.ts`), а не з запиту клієнта.
2. **Джерело правди — підписаний вебхук провайдера.** Повернення покупця на `redirectUrl` статус не змінює.
3. **Підпис перевіряється завжди.** Без валідного підпису — 401 і жодних змін.
4. **Ідемпотентність.** Той самий вебхук може прийти кілька разів і не по порядку — повтор не змінює стан вдруге.
5. **Звірка.** Не прийшов вебхук — сервер сам питає статус: з екрана очікування, з cron і в момент закінчення резерву.
6. **Гроші — цілі копійки**, без дробових чисел.
7. **Повернення — через API провайдера** з унікальним `extRef`, одне активне на платіж.
8. **Карткових даних ми не бачимо** — оплата на сторінці провайдера.
9. **Провайдер за інтерфейсом** — бізнес-логіка не знає, який банк під капотом.

## 2. Рішення

| Питання | Рішення | Чому |
|---|---|---|
| Основний провайдер | **plata by mono** | Популярний в Україні, простий API, безкоштовний тестовий режим для всіх клієнтів банку |
| Тип оплати | `debit` (списання одразу) | `hold` до 9 днів ускладнює логіку без вигоди для магазину |
| Резерв товару | 15 хв, `validity` рахунку = 900 с | Товар не блокується довше, ніж живе рахунок (`02-prd.md` §4) |
| Оплата при отриманні | Накладений платіж Нової пошти або оплата при самовивозі; у системі — `payment_method = cod`, без провайдера | Типова вимога ТЗ; гроші отримує магазин від Нової пошти за її договором |
| Демо | Тестовий токен mono — повна оплата без реальних грошей (рішення 6) | |
| Замовнику | Свій бойовий токен у `MONO_TOKEN` (потрібен ФОП/юрособа і договір еквайрингу) | README |
| Фіскалізація (ПРРО) | Поза MVP; поле `merchantPaymInfo` формуємо одразу, щоб замовник міг увімкнути ПРРО в кабінеті mono без змін коду | Обов'язок фіскалізації — на замовнику; mono вимагає `merchantPaymInfo`, коли ПРРО підключено |
| Інші провайдери | LiqPay, WayForPay, Telegram Payments — v2 через той самий адаптер | §5 |

## 3. plata by mono

Базова адреса `https://api.monobank.ua`, заголовок `X-Token: <MONO_TOKEN>`.

| Операція | Запит | Що передаємо / отримуємо |
|---|---|---|
| Створити рахунок | `POST /api/merchant/invoice/create` | `amount` (копійки), `ccy: 980`, `merchantPaymInfo: { reference: <paymentId>, destination: "Замовлення {order_no} у {shop_name}", basketOrder: [...] }`, `redirectUrl`, `webHookUrl`, `validity: 900`, `paymentType: "debit"` → `invoiceId`, `pageUrl` |
| Статус | `GET /api/merchant/invoice/status?invoiceId=` | `status`, `amount`, `ccy`, `finalAmount`, `modifiedDate`, `failureReason`, `errCode` |
| Повернення | `POST /api/merchant/invoice/cancel` | `invoiceId`, `amount` (часткове підтримується), `extRef` → `processing / success / failure` |
| Анулювати неоплачений | `POST /api/merchant/invoice/remove` | `invoiceId` |
| Публічний ключ | `GET /api/merchant/pubkey` | base64 ECDSA-ключ; кеш 24 год |

**`basketOrder`** — позиції замовлення (назва, кількість, сума, фото, одиниця, код). Точні назви полів `MerchantPaymInfoItem` звірити з документацією mono на етапі збірки «оплата»: на сторінці створення рахунку їх не розписано. Для оплати вони не обов'язкові; потрібні для ПРРО. Надсилаємо `name`, `qty`, `sum` (ціна за одиницю), `code`, `unit`. Якщо mono відповідає 400, рахунок створюється без кошика, а в лог іде рядок `mono refused basketOrder` (джерело `pay`). **Mono кошик приймає:** 2026-12-27 тестова оплата автора на справжній адресі (тестовий токен), рахунок створено з першого разу, рядка про відмову в лозі немає. З бойовим токеном і ПРРО не перевірено.

**Статуси mono:** `created`, `processing`, `hold`, `success`, `failure`, `reversed`, `expired`.

Важливе з документації:
- Вебхук приходить на кожну зміну статусу, **крім `expired`** → протермінування визначаємо самі (cron) і анулюємо рахунок `remove`.
- **Порядок доставки не гарантовано** — актуальний статус з більшим `modifiedDate`.
- Не відповіли 200 — mono повторює вебхук (до 3 разів).
- `GET status` — лише для звірки, не як основний механізм.

### 3.1 Тестовий режим
- Тестовий токен — на `api.monobank.ua`, доступний усім клієнтам банку, без ФОП (у тебе вже є).
- Підходить будь-який номер картки, що проходить перевірку Луна, будь-який термін і CVV.
- `{test_card_hint}` для D-DEMO-PAY (`04-flows.md` F-B5): **4111 1111 1111 1111 · 12/30 · 123**.
- Перевірено на Slotiva 16.12.2026: у тесті працюють і підписані вебхуки, і повернення (`cancel` → `success`, потім вебхук `reversed`).
- Rosynka, 2026-12-27: скасування оплаченого замовлення на справжній адресі — гроші повернулись (тестовий токен, підтвердив автор). Часткового повернення не перевіряли.

## 4. Інтерфейс провайдера (`src/core/pay/provider.ts`)

Без змін з Slotiva, лише `booking` → `ref`:

```ts
export type PayStatus = "created" | "processing" | "success" | "failure" | "expired" | "reversed";

export interface PaymentProvider {
  readonly id: "mono" | "liqpay" | "wayforpay" | "telegram";
  readonly capabilities: { refund: boolean; partialRefund: boolean; cancelInvoice: boolean; webhook: boolean };
  createInvoice(input: {
    paymentId: string; amountMinor: number; description: string;
    basket?: { name: string; qty: number; sumMinor: number; imageUrl?: string; code: string }[];
    redirectUrl: string; webhookUrl: string; validitySec: number;
  }): Promise<{ providerInvoiceId: string; pageUrl: string }>;
  getStatus(providerInvoiceId: string): Promise<ProviderState>;
  refund(providerInvoiceId: string, amountMinor: number, extRef: string): Promise<{ status: "processing" | "success" | "failure" }>;
  cancelInvoice(providerInvoiceId: string): Promise<void>;
  parseWebhook(rawBody: string, headers: Headers): Promise<{ ok: true; state: ProviderState } | { ok: false }>;
}
```

Вибір — `PAYMENT_PROVIDER` з env. Решта коду знає лише цей інтерфейс і нормалізовані статуси.

## 5. Інші провайдери (v2, під замовника)

| Провайдер | Особливості |
|---|---|
| LiqPay | Чекаут + callback з підписом; повернення через API. Звірити схему підпису з актуальною документацією перед реалізацією |
| WayForPay | Сторінка оплати + `serviceUrl` з підписом; повернення через API |
| Telegram Payments | Оплата всередині Telegram через провайдера, підключеного в BotFather. Бот має відповісти на `pre_checkout_query` **за 10 с**, інакше транзакцію скасовано. Ліміти — приблизно від $1 до $10 000 на оплату. Telegram не розглядає скарг і chargeback'ів — це на розробнику й провайдері. Українських провайдерів на сторінці Telegram не названо: перед обіцянкою замовнику — перевірити список у BotFather для його країни. Повернення — лише через кабінет провайдера (`capabilities.refund = false` → повернення вручну) |

## 6. Статуси

### 6.1 Платіж (`payments.status`) — як Slotiva

```
created ──► processing ──► success ──► reversed
   │             │
   │             └──► failure ──► success (повторна спроба на тій самій сторінці)
   └──► expired (наш cron) ──► success (пізня оплата, E-06)
```

Мапінг mono → наш: `hold→processing`, решта однаково. Дозволені переходи — таблиця з Slotiva (`core/pay/state.ts`); усі інші ігноруються з логом.

### 6.2 Замовлення ↔ платіж

| Подія | `orders.status` | Залишок | Дії |
|---|---|---|---|
| Оформлення з онлайн-оплатою | `pending_payment`, `hold_until = now + 15 хв` | `reserved += q` | `payments(created)` + рахунок; завдання `expire_payment` на `hold_until` |
| `success` до `hold_until` | `new` | `stock -= q`, `reserved -= q` | MSG-ORDER-PAID, MSG-ADM-NEW-ORDER, `sheets_sync`, використання промокоду |
| `failure` | лишається `pending_payment` | без змін | S-PAY-FAIL (E-04); «Спробувати ще раз» — той самий `pageUrl`, поки рахунок живий |
| `hold_until` минув | `getStatus`; не `success` → `remove` рахунку → `expired` | `reserved -= q` | MSG-ORDER-EXPIRED, товари повертаються в кошик |
| `success` після `expired` (E-06) | залишок є → `new`; немає → лишається `expired` | резерв заново / — | інакше автоповернення + текст E-06 |
| Оформлення з оплатою при отриманні | `new` | `stock -= q` одразу | MSG-ORDER-NEW-COD, MSG-ADM-NEW-ORDER |
| Скасування оплаченого (покупець до `confirmed` або менеджер) | `cancelled` | `stock += q` | повне повернення (§8) |
| Скасування COD | `cancelled` | `stock += q` | без грошових дій |
| «Оплатити при отриманні» після `failure` | `new`, `payment_method = cod` | `reserved -= q`, `stock -= q` | рахунок `remove` |

Промокод: `used_count` і `promo_uses` змінюються лише при `new` (оплачено або COD), а не при створенні `pending_payment` — неоплачені замовлення не «з'їдають» обмежені промокоди. Перевірка ліміту — ще раз у момент оплати; якщо ліміт вичерпано між оформленням і оплатою — знижка все одно зберігається (покупець погодився на суму, гроші вже прийшли).

## 7. Вебхук (`POST /pay/mono/webhook`) — як Slotiva

1. Тіло як текст (`await c.req.text()`) до будь-якого парсингу.
2. **Підпис** `X-Sign` (base64): ключ з кешу → SPKI → `importKey(ECDSA P-256)`; підпис mono — ASN.1 DER, WebCrypto чекає сирий r‖s → `derToRawEcdsa` (є в Slotiva з тестом); `verify(SHA-256)`. Не пройшов → перечитати ключ і ще раз → ні → **401**, лог без тіла.
3. Парсинг → `ProviderState`. Чужий `invoiceId` → 200 + лог.
4. **Ідемпотентність:** `INSERT OR IGNORE INTO payment_events` з ключем `invoiceId:modifiedDate:status`; не вставилось → 200.
5. **Застарілість:** `modifiedAt` менший за збережений → 200 без змін.
6. **Сума:** для `success` — `amount == payments.amount`, `ccy == 980`; не збігається → `failure` з позначкою, тривога в лог, повідомлення власнику; замовлення не підтверджується.
7. **Перехід:** `applyPaymentState(payment, state)` (спільна зі звіркою) — умовні `UPDATE … WHERE status = :expected` + залишки (§6.2) в одному batch + завдання в `scheduled_jobs`. Збій → ключ події видаляється, відповідь 500 (повтор від mono обробиться як новий).
8. **Відповідь 200** одразу; повідомлення в Telegram — через `ctx.waitUntil`.

`webHookUrl` = `${PUBLIC_URL}/pay/mono/webhook`.

## 8. Звірка й повернення

**Звірка** (як Slotiva): полінг з S-PAY-WAIT (раз на 3 с, звернення до mono не частіше 1 разу на 5 с), cron щохвилини для `created/processing` старших за 2 хв (≤ 5 за запуск), завдання `expire_payment` на `hold_until`, повернення в `processing` (≤ 5 за запуск). 429 від mono → пропустити до наступного запуску.

**Повернення — автоматично:** скасування оплаченого замовлення (покупцем до `confirmed` або менеджером з будь-якого статусу до `completed`), пізня оплата без залишку (E-06). **Вручну:** повернення товару після `completed` — менеджер робить у кабінеті mono (v2: кнопка в адмінці з частковим поверненням).

**Як:** `refund_status = 'requested'` (лише якщо `null` — захист від подвійного), `refund(invoiceId, amount, "rf_<paymentId>_<n>")` → `processing` → вебхук `reversed` або звірка → `done` → MSG-REFUND-DONE; `failure` → `failed` + E-21 власнику. Немає відповіді — cron через 2 хв спершу питає статус, потім повторює з новим `extRef`.

## 9. Суми (`shop/pricing.ts`, чиста функція з тестами)

```
items_total   = Σ variant.price × qty                                (ціни на момент quote)
discount      = promo: percent → floor(eligible_total × % / 100)     (eligible = категорія промокоду або все)
                       amount  → min(value, eligible_total)
delivery_cost = pickup → 0
                nova_poshta → items_total − discount ≥ free_from ? 0 : null   (null = «за тарифами НП при отриманні»)
total         = items_total − discount + (delivery_cost ?? 0)        (до сплати онлайн; доставку НП платить отримувач)
```

- Знижка рахується від товарів, не від доставки; результат ≥ 0; копійки — цілі.
- Ціна за 100 мл: `round(price × 100 / amount)` для `unit ∈ {ml, g}`.
- `quoteHash` = SHA-256 від (позиції, ціни, знижка, доставка, total) — `POST /api/checkout` відмовляє, якщо хеш не збігається з поточним розрахунком (E-02, E-03).

## 10. Повернення покупця з оплати

`Telegram.WebApp.openLink(pageUrl)` → оплата → `redirectUrl = ${PUBLIC_URL}/pay/return?o=<orderId>&l=<мова>` — проста сторінка Worker'а «Перевіряємо оплату. Поверніться в Telegram» з кнопкою `https://t.me/<BOT_USERNAME>?startapp=o_<orderId>`. Mini App тим часом сама показує результат через полінг (S-PAY-WAIT).

## 11. Нова пошта

### 11.1 Доступ
- API JSON: `https://api.novaposhta.ua/v2.0/json/`, запит `{ apiKey, modelName, calledMethod, methodProperties }`.
- **Для демо ключ не потрібен** (рішення 81).
- **Ключ безкоштовний:** бізнес-кабінет Нової пошти → Налаштування → Безпека → «Створити ключ». Для демо достатньо особистого кабінету автора; замовник ставить свій (`NP_API_KEY`).

### 11.2 Що використовуємо в MVP

| Задача | Метод | Параметри | Кеш (Cache API) |
|---|---|---|---|
| Пошук міста | `Address.searchSettlements` | `CityName: q` (≥ 2 символи), `Limit: 10` | 7 днів за `q` |
| Відділення й поштомати міста | `Address.getWarehouses` | `CityRef` (або `SettlementRef`), `FindByString: q`, `Limit: 20`, `Language: UA` | 1 доба за (`city`, `q`) |

- Відповідь нормалізуємо: `{ ref, name, address, type: branch|locker, number, maxWeight }`; поштомати з обмеженням ваги/розміру показуємо з позначкою.
- Таймаут 4 с → `NP_UNAVAILABLE` → ручне введення (E-14). Помилка ключа → те саме + повідомлення розробнику в щоденному звіті.
- **Довідники в D1 не копіюємо** (десятки тисяч рядків з'їли б ліміт записів, рішення 37).
- Строк «Отримаєте орієнтовно {date_from}–{date_to}» у MVP рахуємо локально: відправка сьогодні (до 16:00 Пн–Пт) або наступного робочого дня + 1–3 дні. Точний строк через `InternetDocument.getDocumentDeliveryDate` — v2.

### 11.3 v2 (під замовника)
- Вартість доставки — `InternetDocument.getDocumentPrice` (потрібні місто відправника, вага, оголошена вартість).
- Створення ТТН з картки замовлення (`InternetDocument.save`), відстеження статусу (`TrackingDocument.getStatusDocuments`) і автоперехід у `completed` при отриманні.
- У MVP ТТН вводить менеджер вручну (D-SHIP); посилання «Відстежити» — сторінка трекінгу Нової пошти з номером ТТН (точний формат URL звірити на етапі збірки).

## 12. Повернення товару: що каже закон і що пишемо в базі знань

- Закон «Про захист прав споживачів» (ст. 9) дає 14 днів на обмін непродовольчого товару належної якості, але постанова КМУ № 172 від 19.03.1994 вносить **парфумерно-косметичні вироби** до переліку товарів належної якості, що не підлягають обміну (поверненню). Держпродспоживслужба підтверджує це в роз'ясненні 10.12.2026.
- Новий перелік (постанова КМУ № 1243 від 01.11.2024) до закону № 3153-IX не повертає лише косметику **без захисного пакування**, але цей закон почне діяти після скасування воєнного стану; до того діє старий перелік.
- **Висновок:** закон не зобов'язує приймати косметику належної якості назад, але магазин **може добровільно** дати кращі умови. Товар з недоліком (брак, пошкоджений флакон) повертається за іншими нормами закону незалежно від переліку.
- **Стаття бази знань «Повернення й обмін» (оновлено, рішення 45):**
  - uk: *«Ми добровільно приймаємо назад невідкриту косметику в оригінальній захисній упаковці протягом 14 днів від отримання — це наше правило, краще за вимоги закону. Якщо засіб має брак або пошкоджену упаковку — замінимо або повернемо гроші. Щоб оформити, напишіть менеджеру.»*
  - en: *“We voluntarily accept unopened skincare in its original sealed packaging within 14 days of delivery — our own policy, beyond what the law requires. If a product is defective or its packaging is damaged, we'll replace it or refund you. To arrange a return, message a manager.”*
- Мія не цитує закони і не дає юридичних порад — лише правило магазину з бази знань (`07-ai.md` §5.1).
- Для замовника в README: це правило магазину — змінюється в базі знань; юридичні тексти (публічна оферта, політика конфіденційності) — відповідальність замовника.

## 13. Безпека платежів

- `MONO_TOKEN`, `NP_API_KEY` — лише секрети Worker'а / `.dev.vars`; ніколи в коді, логах, чаті.
- Тіло вебхука повністю не логуємо: лише `invoiceId`, `status`, `modifiedDate`.
- Не більше 1 нового рахунку на замовлення за 10 с і 5 рахунків на замовлення загалом.
- `redirectUrl` і параметри повернення статус не змінюють.
- Тести (`09-quality.md`): валідний/невалідний підпис, DER→raw, повтор і непорядок вебхуків, невідповідність суми, пізня оплата з залишком і без, подвійне повернення, остання одиниця для двох покупців, промокод з вичерпаним лімітом між оформленням і оплатою.

## 14. Що створює автор руками

- **Тестовий токен mono** — є (рішення 6). Зберігати лише в менеджері паролів; вставляти командою `npx wrangler secret put MONO_TOKEN`, ніколи в чат.
- **Ключ API Нової пошти** — у бізнес-кабінеті НП: Налаштування → Безпека → «Створити ключ». Так само лише в `wrangler secret put NP_API_KEY`.

## Джерела

- monobank: [створення рахунку](https://monobank.ua/api-docs/acquiring/methods/ia/post--api--merchant--invoice--create) · [тестування](https://monobank.ua/api-docs/acquiring/dev/test/docs--testing) · [перевірка підпису вебхука](https://monobank.ua/api-docs/acquiring/dev/webhooks/verify)
- Telegram: [Payments](https://core.telegram.org/bots/payments)
- Нова пошта: [інтеграція й ключ API](https://novaposhta.ua/en/for-business/cooperation/integration)
- Держпродспоживслужба: [які товари належної якості не можна обміняти або повернути (10.12.2026)](https://dpss.gov.ua/news/znai-svoi-prava-iaki-tovary-nalezhnoi-iakosti-ne-mozhna-obminiaty-abo-povernuty) · [оновлено перелік, постанова № 1243 (08.11.2024)](https://dpss.gov.ua/news/uriadom-onovleno-perelik-tovariv-shcho-ne-pidliahaiut-obminu-ta-povernenniu)
