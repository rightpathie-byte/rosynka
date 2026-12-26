// Mia's knowledge base of the demo shop (07-ai §8.2; returns — 08-payments §12, word for word).
import type { KbArticle } from "../data/types";

type Text = Pick<KbArticle, "section" | "titleUk" | "titleEn" | "bodyUk" | "bodyEn">;

const ARTICLES: readonly Text[] = [
  {
    section: "delivery",
    titleUk: "Нова пошта",
    titleEn: "Nova Poshta",
    bodyUk: "Відправляємо в день замовлення, якщо ви оформили його до 16:00 (Пн–Пт), інакше — наступного робочого дня. Доставка триває 1–3 дні. Від 1 500 ₴ доставка безкоштовна, інакше ви платите за тарифами Нової пошти при отриманні. Доставляємо у відділення або поштомат. Лише по Україні.",
    bodyEn: "We ship the same day if you order before 16:00 (Mon–Fri), otherwise the next working day. Delivery takes 1–3 days. It is free from ₴1,500; below that you pay Nova Poshta's rates on receipt. To a branch or a parcel locker. Within Ukraine only.",
  },
  {
    section: "delivery",
    titleUk: "Самовивіз",
    titleEn: "Pickup",
    bodyUk: "Київ, вул. Прикладна, 1, щодня 10:00–20:00. Замовлення готове до видачі за 2 години в робочий час. Зберігаємо його 3 дні.",
    bodyEn: "1 Prykladna St, Kyiv, daily 10:00–20:00. Your order is ready within 2 working hours. We keep it for 3 days.",
  },
  {
    section: "payment",
    titleUk: "Способи оплати",
    titleEn: "Payment methods",
    bodyUk: "Карткою онлайн (Visa, Mastercard, Apple Pay, Google Pay) через plata by mono або при отриманні. Накладений платіж Нової пошти: комісія перевізника — за його тарифами.",
    bodyEn: "By card online (Visa, Mastercard, Apple Pay, Google Pay) with plata by mono, or on delivery. Nova Poshta charges its own fee for cash on delivery.",
  },
  {
    section: "returns",
    titleUk: "Повернення й обмін",
    titleEn: "Returns and exchanges",
    bodyUk: "Ми добровільно приймаємо назад невідкриту косметику в оригінальній захисній упаковці протягом 14 днів від отримання — це наше правило, краще за вимоги закону. Якщо засіб має брак або пошкоджену упаковку — замінимо або повернемо гроші. Щоб оформити, напишіть менеджеру.",
    bodyEn: "We voluntarily accept unopened skincare in its original sealed packaging within 14 days of delivery — our own policy, beyond what the law requires. If a product is defective or its packaging is damaged, we'll replace it or refund you. To arrange a return, message a manager.",
  },
  {
    section: "warranty",
    titleUk: "Оригінальність і термін придатності",
    titleEn: "Authenticity and shelf life",
    bodyUk: "Усі засоби мають щонайменше 6 місяців терміну придатності на момент відправлення. Зберігайте їх за 5–25 °C, подалі від сонця.",
    bodyEn: "Every product has at least 6 months of shelf life left when we ship it. Store at 5–25 °C, away from the sun.",
  },
  {
    section: "care",
    titleUk: "Порядок нанесення",
    titleEn: "Order of application",
    bodyUk: "Вмивання → тонер → сироватка → крем → SPF вранці. Від найлегшої текстури до найщільнішої.",
    bodyEn: "Cleanse → toner → serum → cream → SPF in the morning. From the lightest texture to the richest.",
  },
  {
    section: "care",
    titleUk: "Поєднання активних компонентів",
    titleEn: "Combining active ingredients",
    bodyUk: "Вітамін C — вранці, ретиналь — увечері. Не поєднуйте ретиналь із кислотами в один вечір. З ретиналем і кислотами вдень обов'язково потрібен SPF. Новий активний засіб спершу спробуйте на згині ліктя.",
    bodyEn: "Vitamin C in the morning, retinal in the evening. Don't use retinal and acids on the same evening. With retinal or acids, SPF during the day is a must. Patch-test any new active on the inside of your elbow first.",
  },
  {
    section: "care",
    titleUk: "SPF щодня",
    titleEn: "SPF every day",
    bodyUk: "SPF потрібен і взимку, і в похмурі дні. На сонці оновлюйте його кожні 2–3 години — це зручно робити стіком.",
    bodyEn: "You need SPF in winter and on cloudy days too. In the sun, reapply it every 2–3 hours — a stick makes that easy.",
  },
  {
    section: "care",
    titleUk: "Типи й стани шкіри",
    titleEn: "Skin types and skin states",
    bodyUk: "Тип шкіри майже не змінюється: суха, нормальна, комбінована, жирна. Стан — набутий і тимчасовий, він буває за будь-якого типу: зневоднена (стягнутість, тьмяність), чутлива, реактивна (швидко червоніє, поколює або пече від холоду, вітру, стресу чи нових засобів), подразнена після активних засобів. Спершу заспокоюємо стан, потім повертаємось до догляду за типом.",
    bodyEn: "A skin type hardly changes: dry, normal, combination, oily. A state is acquired and temporary, and any type can have it: dehydrated (tight, dull), sensitive, reactive (quickly turns red, tingles or stings from cold, wind, stress or new products), irritated by strong actives. Calm the state first, then return to the care for your type.",
  },
  {
    section: "care",
    titleUk: "Реактивна й подразнена шкіра",
    titleEn: "Reactive and irritated skin",
    bodyUk: "Для реактивної шкіри — мінімум засобів: м'яке очищення, зволоження, крем для захисного бар'єра, вранці SPF. Поки шкіра не заспокоїться, без кислот, ретиналю, вітаміну C та скрабів. Нове додавайте по одному, спершу спробуйте на згині ліктя. Якщо печіння чи почервоніння не минає — зверніться до дерматолога.",
    bodyEn: "Reactive skin needs few products: a gentle cleanser, hydration, a barrier cream, SPF in the morning. Until the skin calms down, no acids, retinal, vitamin C or scrubs. Add new products one at a time and patch-test them on the inside of your elbow first. If stinging or redness doesn't go away, see a dermatologist.",
  },
  {
    section: "about",
    titleUk: "Rosynka",
    titleEn: "Rosynka",
    bodyUk: "Rosynka — демо-магазин догляду за шкірою. Менеджер відповідає щодня 09:00–20:00. Мія — AI-консультантка, працює цілодобово.",
    bodyEn: "Rosynka is a demo skincare shop. A manager replies daily 09:00–20:00. Mia is an AI advisor and is here around the clock.",
  },
  {
    section: "offers",
    titleUk: "Чинні акції",
    titleEn: "Current offers",
    bodyUk: "Код WINTER15 — −15% на креми до кінця місяця. Код WELCOME10 — −10% на перше замовлення. Набори — зі знижкою до 17%.",
    bodyEn: "Code WINTER15 — 15% off creams until the end of the month. Code WELCOME10 — 10% off your first order. Sets are up to 17% cheaper.",
  },
];

export const kb = (now: number): KbArticle[] => ARTICLES.map((a, i) => ({ ...a, id: `kb_${i + 1}`, visible: true, updatedAt: now, version: 1 }));
