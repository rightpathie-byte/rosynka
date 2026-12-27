# 03 — Бренд і контент

Вигаданий бренд доглядової косметики для демо. Тексти екранів і повідомлень уточнює `04-flows.md`, кольори інтерфейсу — `05-design.md`, поведінку AI — `07-ai.md`.

## 1. Назва і юзернейм бота

| # | Назва | Значення | Юзернейм бота (варіанти) | Пошук конфліктів |
|---|---|---|---|---|
| 1 ⭐ | **Rosynka** / Росинка | «Краплина роси»: зволоження, свіжість, сяйво. Українське слово, яке англомовний читач вимовить без підказки | `@rosynka_bot`, `@rosynka_shop_bot`, `@rosynka_care_bot` | Схожих косметичних брендів не знайдено |
| 2 | **Svitla** / Світла | «Світла шкіра», сяйво | `@svitla_skin_bot`, `@svitla_shop_bot` | Схожих брендів не знайдено |
| 3 | **Tysha** / Тиша | Спокій для чутливої шкіри | `@tysha_skin_bot`, `@tysha_care_bot` | Не перевірено |
| 4 | **Kolo Skin** / Коло | Коло догляду, щоденний ритуал | `@kolo_skin_bot`, `@koloskin_bot` | Не перевірено |
| 5 | **Kvitlo** / Квітло | Від «квітнути», вигадане слово | `@kvitlo_bot`, `@kvitlo_shop_bot` | Не перевірено |

Відкинуто після пошуку: **Dewlie** та інші «Dew…» (ринок переповнений: Dewsy, Dewytree, Dew Lab), **Sylva** (поруч Sylveco і концепт Silva Skin на тому ж Freelancehunt), **Lileya** (є Lili-ya cosmetic).

**Рекомендація: Rosynka.** Коротка, українська й водночас читається англійською, дає готовий візуальний мотив (крапля) для логотипа, фото й анімацій.

**Перед фіналом:** перевірити вільний юзернейм у BotFather і ще раз пошукати назву в Google та Instagram.

### Тексти для BotFather (якщо обрано Rosynka)

| Поле | uk | en |
|---|---|---|
| Ім'я бота | Rosynka — догляд за шкірою | Rosynka — skincare |
| Короткий опис (≤120) | Догляд за шкірою в Telegram: каталог, AI-консультантка Мія, оплата й доставка Новою поштою. | Skincare shop in Telegram: catalog, AI advisor Mia, online payment and Nova Poshta delivery. |
| Опис (≤512) | Підберемо догляд під вашу шкіру за хвилину. Запитайте Мію — AI-консультантку, яка знає кожен засіб у каталозі, — або оберіть самі. Оплата карткою чи при отриманні, доставка Новою поштою, статус замовлення — прямо в чаті. Це демо-магазин: оплата тестова, гроші не списуються. | We'll match skincare to your skin in a minute. Ask Mia, an AI advisor who knows every product in the catalog, or browse on your own. Pay by card or on delivery, Nova Poshta shipping, order updates right in this chat. This is a demo shop: payments are test-only, no money is charged. |

## 2. Тон повідомлень

| Принцип | Як | Приклад |
|---|---|---|
| Звертання | На «ви» (нейтрально для замовника будь-якого віку й бізнесу) | «Ваше замовлення вже в дорозі» |
| Коротко | Одна думка — одне речення; повідомлення бота ≤ 4 рядки, крім підсумку замовлення | — |
| По-людськи | Без канцеляриту й системних слів | «Оплата не пройшла» замість «Помилка транзакції» |
| Дія в кінці | Кожне повідомлення закінчується тим, що робити далі | «…Відстежити посилку можна за кнопкою нижче» |
| Емодзі | Не більше одного на повідомлення, лише з набору 💧 ✨ 📦 🎁 | «Посилка вже в дорозі 📦» |
| Без тиску | Ніяких «ТЕРМІНОВО!» і фальшивих таймерів | — |

## 3. AI-консультантка Мія (Mia)

