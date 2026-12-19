// Rosynka: skincare demo shop (docs/03-brand.md §4). Ids are the same in every sandbox: p_<product>, v_<product>_<size>.
// <product> is the name of its photos (03-brand §5.2). Long descriptions and Mia's articles arrive in stage 12.
import { BADGES, CONCERNS, SKIN_TYPES, toMask, type Badge, type Concern, type SkinType, type Unit } from "../../shared/constants";
import { DEFAULT_SETTINGS, type Ingredient } from "../../shared/types";
import { uah } from "../core/money";
import { addDays, localDate, localToUtc } from "../core/time";
import type { Banner, Category, Product, ProductImage, PromoCode } from "../data/types";
import { searchText } from "../shop/search";
import type { Preset } from "./types";

const MEDIA = "/media/rosynka";
/** "Created" moment of the preset's items: fixed, so nothing changes between two reads. */
const CREATED_AT = Date.UTC(2026, 10, 1);
const DAY_MS = 86_400_000;

// ── Categories (§4.1) ────────────────────────────────────────────────────────

const categories: Category[] = (
  [
    ["c_cleansing", "Очищення", "Cleansing", "droplets"],
    ["c_toners", "Тонери", "Toners", "spray-can"],
    ["c_serums", "Сироватки", "Serums", "pipette"],
    ["c_creams", "Креми", "Moisturizers", "cylinder"],
    ["c_sun", "Сонцезахист", "Sun care", "sun"],
    ["c_sets", "Набори", "Sets", "gift"],
  ] as const
).map(([id, nameUk, nameEn, icon], i) => ({ id, nameUk, nameEn, icon, tint: `c${i + 1}`, sort: i + 1 }));

// ── Products (§4.3) ──────────────────────────────────────────────────────────

type Texture = "water" | "gel" | "serum" | "cream-light" | "cream-rich" | "oil" | "foam" | "powder" | "balm" | "stick";

interface Size {
  amount: number;
  unit: Unit;
  /** Whole hryvnias. */
  price: number;
  old?: number;
  stock: number;
  /** When «50 мл» does not describe it. */
  label?: { uk: string; en: string };
}

interface Draft {
  key: string;
  category: string;
  uk: string;
  en: string;
  shortUk: string;
  shortEn: string;
  skin: readonly SkinType[];
  concerns?: readonly Concern[];
  /** [uk, en, what it does uk, en] */
  components: readonly (readonly [string, string, string, string])[];
  sizes: readonly Size[];
  badge?: Badge;
  texture?: Texture;
  /** There is a photo in a hand. */
  hand?: boolean;
  /** How often it is bought, 0–100: sorting «Популярні» and the synthetic orders. */
  popularity: number;
  /** Words buyers search by that are not in the other texts. */
  keywords?: string;
  cautions?: { uk: string; en: string };
}

const ALL = SKIN_TYPES;
const ml = (amount: number, price: number, stock: number, old?: number): Size => ({ amount, unit: "ml", price, stock, old });
const g = (amount: number, price: number, stock: number): Size => ({ amount, unit: "g", price, stock });
const set = (price: number, stock: number, old?: number): Size => ({ amount: 1, unit: "pcs", price, stock, old, label: { uk: "1 набір", en: "1 set" } });

const SPF_UK = "обов'язково наносьте SPF вдень";
const SPF_EN = "always wear SPF during the day";
const PREGNANCY_UK = "Під час вагітності — лише після консультації з лікарем.";
const PREGNANCY_EN = "During pregnancy, use only after consulting your doctor.";
const ACIDS = {
  uk: `Не поєднуйте в один вечір з кислотами; ${SPF_UK}. ${PREGNANCY_UK}`,
  en: `Don't combine with acids on the same evening; ${SPF_EN}. ${PREGNANCY_EN}`,
};

