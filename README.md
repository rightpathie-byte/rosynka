# Rosynka

Telegram-магазин доглядової косметики: бот + Mini App, AI-консультантка Мія, онлайн-оплата (plata by mono), доставка Новою поштою, адмінка для власника й менеджера, Google Sheets як проста CRM. Працює на безкоштовному плані Cloudflare.

*A Telegram shop template: bot + Mini App, an AI advisor, online payments, delivery, an admin part and Google Sheets export. One Cloudflare Worker, D1, React. Interface in Ukrainian and English.*

- **Демо:** [@rosynka_bot](https://t.me/rosynka_bot). Кожен відвідувач має власну пісочницю: купує тестовою оплатою, питає Мію, заходить в адмінку. Дані повертаються до початкових щоночі.
- **Шаблон:** той самий код розгортається для реального магазину за інструкцією нижче.

## Що всередині

| Частина | Технології |
|---|---|
| Сервер | Cloudflare Workers, Hono, grammY, D1 + Drizzle ORM, zod |
| Mini App | React, Vite, Tailwind CSS, TanStack Query |
| AI | Workers AI; відповідь моделі перевіряє сервер: ціни, товари й знижки лише з бази |
| Оплата | plata by mono: підписані вебхуки, звірка, повернення |
| Перевірка | TypeScript strict, Vitest, GitHub Actions, gitleaks |

## Свій магазин

Потрібні: Node.js 24, акаунт Cloudflare (безкоштовний, з підтвердженою поштою), Telegram. Команди виконуються в PowerShell у папці проєкту. Код: зелена кнопка **Code → Download ZIP** на GitHub або `git clone`.

**1. Бот.** @BotFather → `/newbot`. Збережіть токен. У @userinfobot дізнайтеся свій Telegram ID.

**2. Код і вхід у Cloudflare.**

```powershell
npm ci
npx wrangler login
npx wrangler whoami
npx wrangler d1 create rosynka-db
```

`whoami` показує ID акаунта, `d1 create` — ID бази. На питання, чи дописати базу в конфіг, відповідайте «no»: її ID вписується вручну на кроці 3. Назву `rosynka-db` не змінюйте, на неї спираються команди.

**3. `wrangler.jsonc`.** Замініть:

| Поле | Значення |
|---|---|
| `account_id`, `CF_ACCOUNT_ID` | ID акаунта з `whoami` |
| `name` | назва Worker'а латиницею, вона буде в адресі |
| `database_id` | ID бази з попереднього кроку |
| `MODE` | `production` |
| `SHOP_NAME` | назва магазину |
| `PUBLIC_URL` | `https://<name>.<піддомен>.workers.dev` |
| `BOT_USERNAME` | юзернейм бота без @ |
| `INITIAL_OWNER_IDS` | Telegram ID власника |
| `DEMO_SHEET_ID` | порожньо: `""` |

Піддомен видно в панелі Cloudflare → Workers & Pages. На новому акаунті його ще немає: Wrangler запропонує створити його під час першого деплою (крок 5). Тоді впишіть у `PUBLIC_URL` адресу, яку він покаже, і виконайте `npm run deploy` ще раз.

**4. Таблиці, магазин, товари.**

```powershell
npm run db:migrate:remote
npm run init-shop
npm run import-catalog -- products.csv
```

`init-shop` питає назву, Telegram ID власника й мову та створює магазин з товарами-зразками. `import-catalog` замінює їх вашими (без цього кроку їх можна змінити в адмінці). Перевірити файл, нічого не записуючи: `npm run import-catalog -- products.csv --check`.

**5. Перший деплой і секрети.** Секрети вводяться в термінал, у файли й чати їх не вставляють. `WEBHOOK_SECRET` і `LINK_SECRET` — довгі випадкові рядки з літер і цифр. `MONO_TOKEN` — токен еквайрингу з кабінету web.monobank.ua; без нього лишається оплата при отриманні.

```powershell
npm run deploy
npx wrangler secret put BOT_TOKEN
npx wrangler secret put WEBHOOK_SECRET
npx wrangler secret put LINK_SECRET
npx wrangler secret put MONO_TOKEN
```

**6. Бот знає адресу магазину.** Скопіюйте `.dev.vars.example` у `.dev.vars`, впишіть `BOT_TOKEN`, той самий `WEBHOOK_SECRET` і `PUBLIC_URL`, потім:

```powershell
npm run setup:bot
```

У @BotFather: `/setuserpic` — аватар, `/setname`, `/setdescription`, `/setabouttext` — назва й опис, Bot Settings → Configure Mini App — адреса магазину (потрібна для посилань `startapp`).

**7. Перевірка.** `/start` у боті → «Відкрити магазин» → купіть щось. `/admin` відкриває адмінку. У «Ще → Налаштування» заповніть контакти, адресу самовивозу, години менеджера й поріг безкоштовної доставки.

**8. Приберіть зразки, перш ніж кликати покупців.** Вони працюють по-справжньому:

- **Промокоди** (`WELCOME10`, `GLOW200` та інші) дають знижку. Вимкніть зайві: «Ще → Промокоди».
- **Банер** на головній — фото із зразковими флаконами Rosynka. Замініть або приховайте: «Ще → Банери».
- **База знань**: доставка, оплата, повернення й акції написані для зразка, а Мія відповідає саме з них.

### За бажанням

| Що | Як |
|---|---|
| Фото з адмінки | Приватний канал у Telegram, бот — адміністратор. ID каналу → `MEDIA_CHAT_ID` |
| Пошук відділень Нової пошти | Ключ API з бізнес-кабінету → `NP_API_KEY`. Без нього покупець вписує відділення сам |
| Google Sheets | Сервісний акаунт Google з увімкненим Sheets API. Ключ JSON одним рядком → `GOOGLE_SA_KEY`, посилання на таблицю — в адмінці |
| Звіт розробнику щодня | `DEV_TELEGRAM_ID`; для лімітів бази ще `CF_ANALYTICS_TOKEN` |

Секрети записує `npx wrangler secret put <НАЗВА>`.

## Файл товарів

Приклад — [examples/catalog.csv](examples/catalog.csv). CSV у кодуванні UTF-8, роздільник `;` або `,`; можна і JSON зі списком таких самих рядків. Один рядок — один об'єм товару; рядки з однаковим `code` стають варіантами одного товару.

- **Обов'язкові:** `code` (латиниця, цифри, дефіс), `category`, `name`, `amount`, `unit` (`ml`, `g`, `pcs`), `price` (у гривнях), `stock`.
- **Необов'язкові:** `old_price`, `sku`, `short`, `description`, `usage`, `components` («Алое: заспокоює | Гліцерин: зволожує»), `cautions`, `keywords` (слова для пошуку), `skin` (`dry`, `normal`, `combination`, `oily`, `sensitive`), `concerns`, `badges` (`hit`, `new`).
- **Англійська:** ті самі назви з `_en`: `name_en`, `category_en`, `short_en`…

Файл з помилкою не записується: команда назве рядок і колонку. Коли в магазині вже є замовлення, замінити каталог не можна; нові товари додає `--add`. Фото додаються в адмінці.

## Мія і база знань

Мія відповідає лише з каталогу й статей «Ще → База знань». Після `init-shop` там статті-зразки з назвою вашого магазину: перепишіть доставку, оплату, повернення й розповідь про магазин під себе, а тоді натисніть «Перевірити відповідь». Модель задає `AI_MODEL` у `wrangler.jsonc`.

## Розробка

```powershell
npm run dev
npm run typecheck
npm test
```

| Команда | Що робить |
|---|---|
| `npm run dev:webapp` | Mini App з миттєвим оновленням |
| `npm run db:generate` | Міграція після зміни `src/db/schema.ts` |
| `npm run media` | Фото з `assets/` → WebP чотирьох розмірів |
| `npm run ai:eval` | Прогін еталонних питань на справжній моделі |

Документація — у [docs/](docs/): функції, сценарії, дизайн, архітектура, оплата, тести.
