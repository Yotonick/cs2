// Общие настройки игры. Всё, что хочется крутить при балансе, — здесь.

export const GAME_NAME = 'CS2 CASE SIM'; // рабочее название, поменять когда выберем
export const TELEGRAM_BOT = 'cs2casesimbot'; // бот, через которого открывается игра (Mini App)

export const SAVE_KEY = 'cs2sim.save.v1';

// Сервер игры (Cloudflare Worker cs2-sim, код в server/). Работает только для игроков из Telegram: вход по подписи initData.
export const SERVER_URL = 'https://cs2-sim.yotonick.workers.dev';

// Игровой день (задания, подарок ивента, неделя, сезон) у всех меняется в полночь по Москве (UTC+3), на сервере и на телефоне
export const DAY = { utcOffsetMs: 3 * 60 * 60 * 1000 };

export const ECONOMY = {
  startBalance: 20,
  keyPrice: 2.49,          // цена ключа, как в CS2
  targetRTP: 0.82,         // средняя окупаемость кейса (0.82 = в среднем возвращается 82% от стоимости открытия)
  minCasePrice: 0.03,
  // Шансы редкостей: Mil-Spec, Restricted, Classified, Covert, Rare Special. Щедрее канона (решение владельца 21.12.2026);
  // канон CS2 — [0.7992, 0.1598, 0.032, 0.0064, 0.0026]. Чем чаще дорогое, тем дороже кейс (цена считается от targetRTP).
  rarityOdds: [0.74, 0.205, 0.043, 0.0085, 0.0035],
  stattrakChance: 0.1,
  maxOpenAtOnce: 5,
};

// Цена ножей и перчаток (USD, Factory New) = тип × раскраска × небольшой разброс. Движок — core/pricing.js.
// Числа относительные, как на настоящем рынке: бабочка дороже тычковых, Fade дороже Safari Mesh.
export const STAR_PRICE = {
  spread: 0.12,   // разброс ±12% по id, чтобы соседние скины не стоили одинаково
  knife: {
    'Butterfly Knife': 1300, Karambit: 1150, 'M9 Bayonet': 1000, 'Skeleton Knife': 780, 'Talon Knife': 720, Bayonet: 520,
    'Nomad Knife': 470, 'Stiletto Knife': 470, 'Flip Knife': 430, 'Classic Knife': 400, 'Kukri Knife': 430, 'Ursus Knife': 380,
    'Paracord Knife': 310, 'Huntsman Knife': 310, 'Survival Knife': 280, 'Bowie Knife': 280, 'Falchion Knife': 260,
    'Gut Knife': 210, 'Navaja Knife': 190, 'Shadow Daggers': 190,
  },
  glove: {
    'Sport Gloves': 850, 'Specialist Gloves': 520, 'Driver Gloves': 380, 'Moto Gloves': 290, 'Hand Wraps': 280,
    'Broken Fang Gloves': 400, 'Bloodhound Gloves': 240, 'Hydra Gloves': 230,
  },
  // '' — ванильный нож без раскраски. Нет в списке — other
  knifeSkin: {
    '': 0.95, 'Gamma Doppler': 1.45, Fade: 1.45, 'Marble Fade': 1.3, Doppler: 1.25, 'Crimson Web': 1.35, 'Tiger Tooth': 1.15, Slaughter: 1.15,
    Lore: 1.2, Autotronic: 1.1, 'Case Hardened': 1.05, Ultraviolet: 0.9, 'Black Laminate': 0.9, Freehand: 0.9, 'Blue Steel': 0.9,
    'Bright Water': 0.75, 'Damascus Steel': 0.8, Night: 0.75, Stained: 0.7, 'Night Stripe': 0.6, 'Urban Masked': 0.55,
    Scorched: 0.5, 'Rust Coat': 0.5, 'Boreal Forest': 0.48, 'Forest DDPAT': 0.48, 'Safari Mesh': 0.45,
  },
  gloveSkin: {
    "Pandora's Box": 2.6, 'Hedge Maze': 2.3, Vice: 2.3, 'Crimson Kimono': 2.1, Spearmint: 2, Superconductor: 1.9, 'King Snake': 1.8,
    'Emerald Web': 1.7, 'Crimson Weave': 1.6, Fade: 1.5, Amphibious: 1.5, Omega: 1.4, 'Marble Fade': 1.4, 'Cool Mint': 1.3, 'Cobalt Skulls': 1.3,
    'Snow Leopard': 1.3, 'Imperial Plaid': 1.3, 'Black Tie': 1.2, Slaughter: 1.2, 'Lunar Weave': 1.1, 'Case Hardened': 1.1, Nocts: 1.1, Slingshot: 1.1,
  },
  other: 0.7,
  phase: { Ruby: 4.5, Sapphire: 5, 'Black Pearl': 3.2, Emerald: 6, 'Phase 2': 1.35, 'Phase 4': 1.2 },
};

// Легенды: дорогие скины из старых коллекций, которых нет в кейсах. Выигрываются только в апгрейде.
// Название из базы ("SV " — сувенирная версия, в скобках фаза) → цена FN, USD. Цены — под экономику игры, не реальный рынок.
// Добавил строку — запусти npm run legends (scripts/legends.mjs) и обнови хэш данных в server/entry.js.
export const LEGENDS = {
  'SV AWP | Dragon Lore': 60000, 'AWP | Dragon Lore': 25000, 'AWP | Gungnir': 18000, 'M4A4 | Howl': 15000, 'SV M4A1-S | Knight': 14000,
  'AK-47 | Wild Lotus': 12000, 'AWP | The Prince': 9000, 'AWP | Medusa': 6000, 'M4A1-S | Knight': 5500, 'AUG | Akihabara Accept': 4500,
  'AK-47 | X-Ray': 4200, 'Glock-18 | Gamma Doppler (Emerald)': 3400, 'AWP | Fade': 3200, 'M4A4 | Poseidon': 2900, 'AK-47 | Hydroponic': 2600,
  'Glock-18 | Fade': 2400, 'M4A1-S | Hot Rod': 2000, 'Desert Eagle | Blaze': 1600, 'M4A1-S | Blue Phosphor': 1500, 'AK-47 | Jet Set': 1400,
  'M4A1-S | Fade': 1300, 'AK-47 | Consequence of the Jinn': 1100, 'AWP | Sovereign Flame': 1000, 'AK-47 | AUTOEXEC': 900,
  'Glock-18 | Twilight Galaxy': 750, 'AK-47 | Nouveau Rouge': 700, 'M4A4 | The Coalition': 650, 'P250 | Franklin': 640, 'AWP | CMYK': 620,
  'MP9 | Wild Lily': 600, 'USP-S | Target Acquired': 600, 'AWP | Silk Tiger': 580, 'AUG | Hot Rod': 550, 'Tec-9 | Nuclear Threat': 520,
  'USP-S | Orion': 500, 'UMP-45 | Blaze': 500, 'MP9 | Hot Rod': 480, 'P250 | Nuclear Threat': 460, 'Negev | Mjölnir': 450, 'MAC-10 | Fade': 420,
};

// Скины из кейсов и сувенирных наборов, цена которых задана вручную (FN, USD): в CS2 они дорогие, а хэш давал копейки.
// Цена кейса или набора подстраивается под окупаемость сама. Для сувениров цена уже сувенирная.
export const TOP_PRICES = {
  'AK-47 | Fire Serpent': 2800, 'AK-47 | Gold Arabesque': 4000, 'M4A1-S | Welcome to the Jungle': 2500, 'AWP | Desert Hydra': 3000,
};

