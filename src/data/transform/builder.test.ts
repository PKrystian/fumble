import { describe, expect, it } from 'vitest';
import {
  buildBuilderData,
  featPrerequisites,
  skillId,
  spellGrant,
  type BuilderSources,
} from './builder';

const lookup = (id: string, name: string, source = 'XPHB') => ({ id, name, source });

function sources(patch: Partial<BuilderSources>): BuilderSources {
  return {
    classes: [],
    backgrounds: [],
    races: [],
    items: [lookup('chain-mail', 'Chain Mail'), lookup('book', 'Book')],
    feats: [lookup('magic-initiate', 'Magic Initiate'), lookup('alert', 'Alert')],
    spells: [lookup('light', 'Light'), lookup('fire-bolt', 'Fire Bolt')],
    generated: {
      classes: [
        lookup('fighter', 'Fighter'),
        lookup('wizard', 'Wizard'),
        lookup('rogue', 'Rogue'),
      ],
      backgrounds: [
        lookup('acolyte', 'Acolyte'),
        lookup('guard', 'Guard'),
        lookup('sage', 'Sage'),
        lookup('hermit', 'Hermit'),
      ],
      species: [
        lookup('human', 'Human'),
        lookup('tiefling', 'Tiefling'),
        lookup('aasimar', 'Aasimar'),
        lookup('dwarf', 'Dwarf'),
        lookup('elf', 'Elf'),
      ],
    },
    ...patch,
  };
}

