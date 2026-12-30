import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MonsterEntry } from '@/data/compendium/types';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { attackNumbers } from './attack';
import { calculateCr, CR_ROWS, CR_VALUES, type CrInput, crRow } from './cr';
import {
  abilityMod,
  defaultDraft,
  draftInitiative,
  draftProficiency,
  estimateCalc,
  fromMonster,
  hitDie,
  hitPoints,
  isMonsterDraft,
  isMonsterDraftBackup,
  MONSTER_DRAFT_KEY,
  type MonsterDraft,
  signed,
  textEntries,
  toMonsterEntry,
} from './model';

const input = (patch: Partial<CrInput> = {}): CrInput => ({
  expected: '1',
  hp: 75,
  ac: 13,
  dpr: 10,
  attack: 3,
  saveDc: 13,
  useSave: false,
  defense: 'none',
  flying: false,
  saves: 0,
  magicResistance: false,
  legendaryResistance: 0,
  ...patch,
});

const labels = {
  abilities: { str: 'Str', dex: 'Dex', con: 'Con', int: 'Int', wis: 'Wis', cha: 'Cha' },
  crDisplay: (cr: string, xp: string, pb: string) => `${cr} (XP ${xp}; PB ${pb})`,
  speed: (value: string) => value,
  legendaryIntro: (uses: number) => `Uses ${uses}.`,
  locale: 'en',
};

const monster = (patch: Partial<MonsterEntry> = {}): MonsterEntry =>
  ({
    ...(generatedItems('bestiary') as MonsterEntry[]).find(
      (item) => item.id === 'graz-zt',
    )!,
    ...patch,
  }) as MonsterEntry;

describe('challenge rating', () => {
  it('reads the table', () => {
    expect(CR_VALUES).toHaveLength(34);
    expect(crRow('5')).toMatchObject({ pb: 3, ac: 15, xp: 1800 });
    expect(crRow('nope').cr).toBe('0');
  });

  it('rates defense, offense, and their average', () => {
    expect(calculateCr(input())).toMatchObject({
      effectiveHp: 75,
      effectiveAc: 13,
      defensive: { cr: '1' },
      offensive: { cr: '1' },
      final: { cr: '1' },
    });
    expect(calculateCr(input({ hp: 0, dpr: -5 })).final.cr).toBe('0');
    expect(calculateCr(input({ hp: 2000, ac: 19, dpr: 2000, attack: 30 })).final.cr).toBe(
      '30',
    );
    expect(calculateCr(input({ ac: 17 })).defensive.cr).toBe('3');
    expect(calculateCr(input({ ac: 9 })).defensive.cr).toBe('1/4');
    expect(calculateCr(input({ attack: 7 })).offensive.cr).toBe('3');
    expect(calculateCr(input({ useSave: true, saveDc: 9 })).offensive.cr).toBe('1/4');
    expect(calculateCr(input({ hp: 75, dpr: 20 })).final.cr).toBe('2');
    expect(calculateCr(input({ hp: 75, dpr: 15, attack: 1 })).final.cr).toBe('1');
  });

  it('adjusts effective hit points and Armor Class', () => {
    const hp = (expected: string, defense: CrInput['defense'], legendaryResistance = 0) =>
      calculateCr(input({ expected, hp: 100, defense, legendaryResistance })).effectiveHp;
    expect([1, 5, 11, 17].map((cr) => hp(String(cr), 'resistant'))).toEqual([
      200, 150, 125, 100,
    ]);
    expect([1, 5, 11, 17].map((cr) => hp(String(cr), 'immune'))).toEqual([
      200, 200, 150, 125,
    ]);
    expect([1, 5, 11].map((cr) => hp(String(cr), 'none', 2))).toEqual([120, 140, 160]);
    const ac = (patch: Partial<CrInput>) => calculateCr(input(patch)).effectiveAc;
    expect(ac({ flying: true })).toBe(15);
    expect(ac({ flying: true, expected: '11' })).toBe(13);
    expect(ac({ saves: 3 })).toBe(15);
    expect(ac({ saves: 5 })).toBe(17);
    expect(ac({ magicResistance: true })).toBe(15);
  });
});

