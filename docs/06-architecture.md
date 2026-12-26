# 06 — Архітектура

Основа — перевірені рішення Slotiva (а через неї RPath): один Worker, Hono + grammY (webhook), D1 + Drizzle, один cron, Mini App як статика того самого Worker'а, демо-пісочниці з «копіюванням при зміні». Нижче — що беремо як є, що узагальнюємо в `core/`, що нове для магазину і чому. Код Slotiva: `C:\Projects\Бот Онлайн-Запису` (лише читання).

## 1. Ліміти Cloudflare Free, під які проєктуємо

Перевірено в документації Cloudflare 18.12.2026. Усі ліміти — **на акаунт**, тому магазин живе на окремому акаунті (рішення 7).

| Ліміт | Значення | Наслідок |
|---|---|---|
| CPU на запит / cron | 10 мс | Без важких бібліотек на сервері. **Очікування `fetch()` (AI, mono, Нова пошта, Telegram), D1 і KV у CPU не рахується** — тому виклики AI можливі на безкоштовному плані; CPU їдять лише розбір JSON і наш код |
| Запити | 100 000 / добу, скидання 00:00 UTC | Mini App кешує каталог; без полінгу частіше 1 разу на 3 с; потік AI — один запит |
| Підзапити | 50 на виклик (D1-запит теж підзапит) | Групувати D1 у `db.batch()`; cron ≤ 16 завдань за запуск |
| Cron Triggers | 5 на акаунт | Один `* * * * *` на все (як Slotiva) |
| D1: прочитано рядків | 5 000 000 / добу | Індекси під кожен частий запит; каталог демо — у коді |
| **D1: записано рядків** | **100 000 / добу**, кожен індекс = +1 | Найвужче місце демо → §5 |
| D1: розмір | 5 ГБ на акаунт, 10 баз | Не проблема |
| Static assets | 20 000 файлів, 25 МБ на файл | Фото демо (≈ 61 × 3 розміри) — статика |
| R2 | 10 ГБ безкоштовно, **але вмикається лише з платіжною карткою на акаунті** | За замовчуванням фото, завантажені адміном, зберігаємо через Telegram (як Slotiva); R2 — опція для замовника (§9) |

## 2. Стек і бібліотеки

Як у Slotiva (`package.json` Slotiva 2026-12): TypeScript strict, Hono, grammY, D1 + Drizzle (`drizzle-kit generate` → `wrangler d1 migrations apply`), zod v4, `date-fns` + `@date-fns/tz` (лише через `core/time.ts`), React 19 + Vite + Tailwind 4, TanStack Query v5, wouter (hash-маршрути), `motion`, `lucide-react`, Vitest + `node:sqlite`-обгортка під D1, `sharp` лише в скриптах.

Нове для магазину:

| Що | Вибір | Чому |
|---|---|---|
| Шрифти | `@fontsource/spectral` (600, cyrillic + latin), `@fontsource-variable/inter` | `05-design.md` §2.2, без Google Fonts у WebView |
| Потік відповіді AI | Server-Sent Events через `ReadableStream` у Worker'і | Текст Мії з'являється за ≤ 3 с; один HTTP-запит |
| Провайдер AI | Інтерфейс `AiProvider` (§10), конкретна модель — `07-ai.md` | Заміна моделі без переписування логіки |
| Стиснення фото в адмінці | `<canvas>` у браузері → WebP 1600/800/400/160 | Сервер не тратить CPU на обробку зображень |

## 3. Структура проєкту

Один npm-пакет, без workspaces. `src/core/` — спільне ядро, яке узагальнюємо з Slotiva і не прив'язуємо до товарів (рішення 2).

