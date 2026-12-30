import { sourceRank } from '@/data/compendium/sources';
import type { Flavor, ShopCatalog, ShopItem, ShopSpell } from './catalog';
import {
  LINE_LIMIT,
  PRICE_FACTOR,
  RARITIES,
  RARITY_VALUE,
  type Rarity,
  rarityCap,
  roundPrice,
  SCROLL_VALUE,
  scrollCap,
  SETTLEMENTS,
  type Shop,
  type ShopSettings,
  type StockLine,
  type Theme,
} from './model';

export type Rng = () => number;

export function pick<T>(list: T[], rng: Rng): T {
  return list[Math.floor(rng() * list.length)]!;
}

export function weightedSample<T>(
  pool: T[],
  weight: (item: T) => number,
  count: number,
  rng: Rng,
): T[] {
  const left = pool
    .map((item) => ({ item, weight: weight(item) }))
    .filter((entry) => entry.weight > 0);
  const chosen: T[] = [];
  while (chosen.length < count && left.length) {
    const total = left.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = rng() * total;
    const index = left.findIndex((entry) => (roll -= entry.weight) < 0);
    const [entry] = left.splice(index === -1 ? left.length - 1 : index, 1);
    chosen.push(entry!.item);
  }
  return chosen;
}

export const THEME_WORDS: Record<Theme, string[]> = {
  none: [],
  coastal: [
    'water',
    'sea',
    'fish',
    'wave',
    'tide',
    'trident',
    'swim',
    'ship',
    'pearl',
    'storm',
    'coral',
    'ocean',
  ],
  mountain: [
    'stone',
    'earth',
    'dwar',
    'giant',
    'mountain',
    'iron',
    'hammer',
    'climb',
    'thunder',
    'axe',
  ],
  forest: [
    'elven',
    'wood',
    'tree',
    'nature',
    'beast',
    'animal',
    'bow',
    'druid',
    'fey',
    'plant',
    'horn',
  ],
  desert: [
    'sun',
    'sand',
    'fire',
    'heat',
    'scorpion',
    'mirage',
    'djinni',
    'efreeti',
    'flame',
    'dust',
  ],
  arctic: ['frost', 'ice', 'cold', 'winter', 'snow', 'frozen', 'yeti', 'chill'],
  arcane: [
    'wand',
    'staff',
    'rod',
    'arcane',
    'spell',
    'tome',
    'robe',
    'wizard',
    'orb',
    'crystal',
  ],
  holy: [
    'holy',
    'sacred',
    'divine',
    'radiant',
    'angel',
    'celestial',
    'heal',
    'restor',
    'protection',
    'blessing',
  ],
  shady: [
    'shadow',
    'poison',
    'dagger',
    'night',
    'invisib',
    'thie',
    'disguise',
    'assassin',
    'silence',
    'dark',
  ],
};

const THEME_CLASSES: Partial<Record<Theme, string[]>> = {
  arcane: ['Wizard', 'Sorcerer'],
  holy: ['Cleric', 'Paladin'],
  forest: ['Druid', 'Ranger'],
  shady: ['Warlock', 'Bard'],
};

const THEME_SCHOOLS: Partial<Record<Theme, string[]>> = {
  arcane: ['A', 'D', 'T'],
  holy: ['A', 'D'],
  shady: ['I', 'E', 'N'],
};

const COUNTS = {
  magic: [3, 6, 10, 16],
  scrolls: [8, 14, 22, 32],
  potions: [2, 4, 7, 10],
  share: [0.4, 0.6, 0.85, 1],
  general: [20, 30, 45, 60],
};

const RARITY_WEIGHT: Record<Rarity, number> = {
  Common: 30,
  Uncommon: 40,
  Rare: 20,
  'Very Rare': 8,
  Legendary: 2,
};

const SCROLL_WEIGHT = [3, 4, 3, 3, 2, 2, 1, 1, 1, 1];