// Свои кейсы (как на кейс-сайтах): тематические наборы из любых скинов игры, у каждого предмета свой шанс.
// Шансы подбираются так, чтобы окупаемость была rtp (дорогое выпадает реже). Ключ не нужен. Движок — core/custom.js.
// Поля: price — цена; color — цвет кейса; sec — раздел на главной; size — сколько предметов;
//   w — оружие, r — редкости, k — виды (0 оружие, 1 нож, 2 перчатки), kw — слова в названии скина,
//   maxX — самый дорогой предмет не дороже price × maxX; plus — добавить N предметов другого вида (ножи в «Ножевой»).
const PISTOLS = ['Glock-18', 'USP-S', 'P2000', 'P250', 'Five-SeveN', 'Tec-9', 'CZ75-Auto', 'Dual Berettas', 'Desert Eagle', 'R8 Revolver'];
const SMGS = ['MP9', 'MAC-10', 'MP7', 'MP5-SD', 'UMP-45', 'P90', 'PP-Bizon'];
const SHOTGUNS = ['Nova', 'XM1014', 'Sawed-Off', 'MAG-7', 'M249', 'Negev'];
const RIFLES = ['AK-47', 'M4A4', 'M4A1-S', 'FAMAS', 'Galil AR', 'AUG', 'SG 553'];
export const CUSTOM = {
  rtp: 0.92,        // эпические и легендарные; у остальных своя (rtp в строке кейса)
  floor: 0.35,      // основной набор не дешевле 30% цены кейса (меньше «пыли»)
  cheapFrom: 0.15,  // если в наборе нет дешёвого — добавляем cheapCount скинов за 15–50% средней отдачи, иначе окупаемость не удержать
  cheapTo: 0.5,     // верхняя граница дешёвых. У дорогих разделов свои границы (sections.cheap): там пустой дроп обиднее всего
  cheapCount: 4,
  maxX: 40,         // самый дорогой предмет не дороже 40 цен кейса
  alphaMax: 2.5,    // насколько резко дорогие предметы становятся реже (больше — реже ножи, чаще «окуп»)
  win: 0.36,        // с таким шансом выпадает предмет не дешевле кейса («окуп»), как на кейс-сайтах
  // Разделы на главной — по уровню кейса (картинки кейсов — public/cases/<id>.webp)
  sections: [
    { id: 'common', name: 'Обычные', tag: 'Common', color: '#8a8f98' },
    { id: 'uncommon', name: 'Необычные', tag: 'Uncommon', color: '#3aa55c' },
    { id: 'rare', name: 'Редкие', tag: 'Rare', color: '#3f6fd8' },
    { id: 'epic', name: 'Эпические', tag: 'Epic', color: '#9a4fd6', cheap: [0.5, 0.8] },
    { id: 'legendary', name: 'Легендарные', tag: 'Legendary', color: '#d39a2c', cheap: [0.5, 0.8] },
    { id: 'elite', name: 'Элитные', tag: 'Elite', color: '#d8433b', cheap: [0.5, 0.8] },
  ],
  cases: [
    // обычные: дешёвые, окупаемость 90%
    { id: 'rusty', n: 'Rusty', sec: 'common', price: 0.15, r: [0, 1], kw: 'Rust|Corrod|Oxide|Patina|Scorch|Worn|Copper|Grime', rtp: 0.9 },
    { id: 'cardboard', n: 'Cardboard', sec: 'common', price: 0.19, r: [0], rtp: 0.9 },
    { id: 'scrapwood', n: 'Scrap Wood', sec: 'common', price: 0.25, r: [0, 1], kw: 'Wood|Forest|Tree|Bamboo|Walnut|Oak|Timber|Bark|Branch', rtp: 0.9 },
    { id: 'camoplastic', n: 'Camo Plastic', sec: 'common', price: 0.35, r: [0, 1, 2], kw: 'Camo|Jungle|Woodland|Army|Tiger|Desert|Sand|Safari|Predator', rtp: 0.9 },
    { id: 'crimsonleaf', n: 'Crimson Leaf', sec: 'common', price: 0.49, r: [0, 1, 2], kw: 'Crimson|Red|Blood|Leaf|Autumn|Maple|Ruby|Cherry', rtp: 0.9 },
    { id: 'graffiti', n: 'Graffiti', sec: 'common', price: 0.59, r: [0, 1, 2], kw: 'Graffiti|Spray|Wildstyle|Street|Paint|Splash|Sticker|Doodle|Vandal|Kill Confirmed', rtp: 0.9 },
    { id: 'pixel', n: 'Pixel', sec: 'common', price: 0.69, r: [0, 1, 2], kw: 'Pixel|Digital|Grid|Circuit|Code|Glitch|Arcade|Game|Bit|Hex', rtp: 0.9 },
    { id: 'exhibition', n: 'Exhibition', sec: 'common', price: 0.79, w: PISTOLS, r: [0, 1, 2, 3], rtp: 0.9 },
    { id: 'morpheus', n: 'Morpheus', sec: 'common', price: 0.89, r: [0, 1, 2, 3], kw: 'Toxic|Acid|Bio|Venom|Snake|Serpent|Viper|Cobra|Poison|Green', rtp: 0.9 },
    { id: 'minion', n: 'Minion', sec: 'common', price: 0.99, r: [0, 1, 2, 3], kw: 'Yellow|Banana|Monkey|Duck|Toy|Cartoon|Bunny|Goo|Fun|Candy', rtp: 0.9 },
    // необычные: 89%
    { id: 'carbon', n: 'Carbon', sec: 'uncommon', price: 1.19, r: [1, 2, 3], kw: 'Carbon|Black|Graphite|Dark|Night|Shadow|Ink|Fiber|Onyx', rtp: 0.89 },
    { id: 'forest', n: 'Forest', sec: 'uncommon', price: 1.39, r: [1, 2, 3], kw: 'Forest|Jungle|Leaf|Moss|Fern|Woodland|Boreal|Leaves|Green', rtp: 0.89 },
    { id: 'vintage', n: 'Vintage', sec: 'uncommon', price: 1.59, r: [1, 2, 3], kw: 'Vintage|Antique|Retro|Old|Classic|Leather|Brass|Bronze|Royal', rtp: 0.89 },
    { id: 'summerset', n: 'Summer Set', sec: 'uncommon', price: 1.69, r: [1, 2, 3], kw: 'Summer|Sun|Beach|Palm|Trop|Ocean|Wave|Coral|Sunset|Fade', rtp: 0.89 },
    { id: 'honeycomb', n: 'Honeycomb', sec: 'uncommon', price: 1.89, r: [1, 2, 3], kw: 'Honey|Hive|Bee|Amber|Yellow|Hex|Gold', rtp: 0.89 },
    { id: 'steampunk', n: 'Steampunk', sec: 'uncommon', price: 2.19, r: [1, 2, 3], kw: 'Steam|Gear|Clock|Mecha|Machine|Bronze|Copper|Brass|Engine|Mechan', rtp: 0.89 },
    { id: 'cobblestone', n: 'Cobblestone', sec: 'uncommon', price: 2.29, r: [1, 2, 3], kw: 'Stone|Brick|Rock|Granite|Marble|Concrete|Urban|Wall|Castle|Cobble', rtp: 0.89 },
    { id: 'rainyevening', n: 'Rainy Evening', sec: 'uncommon', price: 2.49, r: [1, 2, 3], kw: 'Rain|Storm|Cloud|Thunder|Lightning|Blue|Mist|Fog|Night|Water', rtp: 0.89 },
    { id: 'neonpulse', n: 'Neon Pulse', sec: 'uncommon', price: 2.79, r: [1, 2, 3], kw: 'Neon|Electric|Pulse|Laser|Cyber|Glow|Light|Rider|Hyper', rtp: 0.89 },
    { id: 'deepsea', n: 'Deep Sea', sec: 'uncommon', price: 3.19, r: [1, 2, 3], kw: 'Sea|Ocean|Water|Wave|Kraken|Shark|Fish|Aqua|Abyss|Coral|Hydro', rtp: 0.89 },
    // редкие: 88%, уже бывают ножи
    { id: 'malibu', n: 'Malibu', sec: 'rare', price: 3.49, r: [1, 2, 3], kw: 'Pink|Neon|Palm|Sunset|Miami|Beach|Flamingo|Vapor|Fade', rtp: 0.88 },
    { id: 'inferno', n: 'Inferno', sec: 'rare', price: 3.79, r: [1, 2, 3], kw: 'Fire|Flame|Inferno|Blaze|Heat|Burn|Lava|Magma|Hell|Ember|Dragon', rtp: 0.88 },
    { id: 'spider', n: 'Spider', sec: 'rare', price: 3.99, r: [1, 2, 3], kw: 'Spider|Web|Widow|Venom|Red|Crimson', plus: { k: [1], n: 2 }, maxX: 200, rtp: 0.88 },
    { id: 'santa', n: 'Santa', sec: 'rare', price: 4.19, r: [1, 2, 3], kw: 'Winter|Snow|Frost|Ice|Christmas|Candy|Red|Gift|Holiday|Santa', rtp: 0.88 },
    { id: 'autumn', n: 'Whisper of Autumn', sec: 'rare', price: 4.49, r: [1, 2, 3], kw: 'Autumn|Leaf|Fall|Orange|Harvest|Copper|Amber|Wood|Bronze', rtp: 0.88 },
    { id: 'jason', n: 'Jason', sec: 'rare', price: 4.79, r: [1, 2, 3], kw: 'Blue|Vice|Crime|Gang|Street|Heist|Cartel|Bullet|Gunsmoke', plus: { k: [1], n: 2 }, maxX: 200, rtp: 0.88 },
    { id: 'radioactive', n: 'Radioactive', sec: 'rare', price: 5.19, r: [1, 2, 3], kw: 'Radio|Nuclear|Toxic|Hazard|Atomic|Acid|Bio|Waste|Green|Fallout', rtp: 0.88 },
    { id: 'lucia', n: 'Lucia', sec: 'rare', price: 5.49, r: [1, 2, 3], kw: 'Pink|Rose|Heart|Love|Lady|Queen|Princess|Bloom|Flower', plus: { k: [1], n: 2 }, maxX: 200, rtp: 0.88 },
    { id: 'burgundy', n: 'Burgundy', sec: 'rare', price: 5.99, r: [1, 2, 3], kw: 'Wine|Crimson|Maroon|Red|Ruby|Velvet|Blood|Cherry', rtp: 0.88 },
    { id: 'quarantine', n: 'Operation Quarantine', sec: 'rare', price: 6.49, r: [1, 2, 3], kw: 'Virus|Plague|Bio|Hazard|Toxic|Mask|Medic|Outbreak|Zombie|Infect|Orange', plus: { k: [1, 2], n: 3 }, maxX: 200, rtp: 0.88 },
    // эпические: 92%, ножи и перчатки чаще
    { id: 'xmaslights', n: 'Christmas Lights', sec: 'epic', price: 6.99, r: [2, 3], kw: 'Light|Glow|Neon|Candy|Winter|Snow|Holiday|Color|Festive', plus: { k: [1], n: 3 }, maxX: 150 },
    { id: 'gift', n: 'Gift', sec: 'epic', price: 7.99, r: [2, 3], kw: 'Gift|Present|Gold|Red|Ribbon|Candy|Winter|Snow', plus: { k: [1, 2], n: 4 }, maxX: 150 },
    { id: 'obsidian', n: 'Obsidian', sec: 'epic', price: 9.49, r: [2, 3], kw: 'Obsidian|Black|Lava|Magma|Crystal|Dark|Void|Shadow|Night', plus: { k: [1], n: 4 }, maxX: 120 },
    { id: 'samurai', n: 'Cyber Samurai', sec: 'epic', price: 10.99, r: [2, 3], kw: 'Samurai|Ronin|Katana|Dragon|Oni|Neo|Cyber|Mecha|Hyper|Akihabara|Kumicho', plus: { k: [1], n: 4 }, maxX: 120 },
    { id: 'matrix', n: 'Matrix', sec: 'epic', price: 12.99, r: [2, 3], kw: 'Code|Digital|Green|Circuit|Hack|Data|Glitch|Cyber|Program', plus: { k: [1], n: 4 }, maxX: 100 },
    { id: 'void', n: 'Void', sec: 'epic', price: 14.99, r: [2, 3], kw: 'Void|Space|Galaxy|Cosmic|Star|Nebula|Night|Dark|Black|Ultraviolet', plus: { k: [1], n: 4 }, maxX: 100 },
    { id: 'gtavi', n: 'GTA VI', sec: 'epic', price: 17.49, r: [2, 3], kw: 'Neon|Vice|Pink|Purple|Miami|Sunset|Retro|Synth|Wave|Fade', plus: { k: [1, 2], n: 4 }, maxX: 80 },
    { id: 'snowflake', n: 'Snowflake', sec: 'epic', price: 19.49, r: [2, 3], kw: 'Snow|Ice|Frost|Winter|Arctic|Glacier|Cold|Blue|Crystal', plus: { k: [1, 2], n: 4 }, maxX: 80 },
    { id: 'gta6ultimate', n: 'GTA 6 Ultimate', sec: 'epic', price: 20.99, r: [3], kw: 'Gold|Neon|Royal|Luxury|Pink|Vice|Fade', plus: { k: [1, 2], n: 5 }, maxX: 80 },
    { id: 'heavenly', n: 'Heavenly', sec: 'epic', price: 24.99, r: [3], kw: 'Angel|Heaven|Wing|Halo|Holy|Divine|Light|White|Sky|Cloud', plus: { k: [1, 2], n: 5 }, maxX: 60 },
    // легендарные: 92%, в основном ножи и перчатки
    { id: 'nebula', n: 'Nebula', sec: 'legendary', price: 29.99, r: [3, 4], k: [0, 1], kw: 'Galaxy|Space|Cosmic|Nebula|Star|Doppler|Gamma|Ultraviolet', maxX: 50 },
    { id: 'sunsetclub', n: 'Sunset Club', sec: 'legendary', price: 32.99, r: [3, 4], k: [0, 1, 2], kw: 'Sunset|Fade|Beach|Palm|Trop|Summer|Vice', plus: { k: [1, 2], n: 4 }, maxX: 50 },
    { id: 'premiumcache', n: 'Premium Cache', sec: 'legendary', price: 39.99, r: [3, 4], k: [1, 2], maxX: 40 },
    { id: 'goldenhour', n: 'Golden Hour', sec: 'legendary', price: 44.99, r: [3, 4], k: [0, 1, 2], kw: 'Gold|Fade|Amber|Sun|Lore|Bronze|Tiger', plus: { k: [1, 2], n: 4 }, maxX: 40 },
    { id: 'caviar', n: 'Caviar', sec: 'legendary', price: 59.99, r: [4], k: [1, 2], kw: 'Black|Night|Pearl|Dark|Ultraviolet|Slaughter|Marble|Stained', maxX: 30 },
    { id: 'diamond', n: 'Diamond', sec: 'legendary', price: 69.99, r: [4], k: [1, 2], kw: 'Doppler|Crystal|Diamond|Marble|Sapphire|Fade|Damascus|Freehand', plus: { k: [1, 2], n: 4 }, maxX: 30 },
    { id: 'royalsapphire', n: 'Royal Sapphire', sec: 'legendary', price: 79.99, r: [4], k: [1, 2], kw: 'Sapphire|Blue|Doppler|Royal|Gamma|Steel|Night', maxX: 30 },
    { id: 'oasis', n: 'Oasis', sec: 'legendary', price: 84.99, r: [4], k: [1, 2], kw: 'Desert|Oasis|Sand|Palm|Lore|Emerald|Tiger|Safari', maxX: 25 },
    { id: 'champagne', n: 'Champagne', sec: 'legendary', price: 99.99, r: [4], k: [1, 2], kw: 'Gold|Fade|Pearl|Marble|Lore|Doppler|Amber', plus: { k: [1, 2], n: 4 }, maxX: 25 },
    { id: 'emperor', n: 'Emperor Eternity', sec: 'legendary', price: 174.99, r: [4], k: [1, 2], maxX: 20 },
    // элитные: самые дорогие, только ножи и перчатки (и пара дешёвых скинов, чтобы сошлась окупаемость)
    { id: 'highroller', n: 'High Roller', sec: 'elite', price: 249.99, r: [4], k: [1, 2], kw: 'Crimson|Fade|Slaughter|Tiger|Ruby|Kimono|Autotronic|Vice', maxX: 20 },
    { id: 'blackmarket', n: 'Black Market', sec: 'elite', price: 499.99, r: [4], k: [1, 2], maxX: 15 },
    { id: 'treasury', n: 'Royal Treasury', sec: 'elite', price: 749.99, r: [4], k: [1, 2], maxX: 12 },
    { id: 'godlike', n: 'Godlike', sec: 'elite', price: 999.99, r: [4], k: [1, 2], maxX: 12 },
  ],
};