```
/
├─ CLAUDE.md  README.md  CHANGELOG.md
├─ docs/                              # 00…11
├─ assets/                            # сирі фото з NanoBanana (не деплояться)
├─ wrangler.jsonc  drizzle.config.ts  package.json  tsconfig.json  vitest.config.ts
├─ migrations/
├─ scripts/
│  ├─ setup-bot.ts                    # setWebhook (secret_token), setMyCommands uk/en, описи, кнопка меню  ← Slotiva
│  ├─ optimize-media.ts               # assets/ → webapp/public/media/ (WebP 1600/800/400/160)            ← Slotiva, нові розміри
│  ├─ init-shop.ts                    # продакшн: створити магазин з пресету + власник(и)
│  └─ import-catalog.ts               # продакшн: CSV/JSON каталогу замовника → D1 (§13 README)
├─ shared/
│  ├─ constants.ts                    # межі, списки (статуси, категорії властивостей)
│  └─ types.ts                        # DTO API, zod-схеми, коди помилок, enum-и
├─ src/
│  ├─ index.ts                        # Hono: /bot/webhook, /api/*, /pay/*, /media/*, scheduled()        ← Slotiva
│  ├─ env.ts
│  ├─ core/                           # ── СПІЛЬНЕ ЯДРО (без знання про товари) ──
│  │  ├─ auth/initData.ts             # перевірка initData                                                 ← Slotiva як є
│  │  ├─ auth/roles.ts                # memberships, перевірка ролі owner/manager
│  │  ├─ http/errors.ts  rateLimit.ts # ApiError + коди, обгортка RateLimit                                ← Slotiva
│  │  ├─ demo/                        # пісочниця, ледаче скидання, бюджет змін, перемикач ролей            ← Slotiva, узагальнено
│  │  ├─ pay/                         # PaymentProvider, mono, вебхук, звірка, стан                         ← Slotiva, «booking» → «order»
│  │  ├─ jobs/                        # черга scheduled_jobs, оренда, повтори, бюджет підзапитів            ← Slotiva
│  │  ├─ telegram/send.ts             # надсилання з обробкою 403/429                                      ← Slotiva
│  │  ├─ sheets/                      # JWT WebCrypto, batchUpdate/appendCells                              ← Slotiva, рядок через колбек
│  │  ├─ i18n.ts  format.ts  money.ts  time.ts  ids.ts  crypto.ts  log.ts  plural.ts                      ← Slotiva
│  │  └─ media/telegramStore.ts       # зберігання файлів у Telegram + /media/tg/:id з Cache API           ← Slotiva, + завантаження
│  ├─ shop/                           # ── ЛОГІКА МАГАЗИНУ (чиста, 100% під тестами) ──
│  │  ├─ pricing.ts                   # підсумок кошика, промокод, доставка, ціна за 100 мл
│  │  ├─ promo.ts                     # перевірка промокоду → причина відмови
│  │  ├─ stock.ts                     # доступно = stock − reserved; перевірка перед оплатою
│  │  ├─ orderStatus.ts               # дозволені переходи статусів і хто їх може робити
│  │  ├─ search.ts                    # нормалізація, токени, допуск 1 помилки, ранжування
│  │  ├─ stats.ts                     # виручка, середній чек, топ-5
│  │  └─ demo/synthetic.ts            # детерміновані демо-замовлення й діалоги для статистики
│  ├─ ai/                             # ── AI-КОНСУЛЬТАНТ (`07-ai.md`) ──
│  │  ├─ provider.ts                  # інтерфейс AiProvider + реалізації
│  │  ├─ prompt.ts                    # системний промпт, контекст магазину
│  │  ├─ tools.ts                     # search_products, get_product, get_kb, get_order, handover
│  │  ├─ answer.ts                    # цикл виклику моделі, перевірка відповіді, картки товарів
│  │  ├─ guard.ts                     # ліміти, заборонені слова, перевірка цін/ID у відповіді
│  │  └─ stream.ts                    # SSE для Mini App, редагування повідомлень для бота
│  ├─ api/
│  │  ├─ index.ts                     # middleware: initData → користувач → tenant → ролі → DataSource
│  │  ├─ shop.ts                      # каталог, товар, пошук, банери
│  │  ├─ cart.ts  checkout.ts  orders.ts  favorites.ts  profile.ts
│  │  ├─ ai.ts                        # POST /api/ai/chat (SSE), історія, «покликати менеджера»
│  │  ├─ delivery.ts                  # проксі Нової пошти з кешем
│  │  ├─ admin/                       # orders, products, stock, promos, kb, dialogs, broadcasts, stats, settings, team, sheets, media
│  │  └─ demo.ts                      # роль, скидання
│  ├─ bot/
│  │  ├─ index.ts                     # createBot(env)
│  │  ├─ handlers/                    # start, shop, orders, mia, lang, help, admin, callbacks, text (→ AI / менеджеру), invite
│  │  ├─ keyboards.ts  cards.ts       # «картка замовлення» з 04-flows §0
│  │  └─ notify.ts                    # усі MSG-* про замовлення, передачу людині, розсилки
│  ├─ integrations/novaposhta.ts      # пошук міст і відділень
│  ├─ data/source.ts                  # DataSource: ProductionSource / DemoSource (§5)                      ← Slotiva, нові методи
│  ├─ db/schema.ts  client.ts  batch.ts  repos/
│  ├─ presets/cosmetics.ts            # Rosynka: категорії, 29 товарів, варіанти, фото, база знань, промокоди, банери (з 03-brand)
│  ├─ scheduler/index.ts  due.ts  jobs/
│  └─ texts/uk.ts  en.ts              # тексти бота з 04-flows (ключі MSG-*)
├─ webapp/
│  ├─ index.html  vite.config.ts
│  ├─ public/media/rosynka/…          # фото демо (WebP, 4 розміри)
│  ├─ public/fonts/                   # (через @fontsource у збірці)
│  └─ src/
│     ├─ main.tsx  App.tsx  routes.tsx
│     ├─ api/                         # fetch-клієнт (Authorization: tma …) + хуки TanStack Query
│     ├─ theme/tokens.css  applyTelegramTheme.ts
│     ├─ lib/telegram.ts  haptics.ts  format.ts  search.ts (клієнтський пошук)  image.ts (стиснення фото)
│     ├─ components/                  # компоненти з 05-design §4
│     ├─ screens/buyer/  admin/ (lazy)  ai/
│     └─ texts/uk.ts  en.ts
└─ tests/                             # *.test.ts + helpers/d1.ts (з Slotiva)
```

**Що копіюємо з Slotiva в `src/core/`:** `api/initData.ts`, `core/crypto.ts`, `core/time.ts` (Київ за правилом DST), `core/money.ts`, `core/format.ts`, `core/log.ts`, `db/batch.ts`, `bot/send.ts`, `pay/*` (provider, mono, webhook, reconcile, state, returnPage), `scheduler/queue.ts` + `budget.ts` + `errors.ts`, `api/rateLimit.ts`, `api/demoBudget.ts`, `integrations/sheets.ts`, `integrations/cloudflare.ts` (звіт про ліміти), `db/repos/demo.ts` (основа), `tests/helpers/d1.ts`. Під час копіювання прибираємо слова «booking/salon/master» з ядра: замість них — `ref` / `tenant`. Слова магазину живуть лише в `src/shop/`, `src/api/`, `src/bot/`.

## 4. Режими, мультитенантність, ролі

- **Одне розгортання = один бот.** `MODE=production`: один магазин (tenant), створюється `scripts/init-shop.ts`. `MODE=demo`: магазин-пісочниця для кожного відвідувача.
- **Кожна бізнес-таблиця має `tenant_id`**, кожен запит фільтрує за ним. Тест доводить ізоляцію (S-01).
- **Tenant у запиті:** production — єдиний; demo — `owner_tg_id = користувач`, створюється при першому зверненні.
- **Ролі:** `memberships (tenant_id, tg_id, role)`, `role ∈ {owner, manager}`. Покупець — будь-хто без membership. Права — таблиця з `02-prd.md` §6.3, у коді — `core/auth/roles.ts` + `requireRole('owner')` на маршрутах.
- **Демо-роль:** відвідувач — owner своєї пісочниці; перемикач «Покупець / Власник / Менеджер» зберігається в `tenants.demo_view` і лише змінює, що показує Mini App і яку роль перевіряє API (менеджер у демо справді не бачить промокодів і статистики).

