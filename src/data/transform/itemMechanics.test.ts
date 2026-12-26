import { describe, expect, it } from 'vitest';
import type { ItemEntry } from '../compendium/types';
import english from '../generated/items.json';
import { itemMechanics } from './itemMechanics';

const items = new Map(
  (english as unknown as { items: ItemEntry[] }).items.map((item) => [item.id, item]),
);
const item = (id: string) => items.get(id)!;

describe('itemMechanics', () => {
  it('reads bonuses, charges, containers, and armor limits from the source data', () => {
    expect(
      itemMechanics({
        name: 'Test Sword',
        dmg1: '1d8',
        dmg2: '1d10',
        property: ['V|XPHB'],
        bonusWeapon: '+2',
        bonusWeaponDamage: '+1',
        charges: 6,
        recharge: 'dusk',
        rechargeAmount: '{@dice 1d6 + 1}',
      }),
    ).toEqual({
      bonuses: { attack: 2, damage: 3 },
      versatile: '1d10',
      charges: { max: 6, reset: 'dawn', regain: '1d6+1' },
    });
    expect(
      itemMechanics({ name: 'Plate', ac: 18, strength: '15', stealth: true }),
    ).toEqual({ strength: 15, stealth: true });
    expect(
      itemMechanics({ name: 'Bag', containerCapacity: { weightless: true } }),
    ).toEqual({ container: true, weightless: true });
    expect(
      itemMechanics({
        name: 'Staff',
        charges: 5,
        recharge: 'restLong',
        rechargeAmount: 2,
      }).charges,
    ).toEqual({ max: 5, reset: 'long', regain: '2' });
    expect(
      itemMechanics({ name: 'Rod', charges: 3, recharge: 'restShort', rechargeAmount: 3 })
        .charges,
    ).toEqual({ max: 3, reset: 'short' });
    expect(
      itemMechanics({ name: 'Ring', entries: ['It has 3 charges.'] }).charges,
    ).toEqual({ max: 3, reset: 'none' });
    expect(
      itemMechanics({ name: 'Wand', entries: ['It has 3 charges, regained at dawn.'] })
        .charges,
    ).toEqual({ max: 3, reset: 'dawn' });
    expect(
      itemMechanics({
        name: 'Glaive',
        dmg1: '1d10',
        dmg2: '2d6',
        property: [{ uid: 'H' }],
      }),
    ).toEqual({});
  });

  it('reads who the spell bonuses are for and which saves are raised', () => {
    expect(
      itemMechanics({
        name: 'Moon Sickle',
        bonusSpellAttack: '+1',
        bonusSpellSaveDc: '+1',
        entries: ['A +1 bonus to the saving throw DCs of your druid and ranger spells.'],
      }),
    ).toEqual({
      bonuses: { spellAttack: 1, spellDc: 1 },
      spellClasses: ['druid', 'ranger'],
    });
    const { spellClasses } = itemMechanics({
      name: 'Staff',
      bonusSpellAttack: '+1',
      entries: ['A +1 bonus for your sorcerer, warlock, and wizard spells.'],
    });
    expect(spellClasses).toEqual(['sorcerer', 'warlock', 'wizard']);
    const started = performance.now();
    itemMechanics({
      name: 'Long',
      bonusSpellAttack: '+1',
      entries: [`A bonus for your ${'a'.repeat(5000)}, but not for any`],
    });
    expect(performance.now() - started).toBeLessThan(500);
    expect(
      itemMechanics({
        name: 'Gem',
        bonusSavingThrow: '+1',
        entries: ['You have a +1 bonus to Wisdom saving throws.'],
      }),
    ).toEqual({ bonuses: { save: 1 }, saveAbility: 'wis' });
  });

  it('keeps the right numbers for items that used to be wrong', () => {
    expect(item('1-shield').bonuses).toEqual({ ac: 1 });
    expect(item('red-dragon-scale-mail-dmg').bonuses).toEqual({ ac: 1 });
    expect(item('leather-golem-armor').bonuses).toEqual({ ac: 1 });
    expect(item('arrow-catching-shield').bonuses).toBeUndefined();
    expect(item('bracers-of-defense')).toMatchObject({
      bonuses: { ac: 2 },
      bonusWhen: 'unarmored',
    });
    expect(item('2-amulet-of-the-devout').bonuses).toEqual({
      spellAttack: 2,
      spellDc: 2,
    });
    expect(item('belt-of-dwarvenkind').abilityBonuses).toEqual([
      { ability: 'con', value: 2 },
    ]);
    expect(item('headband-of-intellect').abilityBonuses).toEqual([
      { ability: 'int', value: 19, set: true },
    ]);
    expect(item('potion-of-fire-giant-strength').abilityBonuses).toBeUndefined();
    expect(item('plate-armor')).toMatchObject({ strength: 15, stealth: true });
    expect(item('longsword').versatile).toBe('1d10');
  });
});