export const BONUS = {
  hourly: { amount: 2, cooldownMs: 60 * 60 * 1000 },
  click: { amount: 0.02 },  // кликер — копейки, но на ключ насобирать можно
};

// Улучшения кликера. power — прибавка к клику за уровень; auto — доход в час за уровень, копится не дольше autoHours.
// Цена уровня = base × grow^уровень. Автодоход маленький и с потолком, чтобы деньги не обесценились: 10-й уровень — $5 в час.
export const CLICKER = {
  power: { add: 0.005, max: 6, base: 25, grow: 2 },
  auto: { perHour: 0.5, max: 10, base: 20, grow: 1.6 },
  autoHours: 8,
};

// Календарь: награда за каждый день подряд (игровой день, см. DAY). После последнего дня круг начинается заново,
// пропустил день — снова с первого. money — деньги, case — бесплатный кейс (id из core/custom.js: 'x-' + id в CUSTOM)
export const CALENDAR = [
  { money: 5 }, { money: 6 }, { money: 7 }, { money: 8 }, { money: 9 }, { money: 10 },
  { money: 5, case: 'x-gift' },
];

// Колесо фортуны: раз в игровой день бесплатно. w — шанс в процентах (в сумме 100), сектора на колесе одинаковые, шансы пишем рядом.
// В среднем за прокрутку выходит около $2 и немного опыта.
export const WHEEL = {
  spinMs: 4800,
  turns: 5,
  sectors: [
    { w: 30, money: 1 },
    { w: 12, case: 'x-minion' },
    { w: 25, money: 2 },
    { w: 0.5, money: 50, top: true },
    { w: 15, xp: 25 },
    { w: 5, case: 'x-deepsea' },
    { w: 10, money: 5 },
    { w: 2.5, money: 10 },
  ],
};

// Ивенты кнопкой из админки (core/live.js): x — допустимые значения. При скидке 10% выгодно открывать и сразу продавать
// около 8% своих кейсов (рынок качает цены), при 15% — уже 24%, при 20% — 54%. Поэтому больше 10% не даём.
export const BOOSTS = {
  xp: { x: [2, 3] },            // опыт × x
  sale: { x: [5, 10] },    // скидка на все кейсы, %
  luck: {},                     // повышенные шансы в одном своём кейсе (как в счастливый час)
  maxMinutes: 7 * 1440,
};

// Счастливый час: раз в день в случайном своём кейсе выше шансы. Час — по Москве, выбирается по дате из hours.
// rtp — окупаемость (обычно 85–90%), win — во сколько раз чаще предмет дороже кейса (в среднем 35% вместо 29%).
export const HAPPY = { hours: [17, 21], minutes: 60, sections: ['uncommon', 'rare', 'epic'], rtp: 0.96, win: 1.25 };

// Гарант (core/pity.js). red — кейсы CS2: красное не позже opens-го открытия; knife — шанс, что вместо красного будет ★.
// Возврат кейсов CS2 с ним в среднем 94% вместо 81% (с ножами по обычным шансам было бы 104%, а у части кейсов 116%).
// own — свои кейсы: после opens − 1 открытий подряд дешевле кейса следующий предмет не дешевле кейса.
export const PITY = { red: { opens: 100, knife: 0.03 }, own: { opens: 10 } };

// Лимитка дня: одна партия на всех игроков, каждый день свой тип ножа. knife — общий шанс ножа: 1% — в среднем один на 100 открытий. Работает только онлайн (счётчик на сервере).
// perDay — вся партия, perHand — сколько можно одному игроку за день; владелец меняет их в Админке → Ивенты, здесь — значения по умолчанию.
// Окупаемость больше 100%: партия маленькая, это подарок тем, кто успел (после моментальной продажи выходит около 99%).
export const LIMITED = { perDay: 500, perHand: 100, name: 'Лимитка', price: 6.99, rtp: 1.1, win: 0.4, size: 10, knives: 5, knife: 0.01, knifeShare: 0.45, maxX: 150 };

// Автопродажа после открытия: всё дешевле порога сразу уходит в деньги (0 — выключено)
export const AUTOSELL = [0, 0.1, 0.25, 0.5, 1, 2, 5, 10];
export const FAV_CASES_MAX = 30;

export const ROULETTE = {
  cards: 60,          // карточек в ленте
  winIndex: 52,       // на какой карточке останавливаемся
  cardWidth: 150,
  gap: 6,
  durationMs: 6500,
  fastDurationMs: 1300,
  nearMissChance: 0.1, // шанс, что «★» проедет мимо стрелки на пару пикселей
};