## 5. Демо-режим у межах 100 000 записів на добу

**Проблема.** Повністю засіяний магазин — 6 категорій, 29 товарів, ~38 варіантів, ~90 фото, ~12 статей бази знань, 4 промокоди, 3 банери, 40+ замовлень з позиціями й подіями, приклади діалогів — це ~1 000 рядків разом з індексами. Так вийшло б лише ~100 відвідувачів на добу, а щоденне скидання з'їдало б ліміт повністю.

**Рішення (як у Slotiva): «копіювання при зміні» + синтетика.**

| Дані | Де живуть у демо | Записів у D1 |
|---|---|---|
| Каталог, фото, база знань, промокоди, банери | У коді `src/presets/cosmetics.ts`, поки адмін нічого не змінив у цьому розділі. Перша зміна копіює **лише цей розділ** (наприклад, «товари» або «база знань») у D1 одним атомарним batch; позначка `tenants.materialized` — бітова маска розділів | 0, або один раз на розділ: «товари» — 422 (виміряно, рішення 62), інші — десятки |
| Залишки | Пресет + таблиця `stock_overrides (tenant_id, variant_id, stock, reserved)` — лише змінені варіанти | 1–2 на покупку |
| Історія замовлень для статистики (30 днів, ~45 замовлень), приклади діалогів з Мією | Генерує `shop/demo/synthetic.ts` детерміновано з `(tenant.seed, дата)` — не зберігається | 0 |
| Дії адміна над синтетичним замовленням (статус, ТТН, скасування) | `demo_overrides (tenant_id, ref_id, data)` | 1–2 на дію |
| Замовлення, кошик, діалоги відвідувача | Звичайні таблиці | ~15–25 на замовлення, ~6 на обмін з Мією |
| Tenant, користувач, membership | Звичайні таблиці | 7 при першому вході; покупець — ще 3 з першою дією (рішення 59) |

**Оцінка бюджету:** перший вхід + кошик + 1–2 замовлення + 5 питань Мії + кілька дій в адмінці ≈ 270 записаних рядків (замір DM-06). Ліміт нових пісочниць на добу — **200** (≈ 54 000 рядків, рішення 133), решта — на повторні візити. Точне число міряємо тестом DM-06 (як у Slotiva) на етапі «демо-режим» і переносимо в `00-decisions.md`.

**Бюджет змін на відвідувача** (`core/demo/budget.ts`, з Slotiva): 300 звичайних змін або 30 «важких» (скидання, перше копіювання розділу) на демо-день. Питання до Мії рахуються окремо (ліміт 20 на добу, `02-prd.md` §4).

**Скидання — ледаче** (з Slotiva): демо-день починається о 04:00 за Києвом; перший запит Mini App з `demo_day < сьогодні` одним batch видаляє дані пісочниці (їх мало), скидає `materialized` і оновлює дату. Лишаються мова, ім'я й телефон відвідувача. Кнопка «Скинути демо» — те саме негайно. Неактивні > 3 днів пісочниці видаляє cron з 04:00 до 07:00 по 3 за хвилину разом з ім'ям і телефоном.

**Синтетичний генератор** (`generateDemoOrders(preset, seed, from, to)`): чиста функція з PRNG mulberry32, `id = "syn_<дата>_<n>"`, покупці з пулу українських імен (без телефонів), 0–3 замовлення на день з більшою кількістю у вихідні, товари з вагами популярності (хіти частіше), статуси за віком (сьогодні — `new`, 1–2 дні — `confirmed`/`shipped`, старші — 88% `completed`, 9% `cancelled`, 3% `expired`), 60% онлайн-оплати, промокоди в ~20% замовлень. Однаковий вхід → однаковий результат (тест).

**Злиття даних — `DataSource`** (з Slotiva, нові методи): `catalog(tenant)`, `product(tenant, id)`, `stock(tenant, variantIds)`, `kb(tenant)`, `promos(tenant)`, `banners(tenant)`, `ordersForAdmin(tenant, filter)`, `statsInputs(tenant, range)`, `dialogsForAdmin(tenant, filter)`. `ProductionSource` читає лише D1; `DemoSource` зливає D1 + пресет + синтетику + overrides. Решта коду не знає, в якому режимі працює.

