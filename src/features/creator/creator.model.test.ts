import { describe, expect, it } from 'vitest';
import builder from '@/data/generated/builder.json';
import type {
  BackgroundEntry,
  ClassEntry,
  ItemEntry,
  SpeciesEntry,
} from '@/data/compendium/types';
import type { BuilderData } from '@/data/transform/builder';
import type { AbilityKey } from '@/features/character/model';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { featChoice } from './grants';
import {
  abilitiesIn,
  assign,
  baseScores,
  bonusComplete,
  bonusScores,
  buildCharacter,
  casting,
  classCantrips,
  featIds,
  featPick,
  customBuilder,
  customComplete,
  customEntry,
  emptyCustom,
  emptyDraft,
  finalScores,
  inventoryFor,
  isCreatorBackup,
  isCreatorDraft,
  isCustomBackground,
  isToolItem,
  issues,
  parseCustomItems,
  maxHitPoints,
  preparedLimit,
  rollAbility,
  speciesSizes,
  suggestedArray,
  bookSpellCount,
  equipmentChoiceSlots,
  languageRules,
  lineageLabel,
  sizeOptions,
  type BuildContext,
  type CreatorDraft,
} from './model';

const data = builder as unknown as BuilderData;
const classes = generatedItems('classes') as ClassEntry[];
const backgrounds = generatedItems('backgrounds') as BackgroundEntry[];
const species = generatedItems('species') as SpeciesEntry[];
const items = generatedItems('items') as ItemEntry[];
const cls = (id: string) => classes.find((item) => item.id === id)!;
const background = (id: string) => backgrounds.find((item) => item.id === id)!;
const kind = (id: string) => species.find((item) => item.id === id)!;

function counter() {
  let next = 0;
  return () => `id${next++}`;
}

function context(patch: Partial<BuildContext> = {}): BuildContext {
  return {
    cls: cls('wizard'),
    background: background('sage'),
    species: kind('elf-xphb'),
    builderClass: data.classes.wizard,
    builderBackground: data.backgrounds.sage,
    builderSpecies: data.species['elf-xphb'],
    items: new Map(items.map((item) => [item.id, item])),
    spellNames: new Map([
      ['fire-bolt', { name: 'Fire Bolt', level: 0 }],
      ['light', { name: 'Light', level: 0 }],
      ['mage-hand', { name: 'Mage Hand', level: 0 }],
      ['dancing-lights', { name: 'Dancing Lights', level: 0, concentration: true }],
      ['shield', { name: 'Shield', level: 1 }],
      ['magic-missile', { name: 'Magic Missile', level: 1 }],
      ['sleep', { name: 'Sleep', level: 1, concentration: true }],
      ['detect-magic', { name: 'Detect Magic', level: 1, concentration: true }],
    ]),
    languageNames: new Map([
      ['common', 'Common'],
      ['elvish', 'Elvish'],
      ['draconic', 'Draconic'],
    ]),
    originFeatName: 'Alert',
    originFeatNotes: 'Initiative.',
    names: { cls: 'Wizard', species: 'Elf' },
    labels: {
      lineage: 'Lineage',
      lineageNames: { Drow: 'Dark Elf' },
      size: 'Size',
      sizes: { S: 'Small', M: 'Medium' },
    },
    ...patch,
  };
}

function wizardDraft(patch: Partial<CreatorDraft> = {}): CreatorDraft {
  return {
    ...emptyDraft(),
    classId: 'wizard',
    backgroundId: 'sage',
    plus2: 'int',
    plus1: 'con',
    speciesId: 'elf-xphb',
    lineage: 'Drow',
    arrayAssign: { str: 5, dex: 2, con: 1, int: 0, wis: 3, cha: 4 },
    classSkills: ['arcana', 'history'],
    speciesSkills: ['perception'],
    classEquipment: 'A',
    backgroundEquipment: 'B',
    languages: ['elvish', 'draconic'],
    cantrips: ['fire-bolt', 'light', 'mage-hand'],
    spells: ['shield', 'magic-missile', 'sleep', 'detect-magic'],
    name: ' Mira ',
    spellAbilities: { species: 'int', background: 'int' },
    bookSpells: ['feather-fall', 'mage-armor'],
    featSpells: {
      background: {
        list: 'Wizard',
        cantrips: ['prestidigitation', 'minor-illusion'],
        spells: ['find-familiar'],
      },
    },
    ...patch,
  };
}

describe('creator scores', () => {
  it('reads sizes and abilities from text', () => {
    expect(speciesSizes('Small or Medium')).toEqual(['S', 'M']);
    expect(speciesSizes('Medium')).toEqual(['M']);
    expect(speciesSizes('')).toEqual([]);
    expect(abilitiesIn('Strength or Dexterity, strength')).toEqual(['str', 'dex']);
    expect(abilitiesIn('42')).toEqual([]);
  });

  it('computes base, bonus, and final scores', () => {
    const draft = wizardDraft();
    expect(baseScores(draft)).toEqual({
      str: 8,
      dex: 13,
      con: 14,
      int: 15,
      wis: 12,
      cha: 10,
    });
    expect(
      baseScores({ ...draft, arrayAssign: { ...draft.arrayAssign, str: null } }).str,
    ).toBeNull();
    expect(baseScores({ ...draft, method: 'pointbuy' }).str).toBe(8);
    expect(baseScores({ ...draft, method: 'manual' }).str).toBe(10);
    expect(
      baseScores({
        ...draft,
        method: 'rolled',
        rolled: [18, 3],
        rolledAssign: { str: 0, dex: 1, con: 5, int: null, wis: null, cha: null },
      }),
    ).toEqual({ str: 18, dex: 3, con: null, int: null, wis: null, cha: null });
    expect(bonusScores(draft, ['int', 'wis', 'con'])).toEqual({
      str: 0,
      dex: 0,
      con: 1,
      int: 2,
      wis: 0,
      cha: 0,
    });
    expect(bonusScores({ ...draft, plus1: 'int' }, ['int']).int).toBe(2);
    expect(bonusScores({ ...draft, plus2: null, plus1: 'str' }, ['int'])).toEqual({
      str: 0,
      dex: 0,
      con: 0,
      int: 0,
      wis: 0,
      cha: 0,
    });
    expect(bonusScores({ ...draft, bonusMode: 'spread' }, ['int', 'wis']).wis).toBe(1);
    expect(
      finalScores({ ...draft, method: 'manual', manual: { ...draft.manual, int: 19 } }, [
        'int',
        'con',
      ]).int,
    ).toBe(20);
    expect(
      finalScores({ ...draft, arrayAssign: { ...draft.arrayAssign, str: null } }, []).str,
    ).toBeNull();
    expect(bonusComplete(draft, ['int', 'con'])).toBe(true);
    expect(bonusComplete(draft, [])).toBe(false);
    expect(bonusComplete({ ...draft, bonusMode: 'spread' }, ['int'])).toBe(true);
    expect(bonusComplete({ ...draft, plus1: 'int' }, ['int'])).toBe(false);
    expect(bonusComplete({ ...draft, plus1: 'wis' }, ['int', 'con'])).toBe(false);
  });

  it('rolls and assigns scores', () => {
    const rolls = [0.99, 0, 0.5, 0.2];
    expect(rollAbility(() => rolls.shift()!)).toBe(6 + 4 + 2);
    expect(
      assign({ str: 0, dex: null, con: null, int: null, wis: null, cha: null }, 'dex', 0),
    ).toMatchObject({
      str: null,
      dex: 0,
    });
  });

  it('suggests a standard array for the class', () => {
    expect(suggestedArray(cls('fighter'))).toEqual({
      str: 0,
      con: 1,
      dex: 2,
      wis: 3,
      cha: 4,
      int: 5,
    });
    expect(suggestedArray(cls('wizard'))).toMatchObject({ int: 0, con: 1, wis: 2 });
    expect(suggestedArray(cls('fighter'), 'int')).toMatchObject({
      str: 0,
      con: 1,
      int: 3,
    });
  });
});