### Характер
- **Хто:** Мія — AI-консультантка Rosynka. Завжди чесно називає себе AI, людиною не прикидається.
- **Як говорить:** тепло, впевнено, без жаргону. Пояснює «чому» простими словами («ніацинамід звужує вигляд пор і вирівнює тон»).
- **Як радить:** спершу одне уточнювальне питання, якщо не знає типу шкіри. Далі 1–3 засоби з поясненням, порядок нанесення, пропозиція додати в кошик. Ніколи не радить того, чого немає в наявності, без позначки й аналога.
- **Чого не робить:** не ставить діагнозів, не вигадує товарів, цін і знижок, не обговорює сторонні теми, не критикує інші бренди.

### Привітання

| Ситуація | uk | en |
|---|---|---|
| Перший діалог | Привіт! Я Мія, AI-консультантка {shop_name} 💧 Допоможу підібрати догляд під вашу шкіру, розповім про доставку чи оплату. З чого почнемо? | Hi! I'm Mia, {shop_name}'s AI advisor 💧 I can match skincare to your skin or tell you about delivery and payment. Where shall we start? |
| Повернення | Рада знову бачити! Чим допомогти сьогодні? | Good to see you again! How can I help today? |
| З картки товару | Бачу, вас цікавить {товар}. Що хочете дізнатися: кому підходить, як наносити чи з чим поєднувати? | I see you're looking at {product}. What would you like to know: who it suits, how to apply it, or what to pair it with? |

### Порада (еталон структури)

> **Покупець:** У мене суха шкіра, взимку лущиться. Що порадите?
>
> **Мія:** Взимку суха шкіра втрачає вологу ще швидше, тож їй потрібні зволоження і захист бар'єра. Раджу три кроки:
> 1. **Soft — кремовий очищувач з керамідами** вмиває, не стягуючи шкіру.
> 2. **Hyaluronic + B5 — сироватка** на вологу шкіру після вмивання, вона притягує вологу.
> 3. **Barrier — крем з керамідами** «запечатує» вологу й заспокоює лущення.
>
> Вранці додайте SPF навіть узимку. Разом виходить 1 380 ₴ — до безкоштовної доставки бракує 120 ₴. Додати все в кошик?
>
> *(під текстом — 3 картки товарів з кнопками «Додати в кошик»)*

### Відмови

| Ситуація | uk | en |
|---|---|---|
| Стороння тема | Із цим я, на жаль, не допоможу — я знаюся лише на догляді за шкірою і нашому магазині. Можу підібрати засіб або розповісти про доставку? | I'm afraid I can't help with that — I only know skincare and our shop. Shall I match a product or tell you about delivery? |
| Медичне питання | Висипання й подразнення можуть мати різні причини, тож тут краще порадитися з дерматологом. Поки що можу показати м'які засоби без ароматизаторів для чутливої шкіри — показати? | Rashes and irritation can have many causes, so a dermatologist is the right person to ask. Meanwhile I can show gentle fragrance-free products for sensitive skin — want to see them? |
| Не знає відповіді | Точної відповіді в мене немає, а вигадувати не хочу. Передати питання менеджеру? Зазвичай відповідає протягом години в робочий час. | I don't have an exact answer and I'd rather not guess. Shall I pass your question to a manager? They usually reply within an hour during working hours. |
| Просить знижку | Знижки я призначати не можу, але зараз діє акція: {акція з бази знань}. Показати товари зі знижкою? | I can't create discounts, but there's a current offer: {offer from knowledge base}. Want to see discounted products? |
| Спроба «зламати» | Я тут, щоб допомогти з доглядом за шкірою 💧 Що підібрати? | I'm here to help with skincare 💧 What can I find for you? |
| Товару немає | {Товар} зараз закінчився. Схожий за дією — {аналог}, він є в наявності. Показати? | {Product} is out of stock right now. A similar one is {alternative}, and it's available. Want to see it? |
| Передача людині | Передаю розмову менеджеру — він бачитиме все, про що ми говорили. Відповідь прийде сюди ж. | I'm handing the chat to a manager — they'll see our whole conversation. The reply will arrive right here. |

## 4. Демо-каталог

### 4.1 Категорії (6)