describe('character builder data', () => {
  it('maps skill names to sheet ids', () => {
    expect(skillId('animal handling')).toBe('animal-handling');
    expect(skillId('sleight of hand')).toBe('sleight-of-hand');
    expect(skillId('Arcana')).toBe('arcana');
  });

  it('reads 2024 classes', () => {
    const data = buildBuilderData(
      sources({
        classes: [
          {
            name: 'Fighter',
            source: 'XPHB',
            edition: 'one',
            startingProficiencies: {
              skills: [{ choose: { from: ['athletics', 'animal handling'], count: 2 } }],
            },
            startingEquipment: {
              defaultData: [
                {
                  A: [
                    { item: 'chain mail|xphb' },
                    { item: 'holy symbol|xphb', quantity: 2 },
                    { item: 'book|xphb', displayName: 'Book (Prayers)' },
                    {
                      item: 'gaming set|xphb',
                      displayName: 'Gaming Set (same as above)',
                    },
                    { equipmentType: 'weaponMartial' },
                    { value: 400 },
                  ],
                  b: [{ value: 15500 }, 'chain mail|xphb'],
                  note: [],
                },
              ],
            },
          },
          {
            name: 'Wizard',
            source: 'XPHB',
            edition: 'one',
            spellcastingAbility: 'int',
            cantripProgression: [3, 4],
            preparedSpellsProgression: [4, 5],
            startingProficiencies: { skills: [{ choose: { from: ['arcana'] } }] },
            startingEquipment: { defaultData: 'x' },
          },
          { name: 'Rogue', source: 'XPHB', edition: 'one' },
          { name: 'Fighter', source: 'PHB', edition: 'classic' },
          { name: 'Bard', source: 'XPHB', edition: 'one' },
        ],
      }),
    );
    expect(data.classes).toEqual({
      fighter: {
        skills: { count: 2, from: ['athletics', 'animal-handling'] },
        spellcastingAbility: null,
        cantrips: null,
        prepared: null,
        equipment: [
          {
            key: 'A',
            items: [
              { id: 'chain-mail', name: 'Chain Mail', quantity: 1 },
              {
                id: null,
                name: 'Holy Symbol',
                quantity: 2,
                choice: 'focusSpellcastingHoly',
              },
              { id: 'book', name: 'Book (Prayers)', quantity: 1 },
              { id: null, name: 'Gaming Set', quantity: 1, choice: 'setGaming' },
              { id: null, name: 'weaponMartial', quantity: 1, choice: 'weaponMartial' },
            ],
            gp: 4,
          },
          {
            key: 'B',
            items: [{ id: 'chain-mail', name: 'Chain Mail', quantity: 1 }],
            gp: 155,
          },
        ],
      },
      rogue: {
        skills: null,
        spellcastingAbility: null,
        cantrips: null,
        prepared: null,
        equipment: [],
      },
      wizard: {
        skills: { count: 1, from: ['arcana'] },
        spellcastingAbility: 'int',
        cantrips: [3, 4],
        prepared: [4, 5],
        equipment: [],
      },
    });
  });

  it('reads 2024 backgrounds', () => {
    const data = buildBuilderData(
      sources({
        backgrounds: [
          {
            name: 'Acolyte',
            source: 'XPHB',
            ability: [
              {
                choose: {
                  weighted: { from: ['int', 'wis', 'cha', 'luck'], weights: [2, 1] },
                },
              },
            ],
            feats: [{ 'magic initiate; cleric|xphb': true }],
            skillProficiencies: [{ insight: true, religion: true }],
            startingEquipment: [{ A: [{ item: 'book|xphb' }], B: [{ value: 5000 }] }],
          },
          {
            name: 'Guard',
            source: 'XPHB',
            ability: [{ str: 1 }, { choose: { weighted: { from: ['str'] } } }],
            feats: [{ alert: true }],
            startingEquipment: ['x'],
          },
          {
            name: 'Sage',
            source: 'XPHB',
            ability: [{ choose: { weighted: { from: ['int'] } } }],
          },
          {
            name: 'Hermit',
            source: 'XPHB',
            ability: ['x', { choose: { from: ['int'] } }],
          },
          { name: 'Noble', source: 'PHB' },
          {
            name: 'Farmer',
            source: 'XPHB',
            ability: [{ choose: { weighted: { from: ['con'] } } }],
          },
          {
            name: 'Acolyte',
            source: 'XPHB',
            ability: [{ choose: { weighted: { from: ['wis'] } } }],
            feats: [{ unknown: true }],
          },
        ],
      }),
    );
    expect(data.backgrounds.acolyte).toEqual({
      abilities: ['wis'],
      feat: null,
      featLabel: '',
      skills: [],
      equipment: [],
    });
    expect(data.backgrounds.hermit).toBeUndefined();
    expect(data.backgrounds.sage).toEqual({
      abilities: ['int'],
      feat: null,
      featLabel: '',
      skills: [],
      equipment: [],
    });
    expect(data.backgrounds.guard).toEqual({
      abilities: ['str'],
      feat: 'alert',
      featLabel: 'Alert',
      skills: [],
      equipment: [],
    });
    expect(
      buildBuilderData(
        sources({
          backgrounds: [
            {
              name: 'Acolyte',
              source: 'XPHB',
              ability: [{ choose: { weighted: { from: ['int', 'wis'] } } }],
              feats: [{ 'magic initiate; cleric|xphb': true }],
              skillProficiencies: [{ insight: true, 'sleight of hand': true }],
              startingEquipment: [{ A: [{ item: 'book|xphb' }], B: [{ value: 5000 }] }],
            },
          ],
        }),
      ).backgrounds.acolyte,
    ).toEqual({
      abilities: ['int', 'wis'],
      feat: 'magic-initiate',
      featLabel: 'Magic Initiate (Cleric)',
      skills: ['insight', 'sleight-of-hand'],
      equipment: [
        { key: 'A', items: [{ id: 'book', name: 'Book', quantity: 1 }], gp: 0 },
        { key: 'B', items: [], gp: 50 },
      ],
    });
  });

  it('reads species choices', () => {
    const data = buildBuilderData(
      sources({
        races: [
          {
            name: 'Human',
            source: 'XPHB',
            skillProficiencies: [{ any: 1 }],
            feats: [{ anyFromCategory: { category: ['O'], count: 1 } }],
          },
          {
            name: 'Tiefling',
            source: 'XPHB',
            additionalSpells: [
              {
                name: 'Infernal',
                known: { '1': ['fire bolt|xphb#c', 'missing|xphb', { x: 1 }] },
              },
              { name: 'Odd', known: { '1': { _: [] } } },
              { name: 'Plain' },
              'skip',
            ],
          },
          {
            name: 'Aasimar',
            source: 'XPHB',
            additionalSpells: [{ known: { '1': ['light|xphb#c'] } }],
          },
          {
            name: 'Dwarf',
            source: 'XPHB',
            feats: [{ anyFromCategory: { category: ['G'] } }],
            skillProficiencies: [{ insight: true }],
          },
          { name: 'Elf', source: 'XPHB', skillProficiencies: ['x'] },
          { name: 'Gnome', source: 'XPHB' },
        ],
      }),
    );
    expect(data.species).toEqual({
      human: {
        skills: { count: 1, from: null },
        originFeat: true,
        lineages: [],
        spells: [],
      },
      tiefling: {
        skills: null,
        originFeat: false,
        lineages: [
          { name: 'Infernal', spells: ['fire-bolt'] },
          { name: 'Odd', spells: [] },
          { name: 'Plain', spells: [] },
        ],
        spells: [],
      },
      aasimar: { skills: null, originFeat: false, lineages: [], spells: ['light'] },
    });
  });
});

