import { describe, expect, it } from 'vitest';
import { looks5etools, parse5etoolsHomebrew, SUPPORTED_KEYS } from './import5etools';

describe('5etools homebrew import', () => {
  it('recognizes supported documents and rejects unrelated JSON', () => {
    expect(looks5etools({ _meta: {} })).toBe(true);
    expect(looks5etools({ skill: [] })).toBe(true);
    expect(looks5etools({ notes: [] })).toBe(false);
    expect(looks5etools(null)).toBe(false);
  });

  it('imports valid entries while skipping unsupported and malformed data', () => {
    const result = parse5etoolsHomebrew({
      skill: [
        {
          name: 'Aethercraft',
          source: 'HB',
          ability: 'int',
          entries: ['Identify unstable magic.'],
        },
        { source: 'HB' },
        { name: 'Copied', source: 'HB', _copy: { name: 'Arcana', source: 'PHB' } },
      ],
      unknownCollection: [{ name: 'Unknown', source: 'HB' }],
    });

    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]).toMatchObject({
      category: 'skills',
      data: { name: 'Aethercraft', source: 'HB' },
    });
    expect(result.skipped).toEqual(['unknownCollection']);
  });

  it('routes every supported collection through its normalizer', () => {
    const document = Object.fromEntries(
      SUPPORTED_KEYS.map((key) => [
        key,
        [
          {
            name: `Test ${key}`,
            source: 'HB',
            entries: ['Description.'],
            type: 'Other',
            ability: 'int',
          },
        ],
      ]),
    );
    const result = parse5etoolsHomebrew(document);

    expect(result.skipped).toEqual([]);
    expect(result.entries.length).toBeGreaterThan(20);
    expect(result.entries.map((entry) => entry.category)).toEqual(
      expect.arrayContaining(['spells', 'items', 'bestiary', 'vehicles']),
    );
  });

  it('imports classes and standalone subclasses', () => {
    const classes = parse5etoolsHomebrew({
      class: [{ name: 'Scholar', source: 'HB', classFeatures: [] }],
      subclass: [
        {
          name: 'Archivist',
          shortName: 'Archivist',
          source: 'HB',
          className: 'Scholar',
          classSource: 'HB',
          subclassFeatures: [],
        },
      ],
    });
    expect(classes.entries[0]).toMatchObject({
      category: 'classes',
      data: { name: 'Scholar' },
    });

    const subclasses = parse5etoolsHomebrew({
      subclass: [
        {
          name: 'Archivist',
          shortName: 'Archivist',
          source: 'HB',
          className: 'Scholar',
          classSource: 'HB',
          subclassFeatures: [],
        },
      ],
    });
    expect(subclasses.subclasses[0]).toMatchObject({
      className: 'Scholar',
      subclass: { name: 'Archivist' },
    });
  });

  it('localizes generated fields for Polish imports', () => {
    const result = parse5etoolsHomebrew(
      {
        item: [
          {
            name: 'Heavy Test Armor',
            source: 'HB',
            type: 'HA',
            rarity: 'rare',
            entries: [],
          },
        ],
        monster: [
          {
            name: 'Test Dragon',
            source: 'HB',
            type: 'dragon',
            alignment: ['C', 'E'],
            languages: ['Common'],
            vulnerable: ['fire'],
            entries: [],
          },
        ],
      },
      'pl',
    );

    expect(result.entries).toMatchObject([
      { data: { type: 'Ciężki pancerz', rarity: 'Rzadka' } },
      {
        data: {
          alignment: 'Chaotyczny Zły',
          languages: 'Wspólny',
          vulnerabilities: 'ogień',
        },
      },
    ]);
  });
  it('reports malformed known collections while ignoring non-collection metadata', () => {
    const result = parse5etoolsHomebrew({
      spell: {},
      classFeature: 'invalid',
      subclass: [{ name: 'Missing parent' }],
      customMetadata: { name: 'Metadata' },
    });
    expect(result).toMatchObject({
      entries: [],
      subclasses: [],
      invalid: 3,
      unsupported: 0,
    });
  });

  it('keeps the classes of an imported spell in both languages', () => {
    const spell = {
      name: 'Ember',
      source: 'HB',
      level: 1,
      school: 'V',
      entries: ['Fire.'],
      classes: {
        fromClassList: [
          { name: 'Wizard', source: 'PHB' },
          { name: 'Gunslinger', source: 'HB' },
        ],
        fromClassListVariant: [{ name: 'sorcerer', source: 'TCE' }, null],
      },
    };
    const classesOf = (raw: object, locale: 'en' | 'pl') =>
      parse5etoolsHomebrew({ spell: [raw] }, locale).entries[0]!.data as {
        classes?: string[];
        _englishClasses?: string[];
      };
    expect(classesOf(spell, 'en')).toMatchObject({ classes: ['Sorcerer', 'Wizard'] });
    expect(classesOf(spell, 'en')).not.toHaveProperty('_englishClasses');
    expect(classesOf(spell, 'pl')).toMatchObject({
      classes: ['Zaklinacz', 'Czarodziej'],
      _englishClasses: ['Sorcerer', 'Wizard'],
    });
    expect(classesOf({ ...spell, classes: undefined }, 'en').classes ?? []).toEqual([]);
  });
});