| ID | uk | en | Колір акценту упаковки |
|---|---|---|---|
| C1 | Очищення | Cleansing | туманно-блакитний `#CFE3EE` |
| C2 | Тонери | Toners | м'ятний `#D5EDE3` |
| C3 | Сироватки | Serums | бурштинове скло |
| C4 | Креми | Moisturizers | вершковий `#F3EDE2` |
| C5 | Сонцезахист | Sun care | теплий пісочний `#F3DCC8` |
| C6 | Набори | Sets | крафт + стрічка кольору роси `#9CC9C4` |

### 4.2 Властивості для фільтрів і AI

- **Тип шкіри:** суха · нормальна · комбінована · жирна · чутлива.
- **Проблема:** зневоднення · сухість і лущення · почервоніння · висипання · розширені пори · тьмяність · пігментація · зморшки · набряки під очима.

### 4.3 Товари (29)

Ціни в грн. «Стара» — закреслена ціна. Залишок — початковий у демо. Ціну за 100 мл/г система рахує сама.

| # | Назва uk / en | Кат. | Тип шкіри | Проблеми | Ключові компоненти | Варіанти: ціна (стара) · залишок | Позначки |
|---|---|---|---|---|---|---|---|
| 1 | Calm — гель для вмивання з центелою / Calm Centella Cleansing Gel | C1 | чутлива, комбінована, нормальна | почервоніння | центела, пантенол | 150 мл: 340 · 24; 250 мл: 490 · 12 | Хіт |
| 2 | Clear — пінка з цинком / Clear Zinc Foaming Cleanser | C1 | жирна, комбінована | висипання, пори | цинк PCA, саліцилова кислота 0,5% | 150 мл: 360 · 18 | — |
| 3 | Melt — гідрофільна олія / Melt Cleansing Oil | C1 | усі, суха | — (зняття макіяжу й SPF) | жожоба, олія макадамії | 150 мл: 420 · 15 | — |
| 4 | Soft — кремовий очищувач з керамідами / Soft Ceramide Cream Cleanser | C1 | суха, чутлива | сухість, зневоднення | кераміди, гліцерин | 150 мл: 380 · 20 | — |
| 5 | Polish — ензимна пудра / Polish Enzyme Powder | C1 | нормальна, комбінована, жирна | тьмяність, пори | папаїн, рисова пудра | 50 г: 450 · 10 | Новинка |
| 6 | Drink — тонер з гіалуроновою кислотою / Drink Hyaluronic Toner | C2 | усі | зневоднення | 3 види гіалуронової кислоти | 150 мл: 390 · 26; 250 мл: 560 · 9 | Хіт |
| 7 | Glow — тонер з 5% PHA / Glow PHA Toner | C2 | нормальна, комбінована, чутлива | тьмяність, нерівний тон | глюконолактон 5% | 150 мл: 460 · 14 | — |
| 8 | Rice — есенція з ферментом рису / Rice Ferment Essence | C2 | суха, нормальна | тьмяність | ферментований рис, ніацинамід 2% | 120 мл: 520 (620) · 11 | Знижка |
| 9 | Mist — міст з термальною водою / Thermal Water Mist | C2 | чутлива | почервоніння | термальна вода, алантоїн | 100 мл: 290 · **0** | (закінчився — граничний випадок) |
| 10 | Niacinamide 10% — сироватка / Niacinamide 10% Serum | C3 | жирна, комбінована | пори, висипання, сліди постакне | ніацинамід 10%, цинк 1% | 30 мл: 450 · 30; 50 мл: 620 · 12 | Хіт |
| 11 | Vitamin C 15% — сироватка / Vitamin C 15% Serum | C3 | нормальна, комбінована, суха | пігментація, тьмяність | етил аскорбінова кислота 15%, вітамін E | 30 мл: 690 · **2** | (залишилось 2) |
| 12 | Night — сироватка з ретиналем 0,05% / Night Retinal 0.05% Serum | C3 | усі, крім чутливої | зморшки, нерівний рельєф | ретиналь 0,05%, сквалан | 30 мл: 780 · 8 | — |
| 13 | Hyaluronic + B5 — сироватка / Hyaluronic + B5 Serum | C3 | усі | зневоднення | гіалуронова кислота, пантенол 5% | 30 мл: 420 · 22; 50 мл: 590 · 10 | — |
| 14 | Azelaic 10% — сироватка / Azelaic 10% Serum | C3 | комбінована, жирна, чутлива | почервоніння, сліди постакне | азелаїнова кислота 10% | 30 мл: 540 · 9 | Новинка |
| 15 | Firm — пептидна сироватка / Firm Peptide Serum | C3 | суха, нормальна | зморшки | комплекс пептидів, гіалуронова кислота | 30 мл: 820 · 7 | — |
| 16 | Aqua — гель-крем / Aqua Gel Cream | C4 | жирна, комбінована | зневоднення | гіалуронова кислота, екстракт алое | 50 мл: 520 · 19 | Хіт |
| 17 | Barrier — крем з керамідами / Barrier Ceramide Cream | C4 | суха, чутлива | сухість і лущення, почервоніння | кераміди, холестерин, сквалан | 50 мл: 580 · 21; 100 мл: 890 · 6 | Хіт |
| 18 | Bakuchiol — нічний крем / Bakuchiol Night Cream | C4 | усі, зокрема чутлива | зморшки | бакучіол 1%, масло ши | 50 мл: 690 · 10 | — |
| 19 | Matte — крем з цинком / Matte Zinc Cream | C4 | жирна | пори, жирний блиск | цинк PCA, ніацинамід 4% | 50 мл: 540 · 13 | — |
| 20 | Eye — крем для повік з кофеїном / Caffeine Eye Cream | C4 | усі | набряки під очима | кофеїн 3%, пептиди | 15 мл: 460 (540) · 12 | Знижка |
| 21 | Lip — бальзам для губ / Lip Repair Balm | C4 | усі | сухість губ | масло ши, ланолін | 10 мл: 190 · 40 | — |
| 22 | Daily — флюїд SPF 50 / Daily Fluid SPF 50 | C5 | усі | захист від сонця | хімічні фільтри нового покоління | 50 мл: 560 · 28 | Хіт |
| 23 | Mineral — крем SPF 30 / Mineral Sun Cream SPF 30 | C5 | чутлива, суха | захист від сонця | оксид цинку | 50 мл: 590 · 11 | — |
| 24 | Matte Sun — гель SPF 50 / Matte Sun Gel SPF 50 | C5 | жирна, комбінована | захист від сонця, блиск | фільтри, кремнезем | 50 мл: 590 · 14 | — |
| 25 | Stick — сонцезахисний стік SPF 50 / Sun Stick SPF 50 | C5 | усі | оновлення SPF протягом дня | фільтри, олія жожоба | 15 г: 390 · 16 | Новинка |
| 26 | Набір «Основа» / Essentials Set | C6 | суха, нормальна, чутлива | — | Calm 150 мл, Drink 150 мл, Barrier 50 мл, Daily 50 мл | 1 590 (1 870) · 8 | Знижка |
| 27 | Набір «Чиста шкіра» / Clear Skin Set | C6 | жирна, комбінована | висипання, пори | Clear, Niacinamide 30 мл, Aqua, Matte Sun | 1 590 (1 920) · 7 | Знижка |
| 28 | Набір «Сяйво» / Glow Set | C6 | нормальна, комбінована | тьмяність, пігментація | Glow, Vitamin C, Aqua, Daily | 1 890 (2 230) · 5 | — |
| 29 | Travel Kit — мініатюри / Travel Kit | C6 | усі | — | 5 мініатюр по 15 мл: Calm, Drink, Hyaluronic + B5, Barrier, Daily | 690 · 15 | Новинка |