describe('monster draft model', () => {
  it('computes numbers and validates drafts', () => {
    expect(abilityMod(15)).toBe(2);
    expect(abilityMod(7)).toBe(-2);
    expect(signed(2)).toBe('+2');
    expect(signed(-1)).toBe('-1');
    expect(hitDie('Gargantuan')).toBe(20);
    const draft = defaultDraft();
    expect(hitPoints(draft).formula).toBe('9 (2d8)');
    expect(
      hitPoints({ ...draft, abilities: { ...draft.abilities, con: 14 } }).formula,
    ).toBe('13 (2d8 + 4)');
    expect(
      hitPoints({ ...draft, abilities: { ...draft.abilities, con: 3 } }).formula,
    ).toBe('1 (2d8 - 8)');
    expect(isMonsterDraft(draft)).toBe(true);
    const broken: unknown[] = [
      null,
      { ...draft, name: 1 },
      { ...draft, size: 'Big' },
      { ...draft, ac: 41 },
      { ...draft, hitDice: 0 },
      { ...draft, hpExtra: 1.5 },
      { ...draft, abilities: null },
      { ...draft, abilities: { ...draft.abilities, str: 31 } },
      { ...draft, saves: 'str' },
      { ...draft, saves: ['luck'] },
      { ...draft, saves: ['str', 'str'] },
      { ...draft, cr: '31' },
      { ...draft, legendaryUses: 0 },
      { ...draft, sections: null },
      { ...draft, sections: { ...draft.sections, traits: 'x' } },
      {
        ...draft,
        sections: {
          ...draft.sections,
          traits: Array(31).fill({ id: 'a', name: '', text: '' }),
        },
      },
      {
        ...draft,
        sections: { ...draft.sections, traits: [{ id: 'a', name: '', text: 1 }] },
      },
      { ...draft, calc: null },
      { ...draft, calc: { ...draft.calc, defense: 'all' } },
      { ...draft, homebrewId: 2 },
    ];
    for (const value of broken) expect(isMonsterDraft(value)).toBe(false);
    expect(isMonsterDraftBackup({ version: 1, state: { draft } })).toBe(true);
    expect(isMonsterDraftBackup({ version: 2, state: { draft } })).toBe(false);
    expect(isMonsterDraftBackup({ version: 1, state: null })).toBe(false);
    expect(isMonsterDraftBackup(null)).toBe(false);
    expect(textEntries(' One\nline \n\n\n Two ')).toEqual(['One line', 'Two']);
  });

  it('turns drafts into stat blocks', () => {
    const draft: MonsterDraft = {
      ...defaultDraft(),
      name: ' Bog Hag ',
      acNote: 'natural armor',
      abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 13, cha: 8 },
      saves: ['wis', 'str'],
      cr: '5',
      sections: {
        ...defaultDraft().sections,
        traits: [
          { id: 'a', name: 'Amphibious', text: 'Breathes air.\n\nAnd water.' },
          { id: 'b', name: ' ', text: ' ' },
        ],
        legendaryActions: [{ id: 'c', name: 'Move', text: 'It moves.' }],
      },
    };
    const entry = toMonsterEntry(draft, 'x', labels);
    expect(entry).toMatchObject({
      id: 'x',
      name: 'Bog Hag',
      ac: '12 (natural armor)',
      initiative: '+1 (11)',
      hp: '13 (2d8 + 4)',
      saves: 'Str +6, Wis +4',
      crDisplay: '5 (XP 1,800; PB +3)',
      legendaryIntro: 'Uses 3.',
      traits: [{ name: 'Amphibious', entries: ['Breathes air.', 'And water.'] }],
    });
    expect(toMonsterEntry(defaultDraft(), 'y', labels)).toMatchObject({
      ac: '12',
      legendaryIntro: '',
      saves: '',
    });
  });

  it('copies existing creatures', () => {
    const draft = fromMonster(monster(), 'hb-1');
    expect(draft).toMatchObject({
      name: "Graz'zt",
      size: 'Large',
      ac: 20,
      hitDice: 33,
      hpExtra: 0,
      saves: ['dex', 'con', 'wis'],
      cr: '24',
      homebrewId: 'hb-1',
      calc: { magicResistance: true, legendaryResistance: 3, defense: 'immune' },
    });
    expect(hitPoints(draft).average).toBe(346);
    expect(draft.sections.traits).toHaveLength(2);
    expect(draft.sections.actions.map((section) => section.name)).toContain(
      'Spellcasting',
    );
    const polish = fromMonster(
      monster({
        size: 'Wielki',
        saves: 'Zręczność +9, Mądrość +12, Siła +1',
        ac: '18 (naturalny pancerz)',
        hp: '100 (10d10 + 45)',
        cr: 'x',
        str: 40,
        traits: [],
        spellcasting: undefined as never,
        bonusActions: undefined as never,
        actions: [
          {
            name: 'Wielokrotny atak',
            entries: ['Stwór wykonuje trzy ataki.'],
          },
          {
            name: 'Szpon',
            entries: [{ type: 'list', items: ['{@atkr r} {@hit 7}, {@h}10 (2d6)'] }],
          },
          {
            name: 'Oddech',
            entries: [{ type: 'entries', name: 'Ogień', entries: ['{@dc 15}'] }],
          },
        ],
        speed: '30 stóp, latanie 60 stóp',
        immunities: '',
        resistances: 'a, b, c',
      }),
    );
    expect(polish).toMatchObject({
      size: 'Huge',
      saves: ['dex', 'wis', 'str'],
      ac: 18,
      acNote: 'naturalny pancerz',
      hitDice: 10,
      hpExtra: -15,
      cr: '1/4',
      abilities: { str: 10 },
      calc: {
        attack: 7,
        saveDc: 15,
        useSave: false,
        dpr: 30,
        flying: true,
        defense: 'resistant',
        legendaryResistance: 0,
      },
    });
    expect(polish.sections.actions[2]!.text).toBe('Ogień\n\n{@dc 15}');
    const bare = fromMonster({
      id: 'b',
      name: 'Blob',
      source: 'X',
      srd: false,
    } as unknown as MonsterEntry);
    expect(bare).toMatchObject({
      size: 'Medium',
      ac: 12,
      hitDice: 2,
      saves: [],
      cr: '1/4',
    });
    const saveOnly = estimateCalc(
      monster({
        actions: [{ name: 'Gaze', entries: ['{@dc 14} 9 ({@damage 2d8})'] }],
        speed: '',
        immunities: 'a, b, c',
        traits: [{ name: 'Legendary Resistance (2/Day)', entries: [] }],
      }),
      defaultDraft().calc,
    );
    expect(saveOnly).toMatchObject({
      useSave: true,
      saveDc: 14,
      dpr: 9,
      defense: 'immune',
      legendaryResistance: 2,
      attack: 3,
    });
  });

  it('builds attack numbers', () => {
    const draft = defaultDraft();
    expect(
      attackNumbers(
        { ...draft, abilities: { ...draft.abilities, str: 16 } },
        {
          name: '',
          ranged: false,
          ability: 'str',
          distance: 5,
          count: 2,
          die: 6,
          type: 'fire',
        },
      ),
    ).toEqual({ bonus: 5, average: 10, dice: '2d6 + 3' });
    expect(
      attackNumbers(draft, {
        name: '',
        ranged: true,
        ability: 'dex',
        distance: 80,
        count: 1,
        die: 8,
        type: 'fire',
      }),
    ).toEqual({ bonus: 2, average: 4, dice: '1d8' });
    expect(
      attackNumbers(
        { ...draft, abilities: { ...draft.abilities, dex: 6 } },
        {
          name: '',
          ranged: true,
          ability: 'dex',
          distance: 80,
          count: 1,
          die: 4,
          type: 'fire',
        },
      ),
    ).toEqual({ bonus: 0, average: 1, dice: '1d4 - 2' });
  });
});

