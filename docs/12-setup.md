# 12 — Стартовий пакет

`CLAUDE.md` лежить у корені проєкту. Тут — що зробити перед першою сесією, що автор створює руками і перший промпт для Claude Code.

## 1. Перед першою сесією

1. Перевірте, що в `C:\Projects\ai-shop` лежать лише `CLAUDE.md` і `docs\` (папку `assets\` для фото можна створити вже зараз).
2. Відкрийте папку у VS Code, запустіть Claude Code у цій папці.
3. Вставте перший промпт (розділ 3).

## 2. Що створюється руками

Claude Code на кожному етапі сам скаже, коли і що зробити, крок за кроком. Список — щоб бачити все наперед. **Жоден токен чи ключ не вставляється в чат** — ні в Claude Code, ні сюди: лише в `.dev.vars` і `npx wrangler secret put …`.

| # | Що | Коли | Де і як | Куди піде |
|---|---|---|---|---|
| 1 | **Бот у BotFather** | Етап 1 | Telegram → @BotFather → `/newbot` → ім'я `Rosynka — догляд за шкірою` → юзернейм `rosynka_bot` | Токен → `BOT_TOKEN` |
| 2 | **Репозиторій GitHub** | Етап 1 | github.com → New repository → `rosynka`, **Public**, без README | `git remote` |
| 3 | **Окремий акаунт Cloudflare** | Етап 1 | dash.cloudflare.com → Sign up з окремою поштою (можна `ваша.пошта+rosynka@gmail.com`) → підтвердити → Workers & Pages → піддомен `*.workers.dev` | `account_id` → `wrangler.jsonc` |
| 4 | **Wrangler у правильному акаунті** | Етап 1 | PowerShell у `C:\Projects\ai-shop`: `npx wrangler logout`, потім `npx wrangler login` (у браузері — новий акаунт), перевірка `npx wrangler whoami` | Деплой не потрапить в акаунт RPath чи Slotiva |
| 5 | **База D1** | Етап 1 | `npx wrangler d1 create rosynka-db` | `database_id` → `wrangler.jsonc` |
| 6 | **Службові секрети** | Етап 1 | `WEBHOOK_SECRET`, `LINK_SECRET` — випадкові рядки (Claude Code дасть команду для генерації) | `.dev.vars` + `wrangler secret put` |
| 7 | **Тестовий токен monobank** | ✅ вже є | — | `MONO_TOKEN` на етапі 5 |
| 8 | **Ключ API Нової пошти** (для демо не потрібен, рішення 81) | Реальний магазин | Бізнес-кабінет Нової пошти → Налаштування → Безпека → «Створити ключ» | `NP_API_KEY` |
| 9 | **Службовий канал для фото** | Етап 6 | Telegram → новий **приватний** канал «Rosynka media» → додати `@rosynka_bot` адміністратором з правом публікувати → Claude Code підкаже, як дізнатися ID каналу | `MEDIA_CHAT_ID` |
| 10 | **Фото товарів (NanoBanana 3)** | Почати зараз, готово до етапу 12 | 61 зображення за `03-brand.md` §5 (єдиний стиль, шаблони, перевірка §5.8), аватар бота §6. Імена файлів — за списком, який Claude Code дасть на етапі 12 (або одразу `p_<товар>-hero.png`, `p_<товар>-texture.png`, `p_<товар>-hand.png`) | `C:\Projects\ai-shop\assets\` |
| 11 | **Ключ Claude API** — лише якщо безкоштовна модель не пройде тест | Етап 8, за потреби | console.anthropic.com → поповнити $5 → API Keys → Create Key | `AI_API_KEY`, `AI_PROVIDER=anthropic` |
| 12 | **Другий акаунт Telegram** (або телефон друга) | Етап 9 | Для перевірки ролі менеджера й передачі розмови | — |
| 13 | **Google Cloud для Sheets** | Етап 10 | console.cloud.google.com → новий проєкт `rosynka` → увімкнути Google Sheets API → IAM → Service Accounts → створити → Keys → JSON | Вміст JSON → `GOOGLE_SA_KEY`, пошта акаунта → `GOOGLE_SA_EMAIL`; файл після цього видалити |
| 14 | **Демо-таблиця Google Sheets** | Етап 10 | Краще з окремого Google-акаунта. Таблиця «Rosynka — демо замовлення» → «Надати доступ» пошті сервісного акаунта (редагування) → «Доступ за посиланням: читач» | ID з посилання → `DEMO_SHEET_ID`; посилання — для портфоліо |
| 15 | **Ваш Telegram ID** | Етап 10 | Той самий, що для Slotiva (або @userinfobot) | `DEV_TELEGRAM_ID` (щоденний звіт) |
| 16 | **Токен аналітики Cloudflare** | Етап 10, за бажанням | dash.cloudflare.com → Manage Account → Account API tokens → Create Token → Custom → Account · Account Analytics · Read | `CF_ANALYTICS_TOKEN` |
| 17 | **Контакт «Хочете такий магазин?»** | Етап 11 | Ваш @юзернейм у Telegram | `CONTACT_TELEGRAM` (секрет, у репозиторій не потрапляє) |
| 18 | **Оформлення бота** | Етап 14 | BotFather: `/setuserpic` (аватар з `assets\`), Bot Settings → Configure Mini App → Main Mini App → адреса Worker'а | Аватар, кнопка «Відкрити», посилання `startapp` |

Повний список змінних середовища — `docs/06-architecture.md` §12.

## 3. Перший промпт для Claude Code

Скопіюйте весь блок у Claude Code:

```
Привіт! Починаємо новий проєкт — Rosynka, Telegram-магазин доглядової косметики (бот + Mini App) з AI-консультанткою Мією.

Прочитай CLAUDE.md у корені — там правила роботи. Уся підготовка вже зроблена: документи в docs/ (00–12), затверджений дизайн. Код ще не написаний.

Робимо Етап 1 «Каркас, ядро з Slotiva, перший деплой» з docs/10-build-plan.md. Прочитай лише розділи, вказані в цьому етапі.

Додатково на цьому етапі:
- Ядро переносимо з мого готового проєкту Slotiva: C:\Projects\Бот Онлайн-Запису (лише читати, нічого там не змінювати, .dev.vars не відкривати). Перелік файлів — docs/06-architecture.md §3. Перенось разом з їхніми тестами й прибирай з ядра слова booking/salon/master.
- Проєкт живе на ОКРЕМОМУ Cloudflare-акаунті. Додай account_id у wrangler.jsonc і перед будь-яким деплоєм перевіряй npx wrangler whoami.
- У wrangler.jsonc одразу підключи binding Workers AI (AI) — звір синтаксис з актуальною документацією Cloudflare.

Спершу коротко опиши план етапу і дочекайся мого «ок». Усе, що мені треба зробити руками (BotFather, Cloudflare, GitHub, секрети), веди по одному кроку. В кінці етапу — звіт, чек-лист перевірки і перший запис у CHANGELOG.md зі «Станом для наступної сесії» — усе за форматом із CLAUDE.md.
```

## 4. Наступні сесії

Кожен наступний етап — нова сесія: `/clear`, потім промпт етапу з `docs/PROMPTS.md`. Там же — промпт «продовжуємо незавершений етап» і «щось зламалось». Контекст між сесіями тримають `CLAUDE.md`, `CHANGELOG.md` (блок «Стан для наступної сесії») і `docs/00-decisions.md`.