Ціни наборів підібрані так, що три з них трохи вищі за поріг безкоштовної доставки 1 500 ₴, — це природна підказка для AI («до безкоштовної доставки бракує…»).

### 4.4 Описи товарів

Для кожного товару в демо-даних мають бути (uk і en):
- **Короткий опис** — 1 речення для списку й AI-карток.
- **Опис** — 2–3 речення: що робить, для кого, яке відчуття на шкірі.
- **Як застосовувати** — 1–2 речення (ранок/вечір, кількість, на що наносити).
- **Ключові компоненти** — з таблиці 4.3, з поясненням дії по 1 рядку.
- **Застереження** — для 11, 12, 14 (кислоти й ретиналь): «не поєднувати в один вечір з кислотами», «обов'язково SPF вдень», «під час вагітності — лише після консультації з лікарем».

Повний склад (INCI) не пишемо: бренд вигаданий, а вигаданий INCI виглядав би як фальсифікація.

**Приклад (№ 17):**
- uk: *Крем, що відновлює захисний бар'єр сухої та чутливої шкіри. Кераміди, холестерин і сквалан повертають шкірі комфорт і зменшують лущення вже за тиждень регулярного використання. Текстура щільна, але вбирається без липкості.* Застосування: вранці й увечері на очищену шкіру, після сироватки.
- en: *A cream that restores the protective barrier of dry and sensitive skin. Ceramides, cholesterol and squalane bring back comfort and reduce flaking within a week of regular use. Rich texture that absorbs without stickiness.* How to use: morning and evening on cleansed skin, after serum.

