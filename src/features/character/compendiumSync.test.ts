import { describe, expect, it } from 'vitest';
import type {
  BackgroundEntry,
  ClassEntry,
  ClassSubclass,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import { createCharacter, type Character } from './model';
import { entriesToPlainText } from '@/features/compendium/plainText';
import {
  collectGrantedSpellSlugs,
  findSubclass,
  findSubclassPair,
  hitPointBonus,
  multiclassGains,
  spellLands,
  subclassKey,
  syncClassFeatures,
  type ProficiencyLabel,
} from './compendiumSync';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return { ...createCharacter('Tester'), ...overrides };
}

function makeClass(overrides: Partial<ClassEntry> = {}): ClassEntry {
  return {
    id: 'fighter',
    name: 'Fighter',
    source: 'XPHB',
    srd: true,
    hitDie: 'd10',
    primaryAbility: 'Strength or Dexterity',
    savingThrows: 'Strength, Constitution',
    proficiencies: '',
    armorProficiencies: 'Light, Medium, Heavy, Shield',
    weaponProficiencies: 'Simple, Martial',
    toolProficiencies: '',
    subclassTitle: 'Subclass',
    table: { headers: [], rows: [] },
    features: [],
    subclasses: [],
    ...overrides,
  };
}

function makeSpecies(overrides: Partial<SpeciesEntry> = {}): SpeciesEntry {
  return {
    id: 'elf',
    name: 'Elf',
    source: 'XPHB',
    srd: true,
    size: 'Medium',
    speed: '30 ft.',
    walkSpeed: 30,
    flySpeed: 0,
    swimSpeed: 0,
    climbSpeed: 0,
    creatureType: 'Humanoid',
    parentRace: '',
    entries: [],
    ...overrides,
  };
}

function makeBackground(overrides: Partial<BackgroundEntry> = {}): BackgroundEntry {
  return {
    id: 'soldier',
    name: 'Soldier',
    source: 'XPHB',
    srd: true,
    abilityScores: '',
    skills: 'Athletics, Intimidation',
    tools: '',
    feat: '',
    entries: [],
    ...overrides,
  };
}

