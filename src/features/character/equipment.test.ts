import { describe, expect, it } from 'vitest';
import type { ItemEntry } from '@/data/compendium/types';
import {
  applyItemPatch,
  armorClassBreakdown,
  carriedWeight,
  carryingCapacity,
  coinWeight,
  createCharacter,
  isActiveItem,
  itemBonus,
  parentContainer,
  rechargeItems,
  savingThrowBonus,
  unarmedStrike,
  weaponAttack,
  type InventoryItem,
  type WeaponStats,
} from './model';
import { boonRow, isProficient, itemRow, ownedEntry } from './compendiumRows';
import { parseDecimal } from './panelFrame';

const item = (id: string, changes: Partial<InventoryItem> = {}): InventoryItem => ({
  id,
  name: id,
  quantity: 1,
  notes: '',
  ...changes,
});

const sword: WeaponStats = {
  damage: '1d8',
  damageType: 'slashing',
  ability: 'auto',
  ranged: false,
  finesse: false,
  proficient: true,
  range: '',
  properties: '',
  mastery: '',
};

describe('equipment rules', () => {
  it('applies bonuses from active items', () => {
    const character = createCharacter('Mira');
    character.abilities.dex = 14;
    character.inventory = [
      item('cloak', {
        equipped: true,
        attunement: true,
        attuned: true,
        bonuses: { ac: 1, save: 1 },
      }),
      item('ring', { equipped: true, attunement: true, bonuses: { ac: 1 } }),
      item('stone', { equipped: false, bonuses: { save: 2 } }),
      item('armor', {
        equipped: true,
        armorType: 'medium',
        baseAc: 14,
        bonuses: { ac: 1 },
      }),
      item('spare', {
        equipped: true,
        armorType: 'light',
        baseAc: 11,
        bonuses: { ac: 2 },
      }),
      item('shield', {
        equipped: true,
        armorType: 'shield',
        baseAc: 2,
        bonuses: { ac: 1 },
      }),
      item('blank', { equipped: true }),
    ];
    expect(isActiveItem(character.inventory[1]!)).toBe(false);
    expect(itemBonus(character, 'save')).toBe(1);
    expect(savingThrowBonus(character, 'dex')).toBe(3);
    expect(armorClassBreakdown(character)).toMatchObject({
      total: 14 + 2 + 2 + 1 + 1 + 1,
      parts: ['armor: 15', 'Dex: +2', 'shield: +3', 'cloak: +1'],
    });
    character.unarmoredDefense = {
      base: 10,
      abilities: ['dex'],
      allowShield: false,
      source: 'Monk',
    };
    character.inventory = character.inventory.filter(
      (entry) => !entry.armorType?.includes('m'),
    );
    character.inventory = character.inventory.filter(
      (entry) => entry.armorType !== 'light',
    );
    expect(armorClassBreakdown(character).parts).toEqual([
      'Monk: 10',
      'Dex: +2',
      'cloak: +1',
    ]);
  });

  it('shows one Armor Class value for each magic armor and shield', () => {
    const character = createCharacter('Gorthin');
    character.inventory = [
      item('Plate Armor', { equipped: true, armorType: 'heavy', baseAc: 18 }),
      item('Shield +1', {
        equipped: true,
        armorType: 'shield',
        baseAc: 2,
        bonuses: { ac: 1 },
      }),
    ];
    expect(armorClassBreakdown(character)).toMatchObject({
      total: 21,
      parts: ['Plate Armor: 18', 'Shield +1: +3'],
    });
    character.inventory[1] = { ...character.inventory[1]!, attunement: true };
    expect(armorClassBreakdown(character)).toMatchObject({
      total: 20,
      parts: ['Plate Armor: 18', 'Shield +1: +2'],
    });
  });

  it('builds weapon and unarmed attacks', () => {
    const character = createCharacter('Mira');
    character.abilities.str = 16;
    character.abilities.dex = 18;
    expect(weaponAttack(character, sword)).toEqual({
      ability: 'str',
      toHit: 5,
      damage: '1d8+3',
      critical: '2d8+3',
    });
    expect(weaponAttack(character, { ...sword, finesse: true })).toMatchObject({
      ability: 'dex',
      toHit: 6,
    });
    expect(weaponAttack(character, { ...sword, ranged: true }).ability).toBe('dex');
    expect(
      weaponAttack(
        character,
        { ...sword, ability: 'str', proficient: false, damage: ' 2d6 + 1d4 ' },
        { attack: 1, damage: 2 },
      ),
    ).toEqual({ ability: 'str', toHit: 4, damage: '2d6+1d4+5', critical: '4d6+2d4+5' });
    character.abilities.str = 10;
    expect(
      weaponAttack(character, { ...sword, ability: 'str', damage: '' }),
    ).toMatchObject({
      damage: '1',
      critical: '1',
    });
    expect(
      weaponAttack(character, { ...sword, finesse: true, damage: 'd6' }).critical,
    ).toBe('2d6+4');
    expect(unarmedStrike(character)).toEqual({
      ability: 'str',
      toHit: 2,
      damage: '1',
      critical: '1',
    });
    character.abilities.str = 4;
    expect(unarmedStrike(character).damage).toBe('0');
  });

  it('tracks containers and carried weight', () => {
    const character = createCharacter('Mira');
    character.abilities.str = 12;
    character.currency = { cp: 0, sp: 25, ep: 0, gp: 75, pp: 0 };
    character.inventory = [
      item('pack', { container: true, weight: 5 }),
      item('rope', { containerId: 'pack', weight: 10 }),
      item('bag', { container: true, weightless: true, weight: 5, containerId: 'pack' }),
      item('gold bar', { containerId: 'bag', weight: 10, quantity: 2 }),
      item('loose', { containerId: 'rope', weight: 1 }),
      item('lost', { containerId: 'missing', weight: 1 }),
      item('a', { container: true, containerId: 'b', weight: 1 }),
      item('b', { container: true, containerId: 'a', weight: 1 }),
      item('self', { container: true, containerId: 'self' }),
      item('feather'),
    ];
    const [pack, rope, bag, gold, loose, lost, a] = character.inventory;
    expect(parentContainer(character, rope!)).toBe(pack);
    expect(parentContainer(character, gold!)).toBe(bag);
    expect(parentContainer(character, loose!)).toBeUndefined();
    expect(parentContainer(character, lost!)).toBeUndefined();
    expect(parentContainer(character, a!)).toBeUndefined();
    expect(parentContainer(character, character.inventory[8]!)).toBeUndefined();
    expect(coinWeight(character)).toBe(2);
    expect(carriedWeight(character)).toBe(5 + 10 + 5 + 1 + 1 + 1 + 1 + 2);
    expect(carryingCapacity(character)).toBe(180);
  });

  it('recharges item charges', () => {
    const inventory = [
      item('wand', { charges: { max: 7, used: 5, reset: 'dawn', regain: '1d6+1' } }),
      item('staff', { charges: { max: 10, used: 4, reset: 'dawn', regain: 'x' } }),
      item('ring', { charges: { max: 3, used: 3, reset: 'dawn' } }),
      item('orb', { charges: { max: 3, used: 2, reset: 'long' } }),
      item('fresh', { charges: { max: 3, used: 0, reset: 'dawn' } }),
      item('rope'),
    ];
    const roll = (expression: string) => (expression === 'x' ? null : 3);
    const dawn = rechargeItems(inventory, ['dawn'], roll);
    expect(dawn.recharged).toEqual([
      { name: 'wand', regained: 3 },
      { name: 'staff', regained: 4 },
      { name: 'ring', regained: 3 },
    ]);
    expect(dawn.inventory.map((entry) => entry.charges?.used)).toEqual([
      2,
      0,
      0,
      2,
      0,
      undefined,
    ]);
    expect(rechargeItems(inventory, ['dawn'], () => -2).inventory[0]!.charges!.used).toBe(
      5,
    );
    expect(rechargeItems(inventory, ['long']).inventory[3]!.charges!.used).toBe(0);
    expect(rechargeItems(inventory, ['dawn']).inventory[0]!.charges!.used).toBe(0);
  });

  it('patches items and parses decimals', () => {
    expect(
      applyItemPatch(item('a', { weight: 2 }), { weight: undefined, notes: 'x' }),
    ).toEqual(item('a', { notes: 'x' }));
    expect(parseDecimal('2,5', 0, 10)).toBe(2.5);
    expect(parseDecimal('11', 0, 10)).toBeNull();
    expect(parseDecimal('1.234', 0, 10)).toBeNull();
    expect(parseDecimal(' 3 ', 0, 10)).toBe(3);
  });
});