const CONSUMABLE = new Set(['Potion', 'Scroll', 'Ammunition', 'Explosive']);
const EXCLUDED = /^(Treasure|Vehicle|Mount|Trade|Tack|Generic Variant$)/;
const MUNDANE_ARMS = new Set([
  'Melee Weapon',
  'Ranged Weapon',
  'Light Armor',
  'Medium Armor',
  'Heavy Armor',
  'Shield',
  'Ammunition',
]);
const GENERAL = new Set([
  'Adventuring Gear',
  "Artisan's Tools",
  'Tool',
  'Gaming Set',
  'Instrument',
  'Food and Drink',
]);
const ALCHEMY = [
  'acid',
  'acid-vial',
  'alchemist-s-fire',
  'alchemist-s-fire-flask',
  'antitoxin',
  'antitoxin-vial',
  'healer-s-kit',
  'healer-s-kit-phb',
  'holy-water',
  'holy-water-flask',
  'oil',
  'oil-flask',
  'perfume',
  'basic-poison',
  'potion-of-healing',
];
const PLUS_ONE = ['1-weapon', '1-armor', '1-shield', '1-ammunition'];

function variance(rng: Rng): number {
  return 0.9 + rng() * 0.2;
}

export function rarityRank(rarity: string): number {
  return RARITIES.indexOf(rarity as Rarity);
}

export function magicPrice(item: ShopItem): number {
  const value = RARITY_VALUE[item.rarity as Rarity] * 100;
  return CONSUMABLE.has(item.type) ? value / 2 : value;
}

function themed(text: string, theme: Theme): boolean {
  return THEME_WORDS[theme].some((word) => text.includes(word));
}

export function isPoison(item: Pick<ShopItem, 'id' | 'englishName' | 'text'>): boolean {
  return (
    /poison/i.test(item.englishName) ||
    (/subjected to/i.test(item.text) && /poison/i.test(item.text))
  );
}

function printingKey(item: ShopItem): string {
  return item.englishName
    .replace(/\s*\(.*\)$/, '')
    .toLowerCase()
    .replace(/^(?:crossbow bolt|blowgun needle)(?=s?$)/, (name) => name.split(' ')[1]!)
    .replace(/s$/, '');
}

export function uniquePrintings(items: ShopItem[]): ShopItem[] {
  const newest = new Map<string, number>();
  const mundane = (item: ShopItem) => !item.rarity;
  for (const item of items.filter(mundane)) {
    const key = printingKey(item);
    newest.set(key, Math.max(newest.get(key) ?? 0, sourceRank(item.source)));
  }
  return items.filter(
    (item) => !mundane(item) || sourceRank(item.source) === newest.get(printingKey(item)),
  );
}

function itemLine(
  item: ShopItem,
  price: number,
  quantity: number,
  group: string,
): StockLine {
  return {
    kind: 'item',
    id: item.id,
    name: item.name,
    price,
    quantity,
    group,
    ...(item.rarity && rarityRank(item.rarity) >= 0 ? { rarity: item.rarity } : {}),
  };
}

function magicLines(
  pool: ShopItem[],
  settings: ShopSettings,
  count: number,
  group: string,
  rng: Rng,
  filter: (item: ShopItem) => boolean,
): StockLine[] {
  const cap = rarityCap(settings);
  const factor = PRICE_FACTOR[settings.prices];
  const candidates = pool.filter((item) => {
    const rank = rarityRank(item.rarity);
    return rank >= 0 && rank <= cap && filter(item);
  });
  return weightedSample(
    candidates,
    (item) =>
      RARITY_WEIGHT[item.rarity as Rarity] * (themed(item.text, settings.theme) ? 5 : 1),
    count,
    rng,
  ).map((item) =>
    itemLine(
      item,
      roundPrice(magicPrice(item) * factor * variance(rng)),
      CONSUMABLE.has(item.type) ? 1 + Math.floor(rng() * 3) : 1,
      group,
    ),
  );
}

function mundaneLines(
  pool: ShopItem[],
  settings: ShopSettings,
  share: number,
  limit: number,
  rng: Rng,
  group: (item: ShopItem) => string,
): StockLine[] {
  const factor = PRICE_FACTOR[settings.prices];
  const chosen = pool.filter(() => rng() < share).slice(0, limit);
  return chosen.map((item) =>
    itemLine(
      item,
      roundPrice(item.value * factor),
      1 + Math.floor(rng() * 5),
      group(item),
    ),
  );
}