describe('syncClassFeatures', () => {
  it('builds automatic class, subclass, species and background features', () => {
    const cls = makeClass({
      features: [
        {
          level: 1,
          name: 'Training',
          entries: [
            'First paragraph.',
            {
              type: 'entries',
              name: 'Details',
              entries: ['Nested text.'],
            },
            {
              type: 'list',
              items: ['One', { type: 'item', name: 'Two', entry: 'Second item.' }],
            },
          ],
        },
        { level: 10, name: 'Future', entries: ['Not yet.'] },
      ],
    });
    const subclass = {
      name: 'Champion',
      source: 'XPHB',
      features: [
        { level: 3, name: 'Critical Hit', entries: ['Improved critical.'] },
        { level: 10, name: 'Future Critical', entries: ['Not yet.'] },
      ],
    } as ClassSubclass;
    const species = makeSpecies({ entries: ['Darkvision.'] });
    const background = makeBackground({
      feat: 'Alert',
      entries: ['Always ready.'],
    });
    const character = makeCharacter({
      level: 3,
      features: [
        { id: 'manual', name: 'Own Feature', source: '', notes: '' },
        { id: 'old-auto', name: 'Old', source: '', notes: '', auto: true },
      ],
    });

    const patch = syncClassFeatures(character, cls, subclass, species, background);
    expect(patch.hitDice).toBe('3d10');
    expect(patch.features?.map((feature) => feature.name)).toEqual([
      'Own Feature',
      'Training',
      'Critical Hit',
      'Elf',
      'Alert',
    ]);
    expect(
      patch.features?.find((feature) => feature.name === 'Training')?.notes,
    ).toContain('Nested text.');
  });

  it('recognizes one- and two-ability unarmored defense formulas', () => {
    const monk = makeClass({
      features: [
        {
          level: 1,
          name: 'Unarmored Defense',
          entries: [
            "While you aren't wearing armor or wielding a Shield, your Armor Class equals 10 plus your Dexterity and your Wisdom modifiers.",
          ],
        },
      ],
    });
    expect(
      syncClassFeatures(makeCharacter(), monk, undefined, undefined, undefined)
        .unarmoredDefense,
    ).toMatchObject({
      base: 10,
      abilities: ['dex', 'wis'],
      allowShield: false,
    });

    const barbarian = makeClass({
      features: [
        {
          level: 1,
          name: 'Natural Guard',
          entries: [
            'Your Armor Class equals 12 plus your Constitution modifier. You can use a Shield and still gain this benefit.',
          ],
        },
      ],
    });
    expect(
      syncClassFeatures(makeCharacter(), barbarian, undefined, undefined, undefined)
        .unarmoredDefense,
    ).toMatchObject({
      base: 12,
      abilities: ['con'],
      allowShield: true,
    });
  });

  it('overwrites armor and weapon proficiencies from the class', () => {
    const character = makeCharacter({ armorProficiencies: 'stale text' });
    const patch = syncClassFeatures(
      character,
      makeClass(),
      undefined,
      undefined,
      undefined,
    );
    expect(patch.armorProficiencies).toBe('Light, Medium, Heavy, Shield');
    expect(patch.weaponProficiencies).toBe('Simple, Martial');
  });

  it('combines class and background tool proficiencies', () => {
    const character = makeCharacter();
    const cls = makeClass({ toolProficiencies: "Thieves' Tools" });
    const background = makeBackground({ tools: 'Gaming Set' });
    const patch = syncClassFeatures(character, cls, undefined, undefined, background);
    expect(patch.toolProficiencies).toBe("Thieves' Tools, Gaming Set");
  });

  it('compares whole proficiency names when it merges them', () => {
    const picked = (tools: string[], weaponNames: string[]) =>
      makeCharacter({
        features: [
          {
            id: 'p',
            name: 'Tools',
            source: '',
            notes: '',
            grants: { tools, weaponNames },
          },
        ],
      });
    const patch = syncClassFeatures(
      picked(['Lute', 'Flute'], ['Hand Crossbow', 'martial']),
      makeClass({
        toolProficiencies: 'Flute',
        weaponProficiencies: 'Simple, Martial weapons; Crossbow, Hand',
      }),
      undefined,
      undefined,
      undefined,
    );
    expect(patch.toolProficiencies).toBe('Flute, Lute');
    expect(patch.weaponProficiencies).toBe(
      'Simple, Martial weapons; Crossbow, Hand, Hand Crossbow',
    );
  });

  it('leaves out placeholder features', () => {
    const feature = (name: string, level: number) => ({ name, level, entries: [] });
    const features = [
      feature('Subclass Feature', 3),
      feature('Ability Score Improvement', 4),
      feature('Ability Score Improvement', 6),
      feature('Extra Attack', 5),
    ];
    const cls = makeClass({ features });
    const names = (extra: Character['features']) =>
      syncClassFeatures(
        makeCharacter({ level: 6, features: extra }),
        cls,
        undefined,
        undefined,
        undefined,
      ).features!.flatMap((item) => (item.auto ? [item.source] : []));
    expect(names([])).toEqual(['Fighter 4', 'Fighter 6', 'Fighter 5']);
    expect(
      names([
        { id: 'a', name: 'Alert', source: 'Fighter 4', notes: '', featId: 'alert' },
        { id: 'b', name: 'Ability Score Improvement', source: 'Fighter 6', notes: '' },
        { id: 'c', name: 'Own note', source: 'Fighter 5', notes: '' },
      ]),
    ).toEqual(['Fighter 5']);
  });

  it('syncs walk/fly/swim/climb speed from the species', () => {
    const character = makeCharacter();
    const species = makeSpecies({ walkSpeed: 30, flySpeed: 30 });
    const patch = syncClassFeatures(character, undefined, undefined, species, undefined);
    expect(patch.speed).toEqual({ walk: 30, fly: 30, swim: 0, climb: 0 });
  });

  it('adds background skills without dropping manually-picked class skills', () => {
    const character = makeCharacter({ skillProficiencies: ['stealth'] });
    const background = makeBackground({ skills: 'Athletics, Intimidation' });
    const patch = syncClassFeatures(
      character,
      undefined,
      undefined,
      undefined,
      background,
    );
    expect(patch.skillProficiencies).toEqual(
      expect.arrayContaining(['stealth', 'athletics', 'intimidation']),
    );
    expect(patch.skillProficiencies).toHaveLength(3);
  });

  it('ignores "choose" phrasing rather than mis-adding it as a skill', () => {
    const character = makeCharacter();
    const background = makeBackground({ skills: 'choose 2 from Arcana, History' });
    const patch = syncClassFeatures(
      character,
      undefined,
      undefined,
      undefined,
      background,
    );
    expect(patch.skillProficiencies).toEqual([]);
  });

  it('returns only manual features when no compendium entries are selected', () => {
    const character = makeCharacter({
      features: [
        { id: 'manual', name: 'Manual', source: '', notes: '' },
        { id: 'auto', name: 'Old', source: '', notes: '', auto: true },
      ],
    });
    const patch = syncClassFeatures(
      character,
      undefined,
      undefined,
      undefined,
      undefined,
    );
    expect(patch.features).toEqual([character.features[0]]);
    expect(patch.toolProficiencies).toBeUndefined();
    expect(patch.speed).toBeUndefined();
    expect(patch.unarmoredDefense).toBeNull();
  });

  it('handles named entry nodes, empty tools and unknown skill names', () => {
    const cls = makeClass({
      toolProficiencies: '',
      savingThrows: 'Unknown',
      features: [
        {
          level: 1,
          name: 'Named',
          entries: [
            {
              type: 'entries',
              name: '{@b Heading}',
              entries: [],
            },
          ],
        },
      ],
    });
    const background = makeBackground({
      skills: 'Athletics, Unknown, ,',
      tools: '',
    });
    const patch = syncClassFeatures(
      makeCharacter(),
      cls,
      undefined,
      undefined,
      background,
    );
    expect(patch.features?.[0]?.notes).toBe('Heading');
    expect(patch.toolProficiencies).toBe('');
    expect(patch.savingThrowProficiencies).toBeUndefined();
    expect(patch.skillProficiencies).toEqual(['athletics']);
  });

  it('falls back to valid subclass unarmored defense', () => {
    const cls = makeClass({
      features: [
        {
          level: 2,
          name: 'Future Defense',
          entries: ['Your Armor Class equals 10 plus your Dexterity modifier.'],
        },
        {
          level: 1,
          name: 'Invalid Defense',
          entries: ['Your Armor Class equals 10 plus your Luck modifier.'],
        },
      ],
    });
    const subclass = {
      name: 'Guard',
      source: 'HB',
      features: [
        {
          level: 1,
          name: 'Guarded',
          entries: ['Your Armor Class equals 11 plus your Wisdom modifier.'],
        },
      ],
    } as ClassSubclass;
    const patch = syncClassFeatures(
      makeCharacter(),
      cls,
      subclass,
      undefined,
      undefined,
      { subclass },
    );
    expect(patch.unarmoredDefense).toMatchObject({
      base: 11,
      abilities: ['wis'],
      source: 'Guarded',
    });
  });
});

