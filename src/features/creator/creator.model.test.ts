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
import {
  abilitiesIn,
  assign,
  baseScores,
  bonusComplete,
  bonusScores,
  buildCharacter,
  casting,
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
      'cantrips',
      'spells',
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
    });
    expect(character.inventory.map((item) => [item.name, item.quantity])).toEqual([
      ['Dagger', 2],
      ['Quarterstaff', 1],
      ['Robe', 1],
      ["Scholar's Pack", 1],
    ]);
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
    expect(druid.languages).toBe('Common, unknown');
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
    expect(profile.languages).toBe('Common, thieves-cant');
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