function scrollLines(spells: ShopSpell[], settings: ShopSettings, rng: Rng): StockLine[] {
  const cap = scrollCap(settings);
  const factor = PRICE_FACTOR[settings.prices];
  const classes = THEME_CLASSES[settings.theme] ?? [];
  const schools = THEME_SCHOOLS[settings.theme] ?? [];
  const count = COUNTS.scrolls[SETTLEMENTS.indexOf(settings.settlement)]!;
  return weightedSample(
    spells.filter((spell) => spell.level <= cap),
    (spell) =>
      SCROLL_WEIGHT[spell.level]! *
      (spell.classes.some((name) => classes.includes(name)) ||
      schools.includes(spell.school) ||
      themed(spell.text, settings.theme)
        ? 4
        : 1),
    count,
    rng,
  )
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
    .map((spell) => ({
      kind: 'spell',
      id: spell.id,
      name: spell.name,
      price: roundPrice(SCROLL_VALUE[spell.level]! * 100 * factor * variance(rng)),
      quantity: spell.level <= 1 ? 1 + Math.floor(rng() * 3) : 1,
      level: spell.level,
      school: spell.school,
      classes: spell.classes,
    }));
}

export const LODGING = [7, 10, 50, 80, 200, 400];
export const MEALS = [1, 2, 10, 20, 30, 60];
export const MEALS_2014 = [3, 6, 30, 50, 80, 200];
export const DRINKS: [string, number, number][] = [
  ['aleMug', 4, 0],
  ['aleGallon', 20, 0],
  ['winePitcher', 20, 0],
  ['wineBottle', 1000, 2],
];
export const TIERS = [
  'squalid',
  'poor',
  'modest',
  'comfortable',
  'wealthy',
  'aristocratic',
];

export interface ServiceLabels {
  lodging: (tier: string) => string;
  meal: (tier: string) => string;
  drink: (key: string) => string;
}

function tavernLines(
  settings: ShopSettings,
  flavor: Flavor,
  labels: ServiceLabels,
  rng: Rng,
  meals: readonly number[],
): StockLine[] {
  const size = SETTLEMENTS.indexOf(settings.settlement);
  const factor = PRICE_FACTOR[settings.prices];
  const tiers = TIERS.slice(0, 3 + size);
  const service = (
    id: string,
    name: string,
    price: number,
    group: string,
  ): StockLine => ({
    kind: 'service',
    id,
    name,
    price: roundPrice(price * factor),
    quantity: 0,
    group,
  });
  const dishes = [
    ...flavor.dishes.none,
    ...(settings.theme === 'none' ? [] : flavor.dishes[settings.theme]),
  ];
  const drinks = [
    ...flavor.drinks.none,
    ...(settings.theme === 'none' ? [] : flavor.drinks[settings.theme]),
  ];
  return [
    ...tiers.map((tier, index) =>
      service(`lodging-${tier}`, labels.lodging(tier), LODGING[index]!, 'lodging'),
    ),
    ...tiers.map((tier, index) =>
      service(`meal-${tier}`, labels.meal(tier), meals[index]!, 'meals'),
    ),
    ...weightedSample(dishes, () => 1, 3, rng).map((dish, index) =>
      service(
        `dish-${index}`,
        dish,
        meals[2 + Math.floor(rng() * Math.min(3, size + 1))]! / 2 +
          Math.floor(rng() * 10),
        'specials',
      ),
    ),
    ...DRINKS.filter(([, , min]) => size >= min).map(([key, price]) =>
      service(`drink-${key}`, labels.drink(key), price, 'drinks'),
    ),
    ...weightedSample(drinks, () => 1, 2, rng).map((drink, index) =>
      service(
        `special-drink-${index}`,
        drink,
        5 + Math.floor(rng() * 20) * (size + 1),
        'drinks',
      ),
    ),
  ];
}