describe('subclass lookup', () => {
  const oldSubclass = { name: 'Evoker', source: 'PHB', features: [] };
  const newSubclass = { name: 'Evoker', source: 'XPHB', features: [] };
  const localized = makeClass({
    subclasses: [oldSubclass, newSubclass],
  });

  it('finds subclasses by composite key or legacy name', () => {
    expect(subclassKey(newSubclass)).toBe('Evoker|XPHB');
    expect(findSubclass(localized, 'evoker|xphb')).toBe(newSubclass);
    expect(findSubclass(localized, 'Evoker')).toBe(oldSubclass);
    expect(findSubclass(undefined, 'Evoker')).toBeUndefined();
    const hexblade = { ...oldSubclass, name: 'The Hexblade', source: 'XGE' };
    const warlock = makeClass({ subclasses: [hexblade] });
    expect(findSubclass(warlock, 'Sze\u015bcioostrze|XGE')).toBe(hexblade);
    expect(findSubclass(localized, ' ')).toBeUndefined();
  });

  it('finds campaign subclasses by id or by a name with a source tag', () => {
    const oath = { id: 'paladin-oathbreaker-ua', name: 'Wiarołomca', source: 'UA10' };
    const cls = makeClass({ subclasses: [{ ...oath, features: [] }] });
    expect(findSubclass(cls, ' paladin-oathbreaker-ua ')?.name).toBe('Wiarołomca');
    expect(findSubclass(cls, 'Wiarołomca (UA)')?.id).toBe(oath.id);
    expect(findSubclass(cls, 'Oathkeeper (UA)')).toBeUndefined();
    expect(findSubclass(cls, 'Oathkeeper')).toBeUndefined();
    expect(findSubclass(cls, '(UA)')).toBeUndefined();
  });

  it('finds translated subclasses by their English key or name', () => {
    const translated = {
      name: 'Ewokator',
      englishName: 'Evoker',
      source: 'XPHB',
      features: [],
    };
    const polish = makeClass({ subclasses: [oldSubclass, translated] });
    expect(findSubclass(polish, 'Evoker|XPHB')).toBe(translated);
    expect(findSubclass(polish, 'Ewokator|XPHB')).toBe(translated);
    expect(findSubclass(makeClass({ subclasses: [translated] }), 'evoker')).toBe(
      translated,
    );
    expect(findSubclass(polish, 'Missing|XPHB')).toBeUndefined();
  });

  it('pairs localized and English subclasses by index or source', () => {
    const english = makeClass({
      subclasses: [
        { name: 'Evocation', source: 'PHB', features: [] },
        { name: 'Evocation', source: 'XPHB', features: [] },
      ],
    });
    expect(findSubclassPair({ localized, english }, 'Evoker|XPHB').english?.source).toBe(
      'XPHB',
    );

    const mismatched = makeClass({
      subclasses: [{ name: 'Evocation', source: 'XPHB', features: [] }],
    });
    expect(
      findSubclassPair({ localized, english: mismatched }, 'Evoker|XPHB').english?.source,
    ).toBe('XPHB');
    expect(findSubclassPair({ localized, english }, 'Unknown')).toEqual({
      localized: undefined,
      english: undefined,
    });
    expect(findSubclassPair({ localized, english: undefined }, 'Evoker|XPHB')).toEqual({
      localized: newSubclass,
      english: undefined,
    });
  });
});

