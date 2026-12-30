import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ItemEntry, SpellEntry } from '@/data/compendium/types';
import english from '@/data/shops/shops.json';
import polish from '@/data/shops/pl/shops.json';
import { generatedItems } from '@/features/spellbook/testCatalog';
import {
  type Flavor,
  loadFlavor,
  loadShopCatalog,
  mergeFlavor,
  type ShopCatalog,
  shopItems,
  shopSpells,
} from './catalog';
import {
  generateShop,
  magicPrice,
  MEALS,
  MEALS_2014,
  pick,
  uniquePrintings,
  type Rng,
  weightedSample,
} from './generate';
import {
  emptyShops,
  formatPrice,
  isShop,
  isShopsBackup,
  isShopsData,
  parsePrice,
  rarityCap,
  roundPrice,
  scrollCap,
  type Shop,
  type ShopSettings,
  SHOPS_KEY,
} from './model';

vi.mock('@/features/compendium/categories', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/compendium/categories')>();
  return {
    ...actual,
    getCategory: (id: string) => {
      const category = actual.getCategory(id);
      return category && { ...category, load: () => Promise.resolve(generatedItems(id)) };
    },
  };
});

function seeded(seed = 7): Rng {
  let value = seed;
  return () => {
    value = (value * 1103515245 + 12345) % 2147483648;
    return value / 2147483648;
  };
}

const items = generatedItems('items') as ItemEntry[];
const spells = generatedItems('spells') as SpellEntry[];
const catalog: ShopCatalog = {
  items: shopItems(items, items).filter((item) => !item.hidden),
  spells: shopSpells(spells, spells).filter((spell) => !spell.hidden),
  entries: new Map(items.map((item) => [item.id, item])),
};
const flavor = english as unknown as Flavor;
const labels = {
  lodging: (tier: string) => `${tier} room`,
  meal: (tier: string) => `${tier} meals`,
  drink: (key: string) => key,
};
const settings = (patch: Partial<ShopSettings> = {}): ShopSettings => ({
  kind: 'magic',
  settlement: 'town',
  level: 5,
  theme: 'none',
  prices: 'fair',
  ...patch,
});
const make = (patch: Partial<ShopSettings> = {}, seed = 7) =>
  generateShop(settings(patch), catalog, flavor, labels, {
    id: 's1',
    now: 1,
    rng: seeded(seed),
  });