// Паттерны (сид 0–999). Каждое правило срабатывает на скины с точно таким названием раскраски.
// tiers — редкие сиды по порядку важности: seeds — известные сиды для конкретного оружия,
// иначе берём count сидов, детерминированно выбранных по хэшу (одинаковые у всех игроков).
// mult — множитель цены: число или { 0: оружие, 1: нож, 2: перчатки }.
export const PATTERNS = [
  {
    skin: 'Case Hardened',
    tiers: [
      {
        label: 'Blue Gem · Tier 1', cls: 'gem', count: 3, mult: { 0: 12, 1: 8, 2: 6 },
        seeds: {
          'AK-47': [661, 670, 321, 955, 151, 179],
          'Five-SeveN': [278, 690, 868, 363, 872],
          '★ Karambit': [387, 442, 463, 853, 269],
        },
      },
      { label: 'Blue Gem · Tier 2', cls: 'gem', count: 12, mult: { 0: 4, 1: 3, 2: 2.5 } },
      { label: 'Синий верх', cls: 'good', count: 40, mult: 1.4 },
    ],
  },
  {
    skin: 'Marble Fade',
    tiers: [
      { label: 'Fire & Ice', cls: 'gem', count: 12, mult: 2.2 },
      { label: 'Fake Fire & Ice', cls: 'good', count: 25, mult: 1.3 },
    ],
  },
  {
    skin: 'Crimson Web',
    tiers: [{ label: 'Центральная паутина', cls: 'good', count: 25, mult: { 0: 1.15, 1: 1.5, 2: 1.4 } }],
  },
  {
    skin: 'Fade',
    // Процент фейда считается из сида: min..max. Множитель — по первому порогу, который процент перешёл.
    fade: { min: 80, max: 100, steps: [[99, 1.35, 'gem'], [97, 1.18, 'good'], [94, 1.06, ''], [88, 1, ''], [0, 0.92, '']] },
  },
];

// Коллекции: каждый кейс — коллекция из обычных скинов (без ножей и перчаток, как в CS2).
// Скин засчитывается, если он хоть раз был у игрока. Награда — доля от суммы самых дешёвых версий скинов.
export const COLLECTIONS = {
  rewardShare: 0.5,
};

// Звуки: сэмплы из public/sounds (Kenney и SoundKit, CC0 — см. docs/SOUNDS.md).
// Событие → слои [файл, громкость, задержка мс]. Громкость 0..1, всё дополнительно идёт через master.
export const SOUND = {
  master: 0.7,
  tickMinGapMs: 28,          // на быстрой ленте не превращаем тики в треск
  tickRateJitter: 0.06,      // лёгкий разброс высоты тика, чтобы лента звучала живее
  events: {
    tick: [['tick', 0.55]],
    open: [['open', 0.8]],
    reveal: [
      [['ding', 0.45]],                                     // Mil-Spec
      [['ding', 0.6]],                                      // Restricted
      [['riser', 0.6]],                                     // Classified
      [['riser', 0.85]],                                    // Covert
      [['bell4', 0.8], ['shimmer', 0.55, 60], ['reveal3', 0.45, 260]], // ★ нож / перчатки
    ],
    gem: [['shimmer', 0.6], ['reveal3', 0.4, 150]],         // редкий паттерн
    coin: [['moneybag', 0.6]],
    coins: [['moneybag', 0.85]],                            // крупная сумма: коллекция, дорогая продажа
    click: [['click', 0.45]],
    toggle: [['toggle', 0.5]],
    error: [['error', 0.55]],
    news: [['news', 0.5]],
  },
};

// Живой рынок. Всё детерминировано по времени: у всех игроков в один момент одинаковые цены и новости
// (на этапе 6 рынок переедет на сервер без изменения правил).
// Индекс каждой серии — процесс с возвратом к среднему: x(t) = a·x(t−1) + sigma·шум. Множитель цены = e^x.
export const MARKET = {
  tickMs: 2 * 60 * 1000,     // один тик рынка — 2 минуты
  window: 260,               // сколько прошлых тиков учитывать при расчёте (a^window ≈ 0)
  historyTicks: 360,         // длина графиков: 360 тиков = 12 часов
  series: {
    all: { a: 0.99, sigma: 0.005 },    // весь рынок
    case: { a: 0.98, sigma: 0.018 },   // кейс и скины из его коллекции (≈ ±9%)
    knife: { a: 0.985, sigma: 0.015 }, // все ножи
    glove: { a: 0.985, sigma: 0.016 }, // все перчатки
    item: { a: 0.97, sigma: 0.009 },   // личный шум скина (≈ ±4%)
  },
  events: {
    chance: 0.035,           // шанс события в тик (≈ раз в час)
    decay: 0.995,            // как быстро затухает эффект (половина за ~4.6 часа)
    lookback: 1000,          // сколько тиков назад ещё ищем события
  },
  sellFee: 0.10,             // комиссия при моментальной продаже
  listingFee: 0.05,          // комиссия с проданного лота
  maxCatchUpMs: 24 * 60 * 60 * 1000, // сколько оффлайна досчитываем (лоты, ордера)
  lot: { base: 0.12, steep: 7, maxCount: 20, maxMarkup: 3 },  // шанс продажи лота за тик = base·e^(−steep·(цена/рынок−1))
  order: { base: 0.10, steep: 9, maxCount: 10, minShare: 0.5 }, // шанс исполнения ордера = base·e^(−steep·(1−цена/рынок))
  listingsPerItem: 6,        // сколько предложений показывать по скину
  listingsRefreshTicks: 15,  // предложения обновляются раз в 30 минут
  rotation: {
    periodMs: 7 * 24 * 60 * 60 * 1000, // ротация раз в неделю
    inDrop: 8,                // столько кейсов в активном дропе — они дешевле
    dropMult: 0.85,
    newMult: 1.25,            // «новинка недели»
    newFrom: 10,              // новинку выбираем из 10 самых свежих кейсов
    outGrowth: 0.03,          // кейс вне дропа дорожает на 3% в неделю…
    outMax: 1.3,              // …но не больше чем в 1.3 раза
    outLookback: 10,
  },
};

// Шаблоны событий рынка. target: case (случайный кейс), knife, glove, all. pct — диапазон изменения.
export const MARKET_EVENTS = [
  { target: 'case', pct: [15, 40], text: 'Стример открыл «{name}» на трансляции: спрос вырос на {pct}%' },
  { target: 'case', pct: [10, 25], text: 'Про-игрок засветил скины из «{name}»: +{pct}%' },
  { target: 'case', pct: [-25, -10], text: 'Перекупщики сбрасывают «{name}»: −{pct}%' },
  { target: 'case', pct: [-20, -8], text: 'Слухи о переиздании «{name}»: цены просели на {pct}%' },
  { target: 'knife', pct: [8, 20], text: 'Ножи в моде: весь сегмент +{pct}%' },
  { target: 'knife', pct: [-15, -6], text: 'Крупный трейдер продаёт коллекцию ножей: −{pct}%' },
  { target: 'glove', pct: [8, 22], text: 'Перчатки снова в тренде: +{pct}%' },
  { target: 'glove', pct: [-15, -6], text: 'Перчатки дешевеют: −{pct}%' },
  { target: 'all', pct: [5, 10], text: 'Анонс мейджора: весь рынок растёт на {pct}%' },
  { target: 'all', pct: [-8, -4], text: 'Обновление игры обвалило рынок на {pct}%' },
];

// Лента дропов вверху страницы. Пока сервера нет, её наполняют боты — детерминированно по времени,
// у всех игроков одна и та же лента. Свои дропы игрока (от «Запрещённого» и выше) тоже попадают в ленту.
// На этапе 6 сюда пойдут настоящие дропы игроков.
export const FEED = {
  intervalMs: 8000,                       // новый дроп бота раз в 8 секунд (онлайн небольшой)
  size: 24,                               // сколько карточек держать в ленте
  odds: [0, 0.6, 0.27, 0.09, 0.04],       // какие редкости показывают боты (как на кейс-сайтах — только интересное)
  minOwnRarity: 1,                        // свои дропы от этой редкости
  customShare: 0.75,                      // какую долю дропов боты выбивают из своих кейсов (остальное — кейсы CS2)
};

// Ники «обычных людей из телеги» — их носят боты в ленте, онлайне и топе. Без пометок, в основном мужские.
// Первые BOTS.top из списка ещё и стоят в топе (у каждого свой растущий профиль).
export const NICKS = [
  'Дима', 'Артём', 'Никита К', 'Саня', 'Vlad', 'Егор', 'Максим', 'Danya', 'Кирилл', 'Илья',
  'Миша', 'Ваня', 'Тёма', 'Лёха', 'Denis', 'Roman', 'Андрей', 'Сергей', 'Паша', 'Женя',
  'kirill_09', 'max_off', 'egorka', 'vanyok', 'dimon777', 'sanya_ak', 'artem_k', 'nik1ta', 'lexa', 'temich',
  'Даня Смирнов', 'Ilya M', 'Глеб', 'Тимур', 'Arseniy', 'Рома', 'Matvey', 'Влад Петров', 'Stas', 'Костя',
  'zhenya_s', 'misha.k', 'den4ik', 'Богдан', 'Олег', 'Вова', 'Alex', 'Nikolay', 'Марк', 'Ярик',
  'ak47enjoyer', 'kotlet', 'shadow', 'toxic', 'Лиза', 'Настя', 'Катя', 'Аня', 'polina', 'mashka',
];

export const BOTS = {
  top: 28,                                 // сколько ботов стоит в топе
  start: Date.UTC(2026, 11, 1),            // с этого дня их профили «растут»
  online: [3, 14],                         // сколько ботов «в сети» (ночью меньше, вечером больше, по Москве)
};

// --- Этап 7: батлы и лидерборды (батл разыгрывает сервер кодом из core/battle.js) ---

// Фоновые запросы. Лимит Cloudflare один на все проекты владельца, поэтому зря сервер не дёргаем:
// свёрнутая игра молчит, а если игрок idleAfterMs ничего не нажимал — спрашиваем реже.
export const ONLINE = {
  pollMs: 15000,            // лента, подарки, вызовы, ивенты — одним запросом
  idleAfterMs: 2 * 60 * 1000,
  idleMs: 60 * 1000,
  touchMs: 45 * 1000,       // «был в игре» пишем в базу не чаще (меньше FRIENDS.onlineMs − idleMs)
  sharedMs: 10 * 1000,      // общее для всех (лента, онлайн, цель, лимитка) сервер держит в памяти
};