describe('creator casting and hit points', () => {
  it('reads spellcasting from the class table', () => {
    const scores = { str: 8, dex: 14, con: 14, int: 16, wis: 12, cha: 10 };
    const wizard = casting({ cls: cls('wizard') }, 1, scores)!;
    expect(wizard).toMatchObject({ ability: 'int', cantrips: 3, limit: 4, saveDc: 13 });
    expect(preparedLimit(wizard)).toBe(4);
    expect(
      casting({ cls: cls('wizard') }, 1, { ...scores, int: null as unknown as number })!
        .saveDc,
    ).toBe(10);
    expect(casting({ cls: cls('fighter') }, 1, scores)).toBeNull();
    expect(casting({}, 1, scores)).toBeNull();
    expect(preparedLimit(null)).toBe(0);
    expect(preparedLimit({ ...wizard, maxSpellLevel: 0 })).toBe(0);
  });

  it('computes fixed hit points', () => {
    expect(maxHitPoints('d10', 2, 1)).toBe(12);
    expect(maxHitPoints('d10', 2, 3)).toBe(28);
    expect(maxHitPoints('', 2, 3)).toBe(0);
  });
});

describe('creator issues', () => {
  it('lists missing choices', () => {
    expect(issues(emptyDraft(), {})).toEqual([
      'class',
      'background',
      'species',
      'abilities',
      'languages',
      'name',
    ]);
    expect(issues(wizardDraft(), context())).toEqual([]);
    expect(
      issues(
        wizardDraft({
          level: 3,
          plus1: null,
          lineage: '',
          speciesSkills: [],
          classSkills: [],
          classEquipment: 'Z',
          backgroundEquipment: '',
          languages: [],
          cantrips: [],
          spells: [],
          name: ' ',
        }),
        context(),
      ),
    ).toEqual([
      'subclass',
      'bonus',
      'lineage',
      'speciesSkills',
      'classSkills',
      'classEquipment',
      'backgroundEquipment',
      'languages',
      'features',
      'cantrips',
      'spells',
      'bookSpells',
      'name',
    ]);
    expect(
      issues(wizardDraft({ size: null, originFeat: '' }), {
        ...context(),
        species: kind('human'),
        builderSpecies: data.species.human,
        builderClass: { ...data.classes.wizard!, skills: null, equipment: [] },
        builderBackground: { ...data.backgrounds.sage!, equipment: [] },
      }),
    ).toEqual(['size', 'originFeat']);
    expect(
      issues(wizardDraft({ size: 'S', originFeat: 'alert', speciesSkills: ['arcana'] }), {
        ...context(),
        species: kind('dwarf'),
        builderSpecies: undefined,
      }),
    ).toEqual([]);
  });
});