function makeSpellIndex(): Map<string, SpellEntry> {
  const spell = (id: string, name: string, level: number) =>
    [id, { id, name, level } as SpellEntry] as const;
  return new Map([
    spell('sanctuary', 'Azyl', 1),
    spell('sleep', 'Sen', 1),
    spell('calm-emotions', 'Uspokojenie Emocji', 2),
    spell('counterspell', 'Kontrzaklęcie', 3),
    spell('divine-smite', 'Boskie Uderzenie', 1),
  ]);
}

const oathSpellTable = {
  type: 'table',
  caption: 'Oath of Redemption Spells',
  colLabels: ['Paladin Level', 'Spells'],
  rows: [
    ['3rd', '{@spell sanctuary}, {@spell sleep}'],
    ['5th', '{@spell calm emotions}'],
    ['9th', '{@spell counterspell}'],
  ],
};

function makeSubclass(): ClassSubclass {
  return {
    name: 'Oath of Redemption',
    source: 'XGE',
    features: [{ level: 3, name: 'Oath Spells', entries: [oathSpellTable] }],
  } as unknown as ClassSubclass;
}

describe('granted spells', () => {
  const spellIndex = makeSpellIndex();

  it('adds subclass spells up to the character level and no further', () => {
    const character = makeCharacter({ level: 5 });
    const patch = syncClassFeatures(
      character,
      makeClass(),
      makeSubclass(),
      undefined,
      undefined,
      { subclass: makeSubclass(), spellIndex },
    );

    const names = (patch.spells ?? []).map((s) => s.name);
    expect(names).toEqual(['Azyl', 'Sen', 'Uspokojenie Emocji']);
    expect(names).not.toContain('Kontrzaklęcie');
    expect(patch.spells?.every((s) => s.prepared && s.auto)).toBe(true);
  });

  it('grants only the spells of the chosen land', () => {
    const table = (caption: string, spell: string) => ({
      type: 'table' as const,
      caption,
      colLabels: ['Druid Level', 'Circle Spells'],
      rows: [['3rd', `{@spell ${spell}}`]],
    });
    const land = {
      ...makeSubclass(),
      features: [
        {
          name: 'Circle of the Land',
          level: 3,
          entries: [
            {
              type: 'entries' as const,
              name: 'Circle Spells',
              entries: [table('Arid Land', 'sleep'), table('Polar Land', 'counterspell')],
            },
          ],
        },
      ],
    };
    const spells = (circleLand?: string) =>
      syncClassFeatures(
        makeCharacter({ level: 5, ...(circleLand ? { circleLand } : {}) }),
        makeClass(),
        land,
        undefined,
        undefined,
        { subclass: land, spellIndex },
      ).spells!.map((spell) => spell.name);
    expect(spellLands(land.features, 5)).toEqual(['Arid Land', 'Polar Land']);
    expect(spellLands(land.features, 2)).toEqual([]);
    expect(spellLands(undefined, 5)).toEqual([]);
    expect(spells()).toEqual([]);
    expect(spells('Arid Land')).toEqual(['Sen']);
    expect(spells('Polar Land')).toEqual(['Kontrzaklęcie']);
  });

  it('reads lists of spells that a feature keeps prepared', () => {
    expect(
      collectGrantedSpellSlugs(
        [
          {
            name: 'Star Map',
            level: 3,
            entries: [
              'While holding the map, you have the {@spell Guidance|XPHB} and {@spell Guiding Bolt|XPHB} spells prepared.',
            ],
          },
        ],
        3,
      ),
    ).toEqual(['guidance', 'guiding-bolt']);
  });

  it('unlocks higher-level rows as the character levels up', () => {
    const character = makeCharacter({ level: 9 });
    const patch = syncClassFeatures(
      character,
      makeClass(),
      makeSubclass(),
      undefined,
      undefined,
      { subclass: makeSubclass(), spellIndex },
    );
    expect((patch.spells ?? []).map((s) => s.name)).toContain('Kontrzaklęcie');
  });

  it('picks up "always have prepared" spells from class prose', () => {
    const cls = makeClass({
      features: [
        {
          level: 2,
          name: "Paladin's Smite",
          entries: ['You always have the {@spell Divine Smite|XPHB} spell prepared.'],
        },
      ],
    } as Partial<ClassEntry>);
    const patch = syncClassFeatures(
      makeCharacter({ level: 2 }),
      cls,
      undefined,
      undefined,
      undefined,
      { cls: { ...cls, name: 'English name' }, spellIndex },
    );
    expect((patch.spells ?? []).map((s) => [s.name, s.source])).toEqual([
      ['Boskie Uderzenie', cls.name],
    ]);
  });

  it('keeps manually added spells and does not duplicate a granted one', () => {
    const character = makeCharacter({
      level: 5,
      spells: [
        { id: 'm1', name: 'Own Pick', level: 1, prepared: false },
        { id: 'm2', name: 'Azyl', level: 1, prepared: true },
      ],
    });
    const patch = syncClassFeatures(
      character,
      makeClass(),
      makeSubclass(),
      undefined,
      undefined,
      { subclass: makeSubclass(), spellIndex },
    );

    const names = (patch.spells ?? []).map((s) => s.name);
    expect(names.filter((n) => n === 'Azyl')).toHaveLength(1);
    expect(names).toContain('Own Pick');
    expect(patch.spells?.find((s) => s.name === 'Own Pick')?.auto).toBeUndefined();
  });

  it('parses saving throws from the English entry even when the sheet is localized', () => {
    const localized = makeClass({ savingThrows: 'Mądrość, Charyzma' });
    const english = makeClass({ savingThrows: 'Wisdom, Charisma' });
    const patch = syncClassFeatures(
      makeCharacter(),
      localized,
      undefined,
      undefined,
      undefined,
      { cls: english },
    );
    expect(patch.savingThrowProficiencies).toEqual(['wis', 'cha']);
  });

  it('handles irregular spell tables, nested entries and duplicate grants', () => {
    const cls = makeClass({
      features: [
        {
          level: 1,
          name: 'Granted',
          entries: [
            {
              type: 'table',
              colLabels: ['Level', 'Feature'],
              rows: [['1st', '{@spell sleep}']],
            },
            {
              type: 'entries',
              entries: [
                'You always have {@spell Sleep|XPHB} prepared.',
                'You always have {@spell Sleep|XPHB} prepared.',
                {
                  type: 'table',
                  rows: [],
                },
                {
                  type: 'table',
                  colLabels: ['Spells'],
                  rows: [
                    [],
                    ['', '{@spell sanctuary}'],
                    ['9th', '{@spell counterspell}'],
                    ['1st', '{@spell missing spell}'],
                    ['1st', 'No spell here'],
                  ],
                },
              ],
            },
          ],
        },
        {
          level: 10,
          name: 'Future',
          entries: ['You always have {@spell counterspell} prepared.'],
        },
      ],
    });
    const patch = syncClassFeatures(
      makeCharacter({
        spells: [
          { id: 'old', name: 'Old automatic', level: 1, prepared: true, auto: true },
        ],
      }),
      cls,
      undefined,
      undefined,
      undefined,
      { cls, spellIndex },
    );
    expect(patch.spells?.map((spell) => spell.name)).toEqual(['Sen', 'Azyl']);
  });

  it('does not rebuild spells without a populated index or selected class', () => {
    const character = makeCharacter();
    expect(
      syncClassFeatures(character, makeClass(), undefined, undefined, undefined, {
        spellIndex: new Map(),
      }).spells,
    ).toBeUndefined();
    expect(
      syncClassFeatures(character, undefined, undefined, undefined, undefined, {
        spellIndex,
      }).spells,
    ).toBeUndefined();
  });

  it('deduplicates table grants and reads a mechanics-only subclass', () => {
    const cls = makeClass({
      features: [
        {
          level: 1,
          name: 'Repeated',
          entries: [
            {
              type: 'table',
              colLabels: ['Level', 'Spells'],
              rows: [
                ['1st', '{@spell sleep}'],
                ['1st', '{@spell sleep}'],
              ],
            },
          ],
        },
      ],
    });
    const subclass = makeSubclass();
    const patch = syncClassFeatures(
      makeCharacter({ level: 5 }),
      cls,
      undefined,
      undefined,
      undefined,
      { cls, subclass, spellIndex },
    );

    expect(patch.spells?.filter((spell) => spell.name === 'Sen')).toHaveLength(1);
    expect(patch.spells?.some((spell) => spell.source === subclass.name)).toBe(true);
  });
});