export const BATTLE = {
  sizes: [2, 3, 4],          // игроков в комнате
  maxRounds: 6,              // сколько кейсов можно положить в батл (кейс = раунд)
  modes: ['classic', 'reverse'], // classic — больше всех выбил, забирает всё; reverse — наоборот, выигрывает меньший
  expireMs: 30 * 60 * 1000,  // незаполненная комната закрывается через 30 минут
  inviteExpireMs: 3 * 60 * 60 * 1000, // личный вызов другу ждёт дольше: он может быть не в игре
  callGapMs: 3 * 60 * 1000,  // звать одного друга в ту же комнату не чаще
  inviteMax: 3,              // сколько вызовов может висеть одновременно
  startDelayMs: 3000,        // пауза перед первым раундом, чтобы все успели увидеть старт
  roundMs: 4200,             // длина раунда в анимации (лента + показ дропа)
  pollMs: 1500,              // как часто клиент спрашивает сервер о комнате
  listSize: 30,
  livePollMs: 2000,          // эмоции и зов на реванш, пока идёт и после батла
  chatMs: 2 * 60 * 1000,     // сколько после батла ещё работают эмоции
  rematchMs: 30 * 60 * 1000, // сколько после батла можно позвать на реванш
  emotes: ['👍', '😂', '😱', '😭', '🔥', '🤡', 'gg', 'ez', 'Повезло', 'Не верю!', 'Красавчик', 'Реванш?'],
  emoteGapMs: 1200,          // не чаще одной эмоции
  maxSets: 10,               // сохранённых наборов кейсов
  historySize: 30,
  bots: ['bot_kenny', 'bot_flick', 'bot_ez4', 'bot_awper', 'bot_rush', 'bot_clutch', 'bot_lurker', 'bot_eco'],
};

// Рейтинг батлов (Elo): считается только между живыми игроками, батлы с одними ботами его не меняют
export const ELO = {
  start: 1000, k: 32, min: 100,
  leagues: [
    { from: 0, n: 'Бронза', c: '#c08457' }, { from: 950, n: 'Серебро', c: '#b9bcc2' }, { from: 1080, n: 'Золото', c: '#f3b13a' },
    { from: 1200, n: 'Платина', c: '#3fd3e6' }, { from: 1350, n: 'Алмаз', c: '#a8dcff' }, { from: 1500, n: 'Легенда', c: '#ef4b4b' },
  ],
};

// Подарки и обмен между игроками (всё проходит через сервер)
export const TRADE = {
  maxItems: 20,                  // предметов в одном подарке или в одной стороне обмена
  maxOpen: 10,                   // сколько своих предложений обмена может висеть одновременно
  expireMs: 3 * 24 * 60 * 60 * 1000, // предложение обмена сгорает через 3 дня, вещи возвращаются
  maxMoney: 100000,
};

export const LEADERBOARD = { size: 50, feedSize: 30, pushEveryMs: 60 * 1000 };

// --- Этап 4: крафт и риск ---

// Наклейки
export const STICKERS = {
  priceRange: [[0.03, 0.6], [0.15, 3], [0.8, 14], [3, 90]], // базовые цены по редкости (High Grade … Extraordinary)
  slots: 5,                 // сколько наклеек влезает на оружие (как в CS2)
  applyShare: [0.03, 0.05, 0.1, 0.2], // какая доля цены наклейки добавляется к цене оружия
  craftCount: 5,            // крафт наклеек: 5 одной редкости → 1 следующей редкости
};

// Сувенирные наборы с мейджоров (core/packs.js). odds — шансы редкостей: ширпотреб, промышленное, армейское, запрещённое, засекреченное, тайное.
// Канон — [0.80, 0.16, 0.032, 0.0064, 0.0013, 0.0003]: по нему почти всегда серое, поэтому щедрее. Цена набора считается от rtp.
// lowRange — базовые цены ширпотреба и промышленного; mult — во сколько раз сувенир дороже обычного скина той же редкости.
export const SOUVENIR = { odds: [0.5, 0.26, 0.15, 0.065, 0.02, 0.005], rtp: 0.86, lowRange: [[0.03, 0.12], [0.05, 0.4]], mult: 1.8 };

// Брелоки: вешаются на оружие по одному и снимаются обратно целыми. odds и priceRange — по редкостям наклеек.
export const CHARMS = { odds: [0.7, 0.2, 0.08, 0.02], rtp: 0.86, priceRange: [[0.15, 1.5], [0.6, 5], [2.5, 20], [10, 90]] };

export const NAME_TAG = { price: 1.99, maxLength: 20 }; // именная бирка, цена как в CS2

// Контракты обмена (канон CS2): 10 предметов одной редкости → 1 следующей редкости из коллекций входящих.
// Флоат результата = среднее нормализованных флоатов входящих, растянутое на диапазон результата.
export const TRADEUP = {
  count: 10,
  covertCount: 5,           // 5 «Тайных» → нож или перчатки из тех же кейсов (обновление CS2 2025)
  floorShare: 0.85,         // рынок держит цену входов: скин стоит не меньше 85% / N средней цены следующей редкости
  covertFloorShare: 1.15,   // то же для «Тайных»; доля выше, потому что у ножей ещё паттерны и узкие флоаты
};

// Апгрейд: ставишь предметы на более дорогой скин. Шанс = стоимость ставки / цена цели × (1 − комиссия)
export const UPGRADE = {
  houseEdge: 0.05,
  maxChance: 0.85,
  minChance: 0.01,
  maxItems: 6,
  // Удача после проигрышей: шанс растёт на grow за каждую слитую цену цели, но не больше чем на max (доля от показанного).
  // На экране не показываем (решение владельца 23.12.2026). Возврат вместе с «0»: ×2 — 101%, ×10 — 107%
  luck: { grow: 0.055, max: 0.2, cap: 0.95 },
  multipliers: [1.5, 2, 3, 5, 10],
  // Золотой «0» в середине зелёного сектора: приз твой, и кольцо крутится дальше — уже на другой скин, вдвое дороже.
  // Победа — приз меняется на него и крутим на следующий (ещё ×2), промах останавливает серию, но выигранное остаётся.
  // share — доля от зелёного сектора; chance — шанс докрутки; max — сколько раз подряд; minStep, maxStep — во сколько раз
  // следующий скин может быть дороже. Подходящего нет (приз — почти самое дорогое в игре) — крутим на вторую копию приза, и на ней серия кончается. Возврат апгрейда от этого +2.3%, поэтому luck.grow чуть ниже прежнего
  zero: { share: 0.05, chance: 0.25, max: 4, minStep: 1.5, maxStep: 2.6, spinMs: 2600 },
  spinMs: 4200,
  edgeGapDeg: 3, // стрелка не останавливается ближе к границе сектора: иначе на глаз не понять, зашло или нет
};

// Мини-игры на виртуальную валюту
export const GAMES = {
  // Мины: поле cells, выбираешь число мин. Множитель = (1 − edge) / шанс дойти до этого места. Потолок maxMult.
  mines: { cells: 25, counts: [1, 3, 5, 10, 15], edge: 0.04, maxMult: 1000 },
  // Башня: на каждом этаже tiles плиток, одна с ловушкой. Множитель этажа n = (1 − edge) / шанс^n
  tower: { floors: 8, edge: 0.04, levels: [{ id: 'easy', n: 'Легко', tiles: 4 }, { id: 'mid', n: 'Средне', tiles: 3 }, { id: 'hard', n: 'Сложно', tiles: 2 }] },
  // Плинко: rows рядов гвоздей, шарик на каждом падает влево или вправо поровну. Таблица — от края к центру (симметрична).
  // Возврат: 96% / 97% / 95%
  plinko: { rows: 10, stepMs: 190, maxBalls: 8, levels: [
    { id: 'low', n: 'Спокойно', table: [7, 2.5, 1.4, 1.1, 0.9, 0.6] },
    { id: 'mid', n: 'Средне', table: [20, 5, 2, 1.2, 0.7, 0.35] },
    { id: 'high', n: 'Рискованно', table: [90, 10, 2.5, 0.8, 0.3, 0.2] },
  ] },
  // Скретч-билет 3×3: три одинаковых множителя — выигрыш ставка × множитель. table — [множитель, шанс], остальное — мимо.
  // Возврат 94%, выигрывает 40% билетов. brush — ширина «пальца», reveal — какую долю слоя стереть, чтобы билет открылся.
  scratch: { table: [[1, 0.18], [2, 0.13], [3, 0.05], [5, 0.028], [10, 0.011], [50, 0.0014], [100, 0.0003]], brush: 44, reveal: 0.6 },
  minBet: 0.1,
  crash: { edge: 0.04, growth: 0.07, maxMult: 1000, tickMs: 60, pollMs: 400 }, // множитель = e^(growth·секунды); pollMs — как часто онлайн-клиент спрашивает сервер об исходе
  coinflip: { payout: 1.95 },                                    // угадал сторону — ставка × 1.95
  roulette: {
    slots: ['ct', 't', 'ct', 't', 'ct', 't', 'ct', 'gold', 't', 'ct', 't', 'ct', 't', 'ct', 't'], // 15 ячеек
    payout: { ct: 2, t: 2, gold: 14 },
    spinMs: 5000,
  },
};

// --- Этап 5: прогрессия ---

// Опыт начисляется за деньги, вложенные в действие (XP за $1). Ставки подобраны так, чтобы на каждый
// проигранный в среднем доллар выходило ~10 XP везде: дешёвыми ставками опыт не нафармить.
export const XP = {
  perDollar: { case: 3, tradeup: 1.5, upgrade: 1, game: 0.5, market: 0.5 },
};

