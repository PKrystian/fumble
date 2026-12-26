import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { generatedItems } from '@/features/spellbook/testCatalog';
import type { NameSet } from '@/features/generators/names';
import { loadCreatorData, type CreatorData } from './data';
import { isCoreSource } from './coreOptions';
import { emptyDraft, finalScores, warnings, type CreatorDraft } from './model';
import { randomDraft, randomName } from './random';
import { resolve } from './resolve';

vi.mock('@/features/compendium/categories', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/compendium/categories')>();
  return {
    ...actual,
    getCategory: (id: string) => {
      const category = actual.getCategory(id);
      return category && { ...category, load: () => Promise.resolve(generatedItems(id)) };
    },
  };
});

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

let data: CreatorData;

beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
  }));
  data = await loadCreatorData('en');
});

describe('random characters', () => {
  it('gives an Eldritch Knight a good casting ability', () => {
    let checked = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const draft = randomDraft(data, {
        rng: seeded(seed),
        level: 5,
        visible: () => true,
        classId: 'fighter',
      });
      if (!draft.subclass.startsWith('Eldritch Knight')) continue;
      checked++;
      expect(finalScores(draft, []).int, `seed ${seed}`).toBeGreaterThanOrEqual(12);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('builds complete drafts without duplicate choices at any level', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const level = seed % 3 === 0 ? 5 : 1;
      const draft = randomDraft(data, { rng: seeded(seed), level, visible: () => true });
      const resolved = resolve(data, { ...draft, name: 'Ash' });
      expect(resolved.issues, `seed ${seed}`).toEqual([]);
      expect(
        resolved.warnings.filter((warning) => warning.kind.startsWith('duplicate')),
        `seed ${seed}`,
      ).toEqual([]);
      expect(draft).toMatchObject({ level, step: 'details', method: 'array' });
      const cls = data.classes.find((pair) => pair.id === draft.classId)!;
      if (level >= 3)
        expect(['XPHB', cls.en.source], `seed ${seed}`).toContain(
          draft.subclass.split('|')[1],
        );
      const kits = data.builder.classes[draft.classId]!.equipment;
      const kit = kits.find((option) => option.key === draft.classEquipment);
      if (kits.length) expect(kit!.items.length, `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  it('fills every class feature choice up to level 20', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const level = [4, 8, 12, 16, 19, 20][seed % 6]!;
      const draft = randomDraft(data, { rng: seeded(seed), level, visible: () => true });
      expect(resolve(data, { ...draft, name: 'Ash' }).issues, `seed ${seed}`).toEqual([]);
      expect(draft.improvements!.length, `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  it('picks class tools, a later skill, a strike, and arcana', () => {
    const one = (id: string, level: number) => {
      const only = { ...data, classes: data.classes.filter((pair) => pair.id === id) };
      const draft = randomDraft(only, { rng: seeded(5), level, visible: () => true });
      expect(resolve(only, { ...draft, name: 'Ash' }).issues).toEqual([]);
      return draft;
    };
    expect(one('bard', 1).classTools).toHaveLength(3);
    expect(one('barbarian', 3).bonusSkills).toHaveLength(1);
    expect(one('druid', 7).strike).not.toBe('');
    expect(one('warlock', 17).arcana!.filter(Boolean)).toHaveLength(4);
  });

  it('takes spells and options only from the core books and the class book', () => {
    const allowed = (source: string, own: string) =>
      isCoreSource(source) || source === own;
    for (let seed = 1; seed <= 30; seed++) {
      const draft = randomDraft(data, {
        rng: seeded(seed),
        level: 5,
        visible: () => true,
      });
      const own = data.classes.find((pair) => pair.id === draft.classId)!.en.source;
      const spells = new Map(data.spells.map((entry) => [entry.id, entry.source]));
      for (const id of [...draft.cantrips, ...draft.spells])
        expect(allowed(spells.get(id)!, own), `seed ${seed}: ${id}`).toBe(true);
      for (const id of draft.invocations ?? []) {
        const option = data.options.find((pair) => pair.id === id)!;
        expect(allowed(option.en.source, own), `seed ${seed}: ${id}`).toBe(true);
      }
    }
  });

  it('casts species and feat spells with the best of the allowed abilities', () => {
    const elf = { ...data, species: data.species.filter((pair) => pair.id === 'elf') };
    for (let seed = 1; seed <= 12; seed++) {
      const draft = randomDraft(elf, {
        rng: seeded(seed),
        level: 1,
        visible: () => true,
      });
      const scores = finalScores(draft, resolve(elf, draft).bonusAbilities);
      const best = Math.max(
        ...(['int', 'wis', 'cha'] as const).map((key) => scores[key]!),
      );
      for (const ability of Object.values(draft.spellAbilities!))
        expect(scores[ability], `seed ${seed}`).toBe(best);
      expect(draft.spellAbilities!.species, `seed ${seed}`).toBeTruthy();
    }
  });

  it('leaves item, feat and option choices empty without data', () => {
    const empty = {
      ...data,
      items: new Map(),
      feats: new Map(),
      options: [],
      classes: data.classes.filter((pair) => pair.id === 'cleric'),
      backgrounds: data.backgrounds.filter((pair) => pair.id === 'haunted-one'),
      species: data.species.filter((pair) => pair.id === 'human-mark-of-making'),
    };
    const draft = randomDraft(empty, { rng: seeded(7), level: 1, visible: () => true });
    expect(draft).toMatchObject({
      extraFeat: '',
      masteries: [],
      toolPicks: { species: '', background: '' },
    });
    const picks = Array.from({ length: 8 }, (_, seed) =>
      randomDraft(empty, { rng: seeded(seed + 1), level: 1, visible: () => true }),
    ).flatMap((each) => Object.values(each.equipmentPicks!));
    expect(picks).toContain('');
    const warlock = randomDraft(
      { ...empty, classes: data.classes.filter((pair) => pair.id === 'warlock') },
      { rng: seeded(7), level: 5, visible: () => true },
    );
    expect(warlock).toMatchObject({ invocations: [], metamagic: [] });
    const fighter = randomDraft(
      { ...empty, classes: data.classes.filter((pair) => pair.id === 'fighter') },
      { rng: seeded(7), level: 1, visible: () => true },
    );
    expect(fighter.fightingStyle).toBe('');
  });

  it('names Pact of the Tome without its option data', () => {
    expect(
      resolve(
        { ...data, options: [] },
        { ...emptyDraft(), invocations: ['pact-of-the-tome'] },
      ).feats.tome,
    ).toEqual({ name: 'pact-of-the-tome', fixed: [] });
  });

  it('respects hidden spells and empty data', () => {
    const wizard = data.classes.find((pair) => pair.id === 'wizard')!;
    const only = { ...data, classes: [wizard] };
    const draft = randomDraft(only, {
      rng: seeded(3),
      level: 1,
      visible: (id) => id !== 'fire-bolt',
    });
    expect(draft.classId).toBe('wizard');
    expect(draft.cantrips).toHaveLength(3);
    expect(draft.cantrips).not.toContain('fire-bolt');
    expect(draft.spells).toHaveLength(resolve(only, draft).profile!.limit);
    const fighter = randomDraft(
      { ...data, classes: data.classes.filter((pair) => pair.id === 'fighter') },
      { rng: seeded(4), level: 1, visible: () => true },
    );
    expect(fighter).toMatchObject({ cantrips: [], spells: [] });
    const bare = randomDraft(
      {
        ...data,
        classes: data.classes.filter((pair) => pair.id === 'fighter'),
        backgrounds: data.backgrounds.filter((pair) => pair.id === 'sage'),
        builder: {
          ...data.builder,
          classes: {
            fighter: { ...data.builder.classes.fighter!, skills: null, equipment: [] },
          },
          backgrounds: { sage: { ...data.builder.backgrounds.sage!, equipment: [] } },
        },
      },
      { rng: seeded(5), level: 1, visible: () => true },
    );
    expect(bare).toMatchObject({
      classSkills: [],
      classEquipment: '',
      backgroundEquipment: '',
    });
    expect(
      randomDraft(
        { ...data, species: [] },
        { rng: Math.random, level: 2, visible: () => true },
      ),
    ).toEqual({ ...emptyDraft(), level: 2, step: 'details' });
  });

  it('keeps a background feat for the species only when it is repeatable', () => {
    const background = data.backgrounds.find((pair) => pair.id === 'sage')!;
    const human = data.species.find((pair) => pair.id === 'human')!;
    const feats = data.originFeats.filter((pair) =>
      ['magic-initiate', 'alert'].includes(pair.id),
    );
    const narrowed = { ...data, backgrounds: [background], species: [human] };
    for (let seed = 1; seed <= 10; seed++) {
      const draft = randomDraft(
        { ...narrowed, originFeats: feats },
        { rng: seeded(seed), level: 1, visible: () => true },
      );
      expect(['magic-initiate', 'alert']).toContain(draft.originFeat);
    }
    const onlyAlert = {
      ...narrowed,
      originFeats: feats.filter((pair) => pair.id === 'alert'),
    };
    const draft = randomDraft(
      {
        ...onlyAlert,
        builder: {
          ...data.builder,
          backgrounds: {
            sage: { ...data.builder.backgrounds.sage!, feat: 'alert' },
          },
        },
      },
      { rng: seeded(2), level: 1, visible: () => true },
    );
    expect(draft.originFeat).toBe('');
  });

  it('picks a name from the matching species table with its surname', () => {
    const sets: NameSet[] = [
      {
        id: 'name-elf-xge',
        name: 'Elf',
        surname: 1,
        surnames: [1],
        tables: [
          { option: 'Adult', rows: [{ min: 1, max: 1, result: 'Ara' }] },
          { option: 'Family', rows: [{ min: 1, max: 1, result: 'Galanodel' }] },
        ],
      },
      {
        id: 'name-orc-x',
        name: 'Orc',
        surname: -1,
        surnames: [],
        tables: [{ option: 'Any', rows: [{ min: 1, max: 1, result: 'Grom' }] }],
      },
      { id: 'name-only-family', name: 'Odd', surname: 0, surnames: [], tables: [] },
    ];
    expect(randomName(sets, 'Elf', () => 0)).toBe('Ara Galanodel');
    expect(randomName(sets, 'Goliath', () => 0.5)).toBe('Grom');
    expect(randomName([sets[2]!], 'Goliath', () => 0)).toBe('');
    expect(randomName([], 'Elf', () => 0)).toBe('');
  });
});

describe('creator warnings', () => {
  const at = (changes: Partial<CreatorDraft>) => {
    const draft: CreatorDraft = {
      ...emptyDraft(),
      classId: 'wizard',
      backgroundId: 'sage',
      plus2: 'int',
      plus1: 'wis',
      speciesId: 'human',
      arrayAssign: { int: 0, con: 1, dex: 2, wis: 3, cha: 4, str: 5 },
      ...changes,
    };
    return resolve(data, draft).warnings;
  };

  it('flags duplicate skills and a duplicate Origin feat', () => {
    expect(at({})).toEqual([]);
    expect(
      at({ speciesSkills: ['arcana'], classSkills: ['history', 'insight'] }),
    ).toEqual([
      { kind: 'duplicateSkill', skill: 'arcana', step: 'species' },
      { kind: 'duplicateSkill', skill: 'history', step: 'equipment' },
    ]);
    expect(at({ speciesSkills: ['insight'], classSkills: ['insight'] })).toEqual([
      { kind: 'duplicateSkill', skill: 'insight', step: 'equipment' },
    ]);
    expect(at({ originFeat: 'magic-initiate' })).toEqual([]);
    expect(
      warnings(
        { ...emptyDraft(), originFeat: 'alert' },
        { builderBackground: { ...data.builder.backgrounds.sage!, feat: 'alert' } },
        { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        null,
        () => false,
      ),
    ).toEqual([{ kind: 'duplicateFeat', step: 'species' }]);
  });

  it('flags a low primary, spellcasting or Constitution score', () => {
    expect(
      at({ arrayAssign: { str: 0, dex: 1, con: 5, int: 4, wis: 2, cha: 3 } }),
    ).toEqual([
      { kind: 'lowPrimary', ability: 'int', score: 12, step: 'abilities' },
      { kind: 'lowConstitution', score: 8, step: 'abilities' },
    ]);
    const scores = { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 };
    expect(
      warnings(
        emptyDraft(),
        { cls: { primaryAbility: 'Strength' } as never },
        scores,
        { ability: 'wis' } as never,
        () => false,
      ),
    ).toEqual([{ kind: 'lowCasting', ability: 'wis', score: 10, step: 'abilities' }]);
    expect(
      warnings(
        emptyDraft(),
        { cls: { primaryAbility: 'Strength' } as never },
        { ...scores, str: null, wis: null },
        { ability: 'wis' } as never,
        () => false,
      ),
    ).toEqual([]);
  });

  it('does not spend picks on spells that the class or subclass grants', () => {
    for (const id of ['paladin', 'druid', 'cleric', 'wizard']) {
      const only = { ...data, classes: data.classes.filter((pair) => pair.id === id) };
      for (let seed = 1; seed <= 12; seed++) {
        const draft = randomDraft(only, {
          rng: seeded(seed),
          level: 5,
          visible: () => true,
        });
        const { classSpells, issues } = resolve(only, { ...draft, name: 'Ash' });
        expect(issues, `${id} ${seed}`).toEqual([]);
        expect(
          [...draft.cantrips, ...draft.spells].filter((spell) =>
            classSpells.includes(spell),
          ),
          `${id} ${seed}`,
        ).toEqual([]);
      }
    }
  });

  it('gives specialist Wizards spells of their school', () => {
    const only = {
      ...data,
      classes: data.classes.filter((pair) => pair.id === 'wizard'),
    };
    const schools = new Map(data.spells.map((spell) => [spell.id, spell.school]));
    const counts = new Set<number>();
    for (let seed = 1; seed <= 25; seed++) {
      const draft = randomDraft(only, {
        rng: seeded(seed),
        level: 5,
        visible: () => true,
      });
      const picks = draft.schoolSpells!;
      counts.add(picks.length);
      expect(new Set(picks.map((id) => schools.get(id))).size).toBeLessThan(2);
      const own = [...draft.spells, ...(draft.bookSpells ?? [])];
      expect(picks.filter((id) => own.includes(id))).toEqual([]);
    }
    expect([...counts]).toEqual([3]);
  });
});
