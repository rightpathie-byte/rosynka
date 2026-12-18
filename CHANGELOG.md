# CHANGELOG

## Етап 1 — Каркас, ядро з Slotiva, перший деплой (2026-12-19) — завершено

**Зроблено:**
- Конфіги, CI (типи, тести, збірка, audit, gitleaks), `wrangler.jsonc` (assets, cron, D1, Workers AI, ratelimits, observability).
- Ядро з Slotiva в `src/core/` разом із тестами: initData, crypto, time, money, format, i18n, log, помилки API, rateLimit, надсилання в Telegram, mono (провайдер, підпис, статуси, сторінка повернення), Google Sheets, бюджет підзапитів, звіт про ліміти Cloudflare; `src/db/batch.ts` і D1 для тестів.
- Worker `https://rosynka.rosynka.workers.dev`: `/bot/webhook` (401 без секрету), `/pay/return`, порожній cron. Бот `@rosynka_bot`: `/start` uk/en, описи, кнопка меню (`npm run setup:bot`).
- Mini App: токени обох тем, Spectral та Inter з Worker'а, нижня навігація з п'ятьма порожніми вкладками.
- `npm run cf:check` — зупиняє деплой і міграції, якщо Wrangler увійшов в інший акаунт Cloudflare.

**Рішення:** 54, 55, 56 у `docs/00-decisions.md`.

**Заміри:** 83 тести; CI 27 с; JS Mini App 75 КБ gzip, CSS 3 КБ; Worker 38 КБ gzip, старт 13 мс; записів D1 і нейронів — 0.

**Стан для наступної сесії:**
- «Готово, коли…» виконано. Перевірку на телефоні (М-2, М-3) автор підтвердив одним «готово», без моделі телефону: iPhone і Android окремо не зафіксовані.
- Автор зробив: BotFather, окремий акаунт Cloudflare, секрети `BOT_TOKEN`, `WEBHOOK_SECRET`, `LINK_SECRET` (у `.dev.vars` і на Cloudflare), репозиторій GitHub. База `rosynka-db` створена, таблиць ще немає.
- `docs/11-portfolio.md` не публікується (`.gitignore`) і є лише на комп'ютері автора.
- TODO етапу 2: `src/db/schema.ts` порожній; перенести `db/repos/demo` і `demoBudget` зі Slotiva (рішення 54); у `tests/helpers/d1.ts` заповнити `NOT_ON_INSERT`, якщо будуть часткові індекси.
- `npm run dev` потребує входу в Cloudflare, бо Workers AI не має локальної версії; без входу — `npx wrangler dev --local`.
- Почати з етапу 2 «База, пресет, логіка магазину»: промпт — у `docs/PROMPTS.md`.