describe('building a character', () => {
  it('builds a complete wizard', () => {
    const character = buildCharacter(wizardDraft(), context(), counter(), 5);
    expect(character).toMatchObject({
      name: 'Mira',
      className: 'wizard',
      subclass: '',
      level: 1,
      species: 'elf-xphb',
      background: 'sage',
      abilities: { str: 8, dex: 13, con: 15, int: 17, wis: 12, cha: 10 },
      skillProficiencies: ['arcana', 'history', 'perception'],
      hp: { current: 8, max: 8, temp: 0 },
      spellcastingAbility: 'int',
      spellSlots: [
        { level: 1, longRestMax: 2, usedLongRest: 0, shortRestMax: 0, usedShortRest: 0 },
      ],
      currency: { cp: 0, sp: 0, ep: 0, gp: 55, pp: 0 },
      languages: 'Common, Elvish, Draconic',
      createdAt: 5,
      updatedAt: 5,
    });
    expect(character.features).toEqual([
      { id: 'id0', name: 'Lineage: Dark Elf', source: 'Elf', notes: '' },
    ]);
    expect(character.spells.map((spell) => [spell.name, spell.source])).toEqual([
      ['Dancing Lights', 'Elf'],
      ['Fire Bolt', 'Wizard'],
      ['Light', 'Wizard'],
      ['Mage Hand', 'Wizard'],
      ['Shield', 'Wizard'],
      ['Magic Missile', 'Wizard'],
      ['Sleep', 'Wizard'],
      ['Detect Magic', 'Wizard'],
    ]);
    expect(character.spells[0]).toMatchObject({
      concentration: true,
      spellId: 'dancing-lights',
      extra: true,
    });
    expect(character.spells[1]!.extra).toBeUndefined();
    expect(character.inventory.map((item) => [item.name, item.quantity])).toEqual([
      ['Dagger', 2],
      ['Quarterstaff', 1],
      ['Robe', 1],
      ['Spellbook', 1],
      ["Scholar's Pack", 1],
    ]);
    expect(character.inventory[0]).toMatchObject({
      itemId: 'dagger',
      equipped: true,
      weight: 1,
      weapon: { damage: '1d4', finesse: true, proficient: true, mastery: 'Nick' },
    });
  });

  it('builds a fighter with armor, a size, an origin feat, and pact magic', () => {
    const fighter = buildCharacter(
      wizardDraft({
        classId: 'fighter',
        level: 2,
        size: 'S',
        originFeat: 'alert',
        lineage: '',
        speciesSkills: ['insight'],
        cantrips: [],
        spells: ['missing'],
        classEquipment: 'A',
        backgroundEquipment: 'A',
      }),
      context({
        cls: cls('fighter'),
        builderClass: data.classes.fighter,
        species: kind('human'),
        builderSpecies: data.species.human,
        background: background('acolyte'),
        builderBackground: data.backgrounds.acolyte,
        names: { cls: 'Fighter', species: 'Human' },
      }),
      counter(),
    );
    expect(fighter.features.map((item) => item.name)).toEqual(['Size: Small', 'Alert']);
    expect(fighter.features[1]).toMatchObject({ featId: 'alert', notes: 'Initiative.' });
    expect(fighter.hp.max).toBe(10 + 2 + (6 + 2));
    expect(fighter.spellcastingAbility).toBeNull();
    expect(fighter.spells).toEqual([]);
    expect(fighter.inventory.find((item) => item.name === 'Chain Mail')).toMatchObject({
      armorType: 'heavy',
      baseAc: 16,
      equipped: true,
      itemId: 'chain-mail',
    });
    expect(fighter.inventory.find((item) => item.itemId === undefined)).toMatchObject({
      notes: '',
    });
    expect(fighter.currency.gp).toBe(4 + 8);

    const warlock = buildCharacter(
      wizardDraft({ classId: 'warlock', level: 1, lineage: '', speciesSkills: [] }),
      context({
        cls: cls('warlock'),
        builderClass: data.classes.warlock,
        species: kind('aasimar'),
        builderSpecies: data.species.aasimar,
        builderBackground: undefined,
        background: undefined,
        names: { cls: 'Warlock', species: 'Aasimar' },
      }),
      counter(),
    );
    expect(warlock.spellSlots).toEqual([
      { level: 1, longRestMax: 0, usedLongRest: 0, shortRestMax: 1, usedShortRest: 0 },
    ]);
    expect(warlock.spells[0]).toMatchObject({ name: 'Light', source: 'Aasimar' });
    expect(warlock.background).toBe('');

    const druid = buildCharacter(
      wizardDraft({ classId: 'druid', languages: ['unknown'], size: 'S' }),
      context({
        cls: undefined,
        builderClass: undefined,
        species: undefined,
        builderSpecies: undefined,
      }),
      counter(),
    );
    expect(druid).toMatchObject({ className: '', species: '', hp: { max: 0 } });
    expect(druid.languages).toBe('Common, Unknown');
  });

  it('adds pact slots next to regular slots and class languages', () => {
    const profile = buildCharacter(
      wizardDraft({ classId: 'rogue', languages: [] }),
      context({
        cls: { ...cls('rogue') },
        builderClass: data.classes.rogue,
        names: { cls: 'Rogue', species: 'Elf' },
      }),
      counter(),
    );
    expect(profile.languages).toBe('Common, Thieves Cant');
    const mixed = cls('warlock');
    const table = {
      ...mixed.table,
      headers: [...mixed.table.headers, '1st'],
      rows: mixed.table.rows.map((row) => [...row, '2']),
    };
    expect(
      buildCharacter(
        wizardDraft({ classId: 'warlock' }),
        context({ cls: { ...mixed, table }, builderClass: data.classes.warlock }),
        counter(),
      ).spellSlots,
    ).toEqual([
      { level: 1, longRestMax: 2, usedLongRest: 0, shortRestMax: 1, usedShortRest: 0 },
    ]);
  });

  it('keeps the subclass, higher slots, and random ids', () => {
    const wizard = cls('wizard');
    const character = buildCharacter(
      wizardDraft({ level: 3 }),
      context({ subclass: wizard.subclasses.find((item) => item.name === 'Evoker') }),
    );
    expect(character.subclass).toBe('Evoker|XPHB');
    expect(character.spellSlots.map((slot) => slot.level)).toEqual([1, 2]);
    expect(character.id).toMatch(/-/);
  });

  it('turns equipment options into inventory rows', () => {
    expect(inventoryFor(undefined, new Map(), counter())).toEqual([]);
    expect(
      inventoryFor(
        { key: 'A', gp: 0, items: [{ id: 'gone', name: 'Gone', quantity: 2 }] },
        new Map(),
        counter(),
      ),
    ).toEqual([{ id: 'id0', name: 'Gone', quantity: 2, notes: '' }]);
    expect(
      inventoryFor(
        {
          key: 'A',
          gp: 0,
          items: [{ id: '', name: 'Tool', quantity: 1, choice: 'toolArtisan' }],
        },
        new Map(),
        counter(),
      ),
    ).toEqual([{ id: 'id0', name: 'Tool', quantity: 1, notes: '' }]);
  });
});

describe('creator drafts', () => {
  it('validates stored drafts', () => {
    expect(isCreatorDraft(emptyDraft())).toBe(true);
    expect(
      isCreatorDraft(
        wizardDraft({
          rolled: [10, 12],
          rolledAssign: { str: 0, dex: 1, con: null, int: null, wis: null, cha: null },
        }),
      ),
    ).toBe(true);
    for (const patch of [
      { step: 'x' },
      { level: 0 },
      { bonusMode: 'x' },
      { plus2: 'luck' },
      { size: 'L' },
      { method: 'x' },
      { arrayAssign: null },
      { arrayAssign: { ...emptyDraft().arrayAssign, str: 9 } },
      { arrayAssign: { ...emptyDraft().arrayAssign, str: 0, dex: 0 } },
      { rolled: 'x' },
      { rolled: [1] },
      { rolled: Array(7).fill(10) },
      { pointBuy: { ...emptyDraft().pointBuy, str: 16 } },
      { manual: null },
      { classSkills: [1] },
      { spells: Array(61).fill('a') },
      { classEquipment: 'ABCDE' },
      { name: 'x'.repeat(81) },
    ])
      expect(isCreatorDraft({ ...emptyDraft(), ...patch })).toBe(false);
    expect(isCreatorDraft(null)).toBe(false);
    expect(isCreatorBackup({ version: 1, state: { draft: emptyDraft() } })).toBe(true);
    expect(isCreatorBackup({ version: 2, state: { draft: emptyDraft() } })).toBe(false);
    expect(isCreatorBackup({ version: 1, state: null })).toBe(false);
    expect(isCreatorBackup(null)).toBe(false);
  });
});