// Ранги CS2 (соревновательный режим). Шаг до следующего ранга = base + grow·номер. Награда = money(номер нового ранга).
export const RANKS = {
  names: ['Silver I', 'Silver II', 'Silver III', 'Silver IV', 'Silver Elite', 'Silver Elite Master',
    'Gold Nova I', 'Gold Nova II', 'Gold Nova III', 'Gold Nova Master',
    'Master Guardian I', 'Master Guardian II', 'Master Guardian Elite', 'Distinguished Master Guardian',
    'Legendary Eagle', 'Legendary Eagle Master', 'Supreme Master First Class', 'Global Elite'],
  short: ['S1', 'S2', 'S3', 'S4', 'SE', 'SEM', 'GN1', 'GN2', 'GN3', 'GNM', 'MG1', 'MG2', 'MGE', 'DMG', 'LE', 'LEM', 'SMFC', 'GE'],
  tier: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 4, 5], // цвет значка: серебро, золото, дальше цвета редкостей
  stepBase: 150,
  stepGrow: 75,             // до Global Elite всего ~12 750 XP
  reward: { base: 2, perRank: 1.5 },
  // Бесплатный кейс за новый ранг: берём последнюю строку, до которой дорос ранг [с какого ранга, кейс]
  cases: [[1, 'x-minion'], [6, 'x-deepsea'], [10, 'x-gift'], [14, 'x-void'], [17, 'x-nebula']],
};

// Престиж: на последнем ранге можно начать путь заново. Повторные ранги дают только кейсы, без денег — иначе круг окупал бы сам себя.
// Открытое за ранги (рамки, фоны, значки) остаётся. max — сколько всего кругов.
export const PRESTIGE = { max: 10, money: 25 };

// Обучение новичка: шаги выполняются сами по ходу игры, награда приходит сразу. have — что проверяем (core/progress.js → guideFacts).
// Кому не показываем: тем, кто до обновления уже открыл skipOpened кейсов.
export const GUIDE = {
  skipOpened: 30,
  bonusCase: 'x-deepsea', // за все шаги
  steps: [
    { id: 'open', have: 'open', money: 1, n: 'Открой первый кейс', d: 'Деньги на старте уже есть. Начни с недорогого.', hash: 'case/x-minion', btn: 'К кейсу' },
    { id: 'sell', have: 'sell', money: 1, n: 'Продай предмет', d: 'Нажми на предмет в инвентаре. Ненужное продавай, красивое оставляй.', hash: 'inventory', btn: 'В инвентарь' },
    { id: 'daily', have: 'daily', money: 1, n: 'Забери бонус дня', d: 'Каждый день больше, на седьмой день кейс.', hash: 'daily', btn: 'К бонусам' },
    { id: 'wheel', have: 'wheel', money: 1, n: 'Крути колесо фортуны', d: 'Раз в день бесплатно.', hash: 'daily', btn: 'К колесу' },
    { id: 'game', have: 'game', money: 1, n: 'Сыграй в мини-игру', d: 'Монетка, мины, плинко и другие.', hash: 'games/coinflip', btn: 'К играм' },
    { id: 'upgrade', have: 'upgrade', money: 1, n: 'Попробуй апгрейд', d: 'Ставишь свой скин и пробуешь получить дороже. Может сгореть.', hash: 'craft/upgrade', btn: 'К апгрейду' },
  ],
};

// Общая цель недели: сколько кейсов открыли все игроки вместе (счётчик на сервере, боты не считаются).
// Награду забирает тот, кто сам открыл не меньше min за неделю.
export const GOAL = {
  min: 10,
  tiers: [{ n: 300, money: 3 }, { n: 800, case: 'x-deepsea' }, { n: 1500, case: 'x-gift' }, { n: 3000, case: 'x-void' }],
  // Неделю, начатую по старым порогам, по ним и доигрываем: новые — с понедельника 28.12.2026 (потом old и from можно убрать)
  from: '2026-W53',
  old: [100, 250, 500, 1000],
  who: 10, // сколько игроков в списке «Кто сколько внёс»
};

// Ежедневные задания: каждый день 3 разных шаблона, выбираются по дате (у всех игроков одинаковые).
// metric — что считаем с начала дня (см. core/progress.js → METRICS). n — варианты цели, reward — деньги за каждый вариант.
export const DAILY = {
  count: 3,
  starsEach: 1,
  allBonus: { money: 2, stars: 1 }, // за все три задания дня
  pool: [
    { metric: 'opened', n: [5, 10, 15], reward: [1.5, 2.5, 3.5], text: 'Открой {n} кейсов' },
    { metric: 'crafts', n: [1, 2], reward: [2, 3.5], text: 'Подпиши контрактов или крафтов: {n}' },
    { metric: 'upgrades', n: [2, 4], reward: [1.5, 2.5], text: 'Сделай {n} апгрейда' },
    { metric: 'upgradesWon', n: [1], reward: [2.5], text: 'Выиграй апгрейд' },
    { metric: 'bets', n: [5, 10], reward: [1, 1.5], text: 'Сделай {n} ставок в мини-играх' },
    { metric: 'soldSum', n: [5, 15], reward: [1.5, 2.5], text: 'Продай предметов на ${n}' },
    { metric: 'classified', n: [1], reward: [3], text: 'Выбей скин «Засекреченного» качества или выше' },
    { metric: 'stickers', n: [1], reward: [1.5], text: 'Наклей наклейку на оружие' },
    { metric: 'market', n: [1], reward: [1.5], text: 'Купи скин на рынке' },
  ],
};

// Задания на неделю: 3 шаблона, одинаковые у всех, меняются в понедельник. За все три — бесплатный кейс
export const WEEK_TASKS = {
  count: 3,
  starsEach: 1,
  allBonus: { case: 'x-gift', stars: 1 },
  pool: [
    { metric: 'opened', n: [30, 50], reward: [5, 8], text: 'Открой {n} кейсов' },
    { metric: 'crafts', n: [4], reward: [6], text: 'Подпиши контрактов или крафтов: {n}' },
    { metric: 'upgrades', n: [10, 15], reward: [5, 7], text: 'Сделай апгрейдов: {n}' },
    { metric: 'upgradesWon', n: [4], reward: [6], text: 'Выиграй апгрейдов: {n}' },
    { metric: 'soldSum', n: [40, 80], reward: [4, 7], text: 'Продай предметов на ${n}' },
    { metric: 'classified', n: [3], reward: [7], text: 'Выбей скинов «Засекреченного» качества или выше: {n}' },
    { metric: 'covert', n: [1], reward: [10], text: 'Выбей «Тайное», нож или перчатки' },
    { metric: 'market', n: [3], reward: [4], text: 'Купи скинов на рынке: {n}' },
  ],
};

// Недельный дроп «2 из 4» (как в CS2): открывается, когда за неделю набрано xpNeeded опыта.
// Предлагаются 3 скина из случайных кейсов (шансы редкостей odds) и 1 наклейка, забрать можно 2.
export const WEEKLY = {
  xpNeeded: 200,
  offers: 4,
  pick: 2,
  odds: [0.75, 0.22, 0.03],   // Mil-Spec, Restricted, Classified
  stars: 2,
};

// Пропуск сезона (бесплатный): звёзды за задания, недельный дроп и ачивки открывают уровни.
// reward: { money } или { item: редкость } — случайный скин этой редкости из любого кейса.
export const SEASON = {
  id: 's1-winter',
  name: 'Сезон 1 · Зима',
  from: '2026-12-01',
  to: '2027-02-28',
  starsPerLevel: 3,
  levels: Array.from({ length: 30 }, (_, i) => {
    const lv = i + 1;
    if (lv === 10) return { item: 1 };
    if (lv === 20) return { item: 2 };
    if (lv === 30) return { item: 3 };
    return { money: Math.round((1 + lv * 0.25) * 2) / 2 };
  }),
};

// Ачивки. metric — из core/progress.js → METRICS (считается по всей игре), за каждую — деньги и звезда.
export const ACHIEVEMENTS = [
  { id: 'open1', metric: 'opened', n: 1, money: 1, name: 'Первый кейс', text: 'Открой кейс' },
  { id: 'open50', metric: 'opened', n: 50, money: 3, name: 'Втянулся', text: 'Открой 50 кейсов' },
  { id: 'open250', metric: 'opened', n: 250, money: 8, name: 'Кейсоман', text: 'Открой 250 кейсов' },
  { id: 'open1000', metric: 'opened', n: 1000, money: 20, name: 'Тысяча ключей', text: 'Открой 1000 кейсов' },
  { id: 'classified', metric: 'classified', n: 1, money: 2, name: 'Розовый', text: 'Выбей «Засекреченное» или выше' },
  { id: 'covert', metric: 'covert', n: 1, money: 5, name: 'Красный', text: 'Выбей «Тайное» или выше' },
  { id: 'knife', metric: 'knives', n: 1, money: 10, name: 'Золотая карточка', text: 'Выбей нож или перчатки' },
  { id: 'knife5', metric: 'knives', n: 5, money: 25, name: 'Коллекционер ножей', text: 'Выбей 5 ножей или перчаток' },
  { id: 'best50', metric: 'best', n: 50, money: 3, name: 'Удачный дроп', text: 'Выбей предмет дороже $50' },
  { id: 'best500', metric: 'best', n: 500, money: 15, name: 'Джекпот', text: 'Выбей предмет дороже $500' },
  { id: 'craft1', metric: 'crafts', n: 1, money: 2, name: 'Подписано', text: 'Подпиши контракт или крафт' },
  { id: 'craft25', metric: 'crafts', n: 25, money: 6, name: 'Контрактник', text: 'Подпиши 25 контрактов или крафтов' },
  { id: 'up1', metric: 'upgradesWon', n: 1, money: 2, name: 'Апнул', text: 'Выиграй апгрейд' },
  { id: 'up10', metric: 'upgradesWon', n: 10, money: 6, name: 'Мастер апгрейда', text: 'Выиграй 10 апгрейдов' },
  { id: 'bets100', metric: 'bets', n: 100, money: 3, name: 'Азарт', text: 'Сделай 100 ставок в мини-играх' },
  { id: 'dex100', metric: 'dex', n: 100, money: 5, name: 'Собиратель', text: 'Собери 100 разных скинов' },
  { id: 'col1', metric: 'collections', n: 1, money: 3, name: 'Полный набор', text: 'Собери коллекцию целиком' },
  { id: 'col5', metric: 'collections', n: 5, money: 10, name: 'Музей', text: 'Собери 5 коллекций' },
  { id: 'sticker', metric: 'stickers', n: 1, money: 1, name: 'Под стеклом', text: 'Наклей наклейку' },
  { id: 'market', metric: 'market', n: 1, money: 1, name: 'Трейдер', text: 'Купи скин на рынке' },
  { id: 'clicks', metric: 'clicks', n: 1000, money: 2, name: 'Кликер', text: 'Кликни 1000 раз' },
  { id: 'rank6', metric: 'rank', n: 6, money: 5, name: 'Золотая Нова', text: 'Получи ранг Gold Nova I' },
  { id: 'rank17', metric: 'rank', n: 17, money: 30, name: 'Global Elite', text: 'Получи ранг Global Elite' },
];
export const ACHIEVEMENT_STARS = 1;