describe('multiclass synchronization', () => {
  const labels = {
    light: 'Light',
    medium: 'Medium',
    heavy: 'Heavy',
    shields: 'Shield',
    simple: 'Simple',
    martial: 'Martial',
    shortswords: 'Shortsword',
    thievesTools: "Thieves' Tools",
    tinkersTools: "Tinker's Tools",
  } as Record<ProficiencyLabel, string>;
  const wizard = makeClass({
    id: 'wizard',
    name: 'Wizard',
    hitDie: 'd6',
    savingThrows: 'Intelligence, Wisdom',
    armorProficiencies: '',
    weaponProficiencies: 'Simple',
    features: [
      { level: 1, name: 'Spellcasting', entries: [] },
      { level: 3, name: 'Later', entries: [] },
    ],
  });
  const rogue = {
    level: 1,
    cls: makeClass({
      id: 'rogue',
      name: 'Łotrzyk',
      hitDie: 'd8',
      features: [{ level: 1, name: 'Atak z ukrycia', entries: [] }],
    }),
    subclass: undefined,
    english: makeClass({ id: 'rogue', name: 'Rogue', hitDie: 'd8' }),
    englishSubclass: {
      name: 'Arcane Trickster',
      source: 'XPHB',
      features: [
        {
          level: 1,
          name: 'Magic',
          entries: ['You always have the {@spell counterspell} spell prepared.'],
        },
      ],
    } as unknown as ClassSubclass,
  };
  const paladin = {
    level: 3,
    cls: makeClass({
      id: 'paladin',
      name: 'Paladin',
      source: 'PHB',
      hitDie: 'd10',
      features: [
        {
          level: 1,
          name: 'Unarmored Defense',
          entries: [
            'Your Armor Class equals 10 plus your Dexterity and your Constitution modifiers.',
          ],
        },
      ],
    }),
    subclass: makeSubclass(),
  };
  const monk = {
    level: 1,
    cls: makeClass({
      id: 'monk',
      name: 'Monk',
      hitDie: 'd8',
      features: [
        {
          level: 1,
          name: 'Calm',
          entries: ['You always have the {@spell sanctuary} spell prepared.'],
        },
      ],
    }),
    subclass: undefined,
  };
  const character = makeCharacter({
    level: 7,
    multiclass: [
      { id: 'r', className: 'rogue', subclass: '', level: 1 },
      { id: 'p', className: 'paladin', subclass: '', level: 3 },
      { id: 'm', className: 'monk', subclass: '', level: 1 },
    ],
  });

  it('adds features, hit dice, proficiencies and spells from every class', () => {
    const patch = syncClassFeatures(character, wizard, undefined, undefined, undefined, {
      spellIndex: makeSpellIndex(),
      proficiencyLabels: labels,
      multiclass: [
        rogue,
        paladin,
        monk,
        { level: 2, cls: undefined, subclass: undefined },
      ],
    });
    expect(patch.features?.map((feature) => [feature.name, feature.source])).toEqual([
      ['Spellcasting', 'Wizard 1'],
      ['Atak z ukrycia', 'Łotrzyk 1'],
      ['Unarmored Defense', 'Paladin 1'],
      ['Oath Spells', 'Oath of Redemption 3'],
      ['Calm', 'Monk 1'],
    ]);
    expect(patch.hitDice).toBe('2d6 + 2d8 + 3d10');
    expect(patch.savingThrowProficiencies).toEqual(['int', 'wis']);
    expect(patch.armorProficiencies).toBe('Light, Medium, Shield');
    expect(patch.weaponProficiencies).toBe('Simple, Martial');
    expect(patch.toolProficiencies).toBe("Thieves' Tools");
    expect(patch.unarmoredDefense).toMatchObject({ base: 10, abilities: ['dex', 'con'] });
    expect(patch.spells?.map((spell) => [spell.name, spell.source])).toEqual([
      ['Kontrzaklęcie', 'Arcane Trickster'],
      ['Azyl', 'Oath of Redemption'],
      ['Sen', 'Oath of Redemption'],
    ]);
  });

  it('keeps class proficiencies without labels and ignores tools without a class', () => {
    const patch = syncClassFeatures(character, wizard, undefined, undefined, undefined, {
      multiclass: [rogue],
    });
    expect(patch.armorProficiencies).toBe('');
    expect(patch.weaponProficiencies).toBe('Simple');
    const noClass = syncClassFeatures(
      character,
      undefined,
      undefined,
      undefined,
      { tools: 'Lute' } as BackgroundEntry,
      { proficiencyLabels: labels, multiclass: [rogue] },
    );
    expect(noClass.toolProficiencies).toBe('Lute');
    expect(noClass.hitDice).toBeUndefined();
  });

  it('adds armor and weapon training from order choices', () => {
    const druid = makeClass({
      id: 'druid',
      name: 'Druid',
      hitDie: 'd8',
      armorProficiencies: 'Light, Shield',
      weaponProficiencies: 'Simple',
    });
    const warden = makeCharacter({
      level: 1,
      features: [
        {
          id: 'o',
          name: 'Primal Order: Warden',
          source: 'Druid',
          notes: '',
          grants: { armor: ['medium', 'heavy'], weapons: ['martial'] },
        },
        { id: 'p', name: 'Plain', source: 'Druid', notes: '' },
      ],
    });
    const patch = syncClassFeatures(warden, druid, undefined, undefined, undefined, {
      proficiencyLabels: labels,
    });
    expect(patch.armorProficiencies).toBe('Light, Shield, Medium, Heavy');
    expect(patch.weaponProficiencies).toBe('Simple, Martial');
    const elf = makeCharacter({
      features: [
        {
          id: 'e',
          name: 'Proficiencies',
          source: 'Elf',
          notes: '',
          grants: {
            weaponNames: ['Longsword', 'simple'],
            tools: ['Dice Set', 'Dice Set'],
          },
        },
      ],
    });
    const named = syncClassFeatures(elf, druid, undefined, undefined, undefined, {
      proficiencyLabels: labels,
    });
    expect(named.weaponProficiencies).toBe('Simple, Longsword');
    expect(named.toolProficiencies).toBe('Dice Set');
    expect(patch.features?.map((feature) => feature.name)).toContain(
      'Primal Order: Warden',
    );
  });

  it('knows what each class grants by edition', () => {
    expect(multiclassGains(undefined)).toEqual({});
    expect(multiclassGains(makeClass({ name: 'Psion' }))).toEqual({});
    expect(
      multiclassGains(makeClass({ name: 'Wojownik', englishName: 'Fighter' })),
    ).toEqual({ armor: ['light', 'medium', 'shields'], weapons: ['martial'] });
    expect(multiclassGains(makeClass({ name: 'Bard', source: 'PHB' }))).toEqual({
      armor: ['light'],
    });
  });
});