const DRAFTS: readonly Draft[] = [
  // Cleansing
  {
    key: "calm", category: "c_cleansing", uk: "Calm — гель для вмивання з центелою", en: "Calm Centella Cleansing Gel",
    shortUk: "М'який гель, що очищує без відчуття стягнутості й заспокоює шкіру.", shortEn: "A gentle gel that cleanses without tightness and calms the skin.",
    skin: ["sensitive", "combination", "normal"], concerns: ["redness"],
    components: [["Центела", "Centella", "заспокоює й знімає відчуття дискомфорту", "soothes and eases discomfort"], ["Пантенол", "Panthenol", "пом'якшує й утримує вологу", "softens and holds moisture"]],
    sizes: [ml(150, 340, 24), ml(250, 490, 12)], badge: "hit", texture: "gel", hand: true, popularity: 95,
  },
  {
    key: "clear", category: "c_cleansing", uk: "Clear — пінка з цинком", en: "Clear Zinc Foaming Cleanser",
    shortUk: "Повітряна пінка, що вимиває надлишок себуму й освіжає пори.", shortEn: "An airy foam that washes away excess sebum and refreshes pores.",
    skin: ["oily", "combination"], concerns: ["breakouts", "pores"],
    components: [["Цинк PCA", "Zinc PCA", "допомагає контролювати себум", "helps control sebum"], ["Саліцилова кислота 0,5%", "Salicylic acid 0.5%", "м'яко відлущує й очищує пори", "gently exfoliates and clears pores"]],
    sizes: [ml(150, 360, 18)], texture: "foam", popularity: 62,
  },
  {
    key: "melt", category: "c_cleansing", uk: "Melt — гідрофільна олія", en: "Melt Cleansing Oil",
    shortUk: "Олія, що розчиняє макіяж і SPF та змивається водою без плівки.", shortEn: "An oil that melts makeup and SPF and rinses off with water, no film left.",
    skin: ALL,
    components: [["Олія жожоба", "Jojoba oil", "розчиняє забруднення й пом'якшує", "dissolves impurities and softens"], ["Олія макадамії", "Macadamia oil", "живить суху шкіру", "nourishes dry skin"]],
    sizes: [ml(150, 420, 15)], texture: "oil", popularity: 58, keywords: "зняття макіяжу демакіяж makeup remover",
  },
  {
    key: "soft", category: "c_cleansing", uk: "Soft — кремовий очищувач з керамідами", en: "Soft Ceramide Cream Cleanser",
    shortUk: "Кремова текстура очищує делікатно й лишає шкіру м'якою.", shortEn: "A creamy texture that cleanses delicately and leaves skin soft.",
    skin: ["dry", "sensitive"], concerns: ["dryness", "dehydration"],
    components: [["Кераміди", "Ceramides", "підтримують захисний бар'єр", "support the skin barrier"], ["Гліцерин", "Glycerin", "притягує вологу", "draws in moisture"]],
    sizes: [ml(150, 380, 20)], texture: "cream-light", popularity: 55,
  },
  {
    key: "polish", category: "c_cleansing", uk: "Polish — ензимна пудра", en: "Polish Enzyme Powder",
    shortUk: "Пудра, що з водою стає пінкою й полірує шкіру без скрабування.", shortEn: "A powder that foams with water and polishes skin without scrubbing.",
    skin: ["normal", "combination", "oily"], concerns: ["dullness", "pores"],
    components: [["Папаїн", "Papain", "ензим, що м'яко відлущує", "an enzyme that gently exfoliates"], ["Рисова пудра", "Rice powder", "вирівнює й матує", "smooths and mattifies"]],
    sizes: [g(50, 450, 10)], badge: "new", texture: "powder", popularity: 40,
  },
  // Toners
  {
    key: "drink", category: "c_toners", uk: "Drink — тонер з гіалуроновою кислотою", en: "Drink Hyaluronic Toner",
    shortUk: "Легкий тонер, що насичує шкіру вологою одразу після вмивання.", shortEn: "A light toner that floods skin with moisture right after cleansing.",
    skin: ALL, concerns: ["dehydration"],
    components: [["Гіалуронова кислота, 3 види", "Hyaluronic acid, 3 types", "зволожує поверхню шкіри на різних рівнях", "hydrates the skin's surface at several levels"]],
    sizes: [ml(150, 390, 26), ml(250, 560, 9)], badge: "hit", texture: "water", hand: true, popularity: 92,
  },
  {
    key: "glow", category: "c_toners", uk: "Glow — тонер з 5% PHA", en: "Glow PHA Toner",
    shortUk: "Делікатний кислотний тонер для рівного тону й гладкої шкіри.", shortEn: "A mild acid toner for an even tone and smooth skin.",
    skin: ["normal", "combination", "sensitive"], concerns: ["dullness", "pigmentation"],
    components: [["Глюконолактон 5%", "Gluconolactone 5%", "PHA-кислота, що м'яко оновлює поверхню шкіри", "a PHA that gently renews the skin's surface"]],
    sizes: [ml(150, 460, 14)], texture: "water", popularity: 57, keywords: "нерівний тон кислота uneven tone acid",
  },
  {
    key: "rice", category: "c_toners", uk: "Rice — есенція з ферментом рису", en: "Rice Ferment Essence",
    shortUk: "Есенція, що додає сяйва й робить шкіру шовковистою.", shortEn: "An essence that adds glow and a silky feel.",
    skin: ["dry", "normal"], concerns: ["dullness"],
    components: [["Ферментований рис", "Fermented rice", "надає сяйва й пом'якшує", "brightens and softens"], ["Ніацинамід 2%", "Niacinamide 2%", "вирівнює тон", "evens out the tone"]],
    sizes: [ml(120, 520, 11, 620)], texture: "water", popularity: 50,
  },
  {
    key: "mist", category: "c_toners", uk: "Mist — міст з термальною водою", en: "Thermal Water Mist",
    shortUk: "Дрібний спрей, що освіжає й заспокоює шкіру протягом дня.", shortEn: "A fine spray that refreshes and calms skin during the day.",
    skin: ["sensitive"], concerns: ["redness"],
    components: [["Термальна вода", "Thermal water", "освіжає й заспокоює", "refreshes and soothes"], ["Алантоїн", "Allantoin", "пом'якшує чутливу шкіру", "softens sensitive skin"]],
    sizes: [ml(100, 290, 0)], texture: "water", popularity: 45,
  },
  // Serums
  {
    key: "niacinamide", category: "c_serums", uk: "Niacinamide 10% — сироватка", en: "Niacinamide 10% Serum",
    shortUk: "Сироватка для рівного тону, менш помітних пор і контролю блиску.", shortEn: "A serum for an even tone, less visible pores and shine control.",
    skin: ["oily", "combination"], concerns: ["pores", "breakouts", "pigmentation"],
    components: [["Ніацинамід 10%", "Niacinamide 10%", "робить пори менш помітними й вирівнює тон", "makes pores less visible and evens the tone"], ["Цинк 1%", "Zinc 1%", "допомагає контролювати себум", "helps control sebum"]],
    sizes: [ml(30, 450, 30), ml(50, 620, 12)], badge: "hit", texture: "serum", hand: true, popularity: 100, keywords: "сліди постакне post-acne marks",
  },
  {
    key: "vitaminc", category: "c_serums", uk: "Vitamin C 15% — сироватка", en: "Vitamin C 15% Serum",
    shortUk: "Ранкова сироватка, що додає сяйва й допомагає вирівняти тон.", shortEn: "A morning serum that adds radiance and helps even out the tone.",
    skin: ["normal", "combination", "dry"], concerns: ["pigmentation", "dullness"],
    components: [["Етил аскорбінова кислота 15%", "Ethyl ascorbic acid 15%", "стабільна форма вітаміну C для сяйва", "a stable form of vitamin C for radiance"], ["Вітамін E", "Vitamin E", "антиоксидант, що підсилює вітамін C", "an antioxidant that boosts vitamin C"]],
    sizes: [ml(30, 690, 2)], texture: "serum", popularity: 80, keywords: "вітамін ц вітамін с", cautions: ACIDS,
  },
  {
    key: "retinal", category: "c_serums", uk: "Night — сироватка з ретиналем 0,05%", en: "Night Retinal 0.05% Serum",
    shortUk: "Вечірня сироватка для гладкої шкіри й менш помітних зморшок.", shortEn: "An evening serum for smoother skin and less visible wrinkles.",
    skin: ["dry", "normal", "combination", "oily"], concerns: ["wrinkles", "pores"],
    components: [["Ретиналь 0,05%", "Retinal 0.05%", "форма вітаміну A, що розгладжує рельєф", "a form of vitamin A that smooths texture"], ["Сквалан", "Squalane", "пом'якшує й зменшує сухість", "softens and reduces dryness"]],
    sizes: [ml(30, 780, 8)], texture: "serum", popularity: 60, keywords: "нерівний рельєф ретинол uneven texture retinol", cautions: ACIDS,
  },
  {
    key: "hyaluronic", category: "c_serums", uk: "Hyaluronic + B5 — сироватка", en: "Hyaluronic + B5 Serum",
    shortUk: "Зволожувальна сироватка, що повертає шкірі пружність і комфорт.", shortEn: "A hydrating serum that brings back bounce and comfort.",
    skin: ALL, concerns: ["dehydration"],
    components: [["Гіалуронова кислота", "Hyaluronic acid", "утримує вологу", "holds moisture"], ["Пантенол 5%", "Panthenol 5%", "заспокоює й пом'якшує", "soothes and softens"]],
    sizes: [ml(30, 420, 22), ml(50, 590, 10)], texture: "serum", popularity: 78,
  },
  {
    key: "azelaic", category: "c_serums", uk: "Azelaic 10% — сироватка", en: "Azelaic 10% Serum",
    shortUk: "Сироватка для рівнішого тону шкіри, схильної до почервоніння.", shortEn: "A serum for a more even tone on redness-prone skin.",
    skin: ["combination", "oily", "sensitive"], concerns: ["redness", "pigmentation"],
    components: [["Азелаїнова кислота 10%", "Azelaic acid 10%", "вирівнює тон і рельєф", "evens out tone and texture"]],
    sizes: [ml(30, 540, 9)], badge: "new", texture: "serum", popularity: 52, keywords: "сліди постакне post-acne marks", cautions: ACIDS,
  },
  {
    key: "firm", category: "c_serums", uk: "Firm — пептидна сироватка", en: "Firm Peptide Serum",
    shortUk: "Пептиди й гіалуронова кислота для пружної та доглянутої шкіри.", shortEn: "Peptides and hyaluronic acid for firm, cared-for skin.",
    skin: ["dry", "normal"], concerns: ["wrinkles"],
    components: [["Комплекс пептидів", "Peptide complex", "підтримує пружність", "supports firmness"], ["Гіалуронова кислота", "Hyaluronic acid", "утримує вологу", "holds moisture"]],
    sizes: [ml(30, 820, 7)], texture: "serum", popularity: 42,
  },
  // Moisturizers
  {
    key: "aqua", category: "c_creams", uk: "Aqua — гель-крем", en: "Aqua Gel Cream",
    shortUk: "Невагомий гель-крем, що зволожує й не лишає блиску.", shortEn: "A weightless gel cream that hydrates without shine.",
    skin: ["oily", "combination"], concerns: ["dehydration"],
    components: [["Гіалуронова кислота", "Hyaluronic acid", "утримує вологу", "holds moisture"], ["Екстракт алое", "Aloe extract", "освіжає й заспокоює", "refreshes and soothes"]],
    sizes: [ml(50, 520, 19)], badge: "hit", texture: "gel", hand: true, popularity: 85,
  },
  {
    key: "barrier", category: "c_creams", uk: "Barrier — крем з керамідами", en: "Barrier Ceramide Cream",
    shortUk: "Крем, що відновлює захисний бар'єр сухої та чутливої шкіри.", shortEn: "A cream that restores the protective barrier of dry and sensitive skin.",
    skin: ["dry", "sensitive"], concerns: ["dryness", "redness"],
    components: [["Кераміди", "Ceramides", "відновлюють захисний бар'єр", "restore the skin barrier"], ["Холестерин", "Cholesterol", "допомагає керамідам утримувати вологу", "helps ceramides hold moisture"], ["Сквалан", "Squalane", "пом'якшує без липкості", "softens without stickiness"]],
    sizes: [ml(50, 580, 21), ml(100, 890, 6)], badge: "hit", texture: "cream-rich", hand: true, popularity: 90,
  },
  {
    key: "bakuchiol", category: "c_creams", uk: "Bakuchiol — нічний крем", en: "Bakuchiol Night Cream",
    shortUk: "Нічний крем із м'якою рослинною альтернативою ретинолу.", shortEn: "A night cream with a gentle plant-based alternative to retinol.",
    skin: ALL, concerns: ["wrinkles"],
    components: [["Бакучіол 1%", "Bakuchiol 1%", "розгладжує, підходить і чутливій шкірі", "smooths, suits sensitive skin too"], ["Масло ши", "Shea butter", "живить уночі", "nourishes overnight"]],
    sizes: [ml(50, 690, 10)], texture: "cream-rich", popularity: 48,
  },
  {
    key: "matte", category: "c_creams", uk: "Matte — крем з цинком", en: "Matte Zinc Cream",
    shortUk: "Легкий крем, що зволожує й тримає матовий фініш.", shortEn: "A light cream that hydrates and keeps a matte finish.",
    skin: ["oily"], concerns: ["pores"],
    components: [["Цинк PCA", "Zinc PCA", "допомагає контролювати себум", "helps control sebum"], ["Ніацинамід 4%", "Niacinamide 4%", "робить пори менш помітними", "makes pores less visible"]],
    sizes: [ml(50, 540, 13)], texture: "cream-light", popularity: 54, keywords: "жирний блиск shine",
  },
  {
    key: "eye", category: "c_creams", uk: "Eye — крем для повік з кофеїном", en: "Caffeine Eye Cream",
    shortUk: "Крем, що освіжає погляд і зменшує вигляд набряків.", shortEn: "A cream that refreshes the eye area and reduces the look of puffiness.",
    skin: ALL, concerns: ["puffiness"],
    components: [["Кофеїн 3%", "Caffeine 3%", "тонізує шкіру навколо очей", "tones the skin around the eyes"], ["Пептиди", "Peptides", "підтримують пружність", "support firmness"]],
    sizes: [ml(15, 460, 12, 540)], texture: "cream-light", popularity: 56,
  },
  {
    key: "lip", category: "c_creams", uk: "Lip — бальзам для губ", en: "Lip Repair Balm",
    shortUk: "Бальзам, що пом'якшує сухі губи й довго тримається.", shortEn: "A long-lasting balm that softens dry lips.",
    skin: ALL, concerns: ["dryness"],
    components: [["Масло ши", "Shea butter", "живить і пом'якшує", "nourishes and softens"], ["Ланолін", "Lanolin", "утримує вологу на губах", "keeps moisture on the lips"]],
    sizes: [ml(10, 190, 40)], texture: "balm", popularity: 70,
  },
  // Sun care
  {
    key: "daily", category: "c_sun", uk: "Daily — флюїд SPF 50", en: "Daily Fluid SPF 50",
    shortUk: "Невидимий щоденний флюїд SPF 50, що зручно лягає під макіяж.", shortEn: "An invisible everyday SPF 50 fluid that sits well under makeup.",
    skin: ALL,
    components: [["Хімічні фільтри нового покоління", "New-generation chemical filters", "захищають від UVA й UVB", "protect from UVA and UVB"]],
    sizes: [ml(50, 560, 28)], badge: "hit", texture: "cream-light", hand: true, popularity: 93, keywords: "захист від сонця sunscreen",
  },
  {
    key: "mineral", category: "c_sun", uk: "Mineral — крем SPF 30", en: "Mineral Sun Cream SPF 30",
    shortUk: "Мінеральний захист SPF 30 для чутливої та сухої шкіри.", shortEn: "Mineral SPF 30 protection for sensitive and dry skin.",
    skin: ["sensitive", "dry"],
    components: [["Оксид цинку", "Zinc oxide", "мінеральний фільтр від UVA й UVB", "a mineral filter against UVA and UVB"]],
    sizes: [ml(50, 590, 11)], texture: "cream-rich", popularity: 47, keywords: "захист від сонця sunscreen",
  },
  {
    key: "mattesun", category: "c_sun", uk: "Matte Sun — гель SPF 50", en: "Matte Sun Gel SPF 50",
    shortUk: "Гель SPF 50, що матує й не обтяжує жирну шкіру.", shortEn: "An SPF 50 gel that mattifies and feels light on oily skin.",
    skin: ["oily", "combination"], concerns: ["pores"],
    components: [["UV-фільтри", "UV filters", "захищають від UVA й UVB", "protect from UVA and UVB"], ["Кремнезем", "Silica", "вбирає блиск", "absorbs shine"]],
    sizes: [ml(50, 590, 14)], texture: "gel", popularity: 59, keywords: "захист від сонця жирний блиск sunscreen shine",
  },
  {
    key: "stick", category: "c_sun", uk: "Stick — сонцезахисний стік SPF 50", en: "Sun Stick SPF 50",
    shortUk: "Стік, яким зручно оновлювати SPF протягом дня.", shortEn: "A stick that makes it easy to top up SPF during the day.",
    skin: ALL,
    components: [["UV-фільтри", "UV filters", "захищають від UVA й UVB", "protect from UVA and UVB"], ["Олія жожоба", "Jojoba oil", "допомагає стіку ковзати", "helps the stick glide"]],
    sizes: [g(15, 390, 16)], badge: "new", texture: "stick", popularity: 53, keywords: "захист від сонця sunscreen",
  },
  // Sets
  {
    key: "essentials", category: "c_sets", uk: "Набір «Основа»", en: "Essentials Set",
    shortUk: "Чотири кроки щоденного догляду: Calm, Drink, Barrier і Daily.", shortEn: "Four steps of daily care: Calm, Drink, Barrier and Daily.",
    skin: ["dry", "normal", "sensitive"],
    components: [["Calm 150 мл", "Calm 150 ml", "очищення", "cleansing"], ["Drink 150 мл", "Drink 150 ml", "тонер", "toner"], ["Barrier 50 мл", "Barrier 50 ml", "крем", "cream"], ["Daily 50 мл", "Daily 50 ml", "SPF 50", "SPF 50"]],
    sizes: [set(1590, 8, 1870)], hand: true, popularity: 65,
  },
  {
    key: "clearskin", category: "c_sets", uk: "Набір «Чиста шкіра»", en: "Clear Skin Set",
    shortUk: "Догляд для жирної та комбінованої шкіри: Clear, Niacinamide, Aqua і Matte Sun.", shortEn: "Care for oily and combination skin: Clear, Niacinamide, Aqua and Matte Sun.",
    skin: ["oily", "combination"], concerns: ["breakouts", "pores"],
    components: [["Clear 150 мл", "Clear 150 ml", "очищення", "cleansing"], ["Niacinamide 30 мл", "Niacinamide 30 ml", "сироватка", "serum"], ["Aqua 50 мл", "Aqua 50 ml", "крем", "cream"], ["Matte Sun 50 мл", "Matte Sun 50 ml", "SPF 50", "SPF 50"]],
    sizes: [set(1590, 7, 1920)], popularity: 61, keywords: "ніацинамід цинк",
  },
  {
    key: "glowset", category: "c_sets", uk: "Набір «Сяйво»", en: "Glow Set",
    shortUk: "Догляд для рівного тону й сяйва: Glow, Vitamin C, Aqua і Daily.", shortEn: "Care for an even, radiant tone: Glow, Vitamin C, Aqua and Daily.",
    skin: ["normal", "combination"], concerns: ["dullness", "pigmentation"],
    components: [["Glow 150 мл", "Glow 150 ml", "тонер", "toner"], ["Vitamin C 30 мл", "Vitamin C 30 ml", "сироватка", "serum"], ["Aqua 50 мл", "Aqua 50 ml", "крем", "cream"], ["Daily 50 мл", "Daily 50 ml", "SPF 50", "SPF 50"]],
    sizes: [set(1890, 5, 2230)], popularity: 49, keywords: "вітамін ц вітамін с",
  },
  {
    key: "travel", category: "c_sets", uk: "Travel Kit — мініатюри", en: "Travel Kit",
    shortUk: "П'ять мініатюр по 15 мл у дорогу або для знайомства з брендом.", shortEn: "Five 15 ml minis for travel or for getting to know the brand.",
    skin: ALL,
    components: [["Calm 15 мл", "Calm 15 ml", "очищення", "cleansing"], ["Drink 15 мл", "Drink 15 ml", "тонер", "toner"], ["Hyaluronic + B5 15 мл", "Hyaluronic + B5 15 ml", "сироватка", "serum"], ["Barrier 15 мл", "Barrier 15 ml", "крем", "cream"], ["Daily 15 мл", "Daily 15 ml", "SPF 50", "SPF 50"]],
    sizes: [{ amount: 5, unit: "pcs", price: 690, stock: 15, label: { uk: "5 × 15 мл", en: "5 × 15 ml" } }], badge: "new", popularity: 51,
  },
];