describe('shop model', () => {
  it('works out caps and prices', () => {
    expect(rarityCap({ settlement: 'metropolis', level: 3 })).toBe(1);
    expect(rarityCap({ settlement: 'village', level: 20 })).toBe(1);
    expect(rarityCap({ settlement: 'metropolis', level: 12 })).toBe(3);
    expect(rarityCap({ settlement: 'metropolis', level: 17 })).toBe(4);
    expect(scrollCap({ settlement: 'metropolis', level: 4 })).toBe(2);
    expect(scrollCap({ settlement: 'city', level: 9 })).toBe(5);
    expect(scrollCap({ settlement: 'city', level: 14 })).toBe(6);
    expect(scrollCap({ settlement: 'metropolis', level: 20 })).toBe(9);
    expect(parsePrice('1,500 gp')).toBe(150000);
    expect(parsePrice('4 cp')).toBe(4);
    expect(parsePrice('2 SP')).toBe(20);
    expect(parsePrice('1 pp')).toBe(1000);
    expect(parsePrice('5 ep')).toBe(250);
    expect(parsePrice('')).toBe(0);
    expect([123456, 23456, 2345, 234, 23.4, 0].map(roundPrice)).toEqual([
      120000, 23000, 2300, 230, 23, 1,
    ]);
    const coins = { gp: 'gp', sp: 'sp', cp: 'cp' };
    expect(formatPrice(123456, coins, 'en')).toBe('1,234 gp 5 sp 6 cp');
    expect(formatPrice(0, coins, 'en')).toBe('0 cp');
    expect(formatPrice(50, coins, 'en')).toBe('5 sp');
  });

  it('validates stored shops', () => {
    const shop = make({ kind: 'tavern' });
    expect(isShop(shop)).toBe(true);
    for (const change of [
      { id: 1 },
      { settings: { ...shop.settings, level: 21 } },
      { settings: { ...shop.settings, kind: 'bank' } },
      { settings: null },
      { lines: 'x' },
      { lines: [{ ...shop.lines[0], kind: 'gem' }] },
      { lines: [null] },
      { lines: [{ ...shop.lines[0], group: 1 }] },
      { lines: [{ ...shop.lines[0], rarity: 1 }] },
      { lines: [{ ...shop.lines[0], school: 1 }] },
      { lines: [{ ...shop.lines[0], quantity: -1 }] },
      { lines: [{ ...shop.lines[0], classes: [1] }] },
      { lines: [{ ...shop.lines[0], level: 10 }] },
      { tavern: { patrons: [], rumors: [], entertainment: 1 } },
      { tavern: null },
      { createdAt: Infinity },
    ])
      expect(isShop({ ...shop, ...change })).toBe(false);
    expect(isShop(null)).toBe(false);
    expect(isShopsData(emptyShops())).toBe(true);
    expect(isShopsData({ shops: [shop, shop] })).toBe(false);
    expect(isShopsData({ shops: [{}] })).toBe(false);
    expect(isShopsData({ shops: Array(51).fill(shop) })).toBe(false);
    expect(isShopsData([])).toBe(false);
    expect(isShopsBackup({ version: 1, state: { shops: [shop] } })).toBe(true);
    expect(isShopsBackup({ version: 2, state: { shops: [] } })).toBe(false);
  });
});