// --- Этап 9: косметика профиля (рамка аватарки, цвет ника, значок у ника, тег) ---
// Анонсы «Что нового»: окно при входе, один раз на игрока (сохранение → news). bonus — деньги за прочтение.
// Новый анонс — добавить сверху. Показывается самый свежий непрочитанный.
export const NEWS = [
  {
    id: 'up-zero', bonus: 15,
    tag: 'Обновление',
    title: 'Поймай «0»',
    sub: 'Новый апгрейд и кейсы для богатых',
    pics: ['highroller', 'godlike', 'treasury'],
    items: [
      { icon: '🎯', t: 'Новое кольцо апгрейда', d: 'Большое, а сектор победы теперь снизу', c: '#2fd66e' },
      { icon: '🟡', t: 'Золотой «0»', d: 'Приз твой, и крутим дальше на скин вдвое дороже', c: '#f3b13a' },
      { icon: '💰', t: 'Элитные кейсы', d: 'Четыре новых, от $249.99 до $999.99', c: '#d8433b' },
      { icon: '🔪', t: 'Честные ножи', d: 'Бабочка снова дороже тычковых: цена по типу и раскраске', c: '#3fd3e6' },
    ],
    more: ['В инвентаре можно продать всё, что дешевле выбранной суммы'],
    cta: { text: 'К апгрейду', hash: 'craft/upgrade' },
  },
  {
    id: 'style-2', bonus: 5,
    tag: 'Обновление',
    title: 'Батлы со стилем',
    sub: 'Теперь соперник видит, с кем играет',
    page: 'storm',
    items: [
      { icon: '⚔️', t: 'Заставка VS', d: 'Перед батлом: ваши фоны, лучшие скины и счёт встреч', c: '#eb4b4b' },
      { icon: '🎞️', t: 'Своя лента', d: 'Линия, указатель и подложка, в кейсах и в батлах', c: '#3fd3e6' },
      { icon: '🔑', t: 'Брелок на аватарке', d: 'Повесь любой свой, он качается', c: '#d32ce6' },
      { icon: '🎄', t: 'К празднику', d: 'Указатель «Леденец» и снежная лента бесплатно', c: '#2fd66e' },
    ],
    cta: { text: 'Собрать ленту', hash: 'profile/look/tape' },
  },
  {
    id: 'ny-2027', bonus: 10,
    tag: 'Обновление',
    title: 'С наступающим!',
    sub: 'Игра нарядилась, твоя очередь',
    page: 'newyear', // вместо картинок кейсов — сцена из фонов профиля
    items: [
      { icon: '🖼️', t: 'Фон профиля', d: '13 сцен на весь экран, их видит каждый гость', c: '#3fd3e6' },
      { icon: '🎄', t: 'Новогодний набор', d: 'Рамка «Гирлянда» и фон бесплатно, до 14 января', c: '#2fd66e' },
      { icon: '❄️', t: 'Праздник', d: 'Гирлянда над игрой и снег на кейсах', c: '#a8dcff' },
      { icon: '👀', t: 'Примерка', d: 'В «Стиле» фон виден сразу', c: '#e4ae39' },
    ],
    cta: { text: 'Забрать набор', hash: 'profile/look' },
  },
  {
    id: 'open-1', bonus: 10,
    tag: 'Обновление',
    title: 'Открывай удобнее',
    sub: 'И покажи всем свой лоадаут',
    pics: ['minion', 'champagne', 'diamond'],
    items: [
      { icon: '🎰', t: 'Лента на месте кейса', d: 'Кнопка всегда под рукой, листать не нужно', c: '#4b69ff' },
      { icon: '🎁', t: 'Бесплатные пачкой', d: 'До 5 бесплатных кейсов за раз', c: '#2fd66e' },
      { icon: '🔫', t: 'Стенд лоадаута', d: 'Твои скины в профиле, их видят все', c: '#e4ae39' },
      { icon: '📜', t: 'Обновления', d: 'Вся история изменений в одном месте', c: '#d32ce6' },
    ],
    more: [
      '«Ещё раз» после бесплатного кейса снова открывает бесплатно',
      'Бот пишет о вызовах, подарках и обменах',
      'Друга можно позвать прямо из комнаты батла',
      'В общей цели недели видно, кто сколько внёс',
    ],
    cta: { text: 'Мой лоадаут', hash: 'loadout' },
  },
  {
    id: 'big-2', bonus: 25,
    tag: 'Большое обновление',
    title: 'Играй с друзьями',
    sub: 'Самое большое обновление игры',
    pics: ['void', 'limited', 'gift'],
    items: [
      { icon: '⚔️', t: 'Вызов 1 на 1', d: 'Зови друга на батл прямо из списка друзей', c: '#eb4b4b' },
      { icon: '👥', t: 'Друзья', d: 'Кто в игре, топ друзей и страница профиля', c: '#3fd3e6' },
      { icon: '🏆', t: 'Сувениры', d: '28 наборов с мейджоров с золотыми наклейками', c: '#e4ae39' },
      { icon: '🔑', t: 'Брелоки', d: '78 штук, вешаются на оружие', c: '#d32ce6' },
      { icon: '💣', t: 'Мины, башня, плинко', d: 'Три новые мини-игры и скретч-билет', c: '#f0a040' },
      { icon: '📦', t: 'Лимитка дня', d: 'Одна партия в день на всех, есть шанс на нож', c: '#4b69ff' },
      { icon: '✦', t: 'Престиж', d: 'Дошёл до Global Elite? Начни заново с наградами', c: '#f3b13a' },
      { icon: '🎡', t: 'Каждый день', d: 'Календарь, колесо и задания недели', c: '#2fd66e' },
    ],
    more: [
      'Гарант: красное не позже 100-го открытия',
      'Рейтинг и лиги в батлах, эмоции и реванш',
      'Общая цель недели: награды, если вместе открыли много кейсов',
      'Счастливый час каждый вечер',
      'Подбор контрактов из инвентаря',
      'Прибыль по каждому скину',
      'История открытий с графиком',
      '12 фонов профиля и новые анимированные рамки',
      'Витрина из трёх ачивок',
      'Доплата деньгами в апгрейде',
      'Улучшения кликера и автоклик',
      'Избранные кейсы, автопродажа и калькулятор «сколько выбивать»',
    ],
    cta: { text: 'К друзьям', hash: 'friends' },
  },
  {
    id: 'style-1', bonus: 10,
    tag: 'Обновление',
    title: 'Стиль профиля',
    sub: 'Выделяйся в топе, батлах и обмене',
    items: [
      { icon: '✎', t: 'Свой ник', d: 'Любой, менять раз в неделю', c: '#3fd3e6' },
      { icon: '▣', t: '13 рамок', d: 'Огонь, лёд, бриллиант, космос', c: '#f0a040' },
      { icon: '★', t: 'Цвет и значки', d: 'Даже переливающийся ник', c: '#e4ae39' },
      { icon: '🎁', t: 'Из кейсов', d: 'Редкие выпадают при открытии', c: '#eb4b4b' },
    ],
    cta: { text: 'Настроить стиль', hash: 'profile/look' },
  },
];

