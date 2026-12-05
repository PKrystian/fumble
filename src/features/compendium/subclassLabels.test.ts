import { describe, expect, it } from 'vitest';
import type { SpellEntry } from '@/data/compendium/types';
import { collectSubclassSpells, fumbleSubclassSpells } from './fumbleSubclassSpells';
import type { FumbleHomebrewItem } from '@/features/homebrew/fumbleHomebrew';
import { rememberSpellSubclassLabels, subclassFilterLabel } from './subclassLabels';

describe('subclass filter labels', () => {
  it('translates class and subclass names from loaded spells', () => {
    expect(subclassFilterLabel('Cleric: Tempest Domain', 'en')).toBe(
      'Cleric: Tempest Domain',
    );
    expect(subclassFilterLabel('Wizard: Unknown School', 'pl')).toBe(
      'Czarodziej: Unknown School',
    );
    expect(subclassFilterLabel('No class part', 'pl')).toBe('No class part');
    expect(subclassFilterLabel(undefined as never, 'pl')).toBeUndefined();
    rememberSpellSubclassLabels(
      [
        {
          subclasses: ['Kleryk: Domena Burzy', 'Kleryk: Domena Życia'],
          _englishSubclasses: ['Cleric: Tempest Domain', 'Cleric: Life Domain'],
        },
        { subclasses: ['Kleryk: A'], _englishSubclasses: [] },
        { subclasses: ['Kleryk: B'] },
      ] as unknown as SpellEntry[],
      'pl',
    );
    rememberSpellSubclassLabels(
      [{ subclasses: ['x'], _englishSubclasses: ['y'] }] as unknown as SpellEntry[],
      'en',
    );
    expect(subclassFilterLabel('Cleric: Tempest Domain', 'pl')).toBe(
      'Kleryk: Domena Burzy',
    );
    expect(subclassFilterLabel('y', 'en')).toBe('y');
    expect(subclassFilterLabel('Cleric: Tempest Domain')).toBe('Cleric: Tempest Domain');
  });

  it('collects Fumble subclass spells once per locale', () => {
    const english = fumbleSubclassSpells('en');
    expect(fumbleSubclassSpells('en')).toBe(english);
    expect(english.get('animal-friendship')).toEqual(
      expect.arrayContaining([
        {
          id: 'witch',
          english: 'Witch: Coven of the Claw',
          label: 'Witch: Coven of the Claw',
        },
      ]),
    );
    const polish = fumbleSubclassSpells('pl');
    expect(polish.get('animal-friendship')).toEqual(
      expect.arrayContaining([
        {
          id: 'witch',
          english: 'Witch: Coven of the Claw',
          label: 'Wiedźma: Sabat Szponu',
        },
      ]),
    );
    expect(subclassFilterLabel('Witch: Coven of the Claw', 'pl')).toBe(
      'Wiedźma: Sabat Szponu',
    );
    const serpent = [...polish.values()]
      .flat()
      .find((tag) => tag.english === 'Warlock: Great Serpent');
    expect(serpent?.label).toMatch(/^Czarnoksiężnik: /);
  });

  it('skips incomplete homebrew class data and falls back to English names', () => {
    const always = [
      {
        level: 3,
        name: 'Gift',
        entries: ['You always have the {@spell Bless|XPHB} spell.'],
      },
    ];
    const english = [
      { id: 'a', category: 'spells' },
      { id: 'b', category: 'classes', isSubclass: true, subclassName: 'Orphan' },
      { id: 'c', category: 'classes', isSubclass: true, className: 'Monk' },
      {
        id: 'd',
        category: 'classes',
        isSubclass: true,
        className: 'Monk',
        subclassName: 'Way',
        features: always,
      },
      { id: 'e', category: 'classes', name: 'Bare' },
      {
        id: 'f',
        category: 'classes',
        name: 'Hexer',
        subclasses: [
          { name: 'Plain', source: 'Fumble' },
          { name: 'Gifted', source: 'Fumble', features: always },
        ],
      },
    ] as unknown as FumbleHomebrewItem[];
    const localized = english.map((item) =>
      item.id === 'f'
        ? { ...item, name: 'Czarownica', subclasses: [] }
        : item.id === 'd'
          ? { ...item, subclassName: undefined }
          : item,
    ) as FumbleHomebrewItem[];
    expect(collectSubclassSpells(english, localized, 'pl').get('bless')).toEqual([
      { id: 'd', english: 'Monk: Way', label: 'Mnich: Way' },
      { id: 'f', english: 'Hexer: Gifted', label: 'Czarownica: Gifted' },
    ]);
  });
});