describe('shop generator', () => {
  it('samples with weights', () => {
    expect(pick(['a', 'b'], () => 0.99)).toBe('b');
    expect(
      weightedSample(['a', 'b', 'c'], (item) => (item === 'b' ? 0 : 1), 5, seeded()),
    ).toHaveLength(2);
    expect(
      weightedSample(
        ['a'],
        () => 1,
        1,
        () => 1,
      ),
    ).toEqual(['a']);
  });

  it('stocks magic shops within rarity limits', () => {
    const shop = make({ kind: 'magic', settlement: 'city', level: 9, theme: 'coastal' });
    expect(shop.lines.length).toBeGreaterThanOrEqual(10);
    expect(
      shop.lines.every((line) => ['Common', 'Uncommon', 'Rare'].includes(line.rarity!)),
    ).toBe(true);
    expect(shop.lines.some((line) => line.id.startsWith('spell-scroll'))).toBe(false);
    const ranks = shop.lines.map((line) =>
      ['Common', 'Uncommon', 'Rare'].indexOf(line.rarity!),
    );
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
    const cheap = make({ kind: 'magic', prices: 'cheap' });
    const pricey = make({ kind: 'magic', prices: 'pricey' });
    expect(pricey.lines[0]!.price).toBeGreaterThan(cheap.lines[0]!.price);
    expect(
      magicPrice(catalog.items.find((item) => item.id === 'potion-of-healing')!),
    ).toBe(5000);
    expect(magicPrice(catalog.items.find((item) => item.id === 'bag-of-holding')!)).toBe(
      40000,
    );
  });

  it('stocks scrolls for wizards', () => {
    const shop = make({
      kind: 'scrolls',
      settlement: 'metropolis',
      level: 12,
      theme: 'arcane',
    });
    expect(shop.lines).toHaveLength(32);
    expect(shop.lines.every((line) => line.kind === 'spell' && line.level! <= 7)).toBe(
      true,
    );
    const levels = shop.lines.map((line) => line.level!);
    expect([...levels].sort((a, b) => a - b)).toEqual(levels);
    const village = make({
      kind: 'scrolls',
      settlement: 'village',
      level: 20,
      theme: 'holy',
    });
    expect(village.lines.every((line) => line.level! <= 1)).toBe(true);
    for (const theme of ['shady', 'forest', 'desert'] as const)
      expect(make({ kind: 'scrolls', theme }).lines.length).toBeGreaterThan(0);
  });

  it('stocks alchemists, smiths, and general stores', () => {
    const alchemist = make({ kind: 'alchemist', settlement: 'metropolis', level: 20 });
    expect(
      alchemist.lines.filter((line) => line.group === 'supplies').map((line) => line.id),
    ).toContain('potion-of-healing');
    expect(alchemist.lines.some((line) => line.group === 'potions')).toBe(true);
    const smith = make({ kind: 'smith', settlement: 'city', level: 5 });
    expect(smith.lines.some((line) => line.group === 'weapons')).toBe(true);
    expect(smith.lines.some((line) => line.group === 'armor')).toBe(true);
    expect(smith.lines.some((line) => line.group === 'magic')).toBe(true);
    expect(
      make({ kind: 'smith', settlement: 'village' }).lines.some(
        (line) => line.group === 'magic',
      ),
    ).toBe(false);
    const general = make({ kind: 'general', settlement: 'metropolis' });
    expect(new Set(general.lines.map((line) => line.group))).toEqual(
      new Set(['gear', 'tools', 'food']),
    );
    expect(general.lines.length).toBeLessThanOrEqual(60);
  });

  it('runs taverns with menus and rumors', () => {
    const tavern = make({ kind: 'tavern', settlement: 'metropolis', theme: 'desert' });
    expect(tavern.lines.filter((line) => line.group === 'lodging')).toHaveLength(6);
    expect(
      tavern.lines.filter((line) => line.group === 'drinks').map((line) => line.name),
    ).toContain('wineBottle');
    expect(tavern.tavern!.rumors).toHaveLength(3);
    const village = make({ kind: 'tavern', settlement: 'village' });
    expect(village.lines.filter((line) => line.group === 'lodging')).toHaveLength(3);
    expect(village.lines.map((line) => line.name)).not.toContain('wineBottle');
    expect(village.description).not.toMatch(/ $/);
    expect(make({}, 1).name).not.toContain('{');
    const random = generateShop(settings(), catalog, flavor, labels, { id: 'r', now: 1 });
    expect(random.lines.length).toBeGreaterThan(0);
    const without = generateShop(
      settings({ kind: 'smith', settlement: 'metropolis', level: 10 }),
      { ...catalog, items: catalog.items.filter((item) => !item.id.startsWith('1-')) },
      flavor,
      labels,
      { id: 'w', now: 1, rng: seeded() },
    );
    expect(without.lines.some((line) => line.group === 'magic')).toBe(false);
  });
});

describe('shop catalog', () => {
  beforeEach(() => loadShopCatalog.clear());

  it('merges data and translations', async () => {
    const merged = mergeFlavor(flavor, polish as never);
    expect(merged.kinds.magic.word).toBe('Osobliwości');
    expect(merged.keepers).toEqual(flavor.keepers);
    expect(mergeFlavor(flavor, null)).toBe(flavor);
    expect(mergeFlavor(flavor, {}).kinds.tavern).toEqual(flavor.kinds.tavern);
    expect((await loadFlavor('pl')).kinds.smith.word).toBe('Kuźnia');
    expect((await loadFlavor('en')).kinds.smith.word).toBe('Forge');
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({}) }));
    const loaded = await loadShopCatalog('en');
    expect(loaded.items.find((item) => item.id === 'longsword')).toMatchObject({
      value: 1500,
      type: 'Melee Weapon',
    });
    expect(loaded.spells.find((spell) => spell.id === 'fireball')).toMatchObject({
      level: 3,
      classes: expect.arrayContaining(['Wizard']),
    });
    vi.unstubAllGlobals();
    const sparse = shopSpells(
      [{ ...spells[0]!, classes: undefined } as unknown as SpellEntry],
      [],
    );
    expect(sparse[0]).toMatchObject({ classes: [], localizedClasses: [] });
    const bare = shopItems(
      [
        {
          id: 'x',
          name: 'X',
          source: 'S',
          srd: false,
          entries: [{ type: 'list' }],
        } as unknown as ItemEntry,
        { id: 'y', name: 'Y', source: 'S', srd: false } as unknown as ItemEntry,
      ],
      [],
    );
    expect(bare[0]).toMatchObject({ type: '', rarity: '', value: 0, attunement: false });
  });
});