describe('custom backgrounds', () => {
  const full = {
    ...emptyCustom(),
    name: 'Cook',
    abilities: ['str', 'con', 'wis'] as AbilityKey[],
    feat: 'alert',
    skills: ['athletics', 'survival'],
    tool: "Cook's Utensils",
  };
  const items = new Map<string, ItemEntry>([
    ['dagger', { id: 'dagger', name: 'Sztylet', englishName: 'Dagger' } as ItemEntry],
    ['pouch', { id: 'pouch', name: 'Pouch' } as ItemEntry],
  ]);

  it('checks the 2024 requirements', () => {
    expect(customComplete(full)).toBe(true);
    expect(customComplete({ ...full, name: ' ' })).toBe(false);
    expect(customComplete({ ...full, abilities: ['str', 'str', 'con'] })).toBe(false);
    expect(customComplete({ ...full, abilities: ['str', 'con'] })).toBe(false);
    expect(customComplete({ ...full, feat: '' })).toBe(false);
    expect(customComplete({ ...full, skills: ['athletics', 'athletics'] })).toBe(false);
    expect(customComplete({ ...full, skills: ['athletics'] })).toBe(false);
    expect(customComplete({ ...full, tool: ' ' })).toBe(false);
  });

  it('recognizes mundane tools', () => {
    expect(isToolItem({ type: 'Gaming Set', rarity: '' })).toBe(true);
    expect(isToolItem({ type: 'Narzędzie', rarity: 'none' })).toBe(true);
    expect(isToolItem({ type: 'Instrument', rarity: 'Rare' })).toBe(false);
    expect(isToolItem({ type: 'Weapon', rarity: '' })).toBe(false);
  });

  it('reads equipment lines and links Compendium items', () => {
    expect(
      parseCustomItems('Dagger\n\n2x Sztylet\r\npouch \u00d7 3\nLucky spoon', items),
    ).toEqual([
      { id: 'dagger', name: 'Dagger', quantity: 1 },
      { id: 'dagger', name: 'Sztylet', quantity: 2 },
      { id: 'pouch', name: 'pouch', quantity: 3 },
      { id: null, name: 'Lucky spoon', quantity: 1 },
    ]);
    expect(parseCustomItems('0 Rope', items)).toEqual([
      { id: null, name: 'Rope', quantity: 1 },
    ]);
    const builder = customBuilder({ ...full, items: 'Pouch', gp: 7 }, items);
    expect(builder).toEqual({
      abilities: ['str', 'con', 'wis'],
      feat: 'alert',
      featLabel: '',
      skills: ['athletics', 'survival'],
      equipment: [
        { key: 'A', items: [{ id: 'pouch', name: 'Pouch', quantity: 1 }], gp: 7 },
        { key: 'B', items: [], gp: 50 },
      ],
    });
    expect(customBuilder(emptyCustom(), items).feat).toBeNull();
    expect(customEntry({ ...full, description: ' Story ' }, 'Alert')).toMatchObject({
      id: 'custom',
      name: 'Cook',
      tools: "Cook's Utensils",
      feat: 'Alert',
      entries: ['Story'],
    });
    expect(customEntry(full, '').entries).toEqual([]);
  });

  it('builds characters from a custom background with missing labels', () => {
    const entry = customEntry(full, '');
    const bare = buildCharacter(
      wizardDraft({ backgroundId: 'custom' }),
      context({ background: entry }),
      counter(),
      5,
    );
    expect(bare).toMatchObject({ background: '', toolProficiencies: '' });
    expect(bare.features.some((feature) => feature.featId === 'alert')).toBe(false);
    const named = buildCharacter(
      wizardDraft({ backgroundId: 'custom', custom: { ...full, description: 'Cooks.' } }),
      context({ background: entry }),
      counter(),
      5,
    );
    expect(named.features).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Cook', source: '', notes: 'Cooks.' }),
        expect.objectContaining({ name: 'alert', notes: '', featId: 'alert' }),
      ]),
    );
    expect(
      issues(wizardDraft({ backgroundId: 'custom' }), { background: entry }),
    ).toContain('customBackground');
  });

  it('validates stored custom backgrounds', () => {
    expect(isCustomBackground(full)).toBe(true);
    for (const patch of [
      { name: 'x'.repeat(81) },
      { abilities: ['str', 'dex', 'con', 'int'] },
      { abilities: ['luck'] },
      { skills: ['a', 'b', 'c'] },
      { gp: 51 },
      { items: 5 },
    ])
      expect(isCustomBackground({ ...full, ...patch })).toBe(false);
    expect(isCustomBackground(null)).toBe(false);
    expect(isCreatorDraft({ ...emptyDraft(), custom: full })).toBe(true);
    expect(isCreatorDraft({ ...emptyDraft(), custom: { ...full, gp: -1 } })).toBe(false);
  });
});

