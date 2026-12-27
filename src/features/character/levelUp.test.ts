import { describe, expect, it } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import { castingProfile } from '@/features/spellbook/casting';
import { generatedItems } from '@/features/spellbook/testCatalog';
import {
  abilityChoiceComplete,
  abilityIncrease,
  capstoneIncrease,
  averageGain,
  choicesAt,
  combinedCasting,
  featuresAt,
  hitPointIncrease,
  levelUpPatch,
  needsSubclass,
  slotsFromProfile,
  subclassLevel,
  targetClass,
} from './levelUp';
import { createCharacter } from './model';

const classes = generatedItems('classes') as ClassEntry[];
const cls = (id: string) => classes.find((entry) => entry.id === id)!;

describe('level up rules', () => {
  it('computes hit point gains', () => {
    expect(averageGain(10)).toBe(6);
    expect(hitPointIncrease(10, 2, 'average', null)).toBe(8);
    expect(hitPointIncrease(10, 2, 'roll', 3)).toBe(5);
    expect(hitPointIncrease(10, -5, 'roll', 1)).toBe(1);
    expect(hitPointIncrease(10, 0, 'roll', null)).toBe(6);
    expect(hitPointIncrease(0, 3, 'average', null)).toBe(0);
  });

  it('finds features, choices, and the subclass level', () => {
    const fighter = cls('fighter');
    expect(featuresAt(fighter.features, 4).map((feature) => feature.name)).toEqual([
      'Ability Score Improvement',
    ]);
    expect(featuresAt(undefined, 4)).toEqual([]);
    expect(choicesAt(fighter, 4)).toEqual(['asi']);
    expect(choicesAt(fighter, 19)).toEqual(['epicBoon']);
    expect(choicesAt(cls('paladin'), 2)).toEqual(['fightingStyle']);
    expect(choicesAt(undefined, 2)).toEqual([]);
    expect(subclassLevel(fighter)).toBe(3);
    expect(subclassLevel(cls('warlock'))).toBe(3);
    expect(subclassLevel(cls('fighter-phb'))).toBe(3);
    expect(subclassLevel(undefined)).toBeNull();
    expect(subclassLevel({ ...fighter, subclasses: [] })).toBeNull();
    expect(
      subclassLevel({
        ...fighter,
        subclasses: [
          {
            name: 'Old',
            source: 'PHB',
            features: [{ level: 2, name: 'x', entries: [] }],
          },
          { name: 'Empty', source: 'PHB', features: [] },
        ],
      }),
    ).toBe(2);
    expect(needsSubclass(fighter, undefined, 3)).toBe(true);
    expect(needsSubclass(fighter, undefined, 2)).toBe(false);
    expect(needsSubclass(fighter, fighter.subclasses[0], 3)).toBe(false);
  });

  it('raises abilities up to 20', () => {
    const base = { str: 19, dex: 14, con: 14, int: 10, wis: 10, cha: 8 };
    expect(abilityIncrease(base, { mode: 'two', first: 'str' }).str).toBe(20);
    expect(
      abilityIncrease(base, { mode: 'split', first: 'dex', second: 'con' }),
    ).toMatchObject({ dex: 15, con: 15 });
    expect(abilityIncrease(base, { mode: 'split', first: 'dex', second: 'dex' })).toEqual(
      base,
    );
    expect(abilityIncrease(base, { mode: 'two', first: '' })).toEqual(base);
    expect(abilityIncrease(base, { mode: 'feat' })).toEqual(base);
    expect(abilityChoiceComplete({ mode: 'two', first: '' })).toBe(false);
    expect(abilityChoiceComplete({ mode: 'two', first: 'str' })).toBe(true);
    expect(abilityChoiceComplete({ mode: 'split', first: 'str', second: '' })).toBe(
      false,
    );
    expect(abilityChoiceComplete({ mode: 'split', first: 'str', second: 'str' })).toBe(
      false,
    );
    expect(abilityChoiceComplete({ mode: 'split', first: 'str', second: 'dex' })).toBe(
      true,
    );
    expect(abilityChoiceComplete({ mode: 'later' })).toBe(true);
  });

  it('raises scores with the level 20 features of the Barbarian and Monk', () => {
    const scores = { str: 20, dex: 18, con: 23, int: 8, wis: 22, cha: 8 };
    const raised = (id: string, level: number) =>
      capstoneIncrease(
        scores,
        classes.find((entry) => entry.id === id),
        level,
      );
    expect(raised('barbarian', 20)).toEqual({ ...scores, str: 24, con: 25 });
    expect(raised('barbarian-phb', 20)).toEqual({ ...scores, str: 24, con: 24 });
    expect(raised('monk', 20)).toEqual({ ...scores, dex: 22, wis: 25 });
    expect(raised('monk', 19)).toEqual(scores);
    expect(raised('wizard', 20)).toEqual(scores);
    expect(capstoneIncrease(scores, undefined, 20)).toEqual(scores);
  });

  it('builds spell slots and keeps used slots', () => {
    const wizard = castingProfile(cls('wizard'), undefined, 3, 3, '2024')!;
    const slots = slotsFromProfile(wizard, [
      { level: 1, longRestMax: 3, usedLongRest: 3, shortRestMax: 0, usedShortRest: 0 },
      { level: 2, longRestMax: 0, usedLongRest: 5, shortRestMax: 0, usedShortRest: 0 },
    ]);
    expect(slots).toEqual([
      { level: 1, longRestMax: 4, usedLongRest: 3, shortRestMax: 0, usedShortRest: 0 },
      { level: 2, longRestMax: 2, usedLongRest: 2, shortRestMax: 0, usedShortRest: 0 },
    ]);
    const warlock = castingProfile(cls('warlock'), undefined, 5, 3, '2024')!;
    expect(
      slotsFromProfile(warlock, [
        { level: 3, longRestMax: 0, usedLongRest: 0, shortRestMax: 2, usedShortRest: 1 },
      ]),
    ).toEqual([
      { level: 3, longRestMax: 0, usedLongRest: 0, shortRestMax: 2, usedShortRest: 1 },
    ]);
    expect(
      slotsFromProfile({ ...wizard, pact: { count: 1, level: 1, magic: false } }, []),
    ).toEqual(
      expect.arrayContaining([
        { level: 1, longRestMax: 4, usedLongRest: 0, shortRestMax: 1, usedShortRest: 0 },
      ]),
    );
  });

  it('applies the level up with retroactive Constitution hit points', () => {
    const hero = {
      ...createCharacter('Vex'),
      level: 3,
      abilities: { str: 10, dex: 10, con: 13, int: 10, wis: 10, cha: 10 },
      hp: { current: 20, max: 28, temp: 2 },
    };
    const patch = levelUpPatch(hero, {
      gain: 7,
      abilities: { ...hero.abilities, con: 14 },
      subclass: 'Champion|XPHB',
      features: [{ id: 'f', name: 'Alert', source: 'Fighter 4', notes: '' }],
      spellSlots: [],
    });
    expect(patch).toEqual({
      level: 4,
      xp: 2700,
      hp: { current: 31, max: 39, temp: 2 },
      abilities: { ...hero.abilities, con: 14 },
      subclass: 'Champion|XPHB',
      features: [expect.objectContaining({ name: 'Alert' })],
      spellSlots: [],
    });
    expect(
      levelUpPatch(
        { ...hero, level: 20 },
        {
          gain: 0,
          abilities: hero.abilities,
          subclass: '',
          features: [],
          spellSlots: null,
        },
      ),
    ).toEqual({ level: 20, xp: 355000, hp: hero.hp });
    expect(
      levelUpPatch(
        { ...hero, xp: 5000 },
        {
          gain: 0,
          abilities: hero.abilities,
          subclass: '',
          features: [],
          spellSlots: null,
          languages: ['Giant'],
        },
      ),
    ).toEqual({ level: 4, hp: hero.hp, languages: 'Giant' });
  });

  it('finds the class a level goes to', () => {
    const hero = {
      ...createCharacter('Vex'),
      className: 'fighter',
      subclass: 'Champion|XPHB',
      level: 5,
      multiclass: [{ id: 'w', className: 'wizard', subclass: 'Evoker|XPHB', level: 2 }],
    };
    expect(targetClass(hero, { kind: 'primary' })).toEqual({
      className: 'fighter',
      subclass: 'Champion|XPHB',
      level: 3,
    });
    expect(targetClass(hero, { kind: 'extra', id: 'w' })).toEqual({
      className: 'wizard',
      subclass: 'Evoker|XPHB',
      level: 2,
    });
    expect(targetClass(hero, { kind: 'extra', id: 'gone' }).className).toBe('fighter');
    expect(targetClass(hero, { kind: 'new', className: 'rogue' })).toEqual({
      className: 'rogue',
      subclass: '',
      level: 0,
    });
  });

  it('combines spell slots across classes', () => {
    const entry = (id: string, level: number) => ({
      cls: cls(id),
      subclass: undefined,
      level,
      modifier: 3,
    });
    expect(combinedCasting([entry('fighter', 3)], 3)).toBeNull();
    expect(combinedCasting([entry('wizard', 3), entry('cleric', 2)], 5)?.slots).toEqual([
      4, 3, 2, 0, 0, 0, 0, 0, 0,
    ]);
    expect(combinedCasting([entry('wizard', 3), entry('fighter', 2)], 5)?.slots).toEqual([
      4, 2, 0, 0, 0, 0, 0, 0, 0,
    ]);
    const pact = combinedCasting([entry('warlock', 2)], 2);
    expect(pact?.slots.every((count) => count === 0)).toBe(true);
    expect(pact?.pact).toEqual(expect.objectContaining({ count: 2, level: 1 }));
    const mixed = combinedCasting([entry('warlock', 2), entry('wizard', 1)], 3);
    expect(mixed?.slots[0]).toBe(2);
    expect(mixed?.pact).not.toBeNull();
  });

  it('adds a new class or levels an extra one', () => {
    const hero = {
      ...createCharacter('Vex'),
      className: 'fighter',
      level: 3,
      multiclass: [
        { id: 'w', className: 'wizard', subclass: '', level: 1 },
        { id: 'r', className: 'rogue', subclass: 'Thief|XPHB', level: 1 },
      ],
    };
    const base = {
      gain: 4,
      abilities: hero.abilities,
      features: [],
      spellSlots: null,
    };
    const added = levelUpPatch(hero, {
      ...base,
      subclass: '',
      target: { kind: 'new', className: 'cleric' },
    });
    expect(added.multiclass).toEqual([
      ...hero.multiclass,
      { id: expect.any(String), className: 'cleric', subclass: '', level: 1 },
    ]);
    expect(added).not.toHaveProperty('subclass');
    expect(
      levelUpPatch(hero, {
        ...base,
        subclass: 'Evoker|XPHB',
        target: { kind: 'extra', id: 'w' },
      }).multiclass,
    ).toEqual([
      { id: 'w', className: 'wizard', subclass: 'Evoker|XPHB', level: 2 },
      hero.multiclass[1],
    ]);
    expect(
      levelUpPatch(hero, { ...base, subclass: '', target: { kind: 'extra', id: 'r' } })
        .multiclass,
    ).toEqual([hero.multiclass[0], { ...hero.multiclass[1], level: 2 }]);
  });
});

