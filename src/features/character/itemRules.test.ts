import { describe, expect, it } from 'vitest';
import english from '@/data/generated/items.json';
import polish from '@/data/generated/pl/items.json';
import type { ItemEntry } from '@/data/compendium/types';
import { ITEM_RULES, itemRow, refreshedItem } from './compendiumRows';
import type { InventoryItem } from './model';
import { refreshedInventory } from './sync';

const items = (english as unknown as { items: ItemEntry[] }).items;
const overlay = polish as unknown as Record<string, Partial<ItemEntry>>;
const en = new Map(items.map((entry) => [entry.id, entry]));
const pl = new Map(
  items.map((entry) => [entry.id, { ...entry, ...overlay[entry.id] } as ItemEntry]),
);

const numbers = (entry: ItemEntry) => {
  const row = itemRow(entry);
  return {
    bonuses: row.bonuses,
    bonusWhen: row.bonusWhen,
    abilityBonuses: row.abilityBonuses,
    spellClasses: row.spellClasses,
    saveAbility: row.saveAbility,
    charges: row.charges,
    container: row.container,
    weightless: row.weightless,
    strength: row.strength,
    stealth: row.stealth,
    armorType: row.armorType,
    baseAc: row.baseAc,
    weight: row.weight,
    damage: row.weapon?.damage,
    versatile: row.weapon?.versatile,
    codes: row.weapon?.codes,
    category: row.weapon?.category,
  };
};

const stored = (id: string, changes: Partial<InventoryItem>): InventoryItem => ({
  id: 'row',
  name: id,
  quantity: 1,
  notes: '',
  itemId: id,
  ...changes,
});

const refresh = (row: InventoryItem, occupied = false) =>
  refreshedItem(row, [en.get(row.itemId!)!, pl.get(row.itemId!)!], occupied);

describe('item rules', () => {
  it('gives every item the same numbers in both languages', () => {
    const different = items.filter(
      (entry) =>
        JSON.stringify(numbers(entry)) !== JSON.stringify(numbers(pl.get(entry.id)!)),
    );
    expect(different.map((entry) => entry.id)).toEqual([]);
  });

  it('repairs items added before the numbers came from the data', () => {
    const shield = refresh(stored('1-shield', {}));
    expect(shield).toMatchObject({ bonuses: { ac: 1 }, rules: ITEM_RULES });
    expect(shield).not.toHaveProperty('equipped');
    expect(
      refresh(stored('red-dragon-scale-mail-dmg', { bonuses: { save: 1 } })).bonuses,
    ).toEqual({ ac: 1 });
    expect(
      refresh(stored('longsword', { weapon: itemRow(en.get('longsword')!).weapon! })),
    ).toMatchObject({ weapon: { versatile: '1d10', codes: ['V'], category: 'martial' } });
    expect(refresh(stored('paper', { container: true })).container).toBeUndefined();
    expect(refresh(stored('paper', { container: true }), true).container).toBe(true);
    const staff = en.get('staff-of-fire')!;
    expect(
      refresh(stored('staff-of-fire', { charges: { max: 10, used: 4, reset: 'dawn' } }))
        .charges,
    ).toMatchObject({ max: staff.charges!.max, used: 4 });
  });

  it('keeps numbers the player typed in', () => {
    const own = stored('1-shield', {
      bonuses: { ac: 5 },
      equipped: false,
      charges: { max: 2, used: 1, reset: 'long' },
    });
    expect(refresh(own)).toMatchObject({
      bonuses: { ac: 5 },
      equipped: false,
      charges: { max: 2, used: 1 },
    });
    const done = stored('1-shield', { rules: ITEM_RULES });
    expect(refresh(done)).toBe(done);
    expect(refreshedItem(own, [])).toBe(own);
  });

  it('repairs weights saved without their decimal point', () => {
    const bolt = refresh(stored('crossbow-bolt', { weight: 75, rules: 1 }));
    expect(bolt).toMatchObject({ weight: 0.075, rules: ITEM_RULES });
    expect(refresh(stored('crossbow-bolt', { weight: 2, rules: 1 })).weight).toBe(2);
    expect(refresh(stored('1-shield', { rules: 1, bonuses: { ac: 5 } })).bonuses).toEqual(
      { ac: 5 },
    );
  });

  it('refreshes only rows that need it', () => {
    const plain: InventoryItem = { id: 'rope', name: 'Rope', quantity: 1, notes: '' };
    expect(refreshedInventory([plain], [en, pl])).toBeNull();
    expect(refreshedInventory([stored('missing', {})], [en, pl])).toBeNull();
    expect(refreshedInventory([plain, stored('1-shield', {})], [en, pl])).toEqual([
      plain,
      expect.objectContaining({ bonuses: { ac: 1 }, rules: ITEM_RULES }),
    ]);
  });
});
