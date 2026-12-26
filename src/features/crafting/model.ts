export const CRAFT_KINDS = ['item', 'magic', 'scroll', 'potion'] as const;
export const RARITIES = ['common', 'uncommon', 'rare', 'veryRare', 'legendary'] as const;
export const MAGIC_CATEGORIES = [
  'armor',
  'potion',
  'ring',
  'rod',
  'scroll',
  'staff',
  'wand',
  'weapon',
  'wondrous',
] as const;
export const SPELL_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export const MAX_CRAFTERS = 10;
export const MAX_PRICE = 10_000_000;

export type CraftKind = (typeof CRAFT_KINDS)[number];
export type Rarity = (typeof RARITIES)[number];
export type MagicCategory = (typeof MAGIC_CATEGORIES)[number];

export interface CraftPlan {
  days: number;
  cost: number;
}

export const MAGIC_ITEM_PLANS: Record<Rarity, CraftPlan> = {
  common: { days: 5, cost: 50 },
  uncommon: { days: 10, cost: 200 },
  rare: { days: 50, cost: 2000 },
  veryRare: { days: 125, cost: 20000 },
  legendary: { days: 250, cost: 100000 },
};

export const SPELL_SCROLL_PLANS: readonly CraftPlan[] = [
  { days: 1, cost: 15 },
  { days: 1, cost: 25 },
  { days: 3, cost: 100 },
  { days: 5, cost: 150 },
  { days: 10, cost: 1000 },
  { days: 25, cost: 1500 },
  { days: 40, cost: 10000 },
  { days: 50, cost: 12500 },
  { days: 60, cost: 15000 },
  { days: 120, cost: 50000 },
];

export const HEALING_POTION_PLAN: CraftPlan = { days: 1, cost: 25 };

const COINS: Record<string, number> = { cp: 0.01, sp: 0.1, ep: 0.5, gp: 1, pp: 10 };

export function priceInGp(value: string | undefined): number | null {
  const match = /([\d][\d\s.,]*)\s*(cp|sp|ep|gp|pp|mm|ms|me|mz|mp)\b/i.exec(value ?? '');
  if (!match) return null;
  const unit = match[2]!.toLowerCase();
  const coin = COINS[unit] ?? { mm: 0.01, ms: 0.1, me: 0.5, mz: 1, mp: 10 }[unit as 'mm'];
  const amount = Number(match[1]!.replace(/[\s,]/g, ''));
  return Number.isFinite(amount) && coin !== undefined
    ? Math.round(amount * coin * 100) / 100
    : null;
}

export function nonmagicalPlan(price: number): CraftPlan {
  return { days: Math.max(1, Math.ceil(price / 10)), cost: Math.round(price * 50) / 100 };
}

export function magicItemPlan(rarity: Rarity, consumable: boolean): CraftPlan {
  const plan = MAGIC_ITEM_PLANS[rarity];
  return consumable
    ? { days: Math.ceil(plan.days / 2), cost: Math.floor(plan.cost / 2) }
    : plan;
}

export function spellScrollPlan(level: number): CraftPlan {
  return SPELL_SCROLL_PLANS[Math.min(9, Math.max(0, Math.trunc(level)))]!;
}

export function crafterDays(days: number, crafters: number): number {
  return Math.ceil(days / Math.min(MAX_CRAFTERS, Math.max(1, Math.trunc(crafters))));
}

export function rarityOf(text: string | undefined): Rarity | null {
  const value = (text ?? '').toLowerCase().replace(/[\s-]/g, '');
  return (
    RARITIES.find((rarity) => rarity.toLowerCase() === value) ??
    (
      {
        pospolita: 'common',
        niepospolita: 'uncommon',
        rzadka: 'rare',
        bardzorzadka: 'veryRare',
        legendarna: 'legendary',
      } as Record<string, Rarity>
    )[value] ??
    null
  );
}

const CATEGORY_PATTERNS: [RegExp, MagicCategory][] = [
  [/armor|shield|zbroja|tarcza/i, 'armor'],
  [/potion|mikstura|eliksir/i, 'potion'],
  [/\bring\b|pierścień/i, 'ring'],
  [/\brod\b|berło|pręt/i, 'rod'],
  [/scroll|zwój/i, 'scroll'],
  [/staff|kostur/i, 'staff'],
  [/wand|różdżka/i, 'wand'],
  [/weapon|ammunition|broń|amunicja/i, 'weapon'],
];

interface ItemVariant {
  requires?: unknown;
}

function variantBase(
  variant: ItemVariant | undefined,
): 'armor' | 'ammunition' | 'weapon' | null {
  const requires = Array.isArray(variant?.requires)
    ? (variant.requires as Record<string, unknown>[])
    : [];
  const every = (test: (rule: Record<string, unknown>) => boolean) =>
    requires.length > 0 && requires.every(test);
  const type = (rule: Record<string, unknown>) => String(rule.type ?? '').split('|')[0]!;
  if (every((rule) => type(rule) === 'SCF')) return null;
  if (
    every(
      (rule) =>
        rule.armor === true ||
        ['LA', 'MA', 'HA', 'S'].includes(type(rule)) ||
        /armor|plate|chain|mail|shield/i.test(String(rule.name ?? '')),
    )
  )
    return 'armor';
  if (
    every((rule) => ['A', 'AF'].includes(type(rule)) || Boolean(rule.arrow ?? rule.bolt))
  )
    return 'ammunition';
  return requires.length ? 'weapon' : null;
}

export function categoryOf(
  type: string | undefined,
  variant?: ItemVariant,
): MagicCategory {
  const base = variantBase(variant);
  if (base) return base === 'armor' ? 'armor' : 'weapon';
  return (
    CATEGORY_PATTERNS.find(([pattern]) => pattern.test(type ?? ''))?.[1] ?? 'wondrous'
  );
}

export function isConsumable(type: string | undefined, variant?: ItemVariant): boolean {
  return (
    variantBase(variant) === 'ammunition' ||
    /potion|scroll|ammunition|mikstura|eliksir|zwój|amunicja/i.test(type ?? '')
  );
}