/** How to use, by category, until stage 12 writes it for each product. */
const USAGE: Record<string, { uk: string; en: string }> = {
  c_cleansing: { uk: "Вранці й увечері нанесіть на вологу шкіру, помасажуйте й змийте водою.", en: "Morning and evening, massage onto damp skin and rinse off with water." },
  c_toners: { uk: "Вранці й увечері нанесіть на очищену шкіру перед сироваткою.", en: "Morning and evening, apply to cleansed skin before serum." },
  c_serums: { uk: "Нанесіть 3–4 краплі на очищену шкіру перед кремом.", en: "Apply 3–4 drops to cleansed skin before cream." },
  c_creams: { uk: "Нанесіть на очищену шкіру останнім кроком догляду, вранці — перед SPF.", en: "Apply to cleansed skin as the last step of your routine, in the morning before SPF." },
  c_sun: { uk: "Вранці нанесіть останнім кроком догляду й оновлюйте кожні 2–3 години на сонці.", en: "Apply in the morning as the last step and top up every 2–3 hours in the sun." },
  c_sets: { uk: "Використовуйте засоби в порядку: очищення, тонер, сироватка, крем, SPF вранці.", en: "Use the products in order: cleanser, toner, serum, cream, SPF in the morning." },
};
/** Products whose use differs from their category's. */
const USAGE_OF: Record<string, { uk: string; en: string }> = {
  melt: { uk: "Увечері масажуйте суху шкіру, додайте трохи води й змийте.", en: "In the evening, massage onto dry skin, add a little water and rinse off." },
  vitaminc: { uk: "Вранці нанесіть 3–4 краплі на очищену шкіру, потім крем і SPF.", en: "In the morning, apply 3–4 drops to cleansed skin, then cream and SPF." },
  retinal: { uk: "Увечері нанесіть 3–4 краплі на суху очищену шкіру. Почніть з 2 разів на тиждень.", en: "In the evening, apply 3–4 drops to dry cleansed skin. Start with twice a week." },
  bakuchiol: { uk: "Увечері нанесіть на очищену шкіру останнім кроком догляду.", en: "In the evening, apply to cleansed skin as the last step of your routine." },
  eye: { uk: "Вранці й увечері легко вбийте пальцями навколо очей.", en: "Morning and evening, gently pat around the eyes." },
  lip: { uk: "Наносьте на губи протягом дня, коли відчуваєте сухість.", en: "Apply to lips during the day whenever they feel dry." },
};