describe('hit point and armor features', () => {
  it('reads list items into plain text', () => {
    expect(
      entriesToPlainText([
        {
          type: 'list',
          items: ['First {@skill Nature|XPHB}', { type: 'item', entry: 'Second' }],
        },
      ]),
    ).toBe('First Nature\n\nSecond');
  });

  it('reads hit point maximum increases', () => {
    expect(
      hitPointBonus(
        'Your Hit Point maximum increases by 3, and it increases by 1 whenever you gain another Sorcerer level.',
        3,
        7,
      ),
    ).toBe(7);
    expect(
      hitPointBonus(
        'At 1st level, your hit point maximum increases by 1 and increases by 1 again whenever you gain a level in this class.',
        1,
        4,
      ),
    ).toBe(4);
    expect(
      hitPointBonus(
        'Your hit point maximum increases by 2, and it increases by 2 every time you gain a level.',
        1,
        3,
      ),
    ).toBe(6);
    expect(
      hitPointBonus(
        'Your Hit Point maximum increases by 2, and each time you gain a level in the witch class your Hit Point maximum increases by an additional 1 Hit Point.',
        3,
        5,
      ),
    ).toBe(4);
    expect(hitPointBonus('Your Speed increases by 10 feet.', 1, 5)).toBeNull();
  });

  const gift = (name: string) => ({
    level: 3,
    name,
    entries: [
      {
        type: 'list',
        items: [
          "While you aren't wearing Medium or Heavy armor or wielding a Shield, your base Armor Class equals 10 plus your Dexterity and Wisdom modifiers.",
          'Your Hit Point maximum increases by 2, and each time you gain a level in the witch class your Hit Point maximum increases by an additional 1 Hit Point.',
        ],
      },
    ],
  });
  const englishCoven = {
    name: 'Coven of the Claw',
    source: 'Fumble',
    features: [gift('Crimson Gift')],
  } as unknown as ClassSubclass;
  const localCoven = {
    name: 'Sabat Szponu',
    source: 'Fumble',
    features: [gift('Karmazynowy Dar')],
  } as unknown as ClassSubclass;
  const witch = makeClass({
    id: 'witch',
    name: 'Wiedźma',
    hitDie: 'd8',
    armorProficiencies: '',
  });

  it('gives a coven witch her armor class and hit points in her language', () => {
    const character = makeCharacter({
      className: 'witch',
      level: 5,
      hp: { current: 30, max: 30, temp: 0 },
    });
    const patch = syncClassFeatures(character, witch, localCoven, undefined, undefined, {
      subclass: englishCoven,
    });
    expect(patch.unarmoredDefense).toEqual({
      base: 10,
      abilities: ['dex', 'wis'],
      allowShield: false,
      source: 'Karmazynowy Dar',
    });
    expect(patch.hp).toEqual({
      current: 34,
      max: 30,
      temp: 0,
      featureBonus: 4,
      featureSources: ['Karmazynowy Dar'],
    });
    expect(
      syncClassFeatures(
        { ...character, hp: patch.hp! },
        witch,
        localCoven,
        undefined,
        undefined,
        { subclass: englishCoven },
      ).hp,
    ).toBeUndefined();
  });

  it('names armor and hit point features in English when no translation lines up', () => {
    const character = makeCharacter({ className: 'witch', level: 3 });
    for (const local of [undefined, { ...localCoven, features: [] }]) {
      const patch = syncClassFeatures(character, witch, local, undefined, undefined, {
        subclass: englishCoven,
      });
      expect(patch.unarmoredDefense?.source).toBe('Crimson Gift');
      expect(patch.hp?.featureSources).toEqual(['Crimson Gift']);
    }
  });

  it('adds species and multiclass hit points', () => {
    const toughness = (name: string, text: string) =>
      makeSpecies({
        id: 'dwarf',
        name,
        entries: [{ type: 'entries', name, entries: [text] }, 'Plain text'],
      });
    const sorcerer = makeClass({
      id: 'sorcerer',
      name: 'Sorcerer',
      hitDie: 'd6',
      features: [
        {
          level: 1,
          name: 'Draconic Resilience',
          entries: [
            'Your hit point maximum increases by 1 and increases by 1 again whenever you gain a level in this class.',
          ],
        },
      ],
    });
    const patch = syncClassFeatures(
      makeCharacter({
        className: 'fighter',
        level: 3,
        multiclass: [{ id: 'm', className: 'sorcerer', subclass: '', level: 2 }],
      }),
      makeClass(),
      undefined,
      toughness('Krasnolud', 'Wytrzymałość'),
      undefined,
      {
        species: toughness(
          'Dwarven Toughness',
          'Your Hit Point maximum increases by 1, and it increases by 1 again whenever you gain a level.',
        ),
        multiclass: [{ level: 2, cls: sorcerer, subclass: undefined }],
      },
    );
    expect(patch.hp).toMatchObject({
      featureBonus: 5,
      featureSources: ['Draconic Resilience', 'Krasnolud'],
    });
  });

  it('adds hit points from feats and marks half proficiency', () => {
    const bard = makeClass({
      id: 'bard',
      name: 'Bard',
      source: 'XPHB',
      features: [{ level: 2, name: 'Jack of All Trades', entries: ['Half.'] }],
    });
    const feat = (featId: string) => ({
      id: featId,
      name: featId,
      source: '',
      notes: '',
      featId,
    });
    const patch = syncClassFeatures(
      makeCharacter({
        className: 'bard',
        level: 3,
        features: [feat('tough'), feat('boon-of-fortitude'), feat('alert')],
      }),
      bard,
      undefined,
      undefined,
      undefined,
    );
    expect(patch.hp).toMatchObject({
      featureBonus: 46,
      featureSources: ['tough', 'boon-of-fortitude'],
    });
    const jack = (source: string) =>
      syncClassFeatures(
        makeCharacter({ className: 'bard', level: 2 }),
        { ...bard, source },
        undefined,
        undefined,
        undefined,
      ).features!.find((feature) => feature.name === 'Jack of All Trades')!.grants;
    expect(jack('XPHB')).toEqual({ halfProficiency: 'skills' });
    expect(jack('PHB')).toEqual({ halfProficiency: 'checks' });
    expect(
      syncClassFeatures(
        makeCharacter({ level: 2, features: [feat('tough-phb')] }),
        undefined,
        undefined,
        undefined,
        undefined,
      ).hp,
    ).toMatchObject({ featureBonus: 4 });
  });

  it('uses the sheet language for sources and links the background feat', () => {
    const patch = syncClassFeatures(
      makeCharacter({ level: 1 }),
      undefined,
      undefined,
      makeSpecies(),
      makeBackground({ feat: 'Magic Initiate (Cleric)' }),
      { labels: { species: 'Gatunek', background: 'Pochodzenie' }, locale: 'pl' },
    );
    expect(patch.features!.map((feature) => feature.source)).toEqual(
      expect.arrayContaining(['Gatunek', 'Pochodzenie']),
    );
    expect(patch.features!.some((feature) => feature.featId === 'magic-initiate')).toBe(
      true,
    );
    const two = syncClassFeatures(
      makeCharacter({ level: 1 }),
      undefined,
      undefined,
      undefined,
      makeBackground({ feat: 'Alert, Tough' }),
    );
    expect(two.features!.some((feature) => feature.featId)).toBe(false);
  });

  it('replaces tool choices with the picked tools and keeps lineage speed', () => {
    const picked = (toolChoice: 'class' | 'background', tool: string) => ({
      id: tool,
      name: tool,
      source: '',
      notes: '',
      grants: { toolChoice, tools: [tool] },
    });
    const patch = syncClassFeatures(
      makeCharacter({
        className: 'bard',
        level: 1,
        features: [
          picked('class', 'Lute'),
          picked('background', 'Dice set'),
          { id: 'l', name: 'Wood Elf', source: '', notes: '', grants: { walkSpeed: 35 } },
        ],
      }),
      makeClass({
        id: 'bard',
        toolProficiencies: 'Choose 3 musical instruments, Forgery kit',
      }),
      undefined,
      makeSpecies({ walkSpeed: 30 }),
      makeBackground({ tools: 'Choose one gaming set' }),
    );
    expect(patch.toolProficiencies).toContain('Forgery kit');
    expect(patch.toolProficiencies).toContain('Lute');
    expect(patch.toolProficiencies).not.toMatch(/choose/i);
    expect(patch.speed).toMatchObject({ walk: 35 });
  });
});
