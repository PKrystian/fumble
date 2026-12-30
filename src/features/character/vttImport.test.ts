import { describe, expect, it } from 'vitest';
import type {
  BackgroundEntry,
  ClassEntry,
  FeatEntry,
  ItemEntry,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { characterToFoundry, type CharacterContext } from '@/features/vtt/foundry';
import { characterToRoll20 } from '@/features/vtt/roll20';
import type { DdbCatalog } from './ddbImport';
import { itemRow } from './compendiumRows';
import { abilityScore, armorClass, createCharacter, type Character } from './model';
import { fromVtt, readVttJson } from './vttImport';

const catalog: DdbCatalog = {
  classes: generatedItems('classes') as ClassEntry[],
  species: generatedItems('species') as SpeciesEntry[],
  backgrounds: generatedItems('backgrounds') as BackgroundEntry[],
  feats: generatedItems('feats') as FeatEntry[],
  items: generatedItems('items') as ItemEntry[],
  spells: generatedItems('spells') as SpellEntry[],
};

const context: CharacterContext = {
  names: {
    className: (value) => ({ wizard: 'Wizard', fighter: 'Fighter' })[value] ?? value,
    species: 'Elf',
    background: 'Sage',
  },
  spells: new Map(),
};

const hero = (): Character => ({
  ...createCharacter('Ilya'),
  className: 'wizard',
  subclass: 'Evoker|XPHB',
  level: 4,
  multiclass: [{ id: 'm', className: 'fighter', subclass: '', level: 1 }],
  abilities: { str: 8, dex: 14, con: 12, int: 17, wis: 10, cha: 13 },
  savingThrowProficiencies: ['int', 'wis'],
  skillProficiencies: ['arcana', 'history'],
  skillExpertise: ['arcana'],
  hp: { current: 20, max: 26, temp: 3 },
  speed: { walk: 30, swim: 0, climb: 0, fly: 0 },
  xp: 2800,
  inspiration: true,
  exhaustion: 1,
  deathSaves: { successes: 1, failures: 2 },
  currency: { cp: 1, sp: 2, ep: 0, gp: 30, pp: 4 },
  languages: 'Common, Elvish',
  weaponProficiencies: 'Daggers',
  armorProficiencies: 'Light armor',
  notes: 'Born in a tower.',
  spells: [
    { id: 's1', name: 'Fire Bolt', level: 0, prepared: false },
    { id: 's2', name: 'Shield', level: 1, prepared: true },
    { id: 's3', name: 'Mystery Ray', level: 2, prepared: false },
  ],
  features: [{ id: 'f', name: 'Alert', notes: '', source: 'Feat' }],
  actions: [{ id: 'a', name: 'Old Trick', notes: 'Something odd.' }],
  inventory: [
    { id: 'i1', name: 'Potion of Healing', notes: '', quantity: 3 },
    { id: 'i2', name: 'Dagger', notes: '', quantity: 2, equipped: false },
    { id: 'i3', name: 'Lucky Pebble', notes: 'Shiny', quantity: 1 },
  ],
});

function imported(text: string) {
  const data = readVttJson(text)!;
  return { format: data.format, ...fromVtt(data, catalog, 'Feat') };
}

function expectHero(character: Character, source: string) {
  expect(character).toMatchObject({
    name: 'Ilya',
    className: 'wizard',
    subclass: 'Evoker|XPHB',
    level: 4,
    multiclass: [expect.objectContaining({ className: 'fighter', level: 1 })],
    species: 'elf-xphb',
    background: 'sage',
    abilities: { str: 8, dex: 14, con: 12, int: 17, wis: 10, cha: 13 },
    savingThrowProficiencies: ['int', 'wis'],
    skillExpertise: ['arcana'],
    hp: { current: 20, max: 26, temp: 3 },
    xp: 2800,
    inspiration: true,
    exhaustion: 1,
    deathSaves: { successes: 1, failures: 2 },
    currency: { cp: 1, sp: 2, ep: 0, gp: 30, pp: 4 },
    spellcastingAbility: 'int',
    notes: 'Born in a tower.',
  });
  expect(character.skillProficiencies).toEqual(['arcana', 'history']);
  expect(character.spellSlots.length).toBeGreaterThan(0);
  expect(character.spells).toEqual([
    expect.objectContaining({
      name: 'Fire Bolt',
      level: 0,
      prepared: true,
      spellId: expect.any(String),
    }),
    expect.objectContaining({ name: 'Shield', level: 1, prepared: true }),
    expect.objectContaining({ name: 'Mystery Ray', level: 2, prepared: false }),
  ]);
  expect(character.spells[2]).not.toHaveProperty('spellId');
  expect(character.features).toEqual([
    expect.objectContaining({ name: 'Alert', featId: expect.any(String), notes: '' }),
    expect.objectContaining({ name: 'Old Trick', notes: 'Something odd.', source }),
  ]);
  expect(character.inventory).toEqual([
    expect.objectContaining({ name: 'Potion of Healing', quantity: 3, consumable: true }),
    expect.objectContaining({ name: 'Dagger', quantity: 2, weapon: expect.any(Object) }),
    expect.objectContaining({ name: 'Lucky Pebble', notes: 'Shiny' }),
  ]);
}

interface Changes {
  str: number;
  wis: number;
  hp: number;
}

describe('VTT character import', () => {
  it('reads Foundry VTT actors that Fumble exports', () => {
    const result = imported(JSON.stringify(characterToFoundry(hero(), context)));
    expect(result.format).toBe('foundry');
    expect(result.warnings).toEqual([]);
    expectHero(result.character, 'Foundry VTT');
    expect(result.character.inventory[1]).toMatchObject({ equipped: false });
    expect(result.character.languages).toBe('Common, Elvish');
  });

  it('reads Roll20 characters that Fumble exports', () => {
    const result = imported(JSON.stringify(characterToRoll20(hero(), context)));
    expect(result.format).toBe('roll20');
    expect(result.warnings).toEqual([]);
    expectHero(result.character, 'Roll20');
    expect(result.character.inventory[2]).not.toHaveProperty('equipped');
    expect(result.character).toMatchObject({
      languages: 'Common, Elvish',
      weaponProficiencies: 'Daggers',
      armorProficiencies: 'Light armor',
    });
  });

  it.each([
    ['Foundry VTT', characterToFoundry],
    ['Roll20', characterToRoll20],
  ] as const)('brings back the same numbers from %s', (_, write) => {
    const item = (id: string) => ({
      ...itemRow(catalog.items.find((entry) => entry.id === id)!),
      equipped: true,
      attuned: true,
    });
    const tough = catalog.feats.find((entry) => entry.id === 'tough')!;
    const strong: Character = {
      ...hero(),
      features: [
        { id: 'f', name: tough.name, notes: '', source: 'Feat', featId: 'tough' },
      ],
      inventory: [
        { id: 'blank', name: ' ', notes: '', quantity: 1 },
        item('belt-of-fire-giant-strength'),
        item('ring-of-protection'),
      ],
      hp: { max: 26, maxBonus: 5, featureBonus: 8, current: 30, temp: 0 },
    };
    const { character } = imported(JSON.stringify(write(strong, context)));
    expect(character.hp).toMatchObject({
      max: 26,
      maxBonus: 5,
      featureBonus: 8,
      current: 30,
    });
    expect(character.abilities).toEqual(strong.abilities);
    expect(abilityScore(character, 'str')).toBe(25);
    expect(character.inventory.map((entry) => entry.attuned)).toEqual([true, true]);
    expect(armorClass(character)).toBe(armorClass(strong));
  });

  it.each([
    [
      'Foundry VTT',
      (character: Character, changes: Changes) => {
        const file = characterToFoundry(character, context);
        file.system.abilities.str!.value = changes.str;
        file.system.abilities.wis!.value = changes.wis;
        file.system.attributes.hp.max = changes.hp;
        return file;
      },
    ],
    [
      'Roll20',
      (character: Character, changes: Changes) => {
        const file = characterToRoll20(character, context);
        const row = (name: string) =>
          file.character.attribs.find((entry) => entry.name === name)!;
        row('strength').current = String(changes.str);
        row('strength_base').current = String(changes.str);
        row('wisdom').current = String(changes.wis);
        row('wisdom_base').current = String(changes.wis);
        row('hp').max = String(changes.hp);
        return file;
      },
    ],
  ])('keeps what was changed in %s', (_, write) => {
    const read = (character: Character, changes: Changes) =>
      imported(JSON.stringify(write(character, changes))).character;
    const start = hero();
    const wis = start.abilities.wis;
    const changed = read(start, { str: 18, wis: wis + 2, hp: start.hp.max + 7 });
    expect(changed.abilities).toEqual({ ...start.abilities, str: 18, wis: wis + 2 });
    expect(changed.hp).toMatchObject({ max: start.hp.max + 7 });
    expect(changed.hp).not.toHaveProperty('featureBonus');

    const belt = {
      ...itemRow(
        catalog.items.find((entry) => entry.id === 'belt-of-fire-giant-strength')!,
      ),
      equipped: true,
      attuned: true,
    };
    const strong = { ...start, inventory: [belt] };
    const same = read(strong, { str: 25, wis, hp: 26 });
    expect(same.abilities).toEqual(start.abilities);
    const weaker = read(strong, { str: 20, wis, hp: 20 });
    expect(weaker.abilities).toEqual(start.abilities);
    expect(weaker.hp).toMatchObject({ max: 20 });
  });

  it('counts hit points of a recognised feat once', () => {
    const file = characterToFoundry(
      { ...hero(), features: [{ id: 'f', name: 'Tough', notes: '', source: 'Feat' }] },
      context,
    );
    file.flags.fumble.fumble_values = null as never;
    file.system.attributes.hp.max = 34;
    const { character } = imported(JSON.stringify(file));
    expect(character.hp).toMatchObject({ max: 26, featureBonus: 8 });
  });

  it.each([
    'broken',
    '{}',
    '{"maxHp":10,"maxHpBonus":0,"abilities":{"str":99},"attuned":[]}',
  ])('ignores unreadable own values: %s', (values) => {
    const file = characterToRoll20(hero(), context);
    const own = file.character.attribs.find((entry) => entry.name === 'fumble_values')!;
    own.current = values;
    const { character } = imported(JSON.stringify(file));
    expect(character.hp).toMatchObject({ max: 26, current: 20 });
  });

  it('reads details written by Foundry VTT itself', () => {
    const { character, warnings } = imported(
      JSON.stringify({
        name: 'Bram',
        type: 'character',
        system: {
          abilities: { str: { value: 16, proficient: 1 }, con: { value: '14' } },
          attributes: {
            hp: { value: 9, max: null },
            movement: { walk: '25', fly: 0 },
            exhaustion: 9,
            spellcasting: 'wis',
          },
          details: {
            race: 'Mountain Folk',
            background: 'Wanderer',
            biography: { value: '<p>Quiet &amp; tall.</p>' },
          },
          skills: { ath: { value: 1 }, prc: { value: 0.5 } },
          traits: {
            languages: { value: ['common', 'dwarvish'], custom: 'Thieves Cant;' },
            armorProf: { value: ['lgt', 'shl'] },
            weaponProf: { value: ['sim', 'battleaxe'], custom: '' },
          },
          tools: { smith: { value: 1 } },
        },
        items: [
          { _id: 'c', name: 'Gunslinger', type: 'class', system: { levels: 2 } },
          {
            name: 'Cure Wounds',
            type: 'spell',
            system: { level: 1, preparation: { mode: 'prepared', prepared: true } },
          },
          {
            name: 'Bless',
            type: 'spell',
            system: { level: 1, preparation: { mode: 'always' } },
          },
          { name: 'Guidance', type: 'spell', system: {} },
          { name: 'guidance', type: 'spell', system: { level: 0 } },
          {
            name: 'Strange Drink',
            type: 'consumable',
            system: { quantity: 2, description: { value: '<p>Tastes odd.</p>' } },
          },
          { name: 'Chain Mail', type: 'equipment', system: { equipped: true } },
          { name: ' ', type: 'loot', system: {} },
          {
            name: 'Odd Gift',
            type: 'feat',
            system: { description: { value: '<p>A gift.</p>' } },
          },
        ],
      }),
    );
    expect(warnings).toEqual(['class', 'species', 'background']);
    expect(character).toMatchObject({
      className: 'Gunslinger',
      level: 2,
      species: 'Mountain Folk',
      background: 'Wanderer',
      abilities: { str: 16, con: 14, dex: 10 },
      savingThrowProficiencies: ['str'],
      skillProficiencies: ['athletics'],
      hp: { current: 9, max: 9, temp: 0 },
      speed: { walk: 25, fly: 0 },
      exhaustion: 6,
      spellcastingAbility: 'wis',
      notes: 'Quiet & tall.',
      languages: 'common, dwarvish, Thieves Cant',
      armorProficiencies: 'Light armor, Shields',
      weaponProficiencies: 'Simple weapons, battleaxe',
      toolProficiencies: 'smith',
      spellSlots: [],
    });
    expect(character.spells.map((spell) => [spell.name, spell.prepared])).toEqual([
      ['Cure Wounds', true],
      ['Bless', true],
      ['Guidance', true],
    ]);
    expect(character.inventory).toEqual([
      expect.objectContaining({
        name: 'Strange Drink',
        quantity: 2,
        notes: 'Tastes odd.',
        consumable: true,
      }),
      expect.objectContaining({ name: 'Chain Mail', equipped: true, armorType: 'heavy' }),
    ]);
    expect(character.features).toEqual([
      expect.objectContaining({
        name: 'Odd Gift',
        notes: 'A gift.',
        source: 'Foundry VTT',
      }),
    ]);
  });

  it('reads sheets written by Roll20 itself', () => {
    const attribs = (values: Record<string, string | [string, string]>) =>
      Object.entries(values).map(([name, value]) => ({
        name,
        current: Array.isArray(value) ? value[0] : value,
        max: Array.isArray(value) ? value[1] : '',
        id: name,
      }));
    const { character, warnings } = imported(
      JSON.stringify({
        name: 'Vex',
        bio: 'Sly<br>and quick',
        attribs: [
          ...attribs({
            class: 'Rogue',
            level: '3',
            race_display: 'Halfling',
            dexterity: '17',
            dexterity_save_prof: '(@{pb})',
            strength_save_prof: '0',
            stealth_prof: '(@{pb}*@{stealth_type})',
            stealth_type: '2',
            sleight_of_hand_prof: '(@{pb}*@{sleight_of_hand_type})',
            hp: ['18', '21'],
            speed: '25 ft.',
            inspiration: '0',
            deathsave_fail1: 'on',
            gp: '12',
            spellcasting_ability: '0*',
            'repeating_proficiencies_-ab_c_prof_type': 'TOOL',
            'repeating_proficiencies_-ab_c_name': "Thieves' Tools",
            'repeating_inventory_-x1_itemname': 'Dagger',
            'repeating_inventory_-x1_itemcount': '2',
            'repeating_inventory_-x2_itemname': '',
            'repeating_inventory_-x3_itemcount': '4',
            'repeating_inventory_-x4_itemname': 'Odd Charm',
            'repeating_inventory_-x4_equipped': '0',
            'repeating_inventory_-x2_unknown': 'x',
            repeating_traits_broken: 'x',
          }),
          { name: 'multiclass1_flag', current: 1 },
          { name: 'repeating_traits_-t_name' },
        ],
      }),
    );
    expect(warnings).toEqual([]);
    expect(character).toMatchObject({
      name: 'Vex',
      className: 'rogue',
      level: 3,
      species: 'halfling',
      abilities: { dex: 17 },
      savingThrowProficiencies: ['dex'],
      skillProficiencies: ['sleight-of-hand', 'stealth'],
      skillExpertise: ['stealth'],
      hp: { current: 18, max: 21 },
      speed: { walk: 25 },
      inspiration: false,
      deathSaves: { successes: 0, failures: 1 },
      currency: { gp: 12 },
      toolProficiencies: "Thieves' Tools",
      spellcastingAbility: null,
      notes: 'Sly\nand quick',
      multiclass: [],
    });
    expect(character.inventory).toEqual([
      expect.objectContaining({ name: 'Dagger', quantity: 2, equipped: true }),
      expect.objectContaining({ name: 'Odd Charm', quantity: 1 }),
    ]);
  });

  it('rejects other data', () => {
    expect(readVttJson('nope')).toBeNull();
    expect(readVttJson('[]')).toBeNull();
    expect(readVttJson('{"type":"character","system":{}}')).toBeNull();
    expect(readVttJson('{"character":{"attribs":[]}}')).toBeNull();
    expect(readVttJson('x'.repeat(5 * 1024 * 1024 + 1))).toBeNull();
    const empty = imported('{"name":"","attribs":[]}');
    expect(empty.character).toMatchObject({ name: '', className: '', level: 1 });
    const bare = imported(
      JSON.stringify({
        name: 'Duo',
        type: 'character',
        system: { abilities: {}, details: { race: 3 } },
        items: [
          { name: 'Fighter', type: 'class', system: { levels: 1 } },
          { name: 'Wizard', type: 'class', system: { levels: 2 } },
          { type: 'class', system: {} },
        ],
      }),
    );
    expect(bare.character).toMatchObject({
      className: 'wizard',
      level: 3,
      species: '',
      languages: '',
      multiclass: [expect.objectContaining({ className: 'fighter' })],
    });
  });
});