const UNIT_LABEL = { ml: { uk: "мл", en: "ml" }, g: { uk: "г", en: "g" }, pcs: { uk: "шт.", en: "pcs" } } as const;

function imagesOf(d: Draft, productId: string): ProductImage[] {
  const files = [`${productId}-hero`, ...(d.texture ? [`tx_${d.texture}`] : []), ...(d.hand ? [`${productId}-hand`] : [])];
  return files.map((file, i) => ({ id: `i_${d.key}_${i + 1}`, productId, sort: i + 1, src: `${MEDIA}/${file}`, w: 1600, h: 2000 }));
}

function product(d: Draft, i: number): Product {
  const id = `p_${d.key}`;
  const ingredients: Ingredient[] = d.components.map(([name, name_en, role_uk, role_en]) => ({ name, name_en, role_uk, role_en }));
  const usage = USAGE_OF[d.key] ?? USAGE[d.category]!;
  // «Новинки» first when sorted by date; otherwise the order of the list.
  const createdAt = CREATED_AT + (d.badge === "new" ? 30 * DAY_MS : 0) - i * DAY_MS;
  return {
    id,
    categoryId: d.category,
    nameUk: d.uk,
    nameEn: d.en,
    shortUk: d.shortUk,
    shortEn: d.shortEn,
    descUk: d.shortUk,
    descEn: d.shortEn,
    usageUk: usage.uk,
    usageEn: usage.en,
    ingredients,
    cautionsUk: d.cautions?.uk ?? "",
    cautionsEn: d.cautions?.en ?? "",
    skinTypes: toMask(SKIN_TYPES, d.skin),
    concerns: toMask(CONCERNS, d.concerns ?? []),
    badges: toMask(BADGES, d.badge ? [d.badge] : []),
    visible: true,
    popularity: d.popularity,
    sort: i + 1,
    searchText: searchText({ nameUk: d.uk, nameEn: d.en, shortUk: d.shortUk, shortEn: d.shortEn, ingredients, keywords: d.keywords }),
    createdAt,
    updatedAt: createdAt,
    version: 1,
    images: imagesOf(d, id),
    variants: d.sizes.map((s, n) => ({
      id: `v_${d.key}_${s.amount}`,
      productId: id,
      labelUk: s.label?.uk ?? `${s.amount} ${UNIT_LABEL[s.unit].uk}`,
      labelEn: s.label?.en ?? `${s.amount} ${UNIT_LABEL[s.unit].en}`,
      amount: s.amount,
      unit: s.unit,
      price: uah(s.price),
      oldPrice: s.old === undefined ? null : uah(s.old),
      stock: s.stock,
      reserved: 0,
      sku: null,
      sort: n + 1,
    })),
  };
}

