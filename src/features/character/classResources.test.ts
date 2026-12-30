import { describe, expect, it } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import { generatedItems } from '@/features/spellbook/testCatalog';
import {
  SUBCLASS_RULES,
  classResources,
  isClassFreeCast,
  mergeResources,
  resourcesOutdated,
} from './classResources';
import { findSubclass } from './compendiumSync';

const classes = generatedItems('classes') as ClassEntry[];
const cls = (id: string) => classes.find((entry) => entry.id === id)!;
const abilities = { str: 10, dex: 10, con: 10, int: 16, wis: 10, cha: 18 };
const at = (id: string, level: number, local = cls(id)) =>
  classResources(
    [{ cls: local, english: cls(id), subclass: undefined, level }],
    abilities,
  ).map(({ key, max, reset }) => [key, max, reset]);

describe('class resources', () => {
  it('counts uses for every 2024 class', () => {
    expect(at('barbarian', 1)).toEqual([['rage', 2, 'oneShort']]);
    expect(at('bard', 1)).toEqual([['bardic-inspiration', 4, 'long']]);
    expect(at('bard', 5)).toEqual([['bardic-inspiration', 4, 'short']]);
    expect(at('cleric', 1)).toEqual([]);
    expect(at('cleric', 2)).toEqual([['channel-divinity', 2, 'oneShort']]);
    expect(at('druid', 2)).toEqual([['wild-shape', 2, 'oneShort']]);
    expect(at('fighter', 9)).toEqual([
      ['second-wind', 3, 'oneShort'],
      ['action-surge', 1, 'short'],
      ['indomitable', 1, 'long'],
    ]);
    expect(at('monk', 5)).toEqual([
      ['focus-points', 5, 'short'],
      ['uncanny-metabolism', 1, 'long'],
    ]);
    expect(at('paladin', 3)).toEqual([
      ['lay-on-hands', 15, 'long'],
      ['paladin-channel-divinity', 2, 'oneShort'],
      ['paladins-smite', 1, 'long'],
    ]);
    expect(at('ranger', 1)).toEqual([['favored-enemy', 2, 'long']]);
    expect(at('sorcerer', 2)).toEqual([
      ['innate-sorcery', 2, 'long'],
      ['sorcery-points', 2, 'long'],
    ]);
    expect(at('warlock', 2)).toEqual([['magical-cunning', 1, 'long']]);
    expect(at('wizard', 1)).toEqual([['arcane-recovery', 1, 'long']]);
    expect(at('artificer', 7)).toEqual([
      ['tinkers-magic', 3, 'long'],
      ['magic-item-tinker', 1, 'long'],
      ['flash-of-genius', 3, 'long'],
    ]);
    expect(at('ranger', 14).slice(1)).toEqual([
      ['tireless', 1, 'long'],
      ['natures-veil', 1, 'long'],
    ]);
    expect(at('cleric', 10)).toContainEqual(['divine-intervention', 1, 'long']);
    expect(at('barbarian', 15)).toContainEqual(['persistent-rage', 1, 'long']);
    expect(at('rogue', 20)).toEqual([['stroke-of-luck', 1, 'short']]);
    expect(at('wizard', 20)).toContainEqual(['signature-spells', 2, 'short']);
  });

  it('follows the 2014 numbers for 2014 classes', () => {
    expect(at('cleric-phb', 6)).toEqual([['channel-divinity', 2, 'short']]);
    expect(at('druid-phb', 2)).toEqual([['wild-shape', 2, 'short']]);
    expect(at('fighter-phb', 1)).toEqual([['second-wind', 1, 'short']]);
    expect(at('monk-phb', 4)).toEqual([['ki-points', 4, 'short']]);
    expect(at('ranger-phb', 1)).toEqual([]);
    expect(at('ranger-phb', 14)).toEqual([]);
    expect(at('cleric-phb', 10)).toHaveLength(1);
    expect(at('paladin-phb', 14)).toEqual([
      ['lay-on-hands', 70, 'long'],
      ['oath-channel-divinity', 1, 'short'],
      ['divine-sense', 5, 'long'],
      ['cleansing-touch', 4, 'long'],
    ]);
    expect(
      classResources(
        [
          {
            cls: cls('paladin-phb'),
            english: cls('paladin-phb'),
            subclass: undefined,
            level: 3,
          },
        ],
        abilities,
      ).map((entry) => entry.name),
    ).toContain('Channel Divinity');
  });

  const withSubclass = (id: string, name: string, level: number) => {
    const subclass = findSubclass(cls(id), name)!;
    return classResources(
      [
        {
          cls: cls(id),
          english: cls(id),
          subclass,
          englishSubclass: subclass,
          level,
        },
      ],
      { ...abilities, wis: 16 },
    ).map(({ key, name: label, max, reset }) => [key, label, max, reset]);
  };

  it('adds the limited uses of subclasses', () => {
    const last = (id: string, name: string, level: number) =>
      withSubclass(id, name, level).at(-1);
    expect(last('fighter', 'Battle Master|XPHB', 6)).toEqual([
      'superiority-dice',
      'Superiority Dice',
      4,
      'short',
    ]);
    expect(withSubclass('fighter', 'Psi Warrior|XPHB', 9)).toContainEqual([
      'psionic-energy',
      'Psionic Power',
      8,
      'oneShort',
    ]);
    expect(last('rogue', 'Soulknife|TCE', 5)?.[2]).toBe(6);
    expect(last('cleric', 'Light Domain|XPHB', 3)?.slice(2)).toEqual([3, 'long']);
    expect(last('cleric', 'Light Domain|XPHB', 6)?.slice(2)).toEqual([3, 'short']);
    expect(
      withSubclass('wizard', 'Diviner|XPHB', 14).map((entry) => entry.slice(1)),
    ).toEqual(
      expect.arrayContaining([
        ['Portent', 3, 'long'],
        ['The Third Eye', 1, 'short'],
      ]),
    );
    expect(withSubclass('warlock', 'Fiend Patron|XPHB', 5)).toHaveLength(1);
    expect(last('warlock', 'Fiend Patron|XPHB', 6)?.[1]).toBe("Dark One's Own Luck");
    expect(withSubclass('fighter', 'Battle Master|XPHB', 2)).toHaveLength(2);
    expect(at('warlock', 13)).toContainEqual(['mystic-arcanum-7', 1, 'long']);
  });

  it('counts all points of Lay on Hands at level 20', () => {
    expect(at('paladin', 20)).toContainEqual(['lay-on-hands', 100, 'long']);
  });

  it('counts uses of the newest books', () => {
    const uses = (id: string, subclass: string, level: number) =>
      withSubclass(id, subclass, level).map(([, name, max, reset]) => [name, max, reset]);
    expect(uses('wizard', 'Bladesinger|FRHoF', 3)).toContainEqual([
      'Bladesong',
      expect.any(Number),
      'long',
    ]);
    expect(uses('fighter', 'Banneret|FRHoF', 3)).toContainEqual([
      'Group Recovery',
      1,
      'short',
    ]);
    expect(uses('ranger', 'Winter Walker|FRHoF', 15).map(([name]) => name)).toEqual(
      expect.arrayContaining(['Fortifying Soul', 'Chilling Retribution', 'Frozen Haunt']),
    );
    expect(uses('artificer', 'Cartographer|EFA', 15).map(([name]) => name)).toEqual(
      expect.arrayContaining(['Illuminated Cartography', 'Unerring Path']),
    );
  });

  it('names every subclass rule after a trait in the data', () => {
    const subclasses = classes.flatMap((entry) => entry.subclasses);
    for (const [key, rules] of Object.entries(SUBCLASS_RULES)) {
      const subclass = subclasses.find(
        (entry) => `${entry.name}|${entry.source}` === key,
      );
      expect(subclass, key).toBeDefined();
      expect(new Set(rules.map((rule) => rule.key)).size, key).toBe(rules.length);
      const first = Math.min(...subclass!.features.map((feature) => feature.level));
      for (const rule of rules) {
        const holders = subclass!.features.filter((feature) =>
          JSON.stringify(feature).includes(`"name":"${rule.feature}"`),
        );
        expect(
          holders.map((feature) => feature.level),
          `${key} ${rule.feature}`,
        ).toContain(rule.at ?? first);
      }
    }
  });

  it('counts uses of older books', () => {
    const uses = (id: string, name: string, level: number) =>
      classResources(
        [
          {
            cls: cls(id),
            english: cls(id),
            subclass: findSubclass(cls(id), name),
            level,
          },
        ],
        abilities,
      ).map(({ key, max, reset }) => [key, max, reset]);
    expect(uses('warlock-phb', 'The Genie', 13)).toEqual([
      ['mystic-arcanum-6', 1, 'long'],
      ['mystic-arcanum-7', 1, 'long'],
      ['bottled-respite', 1, 'long'],
      ['elemental-gift', 5, 'long'],
    ]);
    expect(uses('druid-phb', 'Circle of the Land', 2)).toContainEqual([
      'natural-recovery',
      1,
      'long',
    ]);
    expect(uses('wizard-phb', 'Bladesinging', 2)).toContainEqual([
      'bladesong',
      2,
      'long',
    ]);
    expect(uses('fighter-phb', 'Rune Knight', 15)).toContainEqual([
      'rune-carver',
      10,
      'short',
    ]);
    expect(uses('warlock-phb', 'The Fiend', 13)).not.toContainEqual([
      'hurl-through-hell',
      1,
      'long',
    ]);
  });

  it('uses translated names and skips classes without data', () => {
    const local = {
      ...cls('monk'),
      name: 'Mnich',
      table: {
        ...cls('monk').table,
        headers: cls('monk').table.headers.map((header) => `PL ${header}`),
      },
    };
    const [focus] = classResources(
      [{ cls: local, english: cls('monk'), subclass: undefined, level: 2 }],
      abilities,
    );
    expect(focus!.name).toBe('PL Focus Points');
    const [rage] = classResources(
      [
        {
          cls: { ...cls('barbarian'), features: [] },
          english: cls('barbarian'),
          subclass: undefined,
          level: 1,
        },
      ],
      abilities,
    );
    expect(rage!.name).toBe('Rage');
    expect(
      classResources(
        [{ cls: undefined, english: undefined, subclass: undefined, level: 1 }],
        abilities,
      ),
    ).toEqual([]);
    const bare: Partial<ClassEntry> = { ...cls('barbarian') };
    delete bare.features;
    expect(
      classResources(
        [
          {
            cls: { ...bare, englishName: 'Barbarian' } as unknown as ClassEntry,
            subclass: undefined,
            level: 30,
          },
        ],
        abilities,
      ),
    ).toEqual([]);
  });

  it('merges with the resources already on the sheet', () => {
    const two = classResources(
      [{ cls: cls('monk'), english: cls('monk'), subclass: undefined, level: 2 }],
      abilities,
    );
    const four = classResources(
      [{ cls: cls('monk'), english: cls('monk'), subclass: undefined, level: 4 }],
      abilities,
    );
    const sheet = mergeResources([], two);
    expect(sheet).toMatchObject([
      { key: 'focus-points', max: 2, used: 0 },
      { key: 'uncanny-metabolism', max: 1, used: 0 },
    ]);
    expect(resourcesOutdated(sheet, two)).toBe(false);
    expect(resourcesOutdated(sheet, four)).toBe(true);
    expect(resourcesOutdated([], two)).toBe(true);
    const spent = [{ ...sheet[0]!, used: 2 }];
    expect(resourcesOutdated([...sheet, { ...sheet[0]!, key: 'rage' }], two)).toBe(true);
    expect(
      mergeResources([{ ...sheet[0]!, id: 'old', key: 'rage' }], two).map(
        ({ key }) => key,
      ),
    ).toEqual(['focus-points', 'uncanny-metabolism']);
    expect(mergeResources(spent, four)[0]).toMatchObject({ max: 4, used: 2 });
    expect(mergeResources([{ ...spent[0]!, used: 4 }], two)[0]!.used).toBe(2);
    const typed = {
      id: 'own',
      name: ' focus points ',
      max: 9,
      used: 9,
      reset: 'long',
    } as const;
    expect(mergeResources([typed], two)).toEqual([
      { ...typed, key: 'focus-points', max: 2, used: 2, reset: 'short' },
      expect.objectContaining({ key: 'uncanny-metabolism' }),
    ]);
    const luck = { id: 'luck', name: 'Luck', max: 3, used: 1, reset: 'long' } as const;
    expect(mergeResources([luck], four, two)).toEqual([luck]);
  });

  it('tracks each Mystic Arcanum and the free casts of a class', () => {
    expect(at('warlock', 13)).toEqual(
      expect.arrayContaining([
        ['mystic-arcanum-6', 1, 'long'],
        ['mystic-arcanum-7', 1, 'long'],
      ]),
    );
    expect(at('warlock', 13).map(([key]) => key)).not.toContain('mystic-arcanum-8');
    expect(at('paladin', 5)).toContainEqual(['faithful-steed', 1, 'long']);
    expect(at('druid', 5)).toContainEqual(['wild-resurgence', 1, 'long']);
    expect(at('druid', 20)).toContainEqual(['nature-magician', 1, 'long']);
    const names = classResources(
      [{ cls: cls('warlock'), english: cls('warlock'), subclass: undefined, level: 11 }],
      abilities,
    ).map((resource) => resource.name);
    expect(names).toContain('Mystic Arcanum 6');

    const arcanum = { key: 'mystic-arcanum-6', name: 'Mystic Arcanum 6' };
    const spell = {
      spellId: 'mass-suggestion',
      level: 6,
      extra: true,
      source: 'Mystic Arcanum',
    };
    expect(isClassFreeCast(arcanum, spell)).toBe(true);
    expect(isClassFreeCast(arcanum, { ...spell, level: 7 })).toBe(false);
    expect(isClassFreeCast(arcanum, { spellId: 'eyebite', level: 6 })).toBe(false);
    const smite = { key: 'paladins-smite', name: "Paladin's Smite" };
    expect(isClassFreeCast(smite, { spellId: 'divine-smite', level: 1 })).toBe(true);
    expect(isClassFreeCast(smite, { spellId: 'bless', level: 1 })).toBe(false);
    expect(isClassFreeCast({ name: 'Own' }, { spellId: 'bless', level: 1 })).toBe(false);
    expect(isClassFreeCast(smite, { level: 1 })).toBe(false);
  });
});