// how: buy — купить за игровые деньги (price); rank — открывается с ранга (rank — индекс в RANKS.names);
// knives — после N выбитых ножей; drop — только выпадает из кейсов (шанс COSMO.dropChance за открытие); admin — выдаёт владелец;
// event — забрать бесплатно с from по to включительно, потом не достать (у кого есть, остаётся).
export const COSMO = {
  nickMin: 2, nickMax: 16,
  nickCooldownMs: 7 * 24 * 3600 * 1000,   // ник можно менять раз в неделю
  dropChance: 0.004,                       // шанс выбить косметику за одно открытие кейса
  reservedTags: ['DEV', 'ADMIN', 'АДМИН', 'MOD'],
  frames: [
    { id: 'silver', n: 'Серебро', how: 'rank', rank: 2 },
    { id: 'gold', n: 'Золото', how: 'rank', rank: 6 },
    { id: 'emerald', n: 'Изумруд', how: 'buy', price: 15 },
    { id: 'ruby', n: 'Рубин', how: 'buy', price: 15 },
    { id: 'ice', n: 'Лёд', how: 'buy', price: 30 },
    { id: 'fire', n: 'Огонь', how: 'buy', price: 50 },
    { id: 'blade', n: 'Клинок', how: 'knives', knives: 1 },
    { id: 'eagle', n: 'Орёл', how: 'rank', rank: 14 },
    { id: 'galaxy', n: 'Космос', how: 'drop' },
    { id: 'toxic', n: 'Токсик', how: 'drop' },
    { id: 'diamond', n: 'Бриллиант', how: 'buy', price: 150 },
    { id: 'global', n: 'Глобал', how: 'rank', rank: 17 },
    { id: 'radar', n: 'Радар', how: 'buy', price: 60 },
    { id: 'bomb', n: 'Бомба', how: 'buy', price: 90 },
    { id: 'aurora', n: 'Сияние', how: 'rank', rank: 12 },
    { id: 'lava', n: 'Лава', how: 'drop' },
    { id: 'laurel', n: 'Престиж', how: 'prestige', prestige: 1 },
    { id: 'garland', n: 'Гирлянда', how: 'event', from: '2026-12-15', to: '2027-01-14' },
    { id: 'dev', n: 'Разработчик', how: 'admin' },
  ],
  colors: [
    { id: 'green', n: 'Зелёный', c: '#2fd66e', how: 'buy', price: 5 },
    { id: 'teal', n: 'Бирюзовый', c: '#3fd3e6', how: 'buy', price: 5 },
    { id: 'orange', n: 'Оранжевый', c: '#f0a040', how: 'buy', price: 8 },
    { id: 'red', n: 'Красный', c: '#eb4b4b', how: 'buy', price: 8 },
    { id: 'pink', n: 'Розовый', c: '#e86ac8', how: 'buy', price: 10 },
    { id: 'gold', n: 'Золотой', c: '#e4ae39', how: 'rank', rank: 10 },
    { id: 'ice', n: 'Ледяной', c: '#a8dcff', how: 'drop' },
    { id: 'shine', n: 'Переливающийся', c: 'shine', how: 'buy', price: 75 },
  ],
  badges: [
    { id: 'star', n: 'Звезда', icon: '★', how: 'buy', price: 3 },
    { id: 'skull', n: 'Череп', icon: '☠', how: 'buy', price: 6 },
    { id: 'bolt', n: 'Молния', icon: '⚡', how: 'buy', price: 6 },
    { id: 'clover', n: 'Клевер', icon: '🍀', how: 'drop' },
    { id: 'fire', n: 'Огонь', icon: '🔥', how: 'buy', price: 12 },
    { id: 'snow', n: 'Снежинка', icon: '❄', how: 'drop' },
    { id: 'knife', n: 'Нож', icon: '🔪', how: 'knives', knives: 3 },
    { id: 'target', n: 'Прицел', icon: '🎯', how: 'rank', rank: 8 },
    { id: 'gem', n: 'Алмаз', icon: '💎', how: 'buy', price: 40 },
    { id: 'crown', n: 'Корона', icon: '👑', how: 'rank', rank: 16 },
  ],
  // Фоны шапки профиля: рисует CSS (.pbg.bg-<id>)
  bgs: [
    { id: 'steel', n: 'Сталь', how: 'rank', rank: 1 },
    { id: 'camo', n: 'Камуфляж', how: 'buy', price: 10 },
    { id: 'dust', n: 'Пустыня', how: 'buy', price: 15 },
    { id: 'carbon', n: 'Карбон', how: 'buy', price: 15 },
    { id: 'hazard', n: 'Опасная зона', how: 'buy', price: 20 },
    { id: 'peaks', n: 'Горы', how: 'buy', price: 25 },
    { id: 'embers', n: 'Угли', how: 'buy', price: 45 },
    { id: 'sweep', n: 'Радар', how: 'buy', price: 60 },
    { id: 'damask', n: 'Дамаск', how: 'knives', knives: 2 },
    { id: 'snowfall', n: 'Снегопад', how: 'drop' },
    { id: 'reactor', n: 'Реактор', how: 'drop' },
    { id: 'elite', n: 'Элита', how: 'rank', rank: 17 },
    { id: 'legend', n: 'Легенда', how: 'prestige', prestige: 3 },
  ],
  // Фоны страницы профиля: весь экран вокруг блоков, видны каждому, кто зашёл. Картинки — public/pages/<id>.webp (scripts/pages.py)
  pages: [
    { id: 'dawn', n: 'Рассвет', how: 'rank', rank: 0 },
    { id: 'city', n: 'Ночной город', how: 'rank', rank: 0 },
    { id: 'newyear', n: 'Новый год', how: 'event', from: '2026-12-15', to: '2027-01-14' },
    { id: 'forest', n: 'Туманный лес', how: 'buy', price: 15 },
    { id: 'dunes', n: 'Дюны', how: 'buy', price: 25 },
    { id: 'ocean', n: 'Океан', how: 'buy', price: 35 },
    { id: 'tactic', n: 'Тактическая карта', how: 'rank', rank: 5 },
    { id: 'storm', n: 'Гроза', how: 'buy', price: 60 },
    { id: 'volcano', n: 'Вулкан', how: 'buy', price: 90 },
    { id: 'damask', n: 'Дамасская сталь', how: 'knives', knives: 3 },
    { id: 'gold', n: 'Золотой зал', how: 'rank', rank: 15 },
    { id: 'aurora', n: 'Полярное сияние', how: 'drop' },
    { id: 'space', n: 'Космос', how: 'drop' },
  ],
  // Своя лента открытия (кейсы и батлы): c — цвет линии (любой фон CSS), s — сплошной цвет указателя
  lines: [
    { id: 'white', n: 'Белая', c: '#f2f5f8', s: '#f2f5f8', how: 'rank', rank: 0 },
    { id: 'red', n: 'Лазер', c: '#ff4d4d', s: '#ff4d4d', how: 'buy', price: 5 },
    { id: 'green', n: 'Зелёная', c: '#2fd66e', s: '#2fd66e', how: 'buy', price: 5 },
    { id: 'teal', n: 'Бирюза', c: '#3fd3e6', s: '#3fd3e6', how: 'buy', price: 8 },
    { id: 'pink', n: 'Розовая', c: '#e86ac8', s: '#e86ac8', how: 'buy', price: 10 },
    { id: 'fire', n: 'Пламя', c: 'linear-gradient(135deg,#ffe14d,#ff7a1a 50%,#ff2d1a)', s: '#ff8a2a', how: 'buy', price: 40 },
    { id: 'shine', n: 'Радуга', c: 'linear-gradient(135deg,#ff6b6b,#ffd36a 25%,#2fd66e 50%,#3fd3e6 75%,#e86ac8)', s: '#ffd36a', how: 'buy', price: 75 },
    { id: 'ice', n: 'Лёд', c: 'linear-gradient(135deg,#fff,#8fd4ff 50%,#fff)', s: '#a8dcff', how: 'drop' },
  ],
  // Указатель над лентой: рисунки — components/tape.js → POINTERS
  pointers: [
    { id: 'arrows', n: 'Стрелки', how: 'rank', rank: 0 },
    { id: 'candy', n: 'Леденец', how: 'event', from: '2026-12-15', to: '2027-01-14' },
    { id: 'rhomb', n: 'Ромб', how: 'buy', price: 10 },
    { id: 'bullet', n: 'Патрон', how: 'buy', price: 20 },
    { id: 'scope', n: 'Прицел', how: 'buy', price: 30 },
    { id: 'blade', n: 'Клинок', how: 'knives', knives: 1 },
    { id: 'crown', n: 'Корона', how: 'rank', rank: 14 },
    { id: 'bolt', n: 'Молния', how: 'drop' },
  ],
  // Подложка под карточками: bg — узор из фонов шапки (.pbg.bg-<bg>)
  tapes: [
    { id: 'steel', n: 'Сталь', bg: 'steel', how: 'rank', rank: 1 },
    { id: 'snow', n: 'Снегопад', bg: 'snowfall', how: 'event', from: '2026-12-15', to: '2027-01-14' },
    { id: 'camo', n: 'Камуфляж', bg: 'camo', how: 'buy', price: 10 },
    { id: 'carbon', n: 'Карбон', bg: 'carbon', how: 'buy', price: 15 },
    { id: 'hazard', n: 'Опасная зона', bg: 'hazard', how: 'buy', price: 20 },
    { id: 'embers', n: 'Угли', bg: 'embers', how: 'buy', price: 45 },
    { id: 'damask', n: 'Дамаск', bg: 'damask', how: 'knives', knives: 2 },
    { id: 'elite', n: 'Элита', bg: 'elite', how: 'rank', rank: 16 },
    { id: 'reactor', n: 'Реактор', bg: 'reactor', how: 'drop' },
  ],
  achShow: 3,                              // сколько ачивок можно выставить в профиле
};

// Друзья: сколько всего (вместе с отправленными заявками) и сколько после последнего запроса игрок считается «в игре»
export const FRIENDS = { max: 100, onlineMs: 2 * 60 * 1000 };
// Сообщения от бота. Личное (заявка, вызов, обмен, подарок) приходит всегда, итог батла — если игрок не в игре.
// Бонус за то, что бот может писать игроку (один раз, в том числе тем, у кого доступ уже был)
export const ACCESS = { money: 10 };

export const NOTIFY = {
  since: Date.parse('2026-12-22T00:00:00+03:00'), // «Скучаем» — только тем, кто заходил после этого обновления
  hereMs: 75 * 1000,                              // был в игре меньше этого времени назад — итог батла увидит сам
  sleepMs: 3 * 24 * 3600 * 1000,                  // сколько не заходил, чтобы позвать обратно (один раз)
  batch: 18,                                      // напоминаний за один запуск по расписанию
  quiet: [23, 9],                                 // ночью по Москве сообщения приходят без звука
  gapMs: { friend: 24 * 3600 * 1000, accept: 24 * 3600 * 1000, trade: 10 * 60 * 1000, gift: 10 * 60 * 1000, battle: 60 * 1000 }, // не чаще от одного игрока
};
// Сколько дней храним в графике открытий
export const HISTORY_DAYS = 30;

// Промокоды. Храним не сами коды, а SHA-256 от кода в верхнем регистре (посчитать: npm run promo -- КОД).
// Каждый код — один раз на игрока. На этапе 6 проверка переедет на сервер.
export const PROMO = [
  { hash: 'f34ec2d798d00fb854149f3dfc0e94362b2cca420d1f4fce0251f3e3cec4a077', money: 10, until: '2027-01-31' },
  { hash: 'ecc960bdcf359b2a149a86c11fbefe93cece7cbd7527d1ee72dbd6ec73bbb002', money: 5 },
];