describe('orders and feat spells', () => {
  const druid = (patch: Partial<CreatorDraft> = {}) =>
    wizardDraft({
      classId: 'druid',
      classSkills: ['nature', 'survival'],
      cantrips: ['druidcraft', 'guidance'],
      spells: ['goodberry', 'entangle', 'faerie-fire', 'thunderwave'],
      order: 'warden',
      bookSpells: [],
      equipmentPicks: { 'class:3': 'sprig-of-mistletoe' },
      ...patch,
    });
  const druidContext = (patch: Partial<BuildContext> = {}) =>
    context({
      cls: cls('druid'),
      builderClass: data.classes.druid,
      names: { cls: 'Druid', species: 'Elf' },
      ...patch,
    });

  it('asks Clerics and Druids for an order and adds its extra cantrip', () => {
    expect(issues(druid({ order: '' }), druidContext())).toEqual(['order']);
    expect(issues(druid({ order: 'protector' }), druidContext())).toEqual(['order']);
    expect(issues(druid(), druidContext())).toEqual([]);
    expect(issues(druid({ order: 'magician' }), druidContext())).toEqual(['cantrips']);
    expect(
      issues(
        druid({ order: 'magician', cantrips: ['druidcraft', 'guidance', 'shillelagh'] }),
        druidContext(),
      ),
    ).toEqual([]);
    const profile = casting(druidContext(), 1, finalScores(druid(), ['wis']));
    expect(classCantrips(profile, { order: 'magician' })).toBe(3);
    expect(classCantrips(profile, { order: 'warden' })).toBe(2);
    expect(classCantrips(null, { order: 'magician' })).toBe(0);
  });

  it('asks for Magic Initiate spells from the background list', () => {
    const picks = (featSpells: NonNullable<CreatorDraft['featSpells']>) =>
      issues(wizardDraft({ featSpells }), context());
    expect(picks({})).toEqual(['featSpells']);
    expect(
      picks({ background: { list: 'Wizard', cantrips: ['a'], spells: ['b'] } }),
    ).toEqual(['featSpells']);
    expect(
      picks({ background: { list: 'Cleric', cantrips: ['a', 'b'], spells: ['c'] } }),
    ).toEqual(['featSpells']);
    expect(
      picks({ background: { list: 'Wizard', cantrips: ['a', 'b'], spells: ['c'] } }),
    ).toEqual([]);
  });

  it('needs a different list when Magic Initiate is taken twice', () => {
    const human = (list: string) =>
      issues(
        wizardDraft({
          speciesId: 'human',
          lineage: '',
          speciesSkills: ['insight'],
          size: 'M',
          originFeat: 'magic-initiate',
          featSpells: {
            background: { list: 'Wizard', cantrips: ['a', 'b'], spells: ['c'] },
            origin: { list, cantrips: ['d', 'e'], spells: ['f'] },
          },
        }),
        context({ species: kind('human'), builderSpecies: data.species.human }),
      );
    expect(human('Wizard')).toEqual(['featSpells']);
    expect(human('Druid')).toEqual([]);
  });

  it('finds feat slots and the current pick', () => {
    expect(
      featIds({ originFeat: 'alert' }, { builderBackground: data.backgrounds.sage }),
    ).toEqual({ background: 'magic-initiate', origin: 'alert' });
    expect(featIds({ originFeat: '' }, {})).toEqual({});
    const initiate = featChoice('magic-initiate')!;
    expect(featPick({}, 'background', initiate, 'Magic Initiate (Druid)')).toEqual({
      list: 'Druid',
      cantrips: [],
      spells: [],
    });
    expect(featPick({}, 'origin', initiate)).toEqual({
      list: '',
      cantrips: [],
      spells: [],
    });
    const stored = { list: 'Cleric', cantrips: ['x'], spells: [] };
    expect(featPick({ featSpells: { origin: stored } }, 'origin', initiate)).toBe(stored);
  });

  it('puts the order and feat spells on the character', () => {
    const spellNames = new Map([
      ['druidcraft', { name: 'Druidcraft', level: 0 }],
      ['guidance', { name: 'Guidance', level: 0 }],
      ['dancing-lights', { name: 'Dancing Lights', level: 0 }],
      ['light', { name: 'Light', level: 0 }],
      ['minor-illusion', { name: 'Minor Illusion', level: 0 }],
      ['find-familiar', { name: 'Find Familiar', level: 1 }],
      ['message', { name: 'Message', level: 0 }],
      ['comprehend-languages', { name: 'Comprehend Languages', level: 1 }],
    ]);
    const character = buildCharacter(
      druid({
        order: 'magician',
        spells: [],
        originFeat: 'mark-of-scribing',
        featSpells: {
          background: {
            list: 'Wizard',
            cantrips: ['light', 'minor-illusion'],
            spells: ['find-familiar'],
          },
          origin: { list: 'Wizard', cantrips: ['druidcraft'], spells: [] },
        },
      }),
      druidContext({
        spellNames,
        feats: {
          background: { name: 'Magic Initiate', fixed: [] },
          origin: {
            name: 'Mark of Scribing',
            fixed: ['message', 'comprehend-languages'],
          },
        },
        labels: {
          order: 'Primal Order',
          orderNames: {
            protector: 'Protector',
            thaumaturge: 'Thaumaturge',
            magician: 'Magician',
            warden: 'Warden',
          },
          lineage: 'Lineage',
          lineageNames: {},
          size: 'Size',
          sizes: { S: 'Small', M: 'Medium' },
        },
      }),
      counter(),
      5,
    );
    expect(character.features[2]).toEqual({
      id: 'id2',
      name: 'Primal Order: Magician',
      source: 'Druid',
      notes: '',
      grants: {
        cantrips: 1,
        skillAbility: { ability: 'wis', skills: ['arcana', 'nature'] },
      },
    });
    expect(
      character.spells.map((spell) => [spell.name, spell.source, Boolean(spell.extra)]),
    ).toEqual([
      ['Dancing Lights', 'Elf', true],
      ['Druidcraft', 'Druid', false],
      ['Guidance', 'Druid', false],
      ['Light', 'Magic Initiate', true],
      ['Minor Illusion', 'Magic Initiate', true],
      ['Find Familiar', 'Magic Initiate', true],
      ['Message', 'Mark of Scribing', true],
      ['Comprehend Languages', 'Mark of Scribing', true],
    ]);
    const plain = buildCharacter(
      druid({ order: 'warden' }),
      druidContext({ labels: context().labels }),
      counter(),
      5,
    );
    expect(plain.features[1]).toMatchObject({
      name: ': warden',
      grants: { armor: ['medium'], weapons: ['martial'] },
    });
  });

  it('keeps orders and feat picks in saved drafts', () => {
    const pick = { list: 'Druid', cantrips: ['a'], spells: [] };
    expect(isCreatorDraft({ ...emptyDraft(), order: 'warden' })).toBe(true);
    expect(isCreatorDraft({ ...emptyDraft(), featSpells: { origin: pick } })).toBe(true);
    expect(isCreatorDraft({ ...emptyDraft(), featSpells: { origin: undefined } })).toBe(
      true,
    );
    expect(isCreatorDraft({ ...emptyDraft(), order: 3 })).toBe(false);
    expect(isCreatorDraft({ ...emptyDraft(), featSpells: { other: pick } })).toBe(false);
    expect(isCreatorDraft({ ...emptyDraft(), featSpells: { origin: { list: 1 } } })).toBe(
      false,
    );
    expect(isCreatorDraft({ ...emptyDraft(), featSpells: [] })).toBe(false);
  });
});