describe('character builder lineages', () => {
  const data = (races: Record<string, unknown>[]) =>
    buildBuilderData(
      sources({
        races,
        spells: [
          lookup('light', 'Light'),
          lookup('minor-illusion', 'Minor Illusion'),
          lookup('mending', 'Mending'),
          lookup('prestidigitation', 'Prestidigitation'),
          lookup('druidcraft', 'Druidcraft'),
        ],
        generated: {
          classes: [],
          backgrounds: [],
          species: [
            lookup('gnome', 'Gnome'),
            lookup('elf', 'Elf'),
            lookup('dwarf', 'Dwarf'),
          ],
        },
      }),
    ).species;

  it('reads lineages from versions when the species has no named spell options', () => {
    const version = (name: string, known: string[]) => ({
      name: `Gnome; ${name} Lineage`,
      additionalSpells: [{ known: { '1': known } }],
    });
    expect(
      data([
        {
          name: 'Gnome',
          source: 'XPHB',
          _versions: [
            version('Forest Gnome', ['minor illusion|xphb#c']),
            version('Rock Gnome', ['mending|xphb#c', 'prestidigitation|xphb#c']),
          ],
        },
      ]).gnome,
    ).toEqual({
      skills: null,
      originFeat: false,
      lineages: [
        { name: 'Forest Gnome', spells: ['minor-illusion'] },
        { name: 'Rock Gnome', spells: ['mending', 'prestidigitation'] },
      ],
      spells: [],
    });
  });

  it('reads every version as a choice, with or without spells', () => {
    expect(
      data([
        {
          name: 'Dwarf',
          source: 'XPHB',
          _versions: [
            {
              name: 'Dwarf; A Ancestry',
              additionalSpells: [{ known: { '1': ['light|xphb'] } }],
            },
            { name: 'Dwarf; B' },
          ],
        },
      ]).dwarf?.lineages,
    ).toEqual([
      { name: 'A', spells: ['light'] },
      { name: 'B', spells: [] },
    ]);
  });

  it('gives the High Elf its default cantrip when the data only offers a choice', () => {
    expect(
      data([
        {
          name: 'Elf',
          source: 'XPHB',
          additionalSpells: [
            {
              name: 'High Elf',
              known: { '1': { _: [{ choose: 'level=0|class=Wizard' }] } },
            },
            { name: 'Wood Elf', known: { '1': ['druidcraft|xphb#c'] } },
            { name: 'Odd Elf', known: { '1': { _: [{ choose: 'level=0' }] } } },
          ],
        },
      ]).elf?.lineages,
    ).toEqual([
      { name: 'High Elf', spells: ['prestidigitation'] },
      { name: 'Wood Elf', spells: ['druidcraft'] },
      { name: 'Odd Elf', spells: [] },
    ]);
  });
});