describe('shops store', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.resetModules());

  async function fresh() {
    vi.resetModules();
    return (await import('./store')).useShopsStore;
  }

  it('saves, updates, and removes shops', async () => {
    const store = await fresh();
    const shop = make({ kind: 'smith' });
    expect(store.getState().save(shop)).toBe(true);
    expect(store.getState().save({ ...shop, id: 'other-shop' })).toBe(true);
    expect(store.getState().save({ ...shop, name: 'Renamed' })).toBe(true);
    expect(store.getState().shops).toHaveLength(2);
    expect(store.getState().shops.find((item) => item.id === 's1')!.name).toBe('Renamed');
    store.getState().remove('other-shop');
    store.getState().setQuantity('s1', 0, 5000);
    store.getState().setQuantity('other', 0, 1);
    expect(store.getState().shops[0]!.lines[0]!.quantity).toBe(999);
    store.getState().setQuantity('s1', 1, -3);
    expect(store.getState().shops[0]!.lines[1]!.quantity).toBe(0);
    for (let index = 0; index < 49; index++)
      store.getState().save({ ...shop, id: `x${index}` });
    expect(store.getState().save({ ...shop, id: 'full' })).toBe(false);
    store.getState().remove('s1');
    expect(store.getState().shops).toHaveLength(49);
    expect(JSON.parse(localStorage.getItem(SHOPS_KEY)!).state.shops).toHaveLength(49);
  });

  it('ignores broken storage and follows other tabs', async () => {
    localStorage.setItem(
      SHOPS_KEY,
      JSON.stringify({ version: 1, state: { shops: 'x' } }),
    );
    const store = await fresh();
    expect(store.getState().shops).toEqual([]);
    const shop: Shop = make({ kind: 'tavern' });
    localStorage.setItem(
      SHOPS_KEY,
      JSON.stringify({ version: 1, state: { shops: [shop] } }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: SHOPS_KEY }));
    await vi.waitFor(() => expect(store.getState().shops).toHaveLength(1));
  });

  it('offers one printing of each mundane item', () => {
    const plain = catalog.items.filter((item) => !item.rarity);
    const names = (list: typeof plain) => list.map((item) => item.englishName);
    const unique = uniquePrintings(plain);
    expect(names(plain)).toEqual(expect.arrayContaining(['Acid', 'Acid (vial)']));
    expect(names(unique)).toContain('Acid');
    expect(names(unique)).not.toContain('Acid (vial)');
    const magic = catalog.items.filter((item) => item.rarity);
    expect(uniquePrintings(magic)).toEqual(magic);
  });

  it('prices tavern meals by the rules in use', () => {
    const meals = (classic: boolean) =>
      generateShop(
        settings({ kind: 'tavern', settlement: 'city' }),
        catalog,
        flavor,
        labels,
        {
          id: 's1',
          now: 1,
          rng: seeded(3),
          classic,
        },
      ).lines.flatMap(({ name, price }) => (name.endsWith(' meals') ? [price] : []));
    expect(meals(false)).toEqual(MEALS.slice(0, meals(false).length));
    expect(meals(true)).toEqual(MEALS_2014.slice(0, meals(true).length));
    expect(meals(true)).not.toEqual(meals(false));
  });
});
