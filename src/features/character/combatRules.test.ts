import { describe, expect, it } from 'vitest';
import feats from '@/data/generated/feats.json';
import species from '@/data/generated/species.json';
import items from '@/data/generated/items.json';
import type { ClassEntry, ItemEntry, SpeciesEntry } from '@/data/compendium/types';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { itemRow, trainedItem } from './compendiumRows';
import { presetEffect } from './effects';
import {
  armorClass,
  carryingCapacity,
  concentrationDc,
  createCharacter,
  deathSaveBonus,
  deathSaveResult,
  passiveScore,
  weaponAttack,
  type Character,
  type FeatureItem,
  type InventoryItem,
} from './model';
import { situationRoll } from './situations';
import { classChangePatch } from './sync';
import {
  FEAT_LIMITS,
  SPECIES_LIMITS,
  featResources,
  speciesResources,
} from './traitResources';
import { speciesGrants } from './trainingRules';

const catalog = new Map(
  (items as unknown as { items: ItemEntry[] }).items.map((entry) => [entry.id, entry]),
);
const speciesList = (species as unknown as { items: SpeciesEntry[] }).items;
const featList = (feats as unknown as { items: { id: string }[] }).items;
const classes = generatedItems('classes') as ClassEntry[];
const cls = (id: string) => classes.find((entry) => entry.id === id)!;
const row = (id: string, patch: Partial<InventoryItem> = {}) => ({
  ...itemRow(catalog.get(id)!, 1, 'Simple, Martial'),
  id,
  ...patch,
});
const feature = (patch: Partial<FeatureItem>): FeatureItem => ({
  id: 'f',
  name: 'Feature',
  source: '',
  notes: '',
  ...patch,
});
const hero = (patch: Partial<Character> = {}): Character => ({
  ...createCharacter('Vex'),
  level: 5,
  abilities: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 },
  ...patch,
});
const attack = (character: Character, id: string) => {
  const item = character.inventory.find((entry) => entry.itemId === id)!;
  return weaponAttack(character, item.weapon!, item.bonuses);
};

describe('combat rules on the sheet', () => {
  it('does not lower Armor Class in heavy armor for low Dexterity', () => {
    const abilities = { str: 16, dex: 8, con: 14, int: 10, wis: 12, cha: 8 };
    expect(armorClass(hero({ abilities, inventory: [row('plate-armor')] }))).toBe(18);
    expect(armorClass(hero({ abilities, inventory: [row('scale-mail')] }))).toBe(13);
  });

  it('counts Dueling, Great Weapon Master, and Thrown Weapon Fighting', () => {
    const styles = [
      feature({ id: 'a', name: 'Dueling', featId: 'dueling' }),
      feature({ id: 'b', name: 'GWM', featId: 'great-weapon-master' }),
      feature({ id: 'c', name: 'Thrown', featId: 'thrown-weapon-fighting' }),
    ];
    const one = hero({ features: styles, inventory: [row('shortsword')] });
    expect(attack(one, 'shortsword').damage).toBe('1d6+5');
    const two = { ...one, inventory: [row('shortsword'), row('scimitar')] };
    expect(attack(two, 'shortsword').damage).toBe('1d6+3');
    const heavy = hero({
      features: styles,
      inventory: [row('greatsword'), row('javelin'), row('dart')],
    });
    expect(attack(heavy, 'greatsword')).toMatchObject({
      damage: '2d6+6',
      critical: '4d6+6',
      sources: ['GWM'],
    });
    expect(attack(heavy, 'javelin').damage).toBe('1d6+5');
    expect(attack(heavy, 'javelin').thrown).toEqual({
      damage: '1d6+7',
      critical: '2d6+7',
    });
    expect(attack(heavy, 'dart')).toMatchObject({ ability: 'str', damage: '1d4+5' });
    expect(attack(hero({ inventory: [row('longbow')] }), 'longbow').ability).toBe('dex');
  });

  it('uses the Barbarian level for Rage', () => {
    const bonus = (patch: Partial<Character>) =>
      presetEffect('rage', hero(patch), 'Rage').modifiers[0]!.bonus;
    const other = (className: string, level: number) => [
      { id: 'm', className, subclass: '', level },
    ];
    expect(
      bonus({ className: 'fighter', level: 12, multiclass: other('barbarian', 3) }),
    ).toBe(2);
    expect(
      bonus({ className: 'barbarian-phb', level: 12, multiclass: other('fighter', 3) }),
    ).toBe(3);
    expect(bonus({ className: 'fighter', level: 9 })).toBe(3);
  });

  it('adds Observant, Powerful Build, and the 2014 concentration DC', () => {
    const plain = hero();
    const observant = hero({ features: [feature({ featId: 'observant-phb' })] });
    for (const [skill, bonus] of [
      ['perception', 5],
      ['investigation', 5],
      ['insight', 0],
    ] as const)
      expect(passiveScore(observant, skill) - passiveScore(plain, skill)).toBe(bonus);
    expect(carryingCapacity(plain)).toBe(240);
    expect(
      carryingCapacity(
        hero({ features: [feature({ grants: speciesGrants('goliath')! })] }),
      ),
    ).toBe(480);
    expect(concentrationDc(90)).toBe(30);
    expect(concentrationDc(90, '2014')).toBe(45);
    expect(concentrationDc(9, '2014')).toBe(10);
  });

  it('counts save bonuses in death saves and keeps natural 1 and 20', () => {
    const cloak = row('cloak-of-protection', { equipped: true, attuned: true });
    expect(deathSaveBonus(hero({ inventory: [cloak] }))).toBe(1);
    expect(deathSaveBonus(hero())).toBe(0);
    expect(deathSaveResult(9, 10)).toBe('success');
    expect(deathSaveResult(14, 8)).toBe('failure');
    expect(deathSaveResult(20, 14)).toBe('critical');
    expect(deathSaveResult(1, 12)).toBe('fumble');
  });

  it('rolls initiative with Advantage from features', () => {
    const swift = hero({
      features: [feature({ notes: 'You have Advantage on Initiative rolls.' })],
    });
    expect(situationRoll(swift, { target: 'initiative', ability: 'dex' })).toBe(
      'advantage',
    );
    expect(situationRoll(swift, { target: 'check', ability: 'dex' })).toBe('normal');
    expect(
      situationRoll(
        { ...swift, conditionIds: ['poisoned'] },
        { target: 'initiative', ability: 'dex' },
      ),
    ).toBe('normal');
  });

  it('marks received weapons as trained when the character knows them', () => {
    const sword = itemRow(catalog.get('longsword')!);
    expect(sword.weapon!.proficient).toBe(false);
    expect(trainedItem(sword, 'Simple, Martial').weapon!.proficient).toBe(true);
    expect(trainedItem(sword, 'Simple').weapon!.proficient).toBe(false);
    expect(trainedItem(sword, 'Simple, Longsword').weapon!.proficient).toBe(true);
  });
});