// ── Promo codes (§4.5) ───────────────────────────────────────────────────────

function promos(now: number, tz: string): PromoCode[] {
  const today = localDate(now, tz);
  const year = Number(today.slice(0, 4));
  const nextMonth = `${addDays(`${today.slice(0, 7)}-01`, 31).slice(0, 7)}-01`;
  const monthEnd = localToUtc(nextMonth, 0, tz) - 1;
  // The end of the last summer that is already over.
  const summerEnd = (y: number) => localToUtc(`${y}-09-01`, 0, tz) - 1;
  const summer = summerEnd(year) < now ? summerEnd(year) : summerEnd(year - 1);
  const base = { minTotal: null, categoryId: null, validUntil: null, maxUses: null, oncePerCustomer: false, active: true, usedCount: 0, createdAt: CREATED_AT };
  return [
    { ...base, id: "promo_welcome10", code: "WELCOME10", type: "percent", value: 10, oncePerCustomer: true },
    { ...base, id: "promo_glow200", code: "GLOW200", type: "amount", value: uah(200), minTotal: uah(1200) },
    { ...base, id: "promo_winter15", code: "WINTER15", type: "percent", value: 15, categoryId: "c_creams", validUntil: monthEnd },
    { ...base, id: "promo_summer25", code: "SUMMER25", type: "percent", value: 25, validUntil: summer },
  ];
}

