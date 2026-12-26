// Mia's guide to skin problems (07-ai §8.2, decision 150): what it is, what helps, what to avoid, when to see a doctor.
// Ingredients, never product names or prices: those come from the catalog. Words people really use stand in the texts,
// src/ai/knowledge.ts finds an article by them.
import type { KbArticle } from "../data/types";

export type Article = Pick<KbArticle, "section" | "titleUk" | "titleEn" | "bodyUk" | "bodyEn">;

const care = (titleUk: string, titleEn: string, bodyUk: string, bodyEn: string): Article => ({ section: "care", titleUk, titleEn, bodyUk, bodyEn });

export const CARE: readonly Article[] = [
  care(
    "Акне, прищі й висипання",
    "Acne, pimples and breakouts",
    "Чому: надлишок себуму, забиті пори, бактерії, гормони, стрес, невдала косметика. Допомагають: м'яке вмивання двічі на день, саліцилова кислота (BHA), ніацинамід із цинком, азелаїнова кислота, ретиналь увечері; легкий крем потрібен і жирній шкірі. Вводьте один активний засіб за раз, оцінюйте через 8–12 тижнів. Не можна: видавлювати, сушити спиртом, терти скрабом. Прищі перед місячними чи на підборідді часто пов'язані з гормонами. До дерматолога: болючі глибокі вузли, рубці, багато запалень, немає змін за 3 місяці. Дрібний однаковий висип, що свербить (лоб, груди, спина), теж має подивитися лікар.",
    "Why: excess sebum, clogged pores, bacteria, hormones, stress, unsuitable cosmetics. What helps: gentle cleansing twice a day, salicylic acid (BHA), niacinamide with zinc, azelaic acid, retinal in the evening; oily skin needs a light cream too. Add one active at a time and judge after 8–12 weeks. Don't squeeze, dry with alcohol or scrub. Pimples before a period or on the chin are often hormonal. See a dermatologist: painful deep nodules, scars, many inflamed spots, no change in 3 months. Small identical itchy bumps (forehead, chest, back) need a doctor's look too.",
  ),
  care(
    "Чорні цятки, комедони й пори",
    "Blackheads, clogged and large pores",
    "Чорні крапки — це окислений себум у порі, а не бруд. Дрібні сірі цятки на носі, що завжди повертаються, — звичайні сальні нитки, вони є в усіх. Розмір пор закладений генетично: закрити їх назавжди не можна, але можна зробити менш помітними. Допомагають: саліцилова кислота 2–3 рази на тиждень, ніацинамід, ретиналь увечері, ензимна пудра, ретельне зняття макіяжу й SPF олією. Закриті комедони (білі підшкірні горбики) — BHA або ретиналь і відмова від щільних масел. Не варто: часті смужки для носа, видавлювання, жорсткі скраби.",
    "Blackheads are oxidised sebum in a pore, not dirt. Tiny grey dots on the nose that always come back are normal sebaceous filaments; everybody has them. Pore size is genetic: pores can't be closed for good, only made less visible. What helps: salicylic acid 2–3 times a week, niacinamide, retinal in the evening, enzyme powder, careful removal of makeup and SPF with an oil. Closed comedones (small bumps under the skin): BHA or retinal and no heavy oils. Better avoid: frequent nose strips, squeezing, harsh scrubs.",
  ),
  care(
    "Постакне: сліди й рубці",
    "Post-acne marks and scars",
    "Рожеві чи червоні сліди — розширені судини після запалення; коричневі — пігмент; ямки й горбики — рубці. Червоні блякнуть за місяці: заспокійливі засоби, азелаїнова кислота, ніацинамід. Коричневі світлішають від вітаміну C, азелаїнової кислоти, ніацинаміду, PHA, ретиналю. Обов'язково SPF щодня: сонце закріплює сліди. Рубці-ямки косметика не прибирає, лише трохи згладжує рельєф: із ними працює дерматолог (лазер, мікроголки). Спершу зупиняємо нові прищі, потім беремось за сліди.",
    "Pink or red marks are widened vessels after inflammation; brown ones are pigment; pits and bumps are scars. Red marks fade over months: soothing products, azelaic acid, niacinamide. Brown ones get lighter with vitamin C, azelaic acid, niacinamide, PHA, retinal. Daily SPF is a must: the sun fixes the marks. Cosmetics don't remove pitted scars, they only smooth the texture a little: a dermatologist works with them (laser, microneedling). First stop new breakouts, then take care of the marks.",
  ),
  care(
    "Пігментація, плями й веснянки",
    "Pigmentation, dark spots and freckles",
    "Причини: сонце, гормони (мелазма — симетричні плями, часто при вагітності чи гормональних засобах), сліди запалень, вік. Основа — SPF 50 щодня з оновленням: без нього освітлення не працює. Допомагають вітамін C вранці, азелаїнова кислота, ніацинамід, PHA або ретиналь увечері; перші зміни — через 2–3 місяці. Веснянки — особливість, а не проблема. Не варто: лимон, перекис, сильні пілінги влітку. До дерматолога: пляма чи родимка росте, змінює форму або колір, свербить, кровить; також при мелазмі.",
    "Causes: the sun, hormones (melasma: symmetrical patches, often in pregnancy or with hormonal medication), marks after inflammation, age. The base is SPF 50 every day, reapplied: without it nothing brightens. What helps: vitamin C in the morning, azelaic acid, niacinamide, PHA or retinal in the evening; first changes come in 2–3 months. Freckles are a feature, not a problem. Avoid lemon juice, peroxide, strong peels in summer. See a dermatologist if a spot or mole grows, changes shape or colour, itches or bleeds; for melasma too.",
  ),
  care(
    "Суха, зневоднена, лущиться",
    "Dry, dehydrated, flaking skin",
    "Сухій шкірі бракує ліпідів: тонка, шорстка, лущиться майже завжди. Зневодненій бракує води: стягнута після вмивання, тьмяна, з дрібними зморшками, але може блищати. Сухій — кремовий очищувач, кераміди, сквалан, масло ши. Зневодненій — гіалуронова кислота, гліцерин, пантенол на вологу шкіру, зверху крем, щоб вода не випаровувалась. Вмиватися теплою, не гарячою водою, крем — протягом хвилини. На час лущення прибрати кислоти, ретиналь і скраби: лусочки не здирати. Тріщини, свербіж, червоні лускаті плями — до дерматолога.",
    "Dry skin lacks lipids: thin, rough, flaking almost always. Dehydrated skin lacks water: tight after washing, dull, with fine lines, yet it may shine. Dry: a cream cleanser, ceramides, squalane, shea butter. Dehydrated: hyaluronic acid, glycerin, panthenol on damp skin, then a cream so that the water stays in. Wash with warm, not hot water, cream within a minute. While it flakes, stop acids, retinal and scrubs and don't pull the flakes off. Cracks, itching, red scaly patches: see a dermatologist.",
  ),
  care(
    "Жирна й комбінована шкіра, блиск",
    "Oily and combination skin, shine",
    "Блиск посилюють спека, гормони й пересушування: чим агресивніше вмивання, тим гірше шкіра почувається. Двічі на день м'який гель або пінка, ніацинамід, цинк, саліцилова кислота 2–3 рази на тиждень, легкий гель-крем і матувальний SPF. Комбінована: Т-зона (лоб, ніс, підборіддя) жирна, щоки сухіші — матувальні засоби лише на Т-зону, на щоки щільніший крем. Вдень — матувальні серветки замість вмивання. Крем не пропускати: зневоднена жирна шкіра одночасно блищить і стягнута.",
    "Heat, hormones and overdrying make the shine worse: the harsher the wash, the worse the skin feels. Twice a day a gentle gel or foam, niacinamide, zinc, salicylic acid 2–3 times a week, a light gel cream and a mattifying SPF. Combination: the T-zone (forehead, nose, chin) is oily, the cheeks are drier, so mattifying products go on the T-zone only and a richer cream on the cheeks. During the day use blotting paper instead of washing. Don't skip the cream: dehydrated oily skin shines and feels tight at once.",
  ),
  care(
    "Почервоніння, судинки, розацеа",
    "Redness, visible vessels, rosacea",
    "Шкіра червоніє від морозу, спеки, гострого, алкоголю, гарячих напоїв, сауни, стресу, тертя. Записуйте свої тригери. Допомагають: м'яке очищення теплою водою, центела, пантенол, кераміди, азелаїнова кислота (коли шкіра спокійна), мінеральний SPF щодня. Не можна: скраби, спирт, ментол, гаряча вода, сильні кислоти. Судинну сітку креми не прибирають, це робить лазер у лікаря. Стійке почервоніння щік і носа, «припливи», гнійнички без чорних цяток або подразнені очі схожі на розацеа — її визначає дерматолог.",
    "Skin turns red from frost, heat, spicy food, alcohol, hot drinks, sauna, stress, rubbing. Write down your triggers. What helps: gentle cleansing with warm water, centella, panthenol, ceramides, azelaic acid (once the skin is calm), a mineral SPF every day. Avoid scrubs, alcohol, menthol, hot water, strong acids. Creams don't remove visible vessels; a doctor's laser does. Lasting redness of the cheeks and nose, flushing, spots without blackheads or irritated eyes look like rosacea: a dermatologist has to tell.",
  ),
  care(
    "Зморшки, пружність, вікові зміни",
    "Wrinkles, firmness, mature skin",
    "Найбільше старить сонце, тож перший засіб — SPF щодня. Далі: ретиналь увечері (рельєф, дрібні зморшки), вітамін C вранці, пептиди, гіалуронова кислота й кераміди. Чутливій шкірі — бакучіол замість ретиналю. З 25 років достатньо SPF, зволоження й антиоксидантів; після 40 і в менопаузу шкіра сухіша й тонша — щільніший крем і кераміди. Зневоднені зморшки згладжуються за дні, рельєф — за 3 місяці. Глибокі складки, мімічні заломи й овал косметика не змінить: це до косметолога. Шия й декольте — той самий догляд, але м'якше.",
    "The sun ages skin most, so the first product is SPF every day. Then retinal in the evening (texture, fine lines), vitamin C in the morning, peptides, hyaluronic acid and ceramides. For sensitive skin bakuchiol instead of retinal. From 25 SPF, hydration and antioxidants are enough; after 40 and in menopause skin is drier and thinner: a richer cream and ceramides. Dehydration lines smooth out in days, texture in 3 months. Cosmetics won't change deep folds, expression lines or the face contour: that is for a cosmetologist. Neck and chest: the same care, only gentler.",
  ),
  care(
    "Навколо очей: набряки, темні кола",
    "Eye area: puffiness, dark circles",
    "Набряки зранку: сіль, алкоголь, мало сну, сон без подушки, алергія. Допомагають кофеїн, холодна ложка чи патчі, легкий масаж. Темні кола бувають судинні (синюваті — кофеїн, сон), пігментні (коричневі — SPF, вітамін C) і тіні від западини: їх косметика не прибирає. Дрібні білі зернятка (міліуми) не видавлювати: їх прибирає косметолог, а крем беремо легший. Наносити краплю безіменним пальцем по кістці, не під вії; кислоти й ретиналь на повіки не можна. До лікаря: раптовий, однобічний або болючий набряк, сверблячі почервонілі повіки.",
    "Morning puffiness: salt, alcohol, little sleep, sleeping flat, allergy. What helps: caffeine, a cold spoon or patches, light massage. Dark circles may be vascular (bluish: caffeine, sleep), pigmented (brown: SPF, vitamin C) or shadows of a hollow, which cosmetics don't remove. Don't squeeze tiny white grains (milia): a cosmetologist takes them out, and use a lighter cream. Tap a drop with the ring finger along the bone, not under the lashes; no acids or retinal on the eyelids. See a doctor: sudden, one-sided or painful swelling, itchy red eyelids.",
  ),
  care(
    "Губи: сухість, тріщини, заїди",
    "Lips: dryness, cracks, sore corners",
    "Губи не мають сальних залоз, тому сохнуть першими: вітер, мороз, облизування, матова помада, дихання ротом, ретиналь поруч. Допомагають бальзам із ланоліном, маслом ши чи керамідами кілька разів на день і товстим шаром на ніч, удень на сонці — захист SPF. Не можна: облизувати, відривати шкірочки, часто скрабувати; ментол і ароматизатори можуть подразнювати. До лікаря: тріщини в кутиках (заїди) довше 2 тижнів, пухирці герпесу, ранка чи лускате місце, що не гоїться.",
    "Lips have no oil glands, so they dry out first: wind, frost, licking, matte lipstick, mouth breathing, retinal nearby. What helps: a balm with lanolin, shea butter or ceramides several times a day and a thick layer at night, SPF protection in the sun. Don't lick, pull off skin or scrub often; menthol and fragrance may irritate. See a doctor: cracked corners for over 2 weeks, cold sore blisters, a sore or a scaly spot that doesn't heal.",
  ),
  care(
    "Тьмяний колір і нерівний рельєф",
    "Dull tone and uneven texture",
    "Сірий, втомлений вигляд дають зневоднення, недосип, куріння, накопичені мертві клітини, залишки SPF і макіяжу. Допомагають: подвійне очищення ввечері, зволоження, PHA чи ензимна пудра 1–2 рази на тиждень, вітамін C вранці, ніацинамід, ферментований рис. Шорсткість і дрібні горбики — кислоти або ретиналь, але не в один вечір. Сяйво від зволоження видно одразу, рівний тон — за 4–8 тижнів. Якщо шкіра почала пекти й блищати «як скло» — відлущування забагато: пауза й кераміди.",
    "A grey, tired look comes from dehydration, lack of sleep, smoking, built-up dead cells, leftovers of SPF and makeup. What helps: double cleansing in the evening, hydration, PHA or enzyme powder 1–2 times a week, vitamin C in the morning, niacinamide, fermented rice. Roughness and tiny bumps: acids or retinal, but not on the same evening. Glow from hydration shows at once, an even tone in 4–8 weeks. If the skin stings and shines like glass, that is too much exfoliation: pause and use ceramides.",
  ),
  care(
    "Тіло: гусяча шкіра, спина, руки, п'яти",
    "Body: rough bumps, back, hands, heels",
    "«Гусяча шкіра» на плечах і стегнах (кератоз) — безпечна особливість: сечовина, молочна або саліцилова кислота й крем щодня, без жорстких мочалок. Прищі на спині: душ одразу після спорту, гель із саліциловою кислотою, вільний одяг, рюкзак натирає. Сухі руки: рукавички для прибирання, крем після кожного миття. П'яти: крем із сечовиною і шкарпетки на ніч. Розтяжки косметика лише робить м'якшими на вигляд. Подразнення під пахвами — пауза з дезодорантом і голінням. Засоби для обличчя можна наносити й на тіло, просто це дорожче. Глибокі тріщини, мокнуття, грибок нігтів — до лікаря.",
    "Rough bumps on arms and thighs (keratosis pilaris) are harmless: urea, lactic or salicylic acid and a cream every day, no harsh scrubbing. Pimples on the back: shower right after sport, a wash with salicylic acid, loose clothes; a backpack rubs. Dry hands: gloves for cleaning, cream after every wash. Heels: a urea cream and socks at night. Cosmetics only soften the look of stretch marks. Irritated armpits: a break from deodorant and shaving. Face products may be used on the body, it just costs more. Deep cracks, weeping skin, nail fungus: see a doctor.",
  ),
  care(
    "Сонячний опік і засмага",
    "Sunburn and tanning",
    "Опік: одразу в тінь, прохолодний (не крижаний) душ чи компрес, багато пити, пантенол або алое, легкий зволожувальний крем, вільний одяг. Не можна: лід, масла й жир одразу після опіку, спирт, скраби, кислоти, ретиналь, проколювати пухирі; сонця уникати до повного загоєння. До лікаря терміново: пухирі на великій площі, температура, озноб, нудота, запаморочення, опік у маленької дитини. Засмага — знак пошкодження, безпечної не буває. SPF 50 — дві смужки на пальцях для обличчя, за 15 хвилин до сонця, оновлювати кожні 2–3 години й після води.",
    "Sunburn: into the shade at once, a cool (not icy) shower or compress, plenty of water, panthenol or aloe, a light moisturiser, loose clothes. No ice, no oils or fat on a fresh burn, no alcohol, scrubs, acids or retinal, don't pop blisters; stay out of the sun until it has healed. See a doctor urgently: blisters over a large area, fever, chills, nausea, dizziness, a burn in a small child. A tan is a sign of damage, there is no safe one. SPF 50: two finger lengths for the face, 15 minutes before the sun, again every 2–3 hours and after water.",
  ),
  care(
    "Догляд узимку, влітку й у спеку",
    "Skin care in winter, summer and heat",
    "Зима: мороз, вітер і опалення сушать — кремовий очищувач, щільніший крем із керамідами за 20–30 хвилин до виходу, бальзам для губ, зволожувач повітря; SPF потрібен, сніг відбиває сонце. Літо: легкі гелі, матувальний SPF 50 з оновленням, менше шарів; кислоти й ретиналь — рідше, лише ввечері й із SPF. Море: змити сіль, зволожити. Літак і кондиціонер: зволожувальна сироватка й крем. Міняйте засоби на межі сезонів по одному, а не всі за день.",
    "Winter: frost, wind and heating dry the skin: a cream cleanser, a richer cream with ceramides 20–30 minutes before going out, lip balm, a humidifier; SPF is needed, snow reflects the sun. Summer: light gels, a mattifying SPF 50 reapplied, fewer layers; acids and retinal less often, in the evening only and with SPF. Sea: rinse the salt off, moisturise. Plane and air conditioning: a hydrating serum and a cream. Change products between seasons one at a time, not all in a day.",
  ),
  care(
    "Після пілінгу, чистки, лазера, ін'єкцій",
    "After a peel, cleaning, laser, injections",
    "Головне — призначення вашого фахівця. Зазвичай перші дні: м'яке очищення теплою водою, пантенол, кераміди, SPF 50 і тінь. До загоєння не можна кислоти, ретиналь, вітамін C, скраби, спирт, сауну, басейн, спорт до поту, здирати кірочки й декоративну косметику. До активних засобів повертаються за 1–2 тижні або пізніше — уточніть у того, хто робив процедуру. За тиждень до процедури теж зробіть паузу з кислотами й ретиналем. Негайно до лікаря: біль, що наростає, гній, температура, побіління чи посиніння шкіри після ін'єкцій.",
    "The advice of your specialist comes first. Usually in the first days: gentle cleansing with warm water, panthenol, ceramides, SPF 50 and shade. Until it has healed no acids, retinal, vitamin C, scrubs, alcohol, sauna, pool, sweaty sport, makeup, and don't pick the crusts. Actives come back in 1–2 weeks or later: ask whoever did the procedure. Pause acids and retinal a week before it too. See a doctor at once: growing pain, pus, fever, skin turning white or blue after injections.",
  ),
  care(
    "Гоління, врослі волоски, чоловічий догляд",
    "Shaving, ingrown hairs, men's care",
    "Подразнення після гоління: тупе лезо, суха шкіра, рух проти росту. Голитися після теплого душу, гострим лезом, за ростом волосся, без тиску; потім прохолодна вода й засіб із пантенолом, центелою чи алое без спирту. Врослі волоски: саліцилова кислота або PHA 2–3 рази на тиждень (не в день гоління), не виколупувати. Чоловіча шкіра зазвичай жирніша, але потреби ті самі: очищення, крем, SPF. Борода: мити шкіру під нею, лущення там часто від себореї. Болючі гнійні горбики — до лікаря.",
    "Irritation after shaving: a dull blade, dry skin, going against the grain. Shave after a warm shower, with a sharp blade, with the grain, without pressure; then cool water and an alcohol-free product with panthenol, centella or aloe. Ingrown hairs: salicylic acid or PHA 2–3 times a week (not on the shaving day), don't dig them out. Men's skin is usually oilier, but the needs are the same: cleansing, cream, SPF. Beard: wash the skin under it, flaking there is often seborrhoea. Painful bumps with pus: see a doctor.",
  ),
  care(
    "Вагітність і годування",
    "Pregnancy and breastfeeding",
    "Усі активні засоби погоджуйте з лікарем, що веде вагітність. Не використовують ретиноїди (ретиналь, ретинол, адапален) і сильні пілінги з саліциловою кислотою. Зазвичай лишають м'яке очищення, гіалуронову кислоту, гліцерин, пантенол, кераміди, сквалан, мінеральний SPF. Щодо азелаїнової кислоти, вітаміну C, ніацинаміду й бакучіолу запитайте лікаря. Шкіра в цей час часто чутливіша, темнішає плямами (мелазма) — допомагає SPF 50 щодня. Розтяжки: зволоження робить шкіру комфортнішою, але не запобігає їм напевно. Сильний свербіж тіла — одразу до лікаря.",
    "Agree every active with the doctor who follows the pregnancy. Retinoids (retinal, retinol, adapalene) and strong salicylic peels are not used. What usually stays: gentle cleansing, hyaluronic acid, glycerin, panthenol, ceramides, squalane, a mineral SPF. Ask the doctor about azelaic acid, vitamin C, niacinamide and bakuchiol. Skin is often more sensitive now and darkens in patches (melasma): SPF 50 every day helps. Stretch marks: moisturising makes skin more comfortable but doesn't surely prevent them. Strong itching of the body: see the doctor at once.",
  ),
  care(
    "Підлітки й діти",
    "Teenagers and children",
    "Підліткам 11–17 років досить трьох кроків: м'який гель, легкий крем, SPF. При прищах — ніацинамід із цинком або саліцилова кислота низької концентрації; не видавлювати, чистити екран телефона й наволочку. Ретиналь, сильні кислоти й антивікові засоби без лікаря не потрібні. Якщо прищі болючі, лишають рубці чи псують настрій — дерматолог допоможе швидше, ніж косметика. Дітям до 12 років — лише дитячі засоби й дитячий SPF, а при висипах, сухих червоних плямах чи свербежі — педіатр.",
    "For teenagers of 11–17 three steps are enough: a gentle gel, a light cream, SPF. For pimples niacinamide with zinc or low-strength salicylic acid; don't squeeze, clean the phone screen and the pillowcase. Retinal, strong acids and anti-age products are not needed without a doctor. If pimples hurt, leave scars or spoil the mood, a dermatologist helps sooner than cosmetics. Children under 12: only children's products and children's SPF; for rashes, dry red patches or itching see a paediatrician.",
  ),
  care(
    "Як почати ретиналь або ретинол",
    "How to start retinal or retinol",
    "Ретиналь діє швидше за ретинол. Перші 2–3 тижні — двічі на тиждень увечері, далі через день, потім за бажанням щодня. Горошина на все обличчя, на суху шкіру, оминаючи повіки, крила носа й кутики губ. Чутливій — «сендвіч»: крем, ретиналь, крем. Сухість, лущення й легке пощипування в перший місяць звичні: рідше наносити, більше керамідів. Печіння, набряк — зупинити. Вранці обов'язково SPF. Не в один вечір із кислотами; пауза перед пілінгом, воском, лазером. Результат — за 8–12 тижнів. При вагітності й годуванні не використовують.",
    "Retinal works faster than retinol. The first 2–3 weeks twice a week in the evening, then every other day, then daily if you like. A pea for the whole face, on dry skin, avoiding eyelids, nostrils and lip corners. Sensitive skin: a sandwich of cream, retinal, cream. Dryness, flaking and slight tingling in the first month are usual: apply less often, more ceramides. Burning or swelling: stop. SPF in the morning is a must. Not on the same evening as acids; pause before a peel, waxing or laser. Results in 8–12 weeks. Not used in pregnancy and breastfeeding.",
  ),
  care(
    "Кислоти: AHA, BHA, PHA",
    "Acids: AHA, BHA, PHA",
    "PHA (глюконолактон) — найм'якші, підходять чутливій шкірі. AHA (гліколева, молочна, мигдальна) — тон, сяйво, рельєф. BHA (саліцилова) — жирна шкіра, пори, чорні цятки. Починати 1–2 рази на тиждень увечері, максимум 3; одна кислота за раз. Не в один вечір із ретиналем, не на подразнену, обвітрену чи засмаглу шкіру; вранці SPF. Легке поколювання хвилину — звичне, печіння — змити. Перестарались (пече від води, блищить, червоніє): 2–4 тижні лише м'яке очищення, кераміди, пантенол і SPF. Саліцилову не беруть при алергії на аспірин.",
    "PHA (gluconolactone) are the mildest and suit sensitive skin. AHA (glycolic, lactic, mandelic): tone, glow, texture. BHA (salicylic): oily skin, pores, blackheads. Start 1–2 evenings a week, 3 at most; one acid at a time. Not on the same evening as retinal, not on irritated, chapped or tanned skin; SPF in the morning. Slight tingling for a minute is usual, burning means rinse it off. Overdone it (water stings, shine, redness): 2–4 weeks of only gentle cleansing, ceramides, panthenol and SPF. No salicylic acid with an aspirin allergy.",
  ),
  care(
    "Що робить кожен компонент",
    "What each ingredient does",
    "Ніацинамід — пори, себум, тон; дружить майже з усім, і з вітаміном C теж. Гіалуронова кислота, гліцерин — вода. Кераміди, холестерин, сквалан — захисний бар'єр. Пантенол, центела, алантоїн, алое — заспокоєння. Вітамін C з E — сяйво, антиоксидант, вранці. Ретиналь, ретинол — рельєф, зморшки, увечері. Бакучіол — м'яка альтернатива. Азелаїнова кислота — почервоніння, сліди, висипання. Цинк — себум. Пептиди — пружність. Кофеїн — набряки. У догляді — не більше 1–2 сильних активних засобів. Комедогенність у таблицях — орієнтир, а не вирок.",
    "Niacinamide: pores, sebum, tone; gets along with almost everything, vitamin C too. Hyaluronic acid, glycerin: water. Ceramides, cholesterol, squalane: the barrier. Panthenol, centella, allantoin, aloe: soothing. Vitamin C with E: glow, antioxidant, in the morning. Retinal, retinol: texture, wrinkles, in the evening. Bakuchiol: a gentle alternative. Azelaic acid: redness, marks, breakouts. Zinc: sebum. Peptides: firmness. Caffeine: puffiness. No more than 1–2 strong actives in a routine. Comedogenic ratings are a hint, not a verdict.",
  ),
  care(
    "Як скласти догляд і коли чекати змін",
    "How to build a routine and when to expect changes",
    "Новачку досить трьох засобів: м'яке очищення, крем, SPF вранці. Через 2–4 тижні додають одну сироватку під головну проблему, далі — по одному засобу на 2 тижні. Вранці: вмитися (сухій шкірі можна водою), сироватка, крем, SPF. Увечері: олія, якщо був макіяж чи SPF, гель, сироватка, крем. Обмежений бюджет: спершу SPF і крем, потім сироватка; тонер необов'язковий. Зволоження відчутне одразу, пори й висипання — 6–12 тижнів, плями й зморшки — 3 місяці. Кілька проблем водночас: спершу заспокоїти, потім висипання, потім тон і зморшки.",
    "A beginner needs three products: a gentle cleanser, a cream, SPF in the morning. After 2–4 weeks add one serum for the main problem, then one product every 2 weeks. Morning: wash (dry skin may use water only), serum, cream, SPF. Evening: an oil if there was makeup or SPF, a gel, serum, cream. On a small budget SPF and cream first, then a serum; a toner is optional. Hydration is felt at once, pores and breakouts take 6–12 weeks, spots and wrinkles 3 months. Several problems at once: calm the skin first, then breakouts, then tone and wrinkles.",
  ),
  care(
    "Новий засіб не підійшов: реакція чи звикання",
    "A new product went wrong: reaction or adjustment",
    "Подразнення: пече, червоніє, лущиться одразу чи за кілька днів — зупинити, 1–2 тижні лише м'яке очищення, крем із керамідами й SPF. Загострення («purging») буває лише від кислот і ретиноїдів, у звичних місцях, до 6–8 тижнів; від крему чи тонера так не буває, отже, він не підходить. Алергія: свербіж, набряк, пухирці — змити, більше не використовувати, до лікаря. Набряк обличчя, губ чи язика або важко дихати — негайно 103. Перед новим засобом: крапля на згині ліктя 2–3 вечори. Вводити по одному, щоб знати, що винне.",
    "Irritation: stinging, redness, flaking at once or within days: stop, 1–2 weeks of only gentle cleansing, a ceramide cream and SPF. Purging comes only from acids and retinoids, in the usual places, for up to 6–8 weeks; a cream or a toner doesn't cause it, so it just doesn't suit you. Allergy: itching, swelling, blisters: rinse off, don't use it again, see a doctor. Swelling of the face, lips or tongue or trouble breathing: call an ambulance at once. Before a new product: a drop on the inside of the elbow for 2–3 evenings. Add them one at a time to know which is to blame.",
  ),
  care(
    "Сон, стрес, їжа та звички",
    "Sleep, stress, food and habits",
    "Стрес і недосип підсилюють висипання, почервоніння й сухість. Для частини людей прищі пов'язані з солодким, молоком чи сироватковим протеїном: зменшіть на місяць і порівняйте, але без жорстких дієт. Вода корисна, та суху шкіру сама не зволожить — потрібен крем. Куріння й сонце старять найбільше. Наволочку міняти раз на тиждень, пензлі й спонжі мити щотижня, телефон протирати, обличчя руками не чіпати. Після спорту вмитися. Рушник для обличчя окремий, промокати, а не терти. Маска чи шолом натирають — чистий матеріал і крем із керамідами.",
    "Stress and lack of sleep make breakouts, redness and dryness worse. For some people pimples are linked to sweets, milk or whey protein: cut down for a month and compare, but no strict diets. Water is good, yet it won't moisturise dry skin on its own: a cream is needed. Smoking and the sun age most. Change the pillowcase weekly, wash brushes and sponges weekly, wipe the phone, don't touch the face. Wash after sport. A separate face towel, pat, don't rub. A mask or helmet rubs: clean material and a ceramide cream.",
  ),
  care(
    "Шкіра голови, волосся, лупа",
    "Scalp, hair, dandruff",
    "Суха лупа — дрібна, біла, шкіра стягнута: м'який шампунь, рідше гаряча вода. Жирна лупа — жовтуваті лусочки, свербіж: аптечний шампунь із кетоконазолом або піритіоном цинку курсом, не минає за місяць — дерматолог. Жирне волосся мити так часто, як потрібно, шампунь лише на корені; бальзам на довжину. Прищі по лінії росту — змивати кондиціонер і стайлінг. Сильне випадіння понад 2–3 місяці, залисини — до лікаря: перевіряють залізо, щитоподібну залозу, гормони. Засоби для обличчя волосся не доглядають.",
    "Dry dandruff is small and white, the scalp feels tight: a mild shampoo, less hot water. Oily dandruff means yellowish flakes and itching: a pharmacy shampoo with ketoconazole or zinc pyrithione as a course; not gone in a month: a dermatologist. Wash oily hair as often as it needs, shampoo on the roots only, conditioner on the lengths. Pimples along the hairline: rinse off conditioner and styling well. Heavy hair loss for over 2–3 months or bald patches: see a doctor, they check iron, thyroid, hormones. Face products don't care for hair.",
  ),
  care(
    "Коли потрібен дерматолог",
    "When to see a dermatologist",
    "Косметика доглядає, але не замінює лікаря. До дерматолога: екзема й атопічний дерматит (сухі сверблячі плями на згинах), псоріаз (чіткі бляшки зі сріблястими лусочками), розацеа, себорейний дерматит (лущення біля носа й брів), кропив'янка, герпес, грибок, бородавки, висип по всьому тілу. Родимка: асиметрія, нерівні краї, кілька кольорів, росте, кровить — не чекати. Терміново: висип із температурою, набряк обличчя, важко дихати, сильний біль, гній. Поки чекаєте прийому: м'яке очищення, крем із керамідами без ароматизаторів, SPF, без кислот, ретиналю й скрабів. Ліки, призначені лікарем, самі не скасовуйте.",
    "Cosmetics care for the skin but don't replace a doctor. See a dermatologist: eczema and atopic dermatitis (dry itchy patches in the folds), psoriasis (sharp plaques with silvery scales), rosacea, seborrhoeic dermatitis (flaking by the nose and brows), hives, herpes, fungus, warts, a rash all over the body. A mole that is asymmetric, has uneven edges, several colours, grows or bleeds: don't wait. Urgent: a rash with fever, swelling of the face, trouble breathing, strong pain, pus. While you wait: gentle cleansing, a fragrance-free ceramide cream, SPF, no acids, retinal or scrubs. Don't stop prescribed medicine on your own.",
  ),
];
