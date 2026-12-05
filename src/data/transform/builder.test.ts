import { describe, expect, it } from 'vitest';
import { buildBuilderData, skillId, type BuilderSources } from './builder';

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
                    { equipmentType: 'weaponMartial' },
                    { value: 400 },
                  ],
                  B: [{ value: 15500 }],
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
              { id: null, name: 'Holy Symbol', quantity: 2 },
              { id: 'book', name: 'Book (Prayers)', quantity: 1 },
            ],
            gp: 4,
          },
          { key: 'B', items: [], gp: 155 },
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