describe('compendium rows for equipment', () => {
  const entry = (changes: Partial<ItemEntry>) =>
    ({
      id: 'x',
      name: 'Thing',
      type: '',
      rarity: '',
      attunement: '',
      weight: '',
      ac: '',
      damage: '',
      properties: '',
      range: '',
      entries: [],
      _homebrew: true,
      ...changes,
    }) as ItemEntry;

  it('reads weapons, charges, bonuses, containers, and weight', () => {
    expect(
      itemRow(
        entry({
          name: 'Rapier',
          type: 'Melee Weapon',
          damage: '1d8 piercing',
          properties: 'Finesse',
          weaponCategory: 'martial',
          mastery: 'Vex',
          weight: '2 lb.',
        }),
        1,
        'Simple, Martial',
      ),
    ).toMatchObject({
      equipped: true,
      weight: 2,
      weapon: {
        damage: '1d8',
        damageType: 'piercing',
        finesse: true,
        ranged: false,
        proficient: true,
        mastery: 'Vex',
      },
    });
    const bow = itemRow(
      entry({
        name: 'Bow',
        type: 'Ranged Weapon',
        damage: '1d6 + 1',
        weight: '0,5 funta',
      }),
    );
    expect(bow.weapon).toMatchObject({ damage: '1d6+1', damageType: '', ranged: true });
    expect(bow.weight).toBe(0.5);
    const wand = itemRow(
      entry({
        entries: [
          'This wand has 7 charges.',
          {
            type: 'entries',
            entries: ['It regains {@dice 1d6 + 1} expended charges daily at dawn.'],
          },
        ],
      } as unknown as Partial<ItemEntry>),
    );
    expect(wand.charges).toEqual({ max: 7, used: 0, reset: 'dawn', regain: '1d6+1' });
    expect(itemRow(entry({ entries: ['Ma 3 ładunki.'] })).charges).toEqual({
      max: 3,
      used: 0,
      reset: 'none',
    });
    expect(
      itemRow(
        entry({
          entries: [
            'A +2 bonus to attack rolls and damage rolls. You gain a +1 bonus to {@variantrule Armor Class|XPHB} and saving throws.',
          ],
        }),
      ).bonuses,
    ).toEqual({ ac: 1, save: 1, attack: 2, damage: 2 });
    expect(
      itemRow(
        entry({ entries: ['The bag weighs 15 pounds, regardless of its contents.'] }),
      ),
    ).toMatchObject({ container: true, weightless: true });
    expect(itemRow(entry({ entries: ['It holds up to 30 pounds.'] }))).toMatchObject({
      container: true,
    });
    expect(
      itemRow(entry({ entries: undefined } as unknown as Partial<ItemEntry>)),
    ).not.toHaveProperty('charges');
    expect(
      itemRow(entry({ damage: undefined } as unknown as Partial<ItemEntry>)),
    ).not.toHaveProperty('weapon');
    expect(
      itemRow(
        entry({
          damage: '1d4',
          properties: undefined,
          weight: undefined,
          range: undefined,
        } as unknown as unknown as Partial<ItemEntry>),
      ).weapon,
    ).toMatchObject({ ranged: false, finesse: false, properties: '', range: '' });
  });

  it('checks weapon proficiency', () => {
    expect(isProficient(entry({ weaponCategory: 'simple' }), 'Prosta')).toBe(true);
    expect(isProficient(entry({ weaponCategory: 'wojskowy' }), 'Prosta')).toBe(false);
    expect(isProficient(entry({ name: 'Whip' }), 'whips, whip')).toBe(true);
    expect(isProficient(entry({ name: ' ' }), ' ')).toBe(false);
    expect(isProficient(entry({}), 'Simple')).toBe(false);
  });

  it('adds boons and character options as features', () => {
    const character = createCharacter('Mira');
    const boon = boonRow('boons', { id: 'b', name: 'Blessing' }, 'Blessing', 'en');
    const option = boonRow('charoptions', { id: 'o', name: 'Gift' }, 'Gift', 'en');
    expect(boon).toMatchObject({ boonId: 'b', source: 'Blessing' });
    expect(option).toMatchObject({ optionId: 'o', source: 'Gift' });
    expect(ownedEntry(character, 'boons', 'b')).toBeNull();
    expect(ownedEntry(character, 'charoptions', 'o')).toBeNull();
    character.features = [boon, option];
    expect(ownedEntry(character, 'boons', 'b')).toEqual({ count: 1 });
    expect(ownedEntry(character, 'charoptions', 'o')).toEqual({ count: 1 });
  });
});