describe('monster builder store', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.resetModules());

  async function fresh() {
    vi.resetModules();
    return (await import('./store')).useMonsterBuilderStore;
  }

  it('edits the draft', async () => {
    const store = await fresh();
    const state = () => store.getState().draft;
    store.getState().update({ name: 'Ooze' });
    store.getState().setAbility('str', 18);
    store.getState().toggleSave('str');
    store.getState().toggleSave('dex');
    store.getState().toggleSave('str');
    store.getState().setCalc({ dpr: 30 });
    const a = store.getState().addSection('traits')!;
    const b = store.getState().addSection('traits', { name: 'B', text: 'b' })!;
    store.getState().updateSection('traits', a, { name: 'A' });
    store.getState().updateSection('traits', 'missing', { name: 'Z' });
    store.getState().moveSection('traits', b, -1);
    store.getState().moveSection('traits', b, -1);
    store.getState().moveSection('traits', 'missing', 1);
    expect(state()).toMatchObject({
      name: 'Ooze',
      abilities: { str: 18 },
      saves: ['dex'],
      calc: { dpr: 30 },
      sections: { traits: [{ name: 'B' }, { name: 'A' }] },
    });
    store.getState().removeSection('traits', a);
    expect(state().sections.traits).toHaveLength(1);
    for (let i = 0; i < 29; i++) store.getState().addSection('actions');
    store.getState().addSection('actions');
    expect(store.getState().addSection('actions')).toBeNull();
    expect(JSON.parse(localStorage.getItem(MONSTER_DRAFT_KEY)!).state.draft.name).toBe(
      'Ooze',
    );
    store.getState().load({ ...defaultDraft(), name: 'Loaded' });
    expect(state().name).toBe('Loaded');
    store.getState().reset();
    expect(state()).toEqual(defaultDraft());
  });

  it('reads stored drafts and ignores broken ones', async () => {
    localStorage.setItem(
      MONSTER_DRAFT_KEY,
      JSON.stringify({
        version: 1,
        state: { draft: { ...defaultDraft(), name: 'Kept' } },
      }),
    );
    let store = await fresh();
    expect(store.getState().draft.name).toBe('Kept');
    localStorage.setItem(
      MONSTER_DRAFT_KEY,
      JSON.stringify({ version: 1, state: { draft: {} } }),
    );
    store = await fresh();
    expect(store.getState().draft.name).toBe('');
    localStorage.setItem(MONSTER_DRAFT_KEY, JSON.stringify({ version: 1, state: null }));
    store = await fresh();
    expect(store.getState().draft.name).toBe('');
    localStorage.setItem(
      MONSTER_DRAFT_KEY,
      JSON.stringify({
        version: 1,
        state: { draft: { ...defaultDraft(), name: 'Other tab' } },
      }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: MONSTER_DRAFT_KEY }));
    await vi.waitFor(() => expect(store.getState().draft.name).toBe('Other tab'));
  });
});