// ── Banners (§5.6) ───────────────────────────────────────────────────────────

const banners: Banner[] = [
  { id: "b_winter", image: `${MEDIA}/banner_1`, titleUk: "Зимовий догляд −15%", titleEn: "Winter care −15%", link: "/catalog/c_creams", sort: 1 },
  { id: "b_mia", image: `${MEDIA}/banner_2`, titleUk: "Не знаєте, що обрати? Запитайте Мію", titleEn: "Not sure what to choose? Ask Mia", link: "/ai", sort: 2 },
  { id: "b_sets", image: `${MEDIA}/banner_3`, titleUk: "Набори зі знижкою до 17%", titleEn: "Sets up to 17% off", link: "/catalog/c_sets", sort: 3 },
];

// Built on first use, once per isolate: a Worker's start does not pay for it.
let products: Product[] | null = null;

export function cosmetics(now: number, tz: string): Preset {
  products ??= DRAFTS.map(product);
  return {
    id: "cosmetics",
    name: "Rosynka",
    settings: {
      ...DEFAULT_SETTINGS,
      descriptionUk: "Догляд за шкірою в Telegram.",
      descriptionEn: "Skincare in Telegram.",
      pickup: { addressUk: "Київ, вул. Прикладна, 1", addressEn: "1 Prykladna St, Kyiv", hours: { from: "10:00", to: "20:00" } },
      aiDailyLimit: 20,
    },
    categories,
    products,
    promos: promos(now, tz),
    banners,
    kb: [],
  };
}