describe('character builder choices', () => {
  const spells = [
    lookup('light', 'Light'),
    lookup('faerie-fire', 'Faerie Fire'),
    lookup('darkness', 'Darkness'),
    lookup('dancing-lights', 'Dancing Lights'),
  ];

  it('reads known, innate and chosen spells by level', () => {
    const spell = (ref: string) =>
      spells.find((item) => item.name.toLowerCase() === ref.split('|')[0]);
    expect(
      spellGrant(
        {
          ability: { choose: ['int', 'wis', 'cha'] },
          known: {
            '1': ['dancing lights|xphb#c'],
            _: [{ choose: 'level=0|class=Wizard' }],
          },
          innate: { '3': { daily: { '1': ['faerie fire|xphb'] } }, '5': ['darkness'] },
        },
        spell,
      ),
    ).toEqual({
      spells: ['dancing-lights'],
      levelSpells: { '3': ['faerie-fire'], '5': ['darkness'] },
      spellChoice: { lists: ['Wizard'], count: 1 },
      ability: ['int', 'wis', 'cha'],
    });
    expect(
      spellGrant({ ability: 'cha', known: { '1': [{ choose: 'level=1' }] } }, spell),
    ).toEqual({
      spells: [],
    });
    expect(spellGrant(undefined, spell)).toEqual({ spells: [] });
  });

  it('skips source data that it cannot read', () => {
    const spell = (ref: string) =>
      spells.find((item) => item.name.toLowerCase() === ref.split('|')[0]);
    const grant = spellGrant(
      {
        ability: { choose: ['luck'] },
        known: { '3': ['light'] },
        innate: { '3': ['darkness'], '5': ['nothing'] },
      },
      spell,
    );
    expect(grant).toEqual({ spells: [], levelSpells: { '3': ['light', 'darkness'] } });
    const background = (name: string, extra: Record<string, unknown>) => ({
      name,
      source: 'XPHB',
      ability: [{ choose: { weighted: { from: ['str', 'dex'], weights: [2, 1] } } }],
      ...extra,
    });
    const feat = (entry: string) => ({
      entries: [{ type: 'list', items: [{ type: 'item', name: 'Feat:', entry }] }],
    });
    const data = buildBuilderData(
      sources({
        spells,
        races: [
          {
            name: 'Changeling',
            source: 'XPHB',
            _versions: [
              {
                _abstract: {},
                _implementations: [
                  {},
                  {
                    _variables: { color: 'red' },
                    additionalSpells: [{ known: { '1': ['light'] } }],
                  },
                ],
              },
              {},
              { name: 'Plain' },
            ],
          },
          {
            name: 'Solo',
            source: 'XPHB',
            additionalSpells: [{ known: { '1': ['light'] } }],
            _versions: [{ name: 'Solo; Only' }],
          },
          {
            name: 'Elf',
            source: 'XPHB',
            additionalSpells: [
              { name: 'High Elf', known: { _: [{ choose: 'level=0|class=Wizard' }] } },
            ],
          },
        ],
        subraces: [
          { name: 'Ghost', source: 'XPHB', raceName: 'Elf', raceSource: 'XPHB' },
          { name: 'Empty', source: 'XPHB', raceName: 'Changeling', raceSource: 'XPHB' },
        ],
        backgrounds: [
          background('Acolyte', {
            ...feat('{@feat Alert}'),
            startingEquipment: [{ A: [5, {}] }],
          }),
          background('Sage', feat('{@feat Nothing}')),
        ],
        options: [
          lookup('blade', 'Pact of the Blade'),
          lookup('thirst', 'Thirsting Blade'),
        ],
        optionData: [
          { name: 'Pact of the Blade', source: 'XPHB' },
          {
            name: 'Thirsting Blade',
            source: 'XPHB',
            featureType: ['EI'],
            prerequisite: [{ optionalfeature: [7, 'unknown|xphb'] }],
          },
        ],
        generated: {
          classes: [],
          backgrounds: [lookup('acolyte', 'Acolyte'), lookup('sage', 'Sage')],
          species: [
            lookup('changeling', 'Changeling'),
            lookup('changeling-empty', 'Changeling (Empty)'),
            lookup('solo', 'Solo'),
            lookup('elf', 'Elf'),
          ],
        },
      }),
    );
    expect(data.species.changeling!.lineages.map((item) => item.name)).toEqual([
      '',
      'Red',
      'Plain',
    ]);
    expect(data.species.changeling!.lineages[1]!.spells).toEqual(['light']);
    expect(data.species.solo!.lineages).toEqual([
      expect.objectContaining({ name: 'Solo', spells: ['light'] }),
      expect.objectContaining({ name: 'Only' }),
    ]);
    expect(data.species.elf!.lineages[0]).toMatchObject({ name: 'High Elf', spells: [] });
    expect(data.species['changeling-empty']).toBeUndefined();
    expect(data.backgrounds.acolyte).toMatchObject({
      feat: 'alert',
      featLabel: 'Alert',
      equipment: [{ key: 'A', gp: 0, items: [] }],
    });
    expect(data.backgrounds.sage!.feat).toBeNull();
    expect(data.options).toEqual({ thirst: { level: 1 } });
  });

  it('merges subraces with their parent and reads legacy proficiencies', () => {
    const data = buildBuilderData(
      sources({
        races: [
          {
            name: 'Elf',
            source: 'PHB',
            size: ['M'],
            languageProficiencies: [{ common: true, elvish: true, other: true }],
          },
          { name: 'Verdan', source: 'AI', size: ['V'] },
        ],
        subraces: [
          {
            name: 'High',
            source: 'PHB',
            raceName: 'Elf',
            raceSource: 'PHB',
            weaponProficiencies: [{ 'longsword|phb': true }],
            toolProficiencies: [{ "tinker's tools": true, anyArtisansTool: 1 }],
            additionalSpells: [
              {
                ability: 'int',
                known: { '1': { _: [{ choose: 'level=0|class=Wizard' }] } },
              },
            ],
          },
          {
            name: 'Moon',
            source: 'XYZ',
            raceName: 'Elf',
            raceSource: 'PHB',
            _copy: { name: 'High', source: 'PHB', raceName: 'Elf', raceSource: 'PHB' },
          },
          { name: 'Lost', source: 'PHB', raceName: 'Nobody', raceSource: 'PHB' },
          { source: 'PHB', raceName: 'Elf', raceSource: 'PHB' },
        ],
        items: [lookup('longsword-phb', 'Longsword', 'PHB')],
        spells,
        generated: {
          classes: [],
          backgrounds: [],
          species: [
            lookup('elf-high', 'Elf (High)', 'PHB'),
            lookup('elf-moon', 'Elf (Moon)', 'XYZ'),
            lookup('verdan', 'Verdan', 'AI'),
          ],
        },
      }),
    );
    expect(data.species['elf-high']).toEqual({
      skills: null,
      originFeat: false,
      lineages: [],
      spells: [],
      spellChoice: { lists: ['Wizard'], count: 1 },
      ability: ['int'],
      languages: ['elvish'],
      tools: ["Tinker's Tools"],
      tool: 'toolArtisan',
      weapons: ['Longsword'],
      sizes: ['M'],
    });
    expect(data.species['elf-moon']?.spellChoice).toEqual({
      lists: ['Wizard'],
      count: 1,
    });
    expect(data.species.verdan?.sizes).toEqual(['S', 'M']);
  });

  it('reads ancestries from templates and keeps a base option for one variant', () => {
    const data = buildBuilderData(
      sources({
        races: [
          {
            name: 'Dragonborn',
            source: 'XPHB',
            _versions: [
              {
                _abstract: { name: 'Dragonborn ({{color}})' },
                _implementations: [
                  { _variables: { color: 'Black', damageType: 'acid' } },
                  { _variables: { name: 'Odd' } },
                  { _variables: {} },
                ],
              },
            ],
          },
          {
            name: 'Kobold',
            source: 'MPMM',
            additionalSpells: [{ known: { _: [{ choose: 'level=0|class=Sorcerer' }] } }],
            _versions: [
              { name: 'Kobold; Craftiness', additionalSpells: null },
              { name: 'Kobold; Draconic Sorcery', note: 'a cantrip' },
            ],
          },
          {
            name: 'Aetherborn',
            source: 'PSK',
            _versions: [{ name: 'Variant; Gifted Aetherborn' }],
          },
        ],
        generated: {
          classes: [],
          backgrounds: [],
          species: [
            lookup('dragonborn', 'Dragonborn'),
            lookup('kobold', 'Kobold', 'MPMM'),
            lookup('aetherborn', 'Aetherborn', 'PSK'),
          ],
        },
      }),
    );
    expect(data.species.dragonborn?.lineages.map((item) => item.name)).toEqual([
      'Black / Acid',
      'Odd',
      'Dragonborn ()',
    ]);
    expect(data.species.kobold?.lineages).toEqual([
      { name: 'Craftiness', spells: [] },
      {
        name: 'Draconic Sorcery',
        spells: [],
        spellChoice: { lists: ['Sorcerer'], count: 1 },
      },
    ]);
    expect(data.species.aetherborn?.lineages.map((item) => item.name)).toEqual([
      'Aetherborn',
      'Gifted Aetherborn',
    ]);
  });

  it('reads background tools, feat choices and feats named only in the text', () => {
    const background = (name: string, extra: Record<string, unknown>) => ({
      name,
      source: 'XPHB',
      ability: [
        { choose: { weighted: { from: ['str', 'dex', 'con'], weights: [2, 1] } } },
      ],
      ...extra,
    });
    const data = buildBuilderData(
      sources({
        backgrounds: [
          background('Guard', {
            toolProficiencies: [{ anyGamingSet: 1 }],
            feats: [{ 'alert|xphb': true }, { anyFromCategory: { category: ['DG', 3] } }],
          }),
          background('Hermit', {
            entries: [
              {
                type: 'list',
                items: [
                  {
                    type: 'item',
                    name: 'Feat:',
                    entry: '{@feat Magic Initiate|XPHB} (Wizard)',
                  },
                ],
              },
            ],
          }),
          background('Sage', {
            feats: [{ 'nothing|xphb': true }, { 'alert|xphb': false }],
          }),
        ],
      }),
    );
    expect(data.backgrounds.guard).toMatchObject({
      feat: 'alert',
      tool: 'setGaming',
      featCategories: ['DG'],
    });
    expect(data.backgrounds.hermit).toMatchObject({
      feat: 'magic-initiate',
      featLabel: 'Magic Initiate (Wizard)',
    });
    expect(data.backgrounds.sage!.feat).toBeNull();
  });

  it('reads feat ability increases and option prerequisites', () => {
    const data = buildBuilderData(
      sources({
        feats: [
          lookup('athlete', 'Athlete'),
          lookup('boon', 'Boon'),
          lookup('asi', 'ASI'),
        ],
        featData: [
          {
            name: 'Athlete',
            source: 'XPHB',
            ability: [{ choose: { from: ['str', 'dex'] } }],
          },
          { name: 'Boon', source: 'XPHB', ability: [{ cha: 1, max: 30 }] },
          {
            name: 'ASI',
            source: 'XPHB',
            ability: [{ hidden: true, choose: { from: ['str'] } }],
          },
          { name: 'Missing', source: 'XPHB', ability: [{ str: 1 }] },
          { name: 'Athlete', source: 'XPHB' },
        ],
        options: [
          lookup('blade', 'Pact of the Blade'),
          lookup('thirst', 'Thirsting Blade'),
          lookup('quick', 'Quickened Spell'),
        ],
        optionData: [
          { name: 'Pact of the Blade', source: 'XPHB', featureType: ['EI'] },
          {
            name: 'Thirsting Blade',
            source: 'XPHB',
            featureType: ['EI'],
            prerequisite: [
              { level: { level: 5 }, optionalfeature: ['pact of the blade|xphb', 7] },
            ],
          },
          { name: 'Quickened Spell', source: 'XPHB', featureType: ['MM'] },
          { name: 'Maneuver', source: 'XPHB', featureType: ['MV:B'] },
          { name: 'Unknown', source: 'XPHB', featureType: ['EI'] },
        ],
      }),
    );
    expect(data.feats).toEqual({
      athlete: { ability: ['str', 'dex'], max: 20 },
      boon: { ability: ['cha'], max: 30 },
    });
    expect(data.options).toEqual({
      blade: { level: 1 },
      thirst: { level: 5, requires: ['blade'] },
      quick: { level: 1 },
    });
    expect(buildBuilderData(sources({})).options).toBeUndefined();
  });

  it('reads tool choices, multiclass gains, and corrected gold', () => {
    const data = buildBuilderData(
      sources({
        classes: [
          {
            name: 'Fighter',
            source: 'XPHB',
            edition: 'one',
            startingProficiencies: {
              skills: [{ any: 1 }],
              toolProficiencies: [{ anyMusicalInstrument: 3 }],
            },
            multiclassing: {
              proficienciesGained: {
                skills: [{ choose: { from: ['stealth'], count: 1 } }],
                toolProficiencies: [{ anyMusicalInstrument: 1 }],
              },
            },
            startingEquipment: {
              defaultData: [
                {
                  A: [
                    { equipmentTypes: ['instrument'], displayName: 'an instrument' },
                    { equipmentTypes: ['instrument'] },
                    { special: 'Book' },
                    { special: 'odd thing', displayName: 'Odd Thing' },
                    { value: 1100 },
                  ],
                },
              ],
            },
          },
          {
            name: 'Wizard',
            source: 'XPHB',
            edition: 'one',
            startingProficiencies: { toolProficiencies: [{ other: 1 }] },
            multiclassing: { proficienciesGained: { armor: ['light'] } },
          },
          {
            name: 'Rogue',
            source: 'XPHB',
            edition: 'one',
            startingProficiencies: {},
            multiclassing: {
              proficienciesGained: { toolProficiencies: [{ anyMusicalInstrument: 1 }] },
            },
          },
        ],
      }),
    );
    const fighter = data.classes.fighter!;
    expect(fighter.tools).toMatchObject({ count: 3 });
    expect(fighter.multiclass).toMatchObject({
      skills: { count: 1, from: ['stealth'] },
      tools: { count: 1 },
    });
    expect(fighter.equipment[0]).toMatchObject({
      gp: 11,
      items: [
        { id: null, name: 'an instrument', classTool: true },
        { id: null, name: '', classTool: true },
        { id: 'book', name: 'Book' },
        { id: null, name: 'Odd Thing' },
      ],
    });
    expect(data.classes.wizard).not.toHaveProperty('tools');
    expect(data.classes.wizard).not.toHaveProperty('multiclass');
    expect(data.classes.rogue!.multiclass).not.toHaveProperty('skills');
  });

  it('reads what a feat grants and lets you choose', () => {
    const spells = [
      lookup('misty-step', 'Misty Step'),
      lookup('hex-phb', 'Hex', 'PHB'),
      lookup('fog-cloud', 'Fog Cloud'),
    ];
    const feat = (raw: Record<string, unknown>) =>
      buildBuilderData(
        sources({
          spells,
          feats: [lookup('f', 'Feat')],
          featData: [{ name: 'Feat', source: 'XPHB', ...raw }],
        }),
      ).gains?.f;
    expect(feat({})).toBeUndefined();
    expect(feat({ savingThrowProficiencies: [{ choose: {} }] })).toEqual({
      saveInherit: true,
    });
    expect(
      feat({
        additionalSpells: [
          {
            ability: 'inherit',
            innate: {
              _: {
                daily: {
                  '1e': ['misty step|xphb', { choose: 'level=1|school=E;D;Q' }, 4],
                },
              },
            },
            prepared: { 5: ['hex', 'unknown spell'], 3: [] },
          },
        ],
      }),
    ).toEqual({
      casting: 'inherit',
      steps: [
        {
          spells: ['misty-step'],
          spellChoices: [
            { count: 1, levels: [1], schools: ['Enchantment', 'Divination'] },
          ],
        },
        { at: 5, spells: ['hex-phb'] },
      ],
    });
    expect(
      feat({
        skillProficiencies: [{ choose: { from: ['animal handling'], count: 2 } }],
        toolProficiencies: [{ any: 1, anyArtisansTool: 2, 'cook tools': true, other: 3 }],
        weaponProficiencies: [{ choose: { count: 4 } }],
        languageProficiencies: [{ "thieves' cant": true }, { any: 1 }],
        expertise: [{ perception: true, anyProficientSkill: 1 }],
        optionalfeatureProgression: [
          { featureType: ['FS:F'], progression: { '*': 1 } },
          { featureType: ['MV:B'], progression: { '*': 2 } },
          { featureType: [] },
        ],
      }),
    ).toEqual({
      steps: [
        {
          training: [
            { count: 2, skills: ['animal-handling'] },
            { count: 1, tools: ['toolArtisan', 'instrumentMusical', 'setGaming'] },
            { count: 2, tools: ['toolArtisan'] },
            { count: 4, weapons: 'any' },
          ],
          languages: ['thieves-cant'],
          languageFallback: true,
          expertise: ['perception'],
          expertiseChoice: 1,
          styles: 'any',
          options: [{ type: 'Maneuver', count: 2 }],
        },
      ],
    });
    expect(
      feat({
        skillProficiencies: [{ any: 1, perception: true }],
        skillToolLanguageProficiencies: [{}],
        languageProficiencies: [{ any: 2 }],
      })!.steps![0],
    ).toMatchObject({
      skills: ['perception'],
      training: [{}, { count: 3 }, { count: 2 }],
    });
    expect(
      feat({
        additionalSpells: [
          { ability: 'cha', known: { _: [{ choose: 'level=0|class=bard|x=ritual' }] } },
          { name: 'Two', ability: 'wis', known: { _: [{ choose: 'spell attack=m' }] } },
          { innate: { _: [{ choose: { from: ['hex'], count: 1 } }, { choose: 3 }] } },
        ],
      }),
    ).toEqual({
      variants: [
        {
          name: '',
          casting: ['cha'],
          steps: [
            { spellChoices: [{ count: 1, levels: [0], lists: ['Bard'], ritual: true }] },
          ],
        },
        {
          name: 'Two',
          casting: ['wis'],
          steps: [{ spellChoices: [{ count: 1, attack: true }] }],
        },
        { name: '', steps: [{ spellChoices: [{ count: 1, ids: ['hex-phb'] }] }] },
      ],
      casting: ['cha'],
    });
    expect(
      feat({
        additionalSpells: [
          {
            ability: { choose: ['int', 'wis'] },
            known: { _: [{ choose: { from: ['fog cloud'] } }] },
          },
        ],
      }),
    ).toEqual({
      casting: ['int', 'wis'],
      steps: [{ spellChoices: [{ count: 1, ids: ['fog-cloud'] }] }],
    });
  });

  it('keeps one random spell for a feat that rolls its spells', () => {
    const data = buildBuilderData(
      sources({
        feats: [lookup('rune-shaper', 'Rune Shaper', 'BGG')],
        spells: [lookup('light', 'Light'), lookup('fire-bolt', 'Fire Bolt')],
        featData: [
          {
            name: 'Rune Shaper',
            source: 'BGG',
            additionalSpells: [{ innate: { _: ['light', 'fire bolt'] } }],
          },
        ],
      }),
    );
    expect(data.gains!['rune-shaper']).toEqual({
      steps: [{ spells: ['light'], spellChoices: [{ count: 1, ids: ['fire-bolt'] }] }],
    });
  });

  it('turns feat prerequisites into rules', () => {
    const feat = (ref: string) =>
      ref === 'alert|xphb' ? lookup('alert', 'Alert') : undefined;
    expect(featPrerequisites(undefined, feat)).toEqual([]);
    expect(
      featPrerequisites(
        [
          { level: 4, ability: [{ str: 13 }], feat: ['alert|xphb', 'none'] },
          { level: { level: 3, class: { name: 'Bard' } } },
          { level: { class: 'odd' } },
          { proficiency: [{ armor: 'medium' }, { weapon: 'martial' }] },
          { feature: ['Pact Magic'], featCategory: ['D'] },
          { spellcasting2020: true },
          { race: [{ name: 'elf' }] },
        ],
        feat,
      ),
    ).toEqual([
      { level: 4, ability: [{ str: 13 }], feats: ['alert'] },
      { level: 3, className: 'Bard' },
      {},
      { armor: ['medium'], weapons: ['martial'] },
      { spellcasting: true, featCategories: ['D'] },
      { spellcasting: true },
      { other: true },
    ]);
  });
});
