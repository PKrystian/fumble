import { describe, expect, it } from 'vitest';
import { localizeEntry, localizeItems } from './localize';
import type { ClassEntry, CompendiumEntryBase, ItemEntry, MonsterEntry } from './types';

function makeEntry(id: string, name: string): CompendiumEntryBase {
  return { id, name, source: 'XPHB', srd: true };
}

describe('localizeEntry', () => {
  it('preserves structural fields and original facet values', () => {
    const entry = {
      ...makeEntry('life', 'Fighter'),
      collection: 'lifeClass',
      data: { type: 'D', level: 'I', entries: ['Text'] },
      size: 'Medium',
      creatureType: 'Humanoid',
    };
    const result = localizeEntry(entry, {
      life: {
        id: 'wrong',
        source: 'wrong',
        collection: 'klasa',
        name: 'Wojownik',
        size: '',
        creatureType: '',
      },
    });
    expect(result).toMatchObject({
      id: 'life',
      source: 'XPHB',
      collection: 'lifeClass',
      size: 'Średni',
      creatureType: 'Humanoid',
      _filterData: { name: 'Fighter', size: 'Medium', data: { type: 'D', level: 'I' } },
    });
    expect(result._filterData?.data).not.toHaveProperty('entries');
  });
  it('inherits missing species mechanics from the same source only', () => {
    const base = {
      ...makeEntry('aasimar', 'Aasimar'),
      source: 'VGM',
      size: 'Medium',
      speed: '30 ft.',
      walkSpeed: 30,
      creatureType: 'Humanoid',
    };
    const recent = {
      ...base,
      id: 'aasimar-new',
      source: 'XPHB',
      size: 'Small or Medium',
    };
    const child = {
      ...base,
      id: 'protector',
      parentRace: 'Aasimar',
      size: '',
      speed: '',
      walkSpeed: 0,
      creatureType: '',
    };
    const orphan = { ...child, id: 'orphan', source: 'OTHER' };
    const own = { ...child, id: 'own', size: 'Small', speed: '20 ft.', walkSpeed: 20 };
    const result = localizeItems([recent, base, child, orphan, own], undefined);
    expect(result[2]).toMatchObject({
      size: 'Medium',
      speed: '30 ft.',
      walkSpeed: 30,
      creatureType: 'Humanoid',
    });
    expect(result[3]).toBe(orphan);
    expect(result[4]).toMatchObject({ size: 'Small', speed: '20 ft.', walkSpeed: 20 });
  });
  it('falls back to the English entry when there is no overlay', () => {
    const entry = makeEntry('blinded', 'Blinded');
    expect(localizeEntry(entry, undefined)).toBe(entry);
  });

  it('falls back to the English entry when the overlay has no matching id', () => {
    const entry = makeEntry('blinded', 'Blinded');
    expect(localizeEntry(entry, { deafened: { name: 'Ogłuchły' } })).toBe(entry);
  });

  it('overlays translated fields while keeping untranslated fields from English', () => {
    const entry = makeEntry('blinded', 'Blinded');
    const result = localizeEntry(entry, { blinded: { name: 'Oślepiony' } });
    expect(result.name).toBe('Oślepiony');
    expect(result.id).toBe('blinded');
    expect(result.source).toBe('XPHB');
  });

  it('repairs translated mechanical metadata against the English source', () => {
    const entry = {
      ...makeEntry('ghost', 'Ghost'),
      speed: '5 ft., fly 40 ft. (hover)',
      hp: '45 (10d8)',
      saves: 'Str +2, Con +3',
      skills: 'Insight +4',
      weight: '',
    };
    const result = localizeEntry(entry, {
      ghost: {
        speed: '5 stóp',
        hp: '32 (5d8 + 10)',
        saves: 'Sił +2, Kon +4',
        skills: 'Intuicja +3',
        weight: '65 funtów',
      },
    });
    expect(result).toMatchObject({
      speed: '5 stóp, lot 40 stóp (zawis)',
      hp: '45 (10d8)',
      saves: 'Sił +2, Kon +3',
      skills: 'Intuicja +4',
      weight: '',
    });
  });

  it('keeps English monster habitats for filters when overlays add markup', () => {
    const entry = {
      ...makeEntry('aarakocra', 'Aarakocra'),
      habitat: 'Mountain',
    } as MonsterEntry;
    const result = localizeEntry(entry, {
      aarakocra: {
        habitat: '{@filter Góry|bestiary|environment=mountain}',
      },
    });
    expect(result.habitat).toBe('{@filter Góry|bestiary|environment=mountain}');
    expect(result._englishHabitat).toBe('Mountain');
  });

  it('keeps English saving throws and prices next to translated ones', () => {
    const monster = localizeEntry(
      { ...makeEntry('ogre', 'Ogre'), saves: 'Str +6, Con +5' } as MonsterEntry,
      { ogre: { saves: 'Sił +6, Kon +5' } },
    );
    expect(monster._englishSaves).toBe('Str +6, Con +5');
    const item = localizeEntry(
      { ...makeEntry('rope', 'Rope'), value: '1 gp' } as unknown as ItemEntry,
      { rope: { value: '1 sz' } },
    );
    expect(item._englishValue).toBe('1 gp');
    const same = localizeEntry(
      { ...makeEntry('rope', 'Rope'), value: '1 gp' } as unknown as ItemEntry,
      { rope: { name: 'Lina' } },
    );
    expect(same).not.toHaveProperty('_englishValue');
  });

  it('merges localized variant fields without losing resolved base items', () => {
    const entry = {
      ...makeEntry('armor-variant', '+1 Armor'),
      variant: {
        inherits: { namePrefix: '+1 ' },
        baseItems: [{ name: 'Breastplate', source: 'XPHB' }],
      },
    };
    const result = localizeEntry(entry, {
      'armor-variant': {
        variant: { inherits: { namePrefix: '+1 ' } },
      },
    });
    expect(result.variant).toEqual({
      inherits: { namePrefix: '+1 ' },
      baseItems: [{ name: 'Breastplate', source: 'XPHB' }],
    });
  });

  it('does not record an English name for unchanged or non-string names', () => {
    const entry = makeEntry('blinded', 'Blinded');
    expect(localizeEntry(entry, { blinded: { name: 'Blinded' } }).englishName).toBe(
      undefined,
    );
    expect(localizeEntry(entry, { blinded: { name: 42 } }).englishName).toBe(undefined);
  });

  it('keeps subclass media when a localized class overlay replaces subclass text', () => {
    const entry = {
      ...makeEntry('monk', 'Monk'),
      subclasses: [
        {
          name: 'Warrior of Shadow',
          source: 'XPHB',
          image: 'classes/XPHB/Shadow Monk.webp',
          features: [],
        },
      ],
    } as unknown as ClassEntry;

    const result = localizeEntry(entry, {
      monk: {
        name: 'Mnich',
        subclasses: [{ name: 'Wojownik Cienia', source: 'XPHB', features: [] }],
      },
    }) as ClassEntry;

    expect(result.subclasses[0]).toMatchObject({
      name: 'Wojownik Cienia',
      englishName: 'Warrior of Shadow',
      image: 'classes/XPHB/Shadow Monk.webp',
    });
  });

  it('matches translated subclasses with repeated sources in order', () => {
    const entry = {
      ...makeEntry('artificer', 'Artificer'),
      subclasses: [
        { name: 'Alchemist', source: 'EFA', features: [] },
        { name: 'Armorer', source: 'EFA', features: [] },
        { name: 'Artillerist', source: 'EFA', features: [] },
      ],
    } as unknown as ClassEntry;

    const result = localizeEntry(entry, {
      artificer: {
        name: 'Rzemieślnik',
        subclasses: [
          { name: 'Alchemik', source: 'EFA', features: [] },
          { name: 'Zbrojmistrz', source: 'EFA', features: [] },
          { name: 'Artylerzysta', source: 'EFA', features: [] },
        ],
      },
    }) as ClassEntry;

    expect(result.subclasses.map(({ name, englishName }) => [name, englishName])).toEqual(
      [
        ['Alchemik', 'Alchemist'],
        ['Zbrojmistrz', 'Armorer'],
        ['Artylerzysta', 'Artillerist'],
      ],
    );
  });

  it('uses English identity when translated subclasses are out of order', () => {
    const entry = {
      ...makeEntry('druid', 'Druid'),
      subclasses: [
        { name: 'Circle of Stars', source: 'XPHB', features: [] },
        { name: 'Circle of Wildfire', source: 'TCE', features: [] },
      ],
    } as unknown as ClassEntry;

    const result = localizeEntry(entry, {
      druid: {
        name: 'Druid',
        subclasses: [
          {
            name: 'Krąg Ognia Dzikiego',
            source: 'TCE',
            englishName: 'Circle of Wildfire',
            features: [],
          },
          {
            name: 'Krąg Gwiazd',
            source: 'XPHB',
            englishName: 'Circle of the Stars',
            features: [],
          },
        ],
      },
    }) as ClassEntry;

    expect(
      result.subclasses.map(({ name, source, englishName }) => [
        name,
        source,
        englishName,
      ]),
    ).toEqual([
      ['Krąg Ognia Dzikiego', 'TCE', 'Circle of Wildfire'],
      ['Krąg Gwiazd', 'XPHB', 'Circle of the Stars'],
    ]);
  });

  it('keeps spell subclass references as strings', () => {
    const entry = {
      ...makeEntry('alarm', 'Alarm'),
      subclasses: ['Bard: College of Lore', 'Wizard: Abjurer'],
    };
    const result = localizeEntry(entry, {
      alarm: {
        subclasses: ['Bard: Szkoła Wiedzy', 'Wizard: Abjurer'],
      },
    });

    expect(result.subclasses).toEqual(['Bard: Szkoła Wiedzy', 'Wizard: Abjurer']);
    expect(result.subclasses?.every((value) => typeof value === 'string')).toBe(true);
  });

  it('keeps English spell references for localized routes', () => {
    const entry = {
      ...makeEntry('alarm', 'Alarm'),
      classes: ['Wizard'],
      subclasses: ['Sorcerer: Clockwork Soul'],
    };
    const result = localizeEntry(entry, {
      alarm: {
        classes: ['Czarodziej'],
        subclasses: ['Czarodziej: Mechaniczna Dusza'],
      },
    });

    expect(result).toMatchObject({
      classes: ['Czarodziej'],
      subclasses: ['Czarodziej: Mechaniczna Dusza'],
      _englishClasses: ['Wizard'],
      _englishSubclasses: ['Sorcerer: Clockwork Soul'],
    });
  });
});

describe('localizeItems', () => {
  it('returns the English list unchanged when there is no overlay', () => {
    const items = [makeEntry('blinded', 'Blinded'), makeEntry('deafened', 'Deafened')];
    expect(localizeItems(items, undefined)).toBe(items);
  });

  it('translates only the entries present in a partial overlay', () => {
    const items = [makeEntry('blinded', 'Blinded'), makeEntry('deafened', 'Deafened')];
    const result = localizeItems(items, { blinded: { name: 'Oślepiony' } });
    expect(result[0]!.name).toBe('Oślepiony');
    expect(result[1]!.name).toBe('Deafened');
  });
});

describe('localized magic item variants', () => {
  it('fills the bonus of the variant in translated text', () => {
    const item = {
      id: 'plus-one',
      name: '+1 Weapon',
      source: 'XDMG',
      srd: true,
      entries: ['You have a +1 bonus.'],
      variant: { inherits: { bonusWeapon: '+1' } },
    };
    const [localized] = localizeItems([item], {
      'plus-one': { entries: ['Masz premi\u0119 {=bonusWeapon}.'] },
    });
    expect(localized!.entries).toEqual(['Masz premi\u0119 +1.']);
  });
});
