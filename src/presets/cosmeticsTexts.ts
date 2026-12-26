// Long texts of the demo's products (03-brand §4.4): what it does, for whom, how it feels; how to use it.
// No medical promises: the words are checked by the same list as Mia's answers (tests/presets.test.ts).

export interface LongText {
  uk: string;
  en: string;
  useUk: string;
  useEn: string;
}

export const LONG: Readonly<Record<string, LongText>> = {
  calm: {
    uk: "М'який гель, що очищує без відчуття стягнутості й заспокоює шкіру. Центела й пантенол дарують комфорт чутливій шкірі та знімають відчуття дискомфорту після вмивання. Текстура прозора, з ніжною піною, що легко змивається.",
    en: "A gentle gel that cleanses without tightness and calms the skin. Centella and panthenol comfort sensitive skin and ease discomfort after washing. The texture is clear, with a soft lather that rinses off easily.",
    useUk: "Вранці й увечері спіньте невелику кількість на вологій шкірі, помасажуйте 30–40 секунд і змийте теплою водою.",
    useEn: "Morning and evening, lather a small amount on damp skin, massage for 30–40 seconds and rinse with warm water.",
  },
  clear: {
    uk: "Повітряна пінка, що вимиває надлишок себуму й освіжає пори. Цинк допомагає контролювати блиск, а 0,5% саліцилової кислоти м'яко відлущує. Підходить жирній і комбінованій шкірі, лишає відчуття чистоти без сухості.",
    en: "An airy foam that washes away excess sebum and refreshes pores. Zinc helps control shine, while 0.5% salicylic acid gently exfoliates. Suits oily and combination skin and leaves it feeling clean, not dry.",
    useUk: "Увечері, а за потреби й вранці, нанесіть 1–2 натискання на вологу шкіру, помасажуйте й змийте водою.",
    useEn: "In the evening, and in the morning if needed, massage 1–2 pumps onto damp skin and rinse off with water.",
  },
  melt: {
    uk: "Олія, що розчиняє макіяж і SPF та змивається водою без плівки. Жожоба й макадамія пом'якшують, тож шкіра не пересушується навіть після стійкої косметики. З водою олія перетворюється на легке молочко.",
    en: "An oil that melts makeup and SPF and rinses off with water, no film left. Jojoba and macadamia soften, so skin doesn't dry out even after long-wear makeup. With water the oil turns into a light milk.",
    useUk: "Увечері масажуйте суху шкіру близько хвилини, додайте трохи води й змийте. Далі вмийтеся звичним засобом.",
    useEn: "In the evening, massage onto dry skin for about a minute, add a little water and rinse. Follow with your usual cleanser.",
  },
  soft: {
    uk: "Кремова текстура очищує делікатно й лишає шкіру м'якою. Кераміди підтримують захисний бар'єр, а гліцерин притягує вологу. Для сухої та чутливої шкіри, якій некомфортно після звичайних гелів: засіб майже не піниться.",
    en: "A creamy texture that cleanses delicately and leaves skin soft. Ceramides support the skin barrier and glycerin draws in moisture. For dry and sensitive skin that feels uncomfortable after regular gels: it barely foams.",
    useUk: "Вранці й увечері розподіліть по вологій шкірі, помасажуйте й змийте водою або зніміть м'яким рушником.",
    useEn: "Morning and evening, spread over damp skin, massage and rinse with water or remove with a soft towel.",
  },
  polish: {
    uk: "Пудра, що з водою стає пінкою й полірує шкіру без скрабування. Папаїн м'яко відлущує, рисова пудра вирівнює поверхню. Після вмивання шкіра гладка на дотик і має свіжіший вигляд.",
    en: "A powder that foams with water and polishes skin without scrubbing. Papain gently exfoliates and rice powder smooths the surface. After cleansing, skin feels smooth and looks fresher.",
    useUk: "2–3 рази на тиждень увечері змішайте пів чайної ложки з водою до піни, помасажуйте шкіру й змийте. Уникайте зони навколо очей.",
    useEn: "2–3 evenings a week, mix half a teaspoon with water into a foam, massage and rinse off. Avoid the eye area.",
  },
  drink: {
    uk: "Легкий тонер, що насичує шкіру вологою одразу після вмивання. Три види гіалуронової кислоти зволожують поверхню шкіри на різних рівнях. Водяниста текстура вбирається за кілька секунд і підходить усім типам шкіри.",
    en: "A light toner that floods skin with moisture right after cleansing. Three types of hyaluronic acid hydrate the skin's surface at several levels. The watery texture absorbs in seconds and suits all skin types.",
    useUk: "Вранці й увечері нанесіть долонями або ватним диском на очищену, ще вологу шкіру. За бажання повторіть 2–3 шари.",
    useEn: "Morning and evening, apply with your palms or a cotton pad to cleansed, still damp skin. Layer 2–3 times if you like.",
  },
  glow: {
    uk: "Делікатний кислотний тонер для рівного тону й гладкої шкіри. Глюконолактон (PHA) працює на поверхні й відчувається м'якше за класичні кислоти. Шкіра стає рівнішою на вигляд і краще приймає наступні кроки догляду.",
    en: "A mild acid toner for an even tone and smooth skin. Gluconolactone (a PHA) works on the surface and feels gentler than classic acids. Skin looks more even and takes the next steps of your routine better.",
    useUk: "Увечері 2–3 рази на тиждень нанесіть на очищену суху шкіру. Не поєднуйте в один вечір з ретиналем та іншими кислотами, вдень користуйтеся SPF.",
    useEn: "2–3 evenings a week, apply to cleansed dry skin. Don't combine with retinal or other acids on the same evening, and wear SPF during the day.",
  },
  rice: {
    uk: "Есенція, що додає сяйва й робить шкіру шовковистою. Ферментований рис пом'якшує, 2% ніацинаміду допомагає вирівняти тон. Трохи щільніша за тонер, тому добре лягає на суху й нормальну шкіру.",
    en: "An essence that adds glow and a silky feel. Fermented rice softens, and 2% niacinamide helps even out the tone. Slightly richer than a toner, it sits well on dry and normal skin.",
    useUk: "Вранці й увечері вбийте кілька крапель долонями в очищену шкіру перед сироваткою.",
    useEn: "Morning and evening, press a few drops into cleansed skin with your palms before serum.",
  },
  mist: {
    uk: "Дрібний спрей, що освіжає й заспокоює шкіру протягом дня. Термальна вода й алантоїн повертають комфорт після вулиці, спорту чи сухого повітря в офісі. Можна розпилювати й поверх макіяжу.",
    en: "A fine spray that refreshes and calms skin during the day. Thermal water and allantoin bring back comfort after being outdoors, sport or dry office air. You can spray it over makeup too.",
    useUk: "Розпиліть з відстані 20–30 см із заплющеними очима. Залишки промокніть серветкою.",
    useEn: "Spray from 20–30 cm away with your eyes closed. Blot any excess with a tissue.",
  },
  niacinamide: {
    uk: "Сироватка для рівного тону, менш помітних пор і контролю блиску. 10% ніацинаміду працює з тоном і рельєфом, а цинк допомагає стримувати себум. Легка водяниста текстура не липне й добре лягає під крем і SPF.",
    en: "A serum for an even tone, less visible pores and shine control. 10% niacinamide works on tone and texture, while zinc helps keep sebum in check. The light watery texture isn't sticky and sits well under cream and SPF.",
    useUk: "Вранці або ввечері нанесіть 3–4 краплі на очищену шкіру, потім крем. Якщо шкіра чутлива, почніть через день.",
    useEn: "In the morning or evening, apply 3–4 drops to cleansed skin, then cream. If your skin is sensitive, start every other day.",
  },
  vitaminc: {
    uk: "Ранкова сироватка, що додає сяйва й допомагає вирівняти тон. 15% стабільної форми вітаміну C працює разом із вітаміном E. Для тьмяної шкіри, якій бракує свіжості: перші зміни зазвичай помітні за кілька тижнів.",
    en: "A morning serum that adds radiance and helps even out the tone. 15% of a stable form of vitamin C works together with vitamin E. For dull skin that lacks freshness: the first changes usually show in a few weeks.",
    useUk: "Вранці нанесіть 3–4 краплі на очищену суху шкіру, потім крем і SPF. Зберігайте в темному місці.",
    useEn: "In the morning, apply 3–4 drops to cleansed dry skin, then cream and SPF. Store in a dark place.",
  },
  retinal: {
    uk: "Вечірня сироватка для гладкої шкіри й менш помітних зморшок. 0,05% ретиналю допомагає розгладити рельєф, сквалан зменшує сухість. Шкірі потрібен час, щоб звикнути, тому починайте поступово.",
    en: "An evening serum for smoother skin and less visible wrinkles. 0.05% retinal helps smooth texture, and squalane reduces dryness. Skin needs time to get used to it, so start slowly.",
    useUk: "Увечері нанесіть 3–4 краплі на суху очищену шкіру, потім крем. Почніть з 2 разів на тиждень і додавайте вечори поступово.",
    useEn: "In the evening, apply 3–4 drops to dry cleansed skin, then cream. Start with twice a week and add evenings gradually.",
  },
  hyaluronic: {
    uk: "Зволожувальна сироватка, що повертає шкірі пружність і комфорт. Гіалуронова кислота утримує вологу, 5% пантенолу заспокоює й пом'якшує. Підходить усім типам шкіри й дружить з будь-яким доглядом.",
    en: "A hydrating serum that brings back bounce and comfort. Hyaluronic acid holds moisture, and 5% panthenol soothes and softens. Suits all skin types and works with any routine.",
    useUk: "Вранці й увечері нанесіть 3–4 краплі на вологу після тонера шкіру й одразу закрийте кремом.",
    useEn: "Morning and evening, apply 3–4 drops to skin still damp from toner and seal with cream right away.",
  },
  azelaic: {
    uk: "Сироватка для рівнішого тону шкіри, схильної до почервоніння. 10% азелаїнової кислоти працює з тоном і рельєфом одночасно. На початку можливе легке поколювання, що швидко минає.",
    en: "A serum for a more even tone on redness-prone skin. 10% azelaic acid works on tone and texture at once. A light tingle that quickly fades is possible at first.",
    useUk: "Увечері нанесіть 3–4 краплі на суху очищену шкіру, потім крем. Почніть через день.",
    useEn: "In the evening, apply 3–4 drops to dry cleansed skin, then cream. Start every other day.",
  },
  firm: {
    uk: "Пептиди й гіалуронова кислота для пружної та доглянутої шкіри. Сироватка підтримує пружність і зволожує, тому дрібні лінії виглядають м'якшими. Шовковиста текстура підходить сухій і нормальній шкірі.",
    en: "Peptides and hyaluronic acid for firm, cared-for skin. The serum supports firmness and hydrates, so fine lines look softer. The silky texture suits dry and normal skin.",
    useUk: "Вранці й увечері нанесіть 3–4 краплі на очищену шкіру обличчя й шиї, потім крем.",
    useEn: "Morning and evening, apply 3–4 drops to cleansed face and neck, then cream.",
  },
  aqua: {
    uk: "Невагомий гель-крем, що зволожує й не лишає блиску. Гіалуронова кислота утримує вологу, алое освіжає. Для жирної та комбінованої шкіри, якій звичайні креми здаються важкими: тане на шкірі, як вода.",
    en: "A weightless gel cream that hydrates without shine. Hyaluronic acid holds moisture and aloe refreshes. For oily and combination skin that finds regular creams heavy: it melts on the skin like water.",
    useUk: "Вранці й увечері нанесіть тонким шаром на очищену шкіру після сироватки.",
    useEn: "Morning and evening, apply a thin layer to cleansed skin after serum.",
  },
  barrier: {
    uk: "Крем, що відновлює захисний бар'єр сухої та чутливої шкіри. Кераміди, холестерин і сквалан повертають шкірі комфорт і зменшують лущення вже за тиждень регулярного використання. Текстура щільна, але вбирається без липкості.",
    en: "A cream that restores the protective barrier of dry and sensitive skin. Ceramides, cholesterol and squalane bring back comfort and reduce flaking within a week of regular use. Rich texture that absorbs without stickiness.",
    useUk: "Вранці й увечері на очищену шкіру, після сироватки.",
    useEn: "Morning and evening on cleansed skin, after serum.",
  },
  bakuchiol: {
    uk: "Нічний крем із м'якою рослинною альтернативою ретинолу. 1% бакучіолу допомагає розгладити шкіру, масло ши живить уночі. Підходить і тим, кому ретиноїди здаються надто активними.",
    en: "A night cream with a gentle plant-based alternative to retinol. 1% bakuchiol helps smooth the skin, and shea butter nourishes overnight. Good for those who find retinoids too strong.",
    useUk: "Увечері нанесіть на очищену шкіру останнім кроком догляду.",
    useEn: "In the evening, apply to cleansed skin as the last step of your routine.",
  },
  matte: {
    uk: "Легкий крем, що зволожує й тримає матовий фініш. Цинк допомагає контролювати себум, 4% ніацинаміду робить пори менш помітними. Добре лягає під макіяж і не скочується.",
    en: "A light cream that hydrates and keeps a matte finish. Zinc helps control sebum, and 4% niacinamide makes pores less visible. Sits well under makeup and doesn't pill.",
    useUk: "Вранці нанесіть тонким шаром на очищену шкіру, дайте вбратися 1–2 хвилини, потім SPF.",
    useEn: "In the morning, apply a thin layer to cleansed skin, let it absorb for 1–2 minutes, then SPF.",
  },
  eye: {
    uk: "Крем, що освіжає погляд і зменшує вигляд набряків. 3% кофеїну тонізує шкіру навколо очей, пептиди підтримують пружність. Легка текстура швидко вбирається й не заважає консилеру.",
    en: "A cream that refreshes the eye area and reduces the look of puffiness. 3% caffeine tones the skin around the eyes, and peptides support firmness. The light texture absorbs fast and works under concealer.",
    useUk: "Вранці й увечері легко вбийте пальцями навколо очей, не наближаючись до лінії вій.",
    useEn: "Morning and evening, gently pat around the eyes, keeping away from the lash line.",
  },
  lip: {
    uk: "Бальзам, що пом'якшує сухі губи й довго тримається. Масло ши живить, ланолін утримує вологу навіть у мороз і вітер. Дає легкий блиск без відчуття липкості.",
    en: "A long-lasting balm that softens dry lips. Shea butter nourishes, and lanolin keeps moisture in even in frost and wind. Gives a light shine without feeling sticky.",
    useUk: "Наносьте на губи протягом дня, коли відчуваєте сухість, і щільнішим шаром на ніч.",
    useEn: "Apply to lips during the day whenever they feel dry, and in a thicker layer overnight.",
  },
  daily: {
    uk: "Невидимий щоденний флюїд SPF 50, що зручно лягає під макіяж. Фільтри нового покоління захищають від UVA й UVB і не лишають білих слідів. Рідка текстура підходить усім типам шкіри.",
    en: "An invisible everyday SPF 50 fluid that sits well under makeup. New-generation filters protect from UVA and UVB and leave no white cast. The fluid texture suits all skin types.",
    useUk: "Вранці нанесіть на обличчя й шию кількість довжиною у два пальці останнім кроком догляду. Оновлюйте кожні 2–3 години на сонці.",
    useEn: "In the morning, apply two finger lengths to face and neck as the last step. Top up every 2–3 hours in the sun.",
  },
  mineral: {
    uk: "Мінеральний захист SPF 30 для чутливої та сухої шкіри. Оксид цинку працює на поверхні й захищає від UVA й UVB. Текстура щільніша за флюїд і додатково пом'якшує суху шкіру.",
    en: "Mineral SPF 30 protection for sensitive and dry skin. Zinc oxide works on the surface and protects from UVA and UVB. The texture is richer than a fluid and also softens dry skin.",
    useUk: "Вранці розігрійте крем у пальцях і нанесіть рівним шаром останнім кроком догляду. Оновлюйте кожні 2–3 години на сонці.",
    useEn: "In the morning, warm the cream between your fingers and apply an even layer as the last step. Top up every 2–3 hours in the sun.",
  },
  mattesun: {
    uk: "Гель SPF 50, що матує й не обтяжує жирну шкіру. Фільтри захищають від UVA й UVB, а кремнезем вбирає блиск. Після нанесення шкіра суха на дотик, без липкого шару.",
    en: "An SPF 50 gel that mattifies and feels light on oily skin. Filters protect from UVA and UVB, while silica absorbs shine. Skin feels dry to the touch, with no sticky layer.",
    useUk: "Вранці нанесіть рівним шаром на обличчя й шию останнім кроком догляду. Оновлюйте кожні 2–3 години на сонці.",
    useEn: "In the morning, apply an even layer to face and neck as the last step. Top up every 2–3 hours in the sun.",
  },
  stick: {
    uk: "Стік, яким зручно оновлювати SPF протягом дня. Прозорий, ковзає по шкірі й не потребує дзеркала. Поміщається в кишеню, тож стане в пригоді на прогулянці, пляжі чи за кермом.",
    en: "A stick that makes it easy to top up SPF during the day. It's clear, glides over skin and needs no mirror. It fits in a pocket, so it's handy on a walk, at the beach or while driving.",
    useUk: "Проведіть стіком 3–4 рази по кожній ділянці й розподіліть пальцями. Оновлюйте кожні 2–3 години на сонці.",
    useEn: "Swipe 3–4 times over each area and blend with your fingers. Top up every 2–3 hours in the sun.",
  },
  essentials: {
    uk: "Чотири кроки щоденного догляду: Calm, Drink, Barrier і Daily. Готова рутина для тих, хто починає: очищення, зволоження, крем і захист від сонця. У наборі повні розміри, разом вигідніше, ніж окремо.",
    en: "Four steps of daily care: Calm, Drink, Barrier and Daily. A ready routine for beginners: cleansing, hydration, cream and sun protection. Full sizes inside, for less than buying them separately.",
    useUk: "Вранці: Calm, Drink, Barrier, Daily. Увечері: Calm, Drink, Barrier.",
    useEn: "Morning: Calm, Drink, Barrier, Daily. Evening: Calm, Drink, Barrier.",
  },
  clearskin: {
    uk: "Догляд для жирної та комбінованої шкіри: Clear, Niacinamide, Aqua і Matte Sun. Разом ці засоби очищують, допомагають контролювати блиск і зволожують без важкості. У наборі повні розміри, разом вигідніше, ніж окремо.",
    en: "Care for oily and combination skin: Clear, Niacinamide, Aqua and Matte Sun. Together they cleanse, help control shine and hydrate without heaviness. Full sizes inside, for less than buying them separately.",
    useUk: "Вранці: Clear, Niacinamide, Aqua, Matte Sun. Увечері: Clear, Niacinamide, Aqua.",
    useEn: "Morning: Clear, Niacinamide, Aqua, Matte Sun. Evening: Clear, Niacinamide, Aqua.",
  },
  glowset: {
    uk: "Догляд для рівного тону й сяйва: Glow, Vitamin C, Aqua і Daily. Вітамін C працює вранці, PHA-тонер — увечері, а SPF береже результат. У наборі повні розміри, разом вигідніше, ніж окремо.",
    en: "Care for an even, radiant tone: Glow, Vitamin C, Aqua and Daily. Vitamin C works in the morning, the PHA toner in the evening, and SPF protects the result. Full sizes inside, for less than buying them separately.",
    useUk: "Вранці: Vitamin C, Aqua, Daily. Увечері 2–3 рази на тиждень: Glow, потім Aqua; в інші вечори — лише Aqua.",
    useEn: "Morning: Vitamin C, Aqua, Daily. 2–3 evenings a week: Glow, then Aqua; on other evenings, Aqua only.",
  },
  travel: {
    uk: "П'ять мініатюр по 15 мл у дорогу або для знайомства з брендом. Повна рутина від очищення до SPF, якої вистачає приблизно на тиждень. Об'єм підходить для ручної поклажі в літаку.",
    en: "Five 15 ml minis for travel or for getting to know the brand. A full routine from cleansing to SPF that lasts about a week. The sizes are fine for hand luggage on a plane.",
    useUk: "Вранці: Calm, Drink, Hyaluronic + B5, Barrier, Daily. Увечері те саме без Daily.",
    useEn: "Morning: Calm, Drink, Hyaluronic + B5, Barrier, Daily. In the evening, the same without Daily.",
  },
};