**Google Sheets у демо** — одна спільна таблиця `DEMO_SHEET_ID` з анонімними замовленнями («Покупець #4821», телефон замаскований), як у Slotiva.

## 6. Схема бази (Drizzle, SQLite)

Конвенції Slotiva: моменти — unix ms UTC (`integer`); гроші — копійки (`integer`); ID — `text` (UUID або детерміновані ID пресету `p_barrier`, `v_barrier_50`); JSON — `text` з zod-схемою; булеві — `integer` 0/1. **Зовнішні ключі** — лише до `tenants`, `users`, `customers`, `orders`: товари й варіанти в демо можуть жити в коді пресету, тому посилання на них без FK (як у Slotiva).

### 6.1 Таблиці

Ключ таблиць каталогу (`categories`, `products`, `product_images`, `variants`, `banners`, `promo_codes`, `kb_articles`) — (`tenant_id`, `id`), рішення 57. `tenant_id` є і в дочірніх таблицях, де його не вказано нижче, — рішення 58.

**Ядро**

| Таблиця | Колонки | Індекси |
|---|---|---|
| `tenants` | `id`, `mode` (demo/production), `owner_tg_id`, `preset`, `name`, `settings` (JSON: правила `02-prd` §4, контакти, графік, самовивіз), `materialized` (int, бітова маска розділів), `seed`, `demo_day`, `demo_view` (buyer/owner/manager), `demo_changes`, `sheets_id`, `last_active_at`, `created_at` | `owner_tg_id` unique (demo), `last_active_at` |
| `users` | `tg_id` PK, `lang`, `first_name`, `username`, `bot_blocked`, `created_at`, `last_seen_at` | — |
| `memberships` | `tenant_id`, `tg_id`, `role`, `created_at` | PK (`tenant_id`, `tg_id`) |
| `invites` | `token` PK, `tenant_id`, `role`, `created_by`, `expires_at`, `used_by`, `used_at` | — |
| `customers` | `id`, `tenant_id`, `tg_id`, `name`, `phone`, `last_delivery` (JSON), `news_opt_in`, `cart_remind_opt_in`, `created_at` | unique (`tenant_id`, `tg_id`) |
| `scheduled_jobs` | як Slotiva: `id`, `tenant_id`, `kind`, `ref_id`, `run_at`, `status`, `attempts`, `payload`, `created_at` | (`status`, `run_at`), unique (`kind`, `ref_id`) |
| `demo_overrides` | `tenant_id`, `ref_id`, `data` (JSON), `updated_at` | PK (`tenant_id`, `ref_id`) |
| `daily_stats` | як Slotiva: лічильники помилок і подій за день | PK (`day`, `key`) |

**Каталог** (у демо — у пресеті, поки не змінено)

| Таблиця | Колонки | Індекси |
|---|---|---|
| `categories` | `id`, `tenant_id`, `name_uk`, `name_en`, `icon`, `tint`, `sort` | (`tenant_id`, `sort`) |
| `products` | `id`, `tenant_id`, `category_id`, `name_uk`, `name_en`, `short_uk`, `short_en`, `desc_uk`, `desc_en`, `usage_uk`, `usage_en`, `ingredients` (JSON `[{name, name_en, role_uk, role_en}]`), `cautions_uk`, `cautions_en`, `skin_types` (int, бітова маска), `concerns` (int, бітова маска), `badges` (int: hit, new), `visible`, `popularity`, `sort`, `search_text` (нормалізований uk+en для пошуку), `created_at`, `updated_at`, `version` | (`tenant_id`, `category_id`, `visible`), (`tenant_id`, `popularity`) |
| `product_images` | `id`, `tenant_id`, `product_id`, `sort`, `src` (шлях статики або `tg:<file_id>` або `r2:<key>`), `w`, `h` | (`product_id`, `sort`) |
| `variants` | `id`, `tenant_id`, `product_id`, `label_uk`, `label_en`, `amount` (число), `unit` (ml/g/pcs), `price`, `old_price`, `stock`, `reserved`, `sku`, `sort` | (`product_id`, `sort`) |
| `stock_overrides` | демо: `tenant_id`, `variant_id`, `stock`, `reserved` | PK (`tenant_id`, `variant_id`) |
| `banners` | `id`, `tenant_id`, `image`, `title_uk`, `title_en`, `link`, `sort` | (`tenant_id`, `sort`) |
| `promo_codes` | `id`, `tenant_id`, `code` (верхній регістр), `type` (percent/amount), `value`, `min_total`, `category_id`, `valid_until`, `max_uses`, `once_per_customer`, `active`, `used_count`, `created_at` | unique (`tenant_id`, `code`) |
| `kb_articles` | `id`, `tenant_id`, `section`, `title_uk`, `title_en`, `body_uk`, `body_en`, `visible`, `updated_at`, `version` | (`tenant_id`, `section`) |

**Покупки**

| Таблиця | Колонки | Індекси |
|---|---|---|
| `favorites` | `tenant_id`, `customer_id`, `product_id`, `created_at` | PK (`customer_id`, `product_id`) |
| `carts` | `id`, `tenant_id`, `customer_id`, `promo_code`, `updated_at`, `reminded_at` | unique (`customer_id`); (`updated_at`) для нагадувань |
| `cart_items` | `cart_id`, `variant_id`, `qty`, `added_at` | PK (`cart_id`, `variant_id`) |
| `orders` | `id`, `tenant_id`, `no` (int, наскрізний у межах tenant), `customer_id`, `status`, `payment_method` (online/cod), `items_total`, `discount`, `delivery_cost`, `total`, `promo_code`, `contact_name`, `phone`, `delivery` (JSON: тип, місто й відділення НП з `ref`, або самовивіз), `comment`, `ttn`, `cancel_reason`, `hold_until`, `created_at`, `updated_at`, `version` | (`tenant_id`, `status`, `created_at`), (`customer_id`, `created_at`), unique (`tenant_id`, `no`), (`status`, `hold_until`) |
| `order_items` | `order_id`, `variant_id`, `product_id`, `name_uk`, `name_en`, `label_uk`, `label_en`, `price`, `qty`, `image` | PK (`order_id`, `variant_id`) |
| `order_events` | `id`, `order_id`, `status`, `by_tg_id`, `note`, `at` | (`order_id`, `at`) |
| `payments` | як Slotiva: `id`, `tenant_id`, `order_id`, `provider`, `invoice_id`, `status`, `amount`, `page_url`, `failure_reason`, `provider_modified_at`, `checked_at`, `refunded`, `refund_ext_ref`, `refund_status`, `created_at`, `updated_at` | unique (`provider`, `invoice_id`), (`status`, `updated_at`), (`order_id`), частковий на незавершені повернення |
| `payment_events` | як Slotiva: `provider`, `invoice_id`, `modified_at`, `status`, `received_at` (ідемпотентність вебхуків) | PK (`provider`, `invoice_id`, `modified_at`, `status`) |
| `promo_uses` | `promo_id`, `customer_id`, `order_id`, `at` | PK (`promo_id`, `order_id`); (`promo_id`, `customer_id`) |

**AI і комунікації**

| Таблиця | Колонки | Індекси |
|---|---|---|
| `ai_dialogs` | `id`, `tenant_id`, `customer_id`, `status` (ai/waiting_human/human), `context` (JSON: товар чи замовлення, з якого відкрито), `unknown_count`, `handover_at`, `manager_tg_id`, `last_at`, `created_at` | (`tenant_id`, `status`, `last_at`), unique (`customer_id`) — один активний діалог на покупця |
| `ai_messages` | `id`, `dialog_id`, `role` (user/assistant/manager/system), `text`, `product_ids` (JSON), `channel` (app/bot), `tg_message_id`, `created_at` | (`dialog_id`, `created_at`) |
| `ai_handover_msgs` | `tenant_id`, `manager_tg_id`, `tg_message_id`, `dialog_id` — щоб відповідь менеджера reply'єм знайшла діалог | PK (`manager_tg_id`, `tg_message_id`) |
| `ai_unknown` | `tenant_id`, `question_key` (нормалізоване питання), `sample`, `count`, `last_at` | PK (`tenant_id`, `question_key`) |
| `ai_cache` | `scope` (preset або tenant), `key` (підказка-чип), `lang`, `catalog_version`, `answer` (JSON), `created_at` — готові відповіді на чипи (`07-ai.md` §4.4) | PK (`scope`, `key`, `lang`) |
| `ai_usage` | `tenant_id`, `day`, `customer_id` (або `*` для магазину), `count`, `tokens` | PK (`tenant_id`, `day`, `customer_id`) |
| `broadcasts` | `id`, `tenant_id`, `audience`, `text_uk`, `text_en`, `image`, `button` (JSON), `status`, `total`, `sent`, `failed`, `clicks`, `cursor`, `created_by`, `created_at`, `finished_at` | (`tenant_id`, `created_at`) |
| `bot_state` | як Slotiva: очікуване введення в чаті (`awaiting`) | PK (`tg_id`) |

### 6.2 Атомарність грошей і залишків

- **Залишки захищає сама база:** у `variants` і `stock_overrides` — `CHECK (stock >= 0 AND reserved >= 0 AND reserved <= stock)`. D1 виконує `db.batch()` як одну транзакцію, тож порушення CHECK в будь-якому рядку відкочує весь batch.
- **Резерв під онлайн-оплату** — один batch: `UPDATE variants SET reserved = reserved + :q WHERE id = :v` для кожної позиції + `INSERT orders` + `INSERT order_items` + `INSERT order_events`. Не вистачило хоч однієї одиниці → CHECK → відкіт → `409 OUT_OF_STOCK` з переліком (E-01). У демо перед UPDATE той самий batch робить `INSERT OR IGNORE INTO stock_overrides` зі значеннями пресету. Тест «два покупці, остання одиниця» обов'язковий (S-02).
- **Оплата підтверджена:** `stock -= q, reserved -= q`; **закінчився час / скасовано:** `reserved -= q`.
- **Оплата при отриманні:** списання `stock -= q` одразу при створенні, повернення при скасуванні.
- **Номер замовлення** `no` — `MAX(no)+1` у тому самому batch з unique-індексом; конфлікт → повтор (рідкісний).
- Суми рахує лише сервер (`shop/pricing.ts`); клієнт показує те, що повернув сервер.

### 6.3 Міграції

`drizzle-kit generate` → `migrations/*.sql` → `npm run db:migrate:local / :remote`. Ручних змін схеми в продакшні немає.

## 7. API (Hono)

### 7.1 Загальне (як Slotiva)

- Усі `/api/*` вимагають `Authorization: tma <initData>`; `verifyInitData` (HMAC-SHA256, `auth_date` ≤ 24 год). Помилка → `401 INIT_DATA_EXPIRED` / `401 UNAUTHORIZED`.
- Middleware кладе в контекст: `tgUser`, `user`, `tenant`, `role`, `customer`, `db`, `source`, `now`. У демо — ледаче скидання (§5) і `demoBudget` на не-GET.
- Валідація — zod-схеми з `shared/types.ts` → `422 VALIDATION`.
- Помилка — завжди `{ "error": { "code": "...", "details"?: {...} } }`; людський текст за кодом формує Mini App (`04-flows.md` §6–7).
- Ліміти — binding `ratelimits` (§12): `RL_READ` 60/хв, `RL_WRITE` 20/хв, `RL_ADMIN` 120/хв, `RL_AI` 6/хв → `429 RATE_LIMITED`.

**Коди помилок:** `UNAUTHORIZED`, `INIT_DATA_EXPIRED`, `FORBIDDEN`, `OWNER_ONLY`, `NOT_FOUND`, `VALIDATION`, `OUT_OF_STOCK` (`details.items`), `PRICE_CHANGED` (`details.items`, `details.total`), `PROMO_INVALID` (`details.reason`), `ORDER_NOT_CANCELLABLE`, `PAYMENT_FAILED`, `VERSION_CONFLICT`, `AI_LIMIT_USER`, `AI_LIMIT_SHOP`, `AI_UNAVAILABLE`, `NP_UNAVAILABLE`, `BROADCAST_TOO_SOON`, `RATE_LIMITED`, `DEMO_LIMIT`, `DEMO_FULL`, `INTERNAL`.

### 7.2 Покупець

| Метод і шлях | Що | Примітка |
|---|---|---|
| `GET /api/me` | Профіль, мова, роль, демо-стан, лічильник кошика, онбординг пройдено | Перший виклик Mini App; створює пісочницю в демо |
| `PATCH /api/me` | Мова, ім'я, телефон, `news_opt_in`, `onboarded` | |
| `GET /api/shop` | Категорії, банери, хіти, новинки, налаштування (поріг доставки, самовивіз) | `no-cache` + ETag за вмістом |
| `GET /api/catalog` | **Увесь видимий каталог компактно** (товари + варіанти + ціни + залишки + мініатюри) | Для клієнтського пошуку й фільтрів (≤ 2 000 товарів, `shop/search.ts`); `no-cache` + ETag за вмістом |
| `GET /api/products/:id` | Повна картка товару | |
| `GET/PUT/DELETE /api/favorites[/:productId]` | Обране | |
| `GET /api/cart` | Кошик з актуальними цінами, залишками, промокодом, підсумком | |
| `PUT /api/cart/items/:variantId {qty}` | Додати / змінити кількість (0 = видалити) | Оптимістично в UI |
| `PUT /api/cart/promo {code}` / `DELETE` | Промокод | `PROMO_INVALID` з причиною |
| `POST /api/cart/reorder/:orderId` | Повторити замовлення | Повертає різницю (`T-REORDER-DIFF`) |
| `POST /api/checkout/quote` | Перевірка перед оформленням: залишки, ціни, промокод, доставка, строк | `OUT_OF_STOCK` / `PRICE_CHANGED` / `PROMO_INVALID` |
| `POST /api/checkout {contact, delivery, payment, comment, quoteHash}` | Створити замовлення; для онлайн — рахунок mono; відповідь `{order, payUrl}` (`payUrl: null` — сторінка оплати не відкрилась) | `quoteHash` гарантує, що покупець погодився саме з цією сумою (E-02) |
| `GET /api/orders` / `GET /api/orders/:id` | Мої замовлення / деталі (з подіями) | |
| `POST /api/orders/:id/pay` | `payUrl` відкритого або нового рахунка для `pending_payment` | ≤ 5 рахунків на замовлення, не частіше ніж раз на 10 с |
| `GET /api/orders/:id/payment` | Стан оплати для S-PAY-WAIT (опитування раз на 3 с) | mono питаємо не частіше ніж раз на 5 с |
| `POST /api/orders/:id/to-cart` | Скасувати неоплачене замовлення й повернути товари та промокод у кошик | Спершу питаємо mono: оплачене не скасовується |
| `POST /api/orders/:id/cod` | Перейти на оплату при отриманні | Лише поки товар зарезервовано |
| `POST /api/orders/:id/cancel` | Скасувати до `confirmed` | `ORDER_NOT_CANCELLABLE` |
| `GET /api/delivery/cities?q=` · `GET /api/delivery/warehouses?city=&q=` | Проксі Нової пошти | §11 |

### 7.3 AI

| Метод і шлях | Що |
|---|---|
| `GET /api/ai/dialog` | Історія діалогу (останні 50 повідомлень), статус, залишок ліміту |
| `POST /api/ai/chat {text, context?}` | **SSE-потік**: події `delta` (текст), `products` (масив карток з реальними цінами й наявністю), `handover`, `done {messageId}`, `error {code}` |
| `POST /api/ai/handover` | «Покликати менеджера» |

### 7.4 Адмін (`role ∈ {owner, manager}`; позначка 🔒 — лише owner)

| Група | Маршрути |
|---|---|
| Головна | `GET /api/admin/home` (лічильники «Чекає на вас», сьогодні) |
| Замовлення | `GET /api/admin/orders?status=&q=&cursor=`, `GET /api/admin/orders/:id`, `POST /api/admin/orders/:id/status {to, ttn?, reason?, version}` |
| Товари | `GET /api/admin/products`, `POST /api/admin/products`, `PUT /api/admin/products/:id {…, version}`, `PATCH /api/admin/products/:id/visible`, категорії: `GET/POST/PUT/DELETE /api/admin/categories[/:id]` |
| Залишки | `GET /api/admin/stock?filter=`, `PATCH /api/admin/stock/:variantId {stock}` (менеджер теж) |
| Медіа | `POST /api/admin/media` (multipart, WebP до 4 розмірів, ≤ 10 МБ) → `{src}` |
| Промокоди 🔒 | `GET/POST/PUT/DELETE /api/admin/promos[/:id]` |
| База знань 🔒 | `GET/POST/PUT/DELETE /api/admin/kb[/:id]`, `POST /api/admin/kb/test {question, draft?}` (SSE, відповідь Мії з чернеткою статті) |
| Діалоги | `GET /api/admin/dialogs?tab=`, `GET /api/admin/dialogs/:id`, `POST /api/admin/dialogs/:id/reply {text}`, `POST /api/admin/dialogs/:id/release`, `GET /api/admin/ai/unknown` 🔒 |
| Розсилки 🔒 | `GET /api/admin/broadcasts`, `POST /api/admin/broadcasts/preview` (надіслати собі), `POST /api/admin/broadcasts`, `GET /api/admin/broadcasts/audience?type=` (кількість) |
| Статистика 🔒 | `GET /api/admin/stats?period=today|7d|30d` |
| Налаштування 🔒 | `GET/PUT /api/admin/settings`, банери `GET/POST/PUT/DELETE /api/admin/banners[/:id]`, команда `GET /api/admin/team`, `POST /api/admin/team/invite`, `DELETE /api/admin/team/:tgId`, Sheets `PUT /api/admin/sheets {url}`, `GET /api/admin/sheets/status` |

Редагування з `version` (оптимістичне блокування) → `409 VERSION_CONFLICT`, якщо хтось змінив раніше.

### 7.5 Демо

`POST /api/demo/view {buyer|owner|manager}` · `POST /api/demo/reset`. Лише в `MODE=demo`, інакше 404.

## 8. Бот, вебхуки, cron

### 8.1 Маршрути Worker'а

`assets.run_worker_first: ["/api/*", "/bot/*", "/pay/*", "/media/tg/*", "/media/r2/*"]`, решта — статика Mini App.

| Шлях | Хто кличе | Захист |
|---|---|---|
| `POST /bot/webhook` | Telegram | `X-Telegram-Bot-Api-Secret-Token` = `WEBHOOK_SECRET` (`safeEqual`) |
| `POST /pay/mono/webhook` | monobank | Підпис `X-Sign` (ECDSA, публічний ключ mono) — обов'язково (`08-payments.md`) |
| `GET /pay/return` | Браузер після оплати | Повертає в Mini App (`t.me/<bot>?startapp=o_<id>`) |
| `GET /media/tg/:fileId` | Mini App | Файл з Telegram (`getFile`), Cache API 30 днів; `fileId` перевіряється проти `product_images` |

### 8.2 Бот (grammY)

- Обробники: `/start` (+ payload `inv_…`, `orders`, `mia`, `admin`), `/shop`, `/orders`, `/mia`, `/lang`, `/help`, `/admin`, callback-кнопки (`cart:add:<variantId>`, `cart:remind:off`, `news:off`, `news:on`, `adm:confirm:<orderId>`, `ai:release:<dialogId>`, `ai:human`, `lang:<code>`), текст.
- **Текст поза командами:**
  - відповідь (reply) менеджера на `MSG-ADM-HANDOVER` / `MSG-ADM-RELAY` → покупцю (`ai_handover_msgs` знаходить діалог);
  - діалог покупця у статусі `human` / `waiting_human` → пересилання менеджерам;
  - інакше → Мія.
- **Відповідь Мії в боті не блокує вебхук:** обробник одразу відповідає Telegram'у 200, а генерацію запускає в `ctx.waitUntil` (до 30 с після відповіді): `sendChatAction('typing')` → відповідь → картки товарів окремими повідомленнями. Так Telegram не повторює оновлення через довгу відповідь.
- Усі надсилання — через `core/telegram/send.ts`: 403 → `users.bot_blocked = 1`; 429 → повтор через `retry_after`.
- Помилки вебхука логуються, відповідь завжди 200 (як Slotiva).

### 8.3 Cron — один `* * * * *`

Спершу `scheduler/due.ts`: один запит «що має роботу саме зараз», порожня хвилина = 1 запит (з Slotiva).

| Що | Коли | Ліміт за запуск |
|---|---|---|
| Черга `scheduled_jobs` (`pending AND run_at <= now`): повідомлення про статуси, нагадування про кошик, `sheets_sync`, таймаут передачі людині (24 год), пакети розсилки | щохвилини | ≤ 16 завдань (≤ 50 підзапитів) |
| Протермінування `pending_payment` з `hold_until < now` → `expired`, зняття резерву, товари назад у кошик, MSG-ORDER-EXPIRED | щохвилини | ≤ 5 замовлень, кожне спершу звіряється з mono |
| Звірка «зависших» оплат (> 2 хв без вебхука) | щохвилини | ≤ 5 запитів до mono |
| Незавершені повернення (> 2 хв без новин) | щохвилини | ≤ 5 |
| Покинуті кошики (оновлені 2 год тому, без замовлення, згода є, `reminded_at` порожнє) → завдання `cart_remind` | раз на 5 хв | ≤ 20 кошиків |
| Розсилка: наступний пакет | щохвилини, поки є активна | ≤ 25 повідомлень (Telegram — до 30/с, підзапити — 50) → ~1 500 на годину |
| Звіт розробнику за вчора (ліміти D1, помилки, нові пісочниці) | з 09:00 за Києвом, раз на добу | 6 підзапитів |
| Прибирання неактивних пісочниць | щохвилини 04:00–07:00 за Києвом | 3 пісочниці |

**Ідемпотентність** — як у Slotiva: завдання береться `UPDATE … SET status='done' WHERE id=? AND status='pending'`, надсилається лише при `changes = 1`; unique (`kind`, `ref_id`); повтор лише при явній відмові Telegram (429, 5xx), до 5 спроб; `sheets_sync` — «оренда» з `run_at + 5 хв`.

**Коли створюються завдання:** зміна статусу або оплата → у тому ж batch `order_msg` (ref `<orderId>:<новина>`) і `adm_msg` (ref `<orderId>:<новина>:<tgId>`) + `sheets_sync` (етап 7); передача людині → `handover_timeout` (+24 год); розсилка → `broadcast:<id>` (переплановується, поки не завершено).

## 9. Фото товарів

| Що | Де | Чому |
|---|---|---|
| Демо-фото (61 зображення × 4 розміри) | Статика `webapp/public/media/rosynka/<id>-<w>.webp`, генерує `scripts/optimize-media.ts` з `assets/` | Безкоштовно, CDN Cloudflare, без записів у D1 |
| Фото, які адмін завантажує в продакшні (за замовчуванням) | **Telegram як сховище**: Mini App стискає фото в браузері до WebP 1600/800/400/160 → `POST /api/admin/media` → Worker надсилає файли `sendDocument` у службовий приватний канал магазину (`MEDIA_CHAT_ID`) → зберігає `file_id` → `GET /media/tg/:fileId` (Cache API, 30 днів) | Не потрібна платіжна картка в Cloudflare; Telegram зберігає файли безкоштовно; `sendDocument`, а не `sendPhoto`, бо фото Telegram перестискає |
| Опція для замовника | **R2** (`MEDIA_STORE=r2`, binding `MEDIA`), той самий інтерфейс `MediaStore` | Швидше першого завантаження з Telegram; потрібна картка на акаунті Cloudflare |
| Фото в демо-адмінці | Те саме, що продакшн, у службовий канал демо; видаляються з пісочницею (лише посилання; файли в каналі лишаються, це прийнятно) | |

`src` у БД: `/media/rosynka/...` (статика), `tg:<file_id>` або `r2:<key>`; Mini App перетворює на URL з потрібною шириною.

## 10. AI-консультант — архітектура (деталі моделі й промпту — `07-ai.md`)

```
Покупець ──► /api/ai/chat (SSE) або бот (waitUntil)
              │
              ├─ guard: ліміти (ai_usage), RL_AI, стан діалогу (human → не до AI)
              ├─ prompt: системні правила + коротка «вітрина» магазину (категорії, акції, правила)
              ├─ цикл до 3 кроків: модель ⇄ інструменти
              │     search_products(query, filters) → до 8 товарів з каталогу (shop/search.ts)
              │     get_product(id)                → картка з поточною ціною й наявністю
              │     get_kb(section | query)        → статті бази знань
              │     handover(reason)               → передача людині
              ├─ відповідь моделі: текст + список product_id
              ├─ перевірка (guard): кожен product_id існує й видимий; ціни в тексті = поточним;
              │                     заборонені слова (`04-flows` F-AI5) → переписати або безпечна відмова
              └─ картки товарів формує СЕРВЕР з БД (не модель) → SSE `products` / повідомлення бота
```

**Головний захист від вигадок:** модель ніколи не «пише» картку товару — вона лише називає `product_id`, а назву, ціну, фото й наявність підставляє сервер з бази. Ціни в тексті перевіряються на збіг з реальними.

**Контекст:** останні 8 повідомлень діалогу + контекст відкриття (товар / замовлення). Історія старша — не передається (економія токенів).

**Провайдер:** інтерфейс `AiProvider.complete({system, messages, tools, stream})`; реалізації для Workers AI / Claude / OpenAI-сумісних API — `07-ai.md`. Ключ — секрет `AI_API_KEY`, модель — `AI_MODEL`.

**CPU:** очікування відповіді моделі — це I/O, не CPU; розбір потокових фрагментів — мікросекунди на подію. Пошук по каталогу (≤ 2 000 товарів у пам'яті) — < 2 мс.

## 11. Інтеграції

**Нова пошта** (`integrations/novaposhta.ts`, деталі ключа й методів — `08-payments.md`). Довідник міст і відділень **не копіюємо в D1** (десятки тисяч рядків з'їли б ліміт записів): Worker проксує пошук (`q` ≥ 2 символи) і кешує відповіді в Cache API (міста — 7 днів, відділення міста — 1 добу). Недоступність → `NP_UNAVAILABLE` → ручне введення (E-14).

**Google Sheets** — як у Slotiva: сервісний акаунт, JWT RS256 через WebCrypto, токен у Cache API 50 хв, експорт — завдання `sheets_sync` у cron (≤ 16 замовлень за раз), аркуш «Rosynka», рядок на замовлення оновлюється при зміні статусу. Колонки — `04-flows.md` F-A10. Повтори 1/5/30/30 хв, після 5 невдач — плашка в адмінці й повтори щогодини.

**Платежі** — `core/pay/` з Slotiva (`PaymentProvider`, mono, вебхук, звірка); повністю — `08-payments.md`.

## 12. Змінні середовища

| Назва | Тип | Примітка |
|---|---|---|
| `MODE` | var | `demo` / `production` |
| `PUBLIC_URL` | var | `https://rosynka.<subdomain>.workers.dev` |
| `BOT_USERNAME` | var | `rosynka_bot` |
| `DEFAULT_TIMEZONE` | var | `Europe/Kyiv` |
| `CURRENCY` | var | `UAH` |
| `INITIAL_OWNER_IDS` | var | продакшн: Telegram ID власника(ів) |
| `PAYMENT_PROVIDER` | var | `mono` |
| `MEDIA_STORE` | var | `telegram` (типово) / `r2` |
| `AI_PROVIDER` · `AI_MODEL` | var | `07-ai.md` |
| `CF_ACCOUNT_ID` | var | для звіту про ліміти D1 |
| `DEMO_SHEET_ID` | var | демо: спільна анонімна таблиця |
| `TELEGRAM_API_ROOT` | var | лише тести |
| `BOT_TOKEN` | secret | |
| `WEBHOOK_SECRET` | secret | випадковий рядок |
| `MONO_TOKEN` | secret | тестовий у демо |
| `NP_API_KEY` | secret | ключ API Нової пошти, необов'язковий (рішення 81) |
| `AI_API_KEY` | secret | порожньо для Workers AI (binding `AI`) |
| `MEDIA_CHAT_ID` | secret | службовий приватний канал для фото |
| `LINK_SECRET` | secret | HMAC запрошень у команду |
| `GOOGLE_SA_KEY` · `GOOGLE_SA_EMAIL` | secret | Google Sheets |
| `CONTACT_TELEGRAM` | secret | демо: юзернейм розробника для «Хочете такий магазин?» (рішення 8) |
| `DEV_TELEGRAM_ID` | secret | щоденний звіт розробнику |
| `CF_ANALYTICS_TOKEN` | secret | «Account Analytics: Read» для звіту |

Binding'и: `DB` (D1), `ASSETS`, `RL_READ` / `RL_WRITE` / `RL_ADMIN` / `RL_AI` (ratelimits), `AI` (лише якщо Workers AI), `MEDIA` (лише якщо R2). Локально — `.dev.vars` (у `.gitignore`), приклад — `.dev.vars.example` без значень. Репозиторій публічний: усе, що ідентифікує розробника, — секрети (урок 19).

## 13. Що змінюємо відносно Slotiva і чому

| Що | Slotiva | Тут | Чому |
|---|---|---|---|
| Спільний код | у `core/` впереміш із логікою записів | `src/core/` без знання про товари; логіка — `src/shop/` | основа майбутнього `tg-miniapp-starter` (рішення 2) |
| Копіювання каталогу в демо | увесь каталог за раз | по розділах (товари / база знань / промокоди / банери) | каталог магазину більший; редагування однієї статті не копіює 29 товарів |
| Залишки в демо | — | `stock_overrides` | покупки змінюють залишки без копіювання каталогу |
| Пошук | — | клієнтський (`/api/catalog` + `shop/search.ts`) + серверний для AI | миттєвий пошук без запитів; FTS5 у D1 — у v2 для каталогів > 2 000 товарів |
| Медіа | лише читання з Telegram | завантаження в Telegram з адмінки + опція R2 | адмін додає фото товарів |
| Довгі операції в боті | — | `ctx.waitUntil` для відповіді Мії | вебхук не чекає на модель |
| Потокові відповіді | — | SSE | відповідь Мії за ≤ 3 с |
