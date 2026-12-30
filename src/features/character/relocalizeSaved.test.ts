import { beforeEach, describe, expect, it, vi } from 'vitest';
import { lairCombatant } from '@/features/initiative/monsterCombatant';
import { useInitiativeStore } from '@/features/initiative/store';
import { useTreasuryStore } from '@/features/treasury/store';
import { emptyTreasury } from '@/features/treasury/model';
import type { InventoryItem } from './model';
import { relocalizeSaved } from './relocalizeSaved';

const loads = vi.hoisted(() => vi.fn());
vi.mock('./relocalize', () => ({
  loadLocaleCatalog: async (locale: string, categories: string[]) => {
    loads(locale, categories);
    const polish = locale === 'pl';
    return {
      locale,
      entries: {
        bestiary: new Map([
          ['wolf', { name: polish ? 'Wilk' : 'Wolf' }],
          ['aboleth', { name: 'Same' }],
        ]),
        items: new Map([['rope', { name: polish ? 'Lina' : 'Rope' }]]),
        spells: new Map([
          ['bless', { name: polish ? 'Błogosławieństwo' : 'Bless' }],
          ...(polish ? [] : [['web', { name: 'Web' }] as const]),
        ]),
      },
    };
  },
  relocalizeItem: (
    item: InventoryItem,
    _old: unknown,
    next: { entries: { items: Map<string, { name: string }> } },
  ) => ({ ...item, name: next.entries.items.get(item.itemId!)?.name ?? item.name }),
}));

const row = (name: string, monsterId?: string) => ({
  name,
  initiative: 10,
  ac: 12,
  hpCurrent: 5,
  hpMax: 5,
  conditions: '',
  isPlayer: false,
  ...(monsterId ? { monsterId } : {}),
});

const ability = (text: string) => ({ ...row('Guard'), concentration: text });

describe('saved names after a language change', () => {
  beforeEach(() => {
    loads.mockClear();
    useInitiativeStore.getState().clear();
    useTreasuryStore.setState(emptyTreasury());
  });

  it('loads nothing without content from the Compendium', async () => {
    useInitiativeStore.getState().addCombatant(row('Guard'));
    await relocalizeSaved('en', 'pl');
    expect(loads).not.toHaveBeenCalled();
  });

  it('translates lair actions, concentration and gems', async () => {
    useInitiativeStore
      .getState()
      .addCombatants([
        lairCombatant('Lair actions'),
        lairCombatant('Lair actions: Wolf', 'wolf'),
        lairCombatant('My lair', 'wolf'),
        lairCombatant('Lair actions: Ghost', 'gone'),
        ability('Bless'),
        ability('Web'),
        ability('Own spell'),
      ]);
    useTreasuryStore.getState().deposit(emptyTreasury().coins, [
      { id: 'g', name: 'Gem or art object (50 gp)', notes: '', quantity: 2 },
      { id: 'o', name: 'Gem', notes: '', quantity: 1 },
    ]);
    await relocalizeSaved('en', 'pl');
    const rows = useInitiativeStore.getState().combatants;
    expect(rows.filter(({ lair }) => lair).map(({ name }) => name)).toEqual([
      'Akcje legowiska',
      'Akcje legowiska: Wilk',
      'My lair',
      'Lair actions: Ghost',
    ]);
    expect(rows.flatMap(({ concentration }) => concentration ?? [])).toEqual([
      'Błogosławieństwo',
      'Web',
      'Own spell',
    ]);
    expect(useTreasuryStore.getState().items.map(({ item }) => item.name)).toEqual([
      'Klejnot lub dzieło sztuki (50 sz)',
      'Gem',
    ]);
  });

  it('translates creatures and treasure and keeps names the user changed', async () => {
    useInitiativeStore
      .getState()
      .addCombatants([
        row('Wolf', 'wolf'),
        row('Wolf 2', 'wolf'),
        row('Old Grey', 'wolf'),
        row('Same', 'aboleth'),
        row('Ghost', 'gone'),
      ]);
    useTreasuryStore.getState().deposit(emptyTreasury().coins, [
      { id: 'r', name: 'Rope', notes: '', quantity: 1, itemId: 'rope' },
      { id: 'o', name: 'Own', notes: '', quantity: 1 },
    ]);
    await relocalizeSaved('en', 'pl');
    expect(useInitiativeStore.getState().combatants.map(({ name }) => name)).toEqual([
      'Wilk',
      'Wilk 2',
      'Old Grey',
      'Same',
      'Ghost',
    ]);
    expect(useTreasuryStore.getState().items.map(({ item }) => item.name)).toEqual([
      'Lina',
      'Own',
    ]);
  });
});