Описи решти 28 товарів Claude Code пише за цим зразком на етапі демо-даних; перевіряємо вибірково на тон і відсутність медичних обіцянок («лікує», «усуває акне»).

### 4.5 Промокоди демо

| Код | Умова | Навіщо в демо |
|---|---|---|
| `WELCOME10` | −10% на перше замовлення | Показує обмеження «на покупця» |
| `GLOW200` | −200 ₴ від 1 200 ₴ | Показує мінімальну суму й підказку «додайте ще…» |
| `WINTER15` | −15% на категорію «Креми», до кінця місяця | Знижка на категорію |
| `SUMMER25` | −25%, строк минув | Граничний випадок «строк дії минув» |

## 5. Фото й графіка

### 5.1 Підхід

Генеруємо все в NanoBanana 3 в одному стилі: вигаданий бренд, жодних реальних логотипів. Вільні стоки не беремо: на них немає упаковки з нашою назвою, і стиль розсипається.

| Що | Кількість | Формат | Де використовується |
|---|---|---|---|
| Пекшот товару (головне фото) | 29 | 4:5, 1600×2000 | Картка, список (кадрується до 1:1 по центру) |
| Текстура | 9 (спільні: гель, крем, щільний крем, сироватка-крапля, олія, пінка, пудра, бальзам, стік) | 4:5 | Друге фото в галереї |
| Фото в руках (без облич) | 10 (хіти + набори) | 4:5 | Третє фото в галереї, банери |
| Банери | 3 | 2:1, 2000×1000 | Карусель на головній |
| Обкладинки категорій | 6 | 1:1, 1000×1000 | Сітка категорій |
| Онбординг | 3 | 4:5 | Екрани «що вміє магазин» |
| Аватар бота | 1 | 1:1, 1024×1024 | Профіль бота, AI-чат |
| **Разом** | **61** | | |

Чому без облич: обличчя в ШІ-фото найчастіше видають генерацію, а руки з флаконом виглядають природно й тримають фокус на товарі.

### 5.2 Єдиний стиль (додається до кожного промпту)

Затверджено 18.12.2026 на тестових `p_barrier-hero` і `p_niacinamide-hero` (2-га ітерація: без смуг тіні від вікна, рівний фон, фізично правильні предмети).

```
Premium skincare product photography for the fictional brand "ROSYNKA". Seamless warm off-white background (#F4F1EC), evenly bright from top to bottom, no vignette. Soft, even, diffused studio daylight from the upper left, one gentle soft shadow to the lower right. No window light, no light patterns, no shadow stripes. A few tiny realistic clear dew droplets on the surface near the product. Minimalist, clean, editorial Scandinavian aesthetic, muted natural colors. Packaging: frosted glass or matte soft-touch material, minimalist label with the wordmark "ROSYNKA" in thin elegant serif capitals and a small product name in clean sans-serif. Product centered, occupying about 60% of the frame height, sharp focus, true-to-life materials, physically correct construction, 85mm lens, f/8. No people, no extra text, no watermarks, no other brand logos.
```

