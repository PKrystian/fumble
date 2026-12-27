import type { Entry } from '@/data/compendium/entry';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import type { CompendiumEntryBase, ItemEntry, SpellEntry } from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { cachedLoader } from '@/features/generators/useLocalizedData';
import { parsePrice, type ShopKind, type Theme } from './model';

export interface ShopItem extends CompendiumEntryBase {
  englishName: string;
  type: string;
  rarity: string;
  value: number;
  attunement: boolean;
  text: string;
}

export interface ShopSpell extends CompendiumEntryBase {
  level: number;
  school: string;
  classes: string[];
  localizedClasses: string[];
  text: string;
}

export interface ShopCatalog {
  items: ShopItem[];
  spells: ShopSpell[];
  entries: ReadonlyMap<string, ItemEntry>;
}

export type KeeperGender = 'm' | 'f';

export interface KindFlavor {
  word: string;
  patterns: string[];
  descriptions: string[];
}

export interface Flavor {
  keepers: { first: Record<KeeperGender, string[]>; last: string[] };
  traits: (string | Record<KeeperGender, string>)[];
  signs: string[];
  kinds: Record<ShopKind, KindFlavor>;
  themes: Record<Theme, string>;
  dishes: Record<Theme, string[]>;
  drinks: Record<Theme, string[]>;
  patrons: string[];
  rumors: string[];
  entertainment: string[];
}

function words(entries: Entry[] | undefined): string {
  return (entries ?? [])
    .map((entry) => (typeof entry === 'string' ? entry : JSON.stringify(entry)))
    .join(' ')
    .slice(0, 600);
}

export function shopItems(english: ItemEntry[], localized: ItemEntry[]): ShopItem[] {
  const names = new Map(localized.map((item) => [item.id, item.name]));
  return english.map((item) => ({
    id: item.id,
    name: names.get(item.id) ?? item.name,
    englishName: item.name,
    source: item.source,
    srd: item.srd,
    ...(item.hidden ? { hidden: true } : {}),
    type: item.type ?? '',
    rarity: item.rarity ?? '',
    value: parsePrice(item.value ?? ''),
    attunement: Boolean(item.attunement),
    text: `${item.id} ${item.name} ${words(item.entries)}`.toLowerCase(),
  }));
}

export function shopSpells(english: SpellEntry[], localized: SpellEntry[]): ShopSpell[] {
  const byId = new Map(localized.map((spell) => [spell.id, spell]));
  return english.map((spell) => {
    const local = byId.get(spell.id);
    return {
      id: spell.id,
      name: local?.name ?? spell.name,
      source: spell.source,
      srd: spell.srd,
      ...(spell.hidden ? { hidden: true } : {}),
      level: spell.level,
      school: spell.school,
      classes: spell.classes ?? [],
      localizedClasses: local?.classes ?? spell.classes ?? [],
      text: `${spell.id} ${words(spell.entries)}`.toLowerCase(),
    };
  });
}

export const loadShopCatalog = cachedLoader(async (locale) => {
  const items = getCategory('items')!.load as () => Promise<ItemEntry[]>;
  const spells = getCategory('spells')!.load as () => Promise<SpellEntry[]>;
  const [englishItems, localItems, englishSpells, localSpells] = await Promise.all([
    items(),
    loadLocalizedItems('items', items, locale),
    spells(),
    loadLocalizedItems('spells', spells, locale),
  ]);
  return {
    items: shopItems(englishItems, localItems as ItemEntry[]),
    spells: shopSpells(englishSpells, localSpells as SpellEntry[]),
    entries: new Map((localItems as ItemEntry[]).map((item) => [item.id, item])),
  } satisfies ShopCatalog;
});

type FlavorOverlay = Partial<Omit<Flavor, 'kinds'>> & {
  kinds?: Partial<Record<ShopKind, Partial<KindFlavor>>>;
};

export function mergeFlavor(english: Flavor, overlay: FlavorOverlay | null): Flavor {
  if (!overlay) return english;
  const { kinds, ...rest } = overlay;
  return {
    ...english,
    ...rest,
    kinds: Object.fromEntries(
      Object.entries(english.kinds).map(([kind, value]) => [
        kind,
        { ...value, ...kinds?.[kind as ShopKind] },
      ]),
    ) as Flavor['kinds'],
  };
}

export const loadFlavor = cachedLoader(async (locale) => {
  const english = (await import('@/data/shops/shops.json')).default as Flavor;
  const overlay =
    locale === 'pl'
      ? ((await import('@/data/shops/pl/shops.json')).default as FlavorOverlay)
      : null;
  return mergeFlavor(english, overlay);
});
