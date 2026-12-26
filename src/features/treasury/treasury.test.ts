import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import { createCharacter, type InventoryItem } from '@/features/character/model';
import type { LootResult } from '@/features/dm/lootData';
import { bundleText, coinText } from './format';
import { lootBundle } from './lootTransfer';
import {
  coinValue,
  payCoins,
  PACKAGE_LIMIT,
  TREASURY_ITEM_LIMIT,
  TREASURY_KEY,
  addCoins,
  distribute,
  emptyTreasury,
  giveItems,
  hasCoins,
  isLootBundle,
  isTreasuryBackup,
  isTreasuryData,
  noCoins,
  receiveBundle,
  splitCoins,
  type TreasuryData,
} from './model';
import { useTreasuryStore } from './store';

const item = (id: string, changes: Partial<InventoryItem> = {}): InventoryItem => ({
  id,
  name: id,
  quantity: 1,
  notes: '',
  ...changes,
});

const t = (key: string) => key.split('.').at(-1)!;

describe('treasury model', () => {
  it('pays a price and gives change', () => {
    const purse = { pp: 1, gp: 3, ep: 0, sp: 2, cp: 4 };
    expect(coinValue(purse)).toBe(1324);
    expect(payCoins(purse, 320)).toEqual({ pp: 1, gp: 0, ep: 0, sp: 0, cp: 4 });
    expect(payCoins(purse, 455)).toEqual({ pp: 0, gp: 8, ep: 0, sp: 6, cp: 9 });
    expect(payCoins(purse, 1324)).toEqual({ pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 });
    expect(payCoins(purse, 1325)).toBeNull();
    for (let price = 0; price <= 1324; price += 7)
      expect(coinValue(payCoins(purse, price)!)).toBe(1324 - price);
  });

  it('validates stored data and bundles', () => {
    const data = emptyTreasury();
    expect(isTreasuryData(data)).toBe(true);
    expect(isTreasuryBackup({ version: 1, state: data })).toBe(true);
    expect(isTreasuryBackup({ version: 2, state: data })).toBe(false);
    expect(isTreasuryBackup(null)).toBe(false);
    const entry = { id: 'a', item: item('a'), assignee: null };
    const pack = {
      id: 'p',
      characterId: 'c',
      createdAt: 1,
      name: 'Mira',
      coins: noCoins(),
      items: [],
    };
    for (const valid of [
      { ...data, items: [entry, { ...entry, assignee: 'c' }], packages: [pack] },
    ])
      expect(isTreasuryData(valid)).toBe(true);
    for (const invalid of [
      null,
      [],
      { ...data, coins: { ...noCoins(), gp: -1 } },
      { ...data, coins: { ...noCoins(), gp: 1.5 } },
      { ...data, coins: { ...noCoins(), gp: '1' } },
      { ...data, coins: null },
      { ...data, items: {} },
      { ...data, items: [null] },
      { ...data, items: [{ ...entry, id: 1 }] },
      { ...data, items: [{ ...entry, item: { id: 'x' } }] },
      { ...data, items: [{ ...entry, assignee: 3 }] },
      { ...data, items: Array.from({ length: TREASURY_ITEM_LIMIT + 1 }, () => entry) },
      { ...data, packages: {} },
      { ...data, packages: [{ ...pack, id: 1 }] },
      { ...data, packages: [{ ...pack, characterId: 1 }] },
      { ...data, packages: [{ ...pack, createdAt: '1' }] },
      { ...data, packages: [{ ...pack, name: 1 }] },
      { ...data, packages: [{ ...pack, items: {} }] },
      { ...data, packages: Array.from({ length: PACKAGE_LIMIT + 1 }, () => pack) },
    ])
      expect(isTreasuryData(invalid)).toBe(false);
    expect(isLootBundle({ name: 'x', coins: noCoins(), items: [item('a')] })).toBe(true);
    expect(isLootBundle({ name: 'x', coins: noCoins(), items: [{}] })).toBe(false);
  });

  it('adds, checks, and splits coins', () => {
    expect(
      addCoins({ ...noCoins(), gp: 9_999_999 }, { ...noCoins(), gp: 5, sp: 2 }),
    ).toEqual({
      ...noCoins(),
      gp: 9_999_999,
      sp: 2,
    });
    expect(hasCoins(noCoins())).toBe(false);
    const coins = { cp: 7, sp: 0, ep: 0, gp: 101, pp: 2 };
    expect(splitCoins(coins, ['a', 'b', 'c'], null)).toEqual({
      shares: {
        a: { cp: 2, sp: 0, ep: 0, gp: 33, pp: 0 },
        b: { cp: 2, sp: 0, ep: 0, gp: 33, pp: 0 },
        c: { cp: 2, sp: 0, ep: 0, gp: 33, pp: 0 },
      },
      remaining: { cp: 1, sp: 0, ep: 0, gp: 2, pp: 2 },
    });
    expect(splitCoins(coins, ['a', 'b'], 'b').shares.b).toEqual({
      cp: 4,
      sp: 0,
      ep: 0,
      gp: 51,
      pp: 1,
    });
    expect(splitCoins(coins, [], 'x')).toEqual({ shares: {}, remaining: coins });
  });

  it('gives items to an inventory', () => {
    const inventory = [
      item('rope', { itemId: 'rope', quantity: 2 }),
      item('in-bag', { itemId: 'torch', containerId: 'bag' }),
      item('big', { itemId: 'big', quantity: 99_999 }),
    ];
    const next = giveItems(inventory, [
      item('r2', { itemId: 'rope', quantity: 3 }),
      item('t2', { itemId: 'torch', containerId: 'elsewhere' }),
      item('b2', { itemId: 'big' }),
      item('note'),
    ]);
    expect(next.map((entry) => [entry.name, entry.quantity, entry.containerId])).toEqual([
      ['rope', 5, undefined],
      ['in-bag', 1, 'bag'],
      ['big', 99_999, undefined],
      ['t2', 1, undefined],
      ['note', 1, undefined],
    ]);
    expect(next[3]!.id).not.toBe('t2');
    const character = {
      ...createCharacter('Mira'),
      currency: { ...noCoins(), gp: 3 },
    };
    expect(
      receiveBundle(character, {
        name: 'Mira',
        coins: { ...noCoins(), gp: 2 },
        items: [item('gem')],
      }),
    ).toMatchObject({ currency: { gp: 5 }, inventory: [{ name: 'gem' }] });
    const sword = item('Longsword', {
      weapon: {
        damage: '1d8',
        damageType: 'slashing',
        ability: 'auto',
        ranged: false,
        finesse: false,
        proficient: false,
        range: '',
        properties: 'Versatile',
        mastery: 'Sap',
        category: 'martial',
      },
    });
    const received = (weaponProficiencies: string) =>
      receiveBundle(
        { ...character, weaponProficiencies },
        { name: 'Mira', coins: noCoins(), items: [sword] },
      ).inventory!.at(-1)!.weapon!.proficient;
    expect(received('Simple, Martial')).toBe(true);
    expect(received('Broń prosta, broń wojskowa')).toBe(true);
    expect(received('Simple')).toBe(false);
  });

  it('keeps magic items with different base items apart', () => {
    const magic = (id: string, base: string, damage: string) =>
      item(id, {
        name: `+1 Weapon (${base})`,
        itemId: '1-weapon',
        baseItemId: base,
        weapon: {
          damage,
          damageType: '',
          ability: 'auto',
          ranged: false,
          finesse: false,
          proficient: false,
          range: '',
          properties: '',
          mastery: '',
        },
      });
    const sword = magic('a', 'longsword', '1d8');
    const next = giveItems(
      [sword],
      [magic('b', 'dagger', '1d4'), magic('c', 'longsword', '1d8')],
    );
    expect(next.map((entry) => [entry.name, entry.quantity])).toEqual([
      ['+1 Weapon (longsword)', 2],
      ['+1 Weapon (dagger)', 1],
    ]);
    const older = ({ baseItemId: _base, ...rest }: InventoryItem): InventoryItem => rest;
    expect(
      giveItems(
        [older(magic('a', 'scimitar', '1d6'))],
        [older(magic('b', 'shortsword', '1d6'))],
      ),
    ).toHaveLength(2);
    const rope = item('r', { itemId: 'rope', name: 'Rope' });
    expect(giveItems([rope], [{ ...rope, name: 'Lina' }])).toHaveLength(1);
  });

  it('does not put on received armor over worn armor', () => {
    const armor = (id: string, armorType: 'medium' | 'heavy' | 'shield') =>
      item(id, { itemId: id, armorType, baseAc: 14, equipped: true });
    const receive = (
      character: ReturnType<typeof createCharacter>,
      ids: InventoryItem[],
    ) =>
      receiveBundle(character, { name: '', coins: noCoins(), items: ids }).inventory!.map(
        ({ id: _id, name, equipped }) => [name, equipped],
      );
    expect(
      receive(createCharacter('Mira'), [
        armor('plate', 'heavy'),
        armor('scale', 'medium'),
        armor('shield', 'shield'),
      ]),
    ).toEqual([
      ['plate', true],
      ['scale', false],
      ['shield', true],
    ]);
    expect(
      receive({ ...createCharacter('Mira'), armorProficiencies: 'Medium armor' }, [
        armor('plate', 'heavy'),
        armor('scale', 'medium'),
      ]),
    ).toEqual([
      ['plate', false],
      ['scale', true],
    ]);
  });

  it('distributes coins and assigned items', () => {
    const mira = createCharacter('Mira');
    const tor = createCharacter('Tor');
    const ola = createCharacter('Ola');
    const data: TreasuryData = {
      coins: { ...noCoins(), gp: 11 },
      items: [
        { id: '1', item: item('sword', { quantity: 2 }), assignee: mira.id },
        { id: '2', item: item('ring'), assignee: 'gone' },
        { id: '3', item: item('rope'), assignee: null },
        { id: '4', item: item('cloak'), assignee: ola.id },
      ],
      packages: Array.from({ length: PACKAGE_LIMIT }, (_, index) => ({
        id: `old${index}`,
        characterId: 'x',
        createdAt: 0,
        name: 'Old',
        coins: noCoins(),
        items: [],
      })),
    };
    const result = distribute(
      data,
      [mira, tor, ola],
      [mira.id, tor.id],
      null,
      (c) => c.name,
      5,
    );
    expect(result.updates.map((update) => update.id)).toEqual([mira.id, tor.id, ola.id]);
    expect(result.updates[0]!.patch).toMatchObject({
      currency: { gp: 5 },
      inventory: [{ name: 'sword' }],
    });
    expect(result.packages.map((pack) => [pack.name, bundleText(pack, t, 'en')])).toEqual(
      [
        ['Mira', '5 gp, 2 x sword'],
        ['Tor', '5 gp'],
        ['Ola', 'cloak'],
      ],
    );
    expect(result.packages[0]).toMatchObject({ characterId: mira.id, createdAt: 5 });
    expect(result.treasury.coins.gp).toBe(1);
    expect(
      result.treasury.items.map((entry) => [entry.item.name, entry.assignee]),
    ).toEqual([
      ['ring', null],
      ['rope', null],
    ]);
    expect(result.treasury.packages).toHaveLength(PACKAGE_LIMIT);
    expect(result.treasury.packages[0]!.name).toBe('Mira');
    expect(
      distribute(emptyTreasury(), [mira], [mira.id], null, (c) => c.name).updates,
    ).toEqual([]);
    expect(coinText({ cp: 1, sp: 0, ep: 0, gp: 1200, pp: 3 }, t, 'en')).toBe(
      '3 pp, 1,200 gp, 1 cp',
    );
  });

  it('turns a loot result into treasury contents', () => {
    const catalog = new Map<string, CompendiumEntryBase>([
      [
        'wand',
        {
          id: 'wand',
          name: 'Wand',
          type: 'Wand',
          rarity: 'Uncommon',
          attunement: '',
          ac: '',
          damage: '',
          weight: '1 lb.',
          charges: { max: 7, reset: 'dawn', regain: '1d6+1' },
          entries: [
            'This wand has 7 charges. It regains {@dice 1d6 + 1} charges at dawn.',
          ],
        } as unknown as CompendiumEntryBase,
      ],
      [
        'plus',
        {
          id: 'plus',
          name: '+1 Weapon',
          type: 'Generic Variant',
          rarity: 'Uncommon',
          attunement: 'requires attunement',
          ac: '',
          damage: '',
          bonuses: { attack: 1, damage: 1 },
          charges: { max: 3, reset: 'none' },
          entries: ['You have a +1 bonus to attack and damage rolls. It has 3 charges.'],
        } as unknown as CompendiumEntryBase,
      ],
      [
        'sword',
        {
          id: 'sword',
          name: 'Longsword',
          type: 'Melee Weapon',
          rarity: '',
          attunement: '',
          ac: '',
          damage: '1d8 slashing',
          properties: '',
          weight: '3 lb.',
          entries: [],
        } as unknown as CompendiumEntryBase,
      ],
      [
        'blade',
        {
          id: 'blade',
          name: 'Blade',
          type: 'Generic Variant',
          rarity: 'Rare',
          attunement: '',
          ac: '',
          damage: '',
          entries: [],
        } as unknown as CompendiumEntryBase,
      ],
    ]);
    const loot = (id: string, attunement = '') => ({
      id,
      name: id,
      source: 'XDMG',
      type: 'Wondrous Item',
      rarity: 'Rare',
      attunement,
    });
    const result = {
      gold: 12.4,
      gemCount: 2,
      gemValue: 50,
      items: [
        { item: loot('wand'), baseIds: [], base: null },
        { item: loot('plus'), baseIds: ['sword'], base: loot('sword') },
        { item: loot('blade'), baseIds: ['sword'], base: loot('sword') },
        { item: loot('lost', 'yes'), baseIds: [], base: null },
        { item: { ...loot('plain'), type: '', rarity: '' }, baseIds: [], base: null },
      ],
    } as unknown as LootResult;
    const bundle = lootBundle(result, catalog, (value) => `Gem ${value}`);
    expect(bundle.coins).toEqual({ ...noCoins(), gp: 12 });
    expect(bundle.items[0]).toMatchObject({ name: 'Gem 50', quantity: 2 });
    expect(bundle.items[1]).toMatchObject({
      name: 'Wand',
      charges: { max: 7, regain: '1d6+1' },
    });
    expect(bundle.items[2]).toMatchObject({
      name: '+1 Weapon (Longsword)',
      itemId: 'plus',
      attunement: true,
      bonuses: { attack: 1, damage: 1 },
      charges: { max: 3 },
      weapon: { damage: '1d8' },
      weight: 3,
    });
    expect(bundle.items[3]).toMatchObject({ name: 'Blade (Longsword)', itemId: 'blade' });
    expect(bundle.items[3]).not.toHaveProperty('bonuses');
    expect(bundle.items[4]).toMatchObject({
      name: 'lost',
      notes: 'Wondrous Item - Rare',
      attunement: true,
    });
    expect(bundle.items[5]).toEqual(
      expect.objectContaining({ name: 'plain', notes: '', itemId: 'plain' }),
    );
    expect(bundle.items[5]).not.toHaveProperty('attunement');
    expect(
      lootBundle({ ...result, gemCount: 0, items: [] }, catalog, String).items,
    ).toEqual([]);
  });
});