describe('uses from species and feats', () => {
  it('names existing traits and feats', () => {
    for (const [trait, , , ids] of SPECIES_LIMITS)
      for (const id of ids.split(' ')) {
        const entry = speciesList.find((item) => item.id === id);
        expect(JSON.stringify(entry?.entries), `${id} ${trait}`).toContain(
          `"name":"${trait}"`,
        );
      }
    for (const [, , ids] of FEAT_LIMITS)
      for (const id of ids.split(' '))
        expect(
          featList.some((entry) => entry.id === id),
          id,
        ).toBe(true);
  });

  it('counts them by level', () => {
    const abilities = hero().abilities;
    const dragonborn = speciesList.find((entry) => entry.id === 'dragonborn')!;
    const at = (level: number) =>
      speciesResources(dragonborn, dragonborn, level, abilities).map(
        ({ name, max, reset }) => [name, max, reset],
      );
    expect(at(1)).toEqual([['Breath Weapon', 2, 'long']]);
    expect(at(9)).toEqual([
      ['Breath Weapon', 4, 'long'],
      ['Draconic Flight', 1, 'long'],
    ]);
    const older = speciesList.find((entry) => entry.id === 'dragonborn-phb')!;
    expect(
      speciesResources(older, older, 9, abilities).map(({ max, reset }) => [max, reset]),
    ).toEqual([[1, 'short']]);
    const lucky = feature({ name: 'Lucky', featId: 'lucky' });
    expect(featResources([lucky, lucky, feature({})], 5)).toEqual([
      { key: 'feat-lucky', name: 'Lucky', max: 3, reset: 'long' },
    ]);
  });
});

describe('changing the class', () => {
  it('drops the uses, slots, and spellcasting ability of the old class', () => {
    const slot = {
      level: 1,
      longRestMax: 4,
      usedLongRest: 1,
      shortRestMax: 0,
      usedShortRest: 0,
    };
    const wizard = hero({
      className: 'fighter',
      spellcastingAbility: 'int',
      spellSlots: [slot],
      resources: [
        {
          id: 'r',
          key: 'arcane-recovery',
          name: 'Arcane Recovery',
          max: 1,
          used: 0,
          reset: 'long',
        },
        { id: 'own', name: 'Luck', max: 1, used: 0, reset: 'long' },
      ],
    });
    const entry = (id: string) => ({
      cls: cls(id),
      english: cls(id),
      subclass: undefined,
      level: 5,
    });
    expect(classChangePatch(wizard, [entry('fighter')], [])).toEqual({
      resources: [wizard.resources[1]],
      spellSlots: [],
      spellcastingAbility: null,
    });
    const cleric = classChangePatch(wizard, [entry('cleric')], []);
    expect(cleric.spellcastingAbility).toBe('wis');
    expect(cleric.spellSlots!.map((item) => [item.level, item.longRestMax])).toEqual([
      [1, 4],
      [2, 3],
      [3, 2],
    ]);
  });
});