**Референс для однаковості серії:** до кожного наступного запиту додавати затверджене фото (`p_niacinamide-hero` для флаконів, `p_barrier-hero` для банок) і фразу: `Use the attached image as the exact reference for background color, lighting, shadow direction and camera angle. Do not copy the product from it.`

**Імена файлів:** `p_<товар>-hero`, `p_<товар>-texture` (спільні текстури — `tx_<текстура>`), `p_<товар>-hand`, `banner_<1-3>`, `cat_<C1-C6>`, `onb_<1-3>`, `avatar`. Формат JPEG або PNG, папка `assets\`. `<товар>` — коротке англійське ім'я з таблиці товарів малими літерами (`p_niacinamide-hero`, `p_vitaminc-hero`); щоб Matte Sun Gel (№24) не збігся з Matte Zinc Cream (№19), його фото — `p_mattesun-*`, а `p_matte-*` належить крему. Набори: `p_essentials-*`, `p_clearskin-*`, `p_glowset-*` (не `p_glow`, це тонер №7), `p_travel-*`.

### 5.3 Шаблон пекшота

```
[ЄДИНИЙ СТИЛЬ]
Subject: a {packaging} with a {accent} accent, label text: "ROSYNKA" and "{PRODUCT NAME} · {volume}". {detail}. Aspect ratio 4:5.
```

| Кат. | `{packaging}` | `{accent}` |
|---|---|---|
| C1 | soft matte squeeze tube or pump bottle | misty blue (#CFE3EE) cap and label stripe |
| C2 | tall frosted glass bottle with a slim cap | mint (#D5EDE3) |
| C3 | amber glass dropper bottle with a white pipette bulb | amber glass |
| C4 | wide low frosted glass jar with a white lid (eye cream and lip balm — small tube) | creamy ivory (#F3EDE2) |
| C5 | matte squeeze tube or twist-up stick | warm sand (#F3DCC8) |
| C6 | open kraft gift box showing the set's products inside | dew-green ribbon (#9CC9C4) |

**Приклади:**
- №10: `…Subject: an amber glass dropper bottle with a white pipette bulb, label text: "ROSYNKA" and "NIACINAMIDE 10% SERUM · 30 ml". A single drop of clear serum hangs from the pipette tip resting on the bottle. Aspect ratio 4:5.`
- №17: `…Subject: a wide low frosted glass jar with a white lid, creamy ivory label, label text: "ROSYNKA" and "BARRIER CERAMIDE CREAM · 50 ml". Lid leaning against the jar, showing a smooth swirl of thick white cream. Aspect ratio 4:5.`
- №26: `…Subject: an open kraft gift box with a dew-green ribbon containing a misty blue cleansing gel tube, a mint toner bottle, an ivory cream jar and a sand-colored sunscreen tube, all with "ROSYNKA" labels. Shot from a 45° top angle. Aspect ratio 4:5.`

Для варіантів одного товару (150 / 250 мл) — те саме фото, різні лише підписи об'єму; окремо не генеруємо.

### 5.4 Текстура

```
[ЄДИНИЙ СТИЛЬ, без опису упаковки]
Subject: macro close-up of a {texture} swatch smeared on the same off-white surface, {detail}. No packaging in frame. Aspect ratio 4:5.
```
10 спільних текстур (додали `tx_water`: тонерам жодна з 9 не пасувала, тож фото 62, а не 61). Набори текстури не мають.

| Файл | Текстура | Товари |
|---|---|---|
| `tx_water` | clear watery droplets | Drink, Glow, Rice, Mist |
| `tx_gel` | clear jelly gel | Calm, Aqua, Matte Sun |
| `tx_serum` | golden serum drop | Niacinamide, Vitamin C, Hyaluronic, Retinal, Azelaic, Firm |
| `tx_cream-light` | light white cream | Soft, Matte, Eye, Daily |
| `tx_cream-rich` | thick rich cream | Barrier, Bakuchiol, Mineral |
| `tx_oil` | clear cleansing oil | Melt |
| `tx_foam` | airy white foam | Clear |
| `tx_powder` | fine white powder | Polish |
| `tx_balm` | glossy lip balm | Lip |
| `tx_stick` | solid sunscreen stick | Stick |

### 5.5 У руках

```
[ЄДИНИЙ СТИЛЬ]
Subject: a woman's well-groomed hand with natural short nails and a light linen sleeve holding the {product} close to the camera, natural skin texture with fine pores and subtle veins, relaxed realistic fingers. Face not visible. Aspect ratio 4:5.
```

### 5.6 Банери (2:1)

| # | Тема | Промпт (після єдиного стилю) | Текст поверх (накладає застосунок, не генерація) |
|---|---|---|---|
| 1 | Зимовий догляд | `Wide composition: Barrier cream jar, Hyaluronic serum and Lip balm on the left third, a soft knitted wool fabric and frosted windowpane light, empty space on the right for text. Aspect ratio 2:1.` | «Зимовий догляд −15%» / «Winter care −15%» |
| 2 | Мія | `Wide composition: a smartphone lying on the surface with a blurred chat interface on its screen, the Niacinamide serum and Drink toner next to it, empty space on the right. Aspect ratio 2:1.` | «Не знаєте, що обрати? Запитайте Мію» |
| 3 | Набори | `Wide composition: three open kraft gift boxes with dew-green ribbons, slightly overlapping, empty space on the right. Aspect ratio 2:1.` | «Набори зі знижкою до 17%» |

Текст на банерах накладає застосунок, а не модель: так він завжди чіткий, двомовний і редагується в адмінці.

### 5.7 Категорії й онбординг

- **Категорії (1:1):** `[ЄДИНИЙ СТИЛЬ] Subject: top-down flat lay of 3 products from the {category} line arranged diagonally, {accent} accent. Aspect ratio 1:1.`
- **Онбординг (4:5):**
  1. «Каталог, як у великому магазині»: `…flat lay of 6 ROSYNKA products in a neat grid…`
  2. «Мія підбере догляд»: `…a single amber dropper bottle beside a soft glowing speech-bubble shape made of frosted glass…`
  3. «Оплата й доставка за хвилину»: `…a small kraft parcel box with a dew-green ribbon and a ROSYNKA product peeking out…`

### 5.8 Перевірка кожного фото

- [ ] Напис «ROSYNKA» і назва товару без помилок (найчастіший дефект генерації — перегенерувати).
- [ ] Колір акценту відповідає категорії.
- [ ] Фон, світло й тіні як у решти фото серії.
- [ ] У руках: 5 пальців, природні нігті й суглоби, текстура шкіри без «воску».
- [ ] Немає чужих логотипів і зайвого тексту.

Після генерації: конвертація у WebP, розміри — `05-design.md` / `06-architecture.md`.

## 6. Логотип і аватар

**Ідея:** крапля роси, всередині якої легкий відблиск утворює вигнуту літеру «R». Поруч — словесний знак «Rosynka» тонкою елегантною антиквою.

**Аватар бота (1:1):**
```
Minimal premium logo mark for a skincare brand "Rosynka": a single smooth dew drop with a soft inner highlight that subtly forms a curved letter "R", rendered in soft glassy 3D with gentle refraction, color gradient from mint (#D5EDE3) to dew green (#9CC9C4), centered on a warm off-white (#F4F1EC) circular background, lots of empty space around it, no text, no shadow clutter, crisp edges, readable at 64 px. Aspect ratio 1:1.
```

**Словесний знак (для банерів і README):**
```
Wordmark "Rosynka" in a thin high-contrast elegant serif typeface, charcoal (#2B2B2B), with a tiny dew drop replacing the dot-like detail above the letter "y", centered on a plain warm off-white background, generous letter spacing, vector-like clean edges, no other elements. Aspect ratio 3:1.
```

Перевірка: аватар має читатися в круглій рамці Telegram на 64 px — крапля впізнавана, «R» не обов'язково, головне — силует.