export function generateShop(
  settings: ShopSettings,
  catalog: ShopCatalog,
  flavor: Flavor,
  labels: ServiceLabels,
  options: { id: string; now: number; rng?: Rng; classic?: boolean },
): Shop {
  const rng = options.rng ?? Math.random;
  const size = SETTLEMENTS.indexOf(settings.settlement);
  const kind = flavor.kinds[settings.kind];
  const gender = rng() < 0.5 ? 'm' : 'f';
  const keeper = `${pick(flavor.keepers.first[gender], rng)} ${pick(flavor.keepers.last, rng)}`;
  const trait = pick(flavor.traits, rng);
  const name = pick(kind.patterns, rng)
    .replace('{sign}', pick(flavor.signs, rng))
    .replace('{word}', kind.word)
    .replace('{keeper}', keeper);
  const description = [pick(kind.descriptions, rng), flavor.themes[settings.theme]]
    .filter(Boolean)
    .join(' ');
  const items = uniquePrintings(catalog.items);
  const byId = new Map(items.map((item) => [item.id, item]));
  let lines: StockLine[];
  if (settings.kind === 'magic') {
    lines = magicLines(
      items,
      settings,
      COUNTS.magic[size]! + Math.floor(rng() * 3),
      'magic',
      rng,
      (item) => !EXCLUDED.test(item.type) && !item.id.startsWith('spell-scroll'),
    );
  } else if (settings.kind === 'scrolls') {
    lines = scrollLines(catalog.spells, settings, rng);
  } else if (settings.kind === 'alchemist') {
    const basics = ALCHEMY.flatMap((id) => byId.get(id) ?? []);
    lines = [
      ...basics.map((item) =>
        itemLine(
          item,
          roundPrice(item.value * PRICE_FACTOR[settings.prices]),
          1 + Math.floor(rng() * 6),
          'supplies',
        ),
      ),
      ...magicLines(
        items.filter((item) => !ALCHEMY.includes(item.id)),
        settings,
        COUNTS.potions[size]!,
        'potions',
        rng,
        (item) => item.type === 'Potion',
      ),
    ];
  } else if (settings.kind === 'smith') {
    lines = mundaneLines(
      items.filter(
        (item) => MUNDANE_ARMS.has(item.type) && !item.rarity && item.value > 0,
      ),
      settings,
      COUNTS.share[size]!,
      LINE_LIMIT,
      rng,
      (item) =>
        item.type.includes('Armor') || item.type === 'Shield' ? 'armor' : 'weapons',
    );
    if (size >= 2 && settings.level >= 5)
      lines.push(
        ...magicLines(
          PLUS_ONE.flatMap((id) => byId.get(id) ?? []),
          settings,
          1 + Math.floor(rng() * 2),
          'magic',
          rng,
          () => true,
        ),
      );
  } else if (settings.kind === 'general') {
    lines = mundaneLines(
      items.filter(
        (item) =>
          GENERAL.has(item.type) &&
          !item.rarity &&
          item.value > 0 &&
          !(isPoison(item) && settings.theme !== 'shady'),
      ),
      settings,
      COUNTS.share[size]!,
      COUNTS.general[size]!,
      rng,
      (item) =>
        item.type === 'Adventuring Gear'
          ? 'gear'
          : item.type === 'Food and Drink'
            ? 'food'
            : 'tools',
    );
  } else {
    lines = tavernLines(
      settings,
      flavor,
      labels,
      rng,
      options.classic ? MEALS_2014 : MEALS,
    );
  }
  if (settings.kind !== 'tavern' && settings.kind !== 'scrolls')
    lines.sort(
      (a, b) =>
        rarityRank(a.rarity ?? '') - rarityRank(b.rarity ?? '') ||
        a.name.localeCompare(b.name),
    );
  return {
    id: options.id,
    name,
    keeper,
    trait: typeof trait === 'string' ? trait : trait[gender],
    description,
    settings,
    lines: lines.slice(0, LINE_LIMIT),
    ...(settings.kind === 'tavern'
      ? {
          tavern: {
            patrons: weightedSample(flavor.patrons, () => 1, 3, rng),
            rumors: weightedSample(flavor.rumors, () => 1, 3, rng),
            entertainment: pick(flavor.entertainment, rng),
          },
        }
      : {}),
    createdAt: options.now,
  };
}