describe('level up patch with class choices', () => {
  const hero = {
    ...createCharacter('Vex'),
    className: 'fighter',
    level: 1,
    skillProficiencies: ['athletics'],
    spells: [],
  };
  const base = {
    gain: 5,
    abilities: hero.abilities,
    subclass: '',
    features: [],
    spellSlots: null,
  };

  it('adds skills, expertise, spells, uses, and a casting ability', () => {
    const spell = { id: 's', name: 'Light', level: 0, prepared: true };
    const uses = {
      id: 'r',
      key: 'rage',
      name: 'Rage',
      max: 2,
      used: 0,
      reset: 'long',
    } as const;
    const changes = {
      ...base,
      spellcastingAbility: 'cha',
      skills: ['athletics', 'arcana'],
      expertise: ['arcana'],
      spells: [spell as never],
      resources: [uses],
    } as const;
    expect(
      levelUpPatch(hero, {
        ...changes,
        skills: [...changes.skills],
        expertise: [...changes.expertise],
        spells: [...changes.spells],
        resources: [...changes.resources],
      }),
    ).toMatchObject({
      spellcastingAbility: 'cha',
      skillProficiencies: ['athletics', 'arcana'],
      skillExpertise: ['arcana'],
      spells: [spell],
      resources: [uses],
    });
    const same = levelUpPatch(
      { ...hero, spellcastingAbility: 'int' },
      { ...base, spellcastingAbility: 'cha', resources: [], skills: [], spells: [] },
    );
    for (const key of [
      'spellcastingAbility',
      'resources',
      'skillProficiencies',
      'spells',
    ])
      expect(same).not.toHaveProperty(key);
  });
});