describe('level and proficiency choices', () => {
  const fighter = (patch: Partial<CreatorDraft> = {}) =>
    wizardDraft({
      classId: 'fighter',
      backgroundId: 'soldier',
      plus2: 'str',
      plus1: 'con',
      speciesId: 'human',
      lineage: '',
      size: 'M',
      originFeat: 'skilled',
      speciesSkills: ['insight'],
      classSkills: ['acrobatics', 'perception'],
      classEquipment: 'A',
      backgroundEquipment: 'B',
      cantrips: [],
      spells: [],
      bookSpells: [],
      featSpells: {},
      spellAbilities: {},
      toolPicks: { background: 'dice-set' },
      featPicks: { origin: ['history', 'nature', 'lute'] },
      fightingStyle: 'defense',
      masteries: ['longsword', 'shortbow', 'dagger'],
      arrayAssign: { str: 0, dex: 2, con: 1, int: 5, wis: 3, cha: 4 },
      ...patch,
    });
  const fighterContext = (patch: Partial<BuildContext> = {}) =>
    context({
      cls: cls('fighter'),
      builderClass: data.classes.fighter,
      background: background('soldier'),
      builderBackground: data.backgrounds.soldier,
      species: kind('human'),
      builderSpecies: data.species.human,
      builderData: data,
      subclass: cls('fighter').subclasses.find((item) => item.name === 'Champion'),
      names: { cls: 'Fighter', species: 'Human' },
      ...patch,
    });

  it('accepts a complete fighter and lists each missing choice', () => {
    const four = ['longsword', 'shortbow', 'dagger', 'greatsword'];
    expect(issues(fighter(), fighterContext())).toEqual([]);
    expect(issues(fighter({ toolPicks: {} }), fighterContext())).toEqual([
      'backgroundChoices',
    ]);
    expect(issues(fighter({ featPicks: {} }), fighterContext())).toEqual([
      'speciesChoices',
    ]);
    expect(issues(fighter({ masteries: [] }), fighterContext())).toEqual(['features']);
    expect(issues(fighter({ fightingStyle: '' }), fighterContext())).toEqual([
      'features',
    ]);
    expect(issues(fighter({ level: 4, masteries: four }), fighterContext())).toEqual([
      'features',
    ]);
    const asi = {
      level: 4,
      feat: 'ability-score-improvement',
      abilities: ['str', 'str'],
    };
    expect(
      issues(
        fighter({ level: 4, masteries: four, improvements: [asi as never] }),
        fighterContext(),
      ),
    ).toEqual([]);
    expect(
      issues(
        fighter({
          level: 4,
          masteries: four,
          improvements: [{ ...asi, abilities: ['str'] } as never],
        }),
        fighterContext(),
      ),
    ).toEqual(['features']);
    expect(
      issues(
        fighter({
          level: 4,
          masteries: four,
          improvements: [
            { level: 4, feat: 'great-weapon-master', abilities: ['dex'] } as never,
          ],
        }),
        fighterContext(),
      ),
    ).toEqual(['features']);
  });

  it('applies improvements up to their cap', () => {
    const draft = fighter({
      level: 8,
      improvements: [
        {
          level: 4,
          feat: 'ability-score-improvement',
          abilities: ['str', 'str'],
          max: 20,
        },
        {
          level: 6,
          feat: 'ability-score-improvement',
          abilities: ['str', 'con'],
          max: 20,
        },
        { level: 8, feat: 'boon-of-fate', abilities: ['str'], max: 30 },
      ],
    });
    const scores = finalScores(draft, ['str', 'con']);
    expect(scores.str).toBe(21);
    expect(finalScores(fighter(), ['str', 'con']).str).toBe(17);
    expect(scores.con).toBe(finalScores(fighter(), ['str', 'con']).con! + 1);
    expect(
      finalScores({ ...draft, arrayAssign: { ...draft.arrayAssign, str: null } }, [
        'str',
        'con',
      ]).str,
    ).toBeNull();
    const asi = {
      level: 4,
      feat: 'ability-score-improvement',
      abilities: ['str', 'con'] as AbilityKey[],
    };
    const plain = fighterContext();
    delete plain.builderData;
    expect(
      issues(
        fighter({
          level: 4,
          masteries: ['longsword', 'shortbow', 'dagger', 'greatsword'],
          improvements: [asi],
        }),
        plain,
      ),
    ).toEqual([]);
  });

  it('counts languages from class, species and feats', () => {
    const rogue = languageRules(
      { level: 2 },
      { cls: cls('rogue'), builderSpecies: data.species['elf-high'] },
    );
    expect(rogue).toEqual({ granted: ['common', 'thieves-cant', 'elvish'], picks: 2 });
    expect(languageRules({ level: 2 }, { cls: cls('ranger') }).picks).toBe(4);
    expect(
      languageRules(
        { level: 1, originFeat: 'cult-of-the-dragon-initiate' },
        {
          cls: cls('fighter'),
          builderSpecies: { ...data.species.human!, languages: ['draconic'] },
        },
      ),
    ).toEqual({ granted: ['common', 'draconic'], picks: 2 });
    expect(
      languageRules({ level: 1, originFeat: 'harper-agent' }, { cls: cls('fighter') }),
    ).toEqual({ granted: ['common', 'thieves-cant'], picks: 2 });
  });

  it('asks for items that the equipment leaves open', () => {
    const cleric = wizardDraft({ classId: 'cleric', backgroundId: 'acolyte' });
    const entries = {
      builderClass: data.classes.cleric,
      builderBackground: data.backgrounds.acolyte,
    };
    expect(
      equipmentChoiceSlots(
        { ...cleric, classEquipment: 'A', backgroundEquipment: 'A' },
        entries,
      ),
    ).toEqual([
      {
        key: 'class:3',
        choice: 'focusSpellcastingHoly',
        quantity: 1,
        name: 'Holy Symbol',
      },
      {
        key: 'background:2',
        choice: 'focusSpellcastingHoly',
        quantity: 1,
        name: 'Holy Symbol',
      },
    ]);
    const guard = equipmentChoiceSlots(
      { ...cleric, classEquipment: 'B', backgroundEquipment: 'A' },
      { builderClass: data.classes.cleric, builderBackground: data.backgrounds.guard },
    );
    expect(guard).toEqual([]);
  });

  it('starts at the experience of its level with weapons in the sheet language', () => {
    const sword = (generatedItems('items') as ItemEntry[]).find(
      (item) => item.id === 'longsword',
    )!;
    const built = buildCharacter(
      fighter({ level: 5, equipmentPicks: {} }),
      fighterContext({
        items: new Map([['longsword', { ...sword, name: 'Długi Miecz' }]]),
        builderSpecies: { ...data.species.elf!, weapons: ['Longsword', 'Firearms'] },
      }),
    );
    expect(built.xp).toBe(6500);
    expect(
      built.features.flatMap((feature) => feature.grants?.weaponNames ?? []),
    ).toEqual(['Długi Miecz', 'Firearms']);
  });

  it('builds proficiencies, features and spells from every choice', () => {
    const items = new Map(
      generatedItems('items').map((item) => [(item as ItemEntry).id, item as ItemEntry]),
    );
    const built = buildCharacter(
      fighter({
        level: 4,
        masteries: ['longsword', 'shortbow', 'dagger'],
        expertise: ['history'],
        invocations: ['eldritch-mind'],
        improvements: [
          { level: 4, feat: 'great-weapon-master', abilities: ['str'], max: 20 },
        ],
        equipmentPicks: {},
      }),
      fighterContext({
        items,
        featInfo: new Map([
          ['defense', { name: 'Defense', notes: 'AC +1.' }],
          ['great-weapon-master', { name: 'Great Weapon Master', notes: 'Heavy.' }],
        ]),
        optionInfo: new Map([
          ['eldritch-mind', { name: 'Eldritch Mind', notes: 'Focus.' }],
        ]),
        labels: {
          ...context().labels,
          mastery: 'Weapon Mastery',
          improvement: 'ASI',
          proficiencies: 'Proficiencies',
        },
      }),
      counter(),
      5,
    );
    expect(built.features.map((feature) => feature.name)).toEqual([
      'Size: Medium',
      'Alert',
      'Proficiencies',
      'Proficiencies',
      'Defense',
      'Weapon Mastery: Longsword, Shortbow, Dagger',
      'Eldritch Mind',
      'Great Weapon Master',
    ]);
    expect(built.features[2]).toMatchObject({
      source: 'Soldier',
      grants: { tools: ['Dice Set'], toolChoice: 'background' },
    });
    expect(built.features[3]!.grants).toEqual({ tools: ['Lute'] });
    expect(built.features[5]!.grants).toEqual({
      masteries: ['longsword', 'shortbow', 'dagger'],
    });
    expect(built.features[6]!.optionalFeatureId).toBe('eldritch-mind');
    expect(built.features[7]).toMatchObject({
      source: 'Fighter 4',
      featId: 'great-weapon-master',
      notes: 'Heavy.\n+1 Strength',
    });
    expect(built.skillProficiencies).toEqual(
      expect.arrayContaining(['history', 'nature', 'insight']),
    );
    expect(built.skillExpertise).toEqual(['history']);
    expect(built.abilities.str).toBe(18);
    expect(built.inventory.find((item) => item.name === 'Dice Set')).toBeUndefined();
  });

  it('adds the second feat, plain improvements and default labels', () => {
    const built = buildCharacter(
      fighter({
        level: 8,
        backgroundId: 'haunted-one',
        extraFeat: 'skulker',
        masteries: ['longsword', 'mystery-blade'],
        backgroundEquipment: 'A',
        toolPicks: { background: 'dice-set' },
        improvements: [
          { level: 4, feat: 'ability-score-improvement', abilities: ['str', 'str'] },
          { level: 6, feat: '', abilities: [] },
          { level: 8, feat: 'sentinel', abilities: [] },
        ],
      }),
      fighterContext({
        background: background('haunted-one'),
        builderBackground: data.backgrounds['haunted-one'],
        labels: context().labels,
      }),
      counter(),
      5,
    );
    const names = built.features.map((feature) => feature.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'Skulker',
        'Weapon Mastery: Longsword, Mystery Blade',
        'Ability Score Improvement',
        'Sentinel',
      ]),
    );
    expect(built.inventory.map((item) => item.name)).toContain('Dice Set');
    expect(built.features.find((feature) => feature.name === 'Skulker')).toMatchObject({
      featId: 'skulker',
    });
    expect(
      built.features.find((feature) => feature.name === 'Ability Score Improvement'),
    ).not.toHaveProperty('featId');
    expect(
      buildCharacter(
        fighter({ backgroundId: 'haunted-one', extraFeat: 'skulker' }),
        fighterContext({
          background: undefined,
          builderBackground: data.backgrounds['haunted-one'],
        }),
        counter(),
        5,
      ).features.find((feature) => feature.featId === 'skulker'),
    ).toMatchObject({ name: 'Skulker', source: '' });
  });

  it('gives species, feat and spellbook spells their own source', () => {
    const high = buildCharacter(
      wizardDraft({
        speciesId: 'elf-high',
        lineage: '',
        speciesSpells: ['fire-bolt'],
        spellAbilities: { background: 'wis' },
        bookSpells: ['feather-fall'],
      }),
      context({
        species: kind('elf-high'),
        builderSpecies: data.species['elf-high'],
        spellNames: new Map([
          ['fire-bolt', { name: 'Fire Bolt', level: 0 }],
          ['feather-fall', { name: 'Feather Fall', level: 1 }],
          ['find-familiar', { name: 'Find Familiar', level: 1 }],
        ]),
        feats: { background: { name: 'Magic Initiate', fixed: [] } },
        names: { cls: 'Wizard', species: 'Elf (High)' },
      }),
      counter(),
      5,
    );
    expect(
      high.spells.map((spell) => [spell.name, spell.ability, spell.prepared]),
    ).toEqual([
      ['Fire Bolt', 'int', true],
      ['Feather Fall', undefined, false],
      ['Find Familiar', 'wis', true],
    ]);
    expect(high.features[0]).toMatchObject({
      name: 'Elf (High)',
      grants: { weaponNames: ['Longsword', 'Shortsword', 'Shortbow', 'Longbow'] },
    });
    expect(high.languages).toBe(
      'Common, Elvish, Elvish, Draconic'.replace('Elvish, Elvish', 'Elvish'),
    );
  });

  it('reads sizes, lineage names and the spellbook size', () => {
    expect(
      sizeOptions({
        species: kind('gnome-rock'),
        builderSpecies: data.species['gnome-rock'],
      }),
    ).toEqual(['S']);
    expect(
      sizeOptions({ species: kind('verdan'), builderSpecies: data.species.verdan }),
    ).toEqual(['S', 'M']);
    const label = (key: string) => key.toUpperCase();
    expect(lineageLabel('High Elf', label)).toBe('HIGHELF');
    expect(lineageLabel('Black / Acid', label)).toBe('BLACK / ACID');
    expect(lineageLabel('Unknown', label)).toBe('Unknown');
    const profile = casting(context(), 3, finalScores(wizardDraft(), ['int']));
    expect(bookSpellCount(profile)).toBe(4);
    expect(bookSpellCount(null)).toBe(0);
  });

  it('keeps every new choice in saved drafts', () => {
    const full = {
      ...emptyDraft(),
      speciesSpells: ['fire-bolt'],
      spellAbilities: { species: 'int' },
      toolPicks: { background: 'dice-set' },
      equipmentPicks: { 'class:2': 'lute' },
      featPicks: { origin: ['history'] },
      extraFeat: 'gift',
      bookSpells: ['mage-armor'],
      improvements: [{ level: 4, feat: 'x', abilities: ['str'], max: 20 }],
      masteries: ['dagger'],
      fightingStyle: 'defense',
      expertise: ['history'],
      invocations: ['eldritch-mind'],
      metamagic: ['quickened-spell'],
      classTools: ['lute'],
      bonusSkills: ['nature'],
      strike: 'divine-strike',
      arcana: ['eyebite', ''],
    };
    expect(isCreatorDraft(full)).toBe(true);
    for (const broken of [
      { spellAbilities: { species: 'luck' } },
      { toolPicks: { class: 'x' } },
      { equipmentPicks: { 'class:2': 3 } },
      { equipmentPicks: [] },
      { featPicks: { origin: 'history' } },
      { improvements: [{ level: 0, feat: 'x', abilities: [] }] },
      { improvements: [{ level: 4, feat: 'x', abilities: ['str', 'dex', 'con'] }] },
      { improvements: [{ level: 4, feat: 'x', abilities: [], max: 40 }] },
      { improvements: {} },
      { masteries: 'dagger' },
      { extraFeat: 3 },
      { fightingStyle: 3 },
      { classTools: 'lute' },
      { bonusSkills: [1] },
      { strike: 3 },
      { arcana: 'eyebite' },
    ])
      expect(isCreatorDraft({ ...full, ...broken })).toBe(false);
  });

  it('asks for class tools, a later skill, a strike, and the Mystic Arcanum', () => {
    const entries = (id: string) =>
      fighterContext({
        cls: cls(id),
        builderClass: data.classes[id],
        subclass: undefined,
      });
    const listed = (id: string, patch: Partial<CreatorDraft>) =>
      issues(fighter({ classId: id, ...patch }), entries(id));
    expect(listed('bard', {})).toContain('classTools');
    expect(listed('bard', { classTools: ['lute', 'drum', 'lyre'] })).not.toContain(
      'classTools',
    );
    const barbarian = { level: 3, masteries: ['club', 'mace'], fightingStyle: '' };
    expect(listed('barbarian', barbarian)).toContain('features');
    expect(listed('barbarian', { ...barbarian, bonusSkills: ['nature'] })).not.toContain(
      'features',
    );
    expect(listed('warlock', { level: 11 })).toContain('arcana');
    expect(listed('warlock', { level: 11, arcana: ['eyebite'] })).not.toContain('arcana');
  });

  it('puts the class tools, strike, arcanum, and uses on the character', () => {
    const items = new Map(
      (generatedItems('items') as ItemEntry[]).map((item) => [item.id, item]),
    );
    const bard = buildCharacter(
      fighter({
        classId: 'bard',
        classTools: ['lute', 'drum', 'lyre'],
        bonusSkills: ['arcana'],
        strike: 'divine-strike',
        arcana: ['shield', ''],
        toolPicks: {},
        backgroundEquipment: 'A',
      }),
      fighterContext({
        items,
        cls: cls('bard'),
        builderClass: data.classes.bard,
        subclass: undefined,
        names: { cls: 'Bard', species: 'Human', background: 'Soldier PL' },
        strikeInfo: new Map([['divine-strike', { name: 'Strike', notes: 'Hit.' }]]),
        resources: [
          { key: 'bardic-inspiration', name: 'Inspiration', max: 2, reset: 'long' },
        ],
        locale: 'pl',
        labels: {
          ...context().labels,
          arcanum: 'Arcanum',
          kinds: { setGaming: 'a gaming set' },
        },
      }),
      counter(),
    );
    expect(bard.contentLocale).toBe('pl');
    expect(bard.skillProficiencies).toContain('arcana');
    expect(bard.resources).toMatchObject([
      { key: 'bardic-inspiration', max: 2, used: 0, id: expect.stringMatching(/^id/) },
    ]);
    expect(bard.features).toContainEqual(
      expect.objectContaining({
        source: 'Bard',
        grants: { tools: ['Lute', 'Drum', 'Lyre'], toolChoice: 'class' },
      }),
    );
    expect(bard.features).toContainEqual(
      expect.objectContaining({ name: 'Strike', notes: 'Hit.' }),
    );
    expect(bard.spells).toContainEqual(
      expect.objectContaining({ spellId: 'shield', source: 'Arcanum', extra: true }),
    );
    const names = bard.inventory.map((item) => item.name);
    expect(names).toContain('a gaming set');
    const monk = buildCharacter(
      fighter({ classId: 'monk', classTools: ['lute'] }),
      fighterContext({ items, cls: cls('monk'), builderClass: data.classes.monk }),
      counter(),
    );
    expect(monk.inventory.map((item) => item.name)).toContain('Lute');
  });

  it('keeps the faster walk of a lineage', () => {
    const elf = buildCharacter(
      wizardDraft({ lineage: 'Wood Elf' }),
      context(),
      counter(),
    );
    expect(elf.features).toContainEqual(
      expect.objectContaining({ grants: expect.objectContaining({ walkSpeed: 35 }) }),
    );
  });
});