describe('treasury store', () => {
  beforeEach(() => {
    localStorage.clear();
    useTreasuryStore.setState(emptyTreasury());
  });

  it('deposits, edits, removes, and restores items', () => {
    const store = useTreasuryStore.getState();
    expect(store.deposit({ ...noCoins(), gp: 5 }, [item('a'), item('b')])).toBe(2);
    expect(useTreasuryStore.getState().coins.gp).toBe(5);
    const [first] = useTreasuryStore.getState().items;
    store.updateItem(first!.id, { assignee: 'x' });
    store.updateItem('missing', { assignee: 'y' });
    expect(useTreasuryStore.getState().items[0]!.assignee).toBe('x');
    const removed = store.removeItem(first!.id)!;
    expect(store.removeItem('missing')).toBeNull();
    store.restoreItem(removed, 5);
    expect(useTreasuryStore.getState().items.map((entry) => entry.item.name)).toEqual([
      'b',
      'a',
    ]);
    store.setCoins(noCoins());
    expect(useTreasuryStore.getState().coins.gp).toBe(0);
    useTreasuryStore.setState({
      items: Array.from({ length: TREASURY_ITEM_LIMIT - 1 }, (_, index) => ({
        id: String(index),
        item: item(String(index)),
        assignee: null,
      })),
    });
    expect(store.deposit(noCoins(), [item('x'), item('y')])).toBe(1);
    expect(store.deposit(noCoins(), [item('z')])).toBe(0);
  });

  it('keeps loot links and follows storage changes', async () => {
    const store = useTreasuryStore.getState();
    const pack = {
      id: 'p',
      characterId: 'c',
      createdAt: 1,
      name: 'Mira',
      coins: noCoins(),
      items: [],
    };
    store.replace({ ...emptyTreasury(), packages: [pack, { ...pack, id: 'q' }] });
    store.removePackage('p');
    expect(useTreasuryStore.getState().packages.map((entry) => entry.id)).toEqual(['q']);
    store.clearPackages();
    expect(useTreasuryStore.getState().packages).toEqual([]);
    localStorage.setItem(
      TREASURY_KEY,
      JSON.stringify({
        state: { ...emptyTreasury(), coins: { ...noCoins(), gp: 9 } },
        version: 1,
      }),
    );
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: TREASURY_KEY }));
      await useTreasuryStore.persist.rehydrate();
    });
    expect(useTreasuryStore.getState().coins.gp).toBe(9);
    localStorage.setItem(
      TREASURY_KEY,
      JSON.stringify({ state: { coins: 1 }, version: 1 }),
    );
    await act(async () => {
      await useTreasuryStore.persist.rehydrate();
    });
    expect(useTreasuryStore.getState().coins.gp).toBe(9);
  });
});
