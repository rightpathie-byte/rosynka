# CHANGELOG

## Етап 1 — Каркас, ядро з Slotiva, перший деплой (2026-12-18) — у процесі

**Зроблено:**
- Конфіги, CI, `wrangler.jsonc` (assets, cron, D1, Workers AI, ratelimits, observability).
- Ядро з Slotiva в `src/core/` разом із тестами: initData, crypto, time, money, format, i18n, log, помилки API, rateLimit, надсилання в Telegram, mono (провайдер, підпис, статуси, сторінка повернення), Google Sheets, бюджет підзапитів, звіт про ліміти Cloudflare.
- Worker: `/bot/webhook` (401 без секрету), `/pay/return`, порожній cron. Бот: `/start` uk/en. `scripts/setup-bot.ts`.
- Mini App: токени обох тем, Spectral та Inter, нижня навігація з п'ятьма порожніми вкладками.

**Рішення:** 54, 55, 56 у `docs/00-decisions.md`.

**Заміри:** 81 тест; JS Mini App 75 КБ gzip, CSS 3 КБ; Worker 38 КБ gzip.

**Стан для наступної сесії:**
- Не виконано: деплой, перевірка в Telegram (М-2, М-3), CI на GitHub і gitleaks, коміт.
- Автор ще має зробити: BotFather, акаунт Cloudflare, база D1, секрети, вебхук, GitHub.
- У `wrangler.jsonc` тимчасові `account_id`, `CF_ACCOUNT_ID`, `database_id` і `PUBLIC_URL`.
- `npm run dev` потребує `wrangler login`: Workers AI працює лише на Cloudflare. Без входу — `npx wrangler dev --local`.
- Почати з ручних кроків, перший — BotFather.