describe('table sanity', () => {
  it('keeps ranges ordered', () => {
    for (let index = 1; index < CR_ROWS.length; index++) {
      expect(CR_ROWS[index]!.hp[0]).toBeGreaterThan(CR_ROWS[index - 1]!.hp[1] - 1);
      expect(CR_ROWS[index]!.value).toBeGreaterThan(CR_ROWS[index - 1]!.value);
    }
  });

  it('takes initiative and proficiency from the draft or from the rules', () => {
    const base = defaultDraft();
    const draft = { ...base, cr: '5', abilities: { ...base.abilities, dex: 14 } };
    expect([draftInitiative(draft), draftProficiency(draft)]).toEqual([2, 3]);
    const own = { ...draft, initiative: 7, proficiency: 4, saves: ['dex' as const] };
    expect([draftInitiative(own), draftProficiency(own)]).toEqual([7, 4]);
    const entry = toMonsterEntry(own, 'm', labels);
    expect(entry.initiative).toBe('+7 (17)');
    expect(entry.saves).toBe('Dex +6');
    expect(isMonsterDraft(own)).toBe(true);
    expect(isMonsterDraft({ ...own, initiative: 'fast' })).toBe(false);
    expect(isMonsterDraft({ ...own, proficiency: 99 })).toBe(false);
  });

  it('keeps gear, mythic actions and swarms of a loaded creature', () => {
    const base = generatedItems('bestiary') as MonsterEntry[];
    const find = (id: string) => base.find((entry) => entry.id === id)!;
    const mythic = base.find(
      (entry) => entry.mythicActions?.length && entry.mythicIntro,
    )!;
    const draft = fromMonster({ ...mythic, gear: 'Longsword' });
    expect(draft.gear).toBe('Longsword');
    expect(draft.sections.mythicActions![0]).toMatchObject({ name: '' });
    expect(draft.sections.mythicActions).toHaveLength(mythic.mythicActions!.length + 1);
    expect(isMonsterDraft(draft)).toBe(true);
    const entry = toMonsterEntry(draft, 'm', labels);
    expect(entry.gear).toBe('Longsword');
    expect(entry.mythicActions).toHaveLength(mythic.mythicActions!.length + 1);
    expect(
      fromMonster({ ...mythic, mythicIntro: '' }).sections.mythicActions,
    ).toHaveLength(mythic.mythicActions!.length);
    expect(fromMonster(find('swarm-of-bats')).creatureType).toBe('Swarm of Tiny Beasts');
    expect(isMonsterDraft({ ...draft, gear: 5 })).toBe(false);
    expect(
      isMonsterDraft({ ...draft, sections: { ...draft.sections, traits: undefined } }),
    ).toBe(false);
  });
});
