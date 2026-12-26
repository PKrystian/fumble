import { describe, expect, it } from 'vitest';
import {
  LEGACY_SYNC,
  createCharacter,
  mergeRolls,
  type Character,
  type InventoryItem,
} from './model';
import {
  d20Penalty,
  heavyArmorPenalty,
  noisyArmor,
  situationNotes,
  situationRoll,
  untrainedArmor,
  walkingSpeed,
} from './situations';

const hero = (changes: Partial<Character> = {}): Character => ({
  ...createCharacter('Mira'),
  ...changes,
});
const plate: InventoryItem = {
  id: 'plate',
  name: 'Plate Armor',
  quantity: 1,
  notes: '',
  equipped: true,
  armorType: 'heavy',
  baseAc: 18,
  strength: 15,
  stealth: true,
};
const keys = (character: Character) => situationNotes(character).map((note) => note.key);

describe('situations', () => {
  it('merges advantage and disadvantage into a normal roll', () => {
    expect(mergeRolls('normal', 'disadvantage', 'disadvantage')).toBe('disadvantage');
    expect(mergeRolls('advantage', 'disadvantage', 'disadvantage')).toBe('normal');
    expect(mergeRolls('normal', 'advantage')).toBe('advantage');
  });

  it('applies 2024 exhaustion as a penalty and slower speed', () => {
    const tired = hero({ exhaustion: 2 });
    expect(d20Penalty(tired)).toBe(4);
    expect(walkingSpeed(tired)).toBe(20);
    expect(situationRoll(tired, { target: 'check' })).toBe('normal');
    expect(situationNotes(tired)).toEqual([{ key: 'penalty', count: 4 }]);
  });

  it('applies 2014 exhaustion level by level', () => {
    const tired = (exhaustion: number) => hero({ edition: '2014', exhaustion });
    expect(d20Penalty(tired(3))).toBe(0);
    expect(situationRoll(tired(1), { target: 'check' })).toBe('disadvantage');
    expect(situationRoll(tired(2), { target: 'save', ability: 'con' })).toBe('normal');
    expect(situationRoll(tired(3), { target: 'attack' })).toBe('disadvantage');
    expect(walkingSpeed(tired(1))).toBe(30);
    expect(walkingSpeed(tired(2))).toBe(15);
    expect(walkingSpeed(tired(5))).toBe(0);
  });

  it('applies conditions to rolls and speed', () => {
    const poisoned = hero({ conditionIds: ['poisoned'] });
    expect(situationRoll(poisoned, { target: 'attack' })).toBe('disadvantage');
    expect(situationRoll(poisoned, { target: 'initiative' })).toBe('disadvantage');
    expect(situationRoll(poisoned, { target: 'save', ability: 'con' })).toBe('normal');
    expect(keys(poisoned)).toEqual(['badAttacks', 'badChecks']);
    const held = hero({ conditionIds: ['restrained'] });
    expect(situationRoll(held, { target: 'save', ability: 'dex' })).toBe('disadvantage');
    expect(walkingSpeed(held)).toBe(0);
    expect(keys(held)).toEqual(['badAttacks', 'badDexSaves', 'noSpeed']);
    const stunned = hero({ conditionIds: ['stunned'] });
    expect(situationRoll(stunned, { target: 'initiative' })).toBe('disadvantage');
    expect(walkingSpeed(stunned)).toBe(30);
    expect(walkingSpeed({ ...stunned, edition: '2014' })).toBe(0);
    expect(keys(stunned)).toEqual(['failedSaves']);
    const hidden = hero({ conditionIds: ['invisible'] });
    expect(situationRoll(hidden, { target: 'attack' })).toBe('advantage');
    expect(situationRoll(hidden, { target: 'initiative' })).toBe('advantage');
    expect(situationRoll(hidden, { target: 'check', ability: 'dex' })).toBe('normal');
  });

  it('warns about armor that is too heavy, noisy, or unfamiliar', () => {
    const base = hero({ inventory: [plate], armorProficiencies: 'Light, Medium' });
    expect(untrainedArmor(base)).toEqual(['Plate Armor']);
    expect(heavyArmorPenalty(base)).toBe(10);
    expect(walkingSpeed(base)).toBe(20);
    expect(keys(base)).toEqual(['untrained', 'noisy', 'tooHeavy']);
    expect(situationRoll(base, { target: 'attack', ability: 'str' })).toBe(
      'disadvantage',
    );
    expect(situationRoll(base, { target: 'save', ability: 'wis' })).toBe('normal');
    const trained = {
      ...base,
      armorProficiencies: 'Lekki, Średni, Ciężki, Tarcza',
      abilities: { ...base.abilities, str: 15 },
    };
    expect(keys(trained)).toEqual(['noisy']);
    expect(
      situationRoll(trained, { target: 'check', ability: 'dex', skill: 'stealth' }),
    ).toBe('disadvantage');
    expect(situationRoll(trained, { target: 'check', ability: 'dex' })).toBe('normal');
  });

  it('does not guess training for characters without class data', () => {
    const base = hero({ inventory: [plate] });
    expect(untrainedArmor(base)).toEqual([]);
    expect(untrainedArmor({ ...base, className: 'Wizard' })).toEqual([]);
    expect(
      untrainedArmor({ ...base, className: 'Wizard', syncSignature: LEGACY_SYNC }),
    ).toEqual([]);
    expect(
      untrainedArmor({ ...base, className: 'Wizard', syncSignature: '["Wizard"]' }),
    ).toEqual(['Plate Armor']);
    expect(untrainedArmor({ ...base, armorProficiencies: 'All armor' })).toEqual([]);
  });

  it('lets dwarves and Medium Armor Master ignore armor drawbacks', () => {
    const sturdy = hero({
      inventory: [plate],
      features: [
        {
          id: 'dwarf',
          name: 'Dwarf',
          source: '',
          notes: '',
          grants: { sturdy: true },
        },
      ],
    });
    expect(heavyArmorPenalty(sturdy)).toBe(0);
    const scale = { ...plate, armorType: 'medium' as const };
    const feature = { id: 'm', name: 'Master', source: '', notes: '' };
    const skilled = hero({
      inventory: [scale],
      features: [{ ...feature, featId: 'medium-armor-master-phb' }],
    });
    expect(noisyArmor(skilled)).toBeNull();
    expect(noisyArmor(hero({ inventory: [scale] }))).toBe('Plate Armor');
    expect(noisyArmor(hero())).toBeNull();
  });
});
