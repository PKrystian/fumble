import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SourceDataEntry } from '@/data/compendium/types';
import { generatedItems } from '@/features/spellbook/testCatalog';
import english from '@/data/generated/lifegen.json';
import polish from '@/data/generated/pl/lifegen.json';
import {
  availableCards,
  DECK_HISTORY_LIMIT,
  drawCard,
  isDecksBackup,
  isDecksData,
  isDeckState,
  loadPlayableDecks,
  type PlayableDeck,
} from './decks';
import { deckState, useDeckStore } from './deckStore';
import {
  BACKSTORY_KEY,
  isBackstoryBackup,
  isBackstoryData,
  useBackstoryStore,
} from './backstoryStore';
import {
  appendNotes,
  DEFAULT_LIFE_OPTIONS,
  generateLife,
  isLifeOptions,
  isLifeResult,
  lifestyleModifier,
  lifeSummary,
  lifeText,
  lineText,
  loadLifeTables,
  mergeLifeTables,
  rollDice,
  rollOn,
  type LifeLine,
  type LifeResult,
  type LifeTables,
} from './lifegen';
import { loadNameSets, nameSets, pickRow, rollNames } from './names';
import { cachedLoader } from './useLocalizedData';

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

const tables = (english as unknown as { tables: LifeTables }).tables;

function seeded(seed: number) {
  let value = seed;
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let next = Math.imul(value ^ (value >>> 15), 1 | value);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function settledTexts(local: LifeTables) {
  const text = (key: string, row: number, rolls: number[], children?: LifeLine[]) =>
    lineText(local, {
      label: 'x',
      ref: [key, row],
      rolls,
      ...(children ? { children } : {}),
    });
  return {
    enemy: [text('life-events', 3, [1]), text('life-events', 3, [2])],
    possessed: text('supernatural-events', 9, [2]),
    ended: [text('tragedies', 9, [3]), text('tragedies', 9, [4])],
    murdered: [
      text('tragedies', 10, [1], [{ label: 'c', ref: ['cause-of-death', 1] }]),
      text('tragedies', 10, [1], [{ label: 'c', ref: ['cause-of-death', 2] }]),
      text('tragedies', 10, [2], [{ label: 'c', ref: ['cause-of-death', 1] }]),
    ],
    years: [1, 3, 5, 12, 22].map((roll) => text('boons', 9, [roll])),
    weeks: text('weird-stuff', 0, [1]),
    scars: text('adventures', 0, [1, 2]),
    gold: text('adventures', 9, [51]),
    fortune: text('arcane-matters', 9, []),
  };
}

function walk(lines: LifeLine[], visit: (line: LifeLine) => void) {
  for (const line of lines) {
    visit(line);
    if (line.children) walk(line.children, visit);
  }
}

const deck: PlayableDeck = {
  id: 'test-deck',
  name: 'Test Deck',
  source: 'XDMG',
  srd: false,
  cardCount: 4,
  entries: [],
  cards: [
    { name: 'Fool', entries: [], replacement: true },
    { name: 'Sun', entries: [] },
    { name: 'Star', entries: [], count: 2 },
  ],
};

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
  }));
  localStorage.clear();
  useDeckStore.setState({ deckId: '', decks: {} });
  useBackstoryStore.setState({ options: DEFAULT_LIFE_OPTIONS, result: null });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('cached loader', () => {
  it('caches per locale and forgets failures', async () => {
    const load = vi.fn((locale: string) =>
      locale === 'pl' ? Promise.reject(new Error('offline')) : Promise.resolve(locale),
    );
    const get = cachedLoader(load);
    await expect(get('en')).resolves.toBe('en');
    await get('en');
    expect(load).toHaveBeenCalledTimes(1);
    await expect(get('pl')).rejects.toThrow('offline');
    await expect(get('pl')).rejects.toThrow('offline');
    expect(load).toHaveBeenCalledTimes(3);
    get.clear();
    await get('en');
    expect(load).toHaveBeenCalledTimes(4);
  });
});

describe('names', () => {
  const entry = (
    id: string,
    tables: SourceDataEntry['data']['tables'],
  ): SourceDataEntry => ({
    id,
    name: id,
    source: 'XGE',
    srd: false,
    collection: 'name',
    data: { name: id, source: 'XGE', tables },
    entries: [],
  });

  it('keeps valid tables and finds the surname table in English', () => {
    const valid = entry('dwarf', [
      { option: 'Male', table: [{ min: 1, max: 2, result: 'Adrik' }] },
      { option: 'Clan', table: [{ min: 1, max: 1, result: 'Balderk' }] },
      {
        option: 'Broken',
        table: [
          { min: 3, max: 1, result: 'No' },
          { min: 1, max: 1 },
        ],
      },
      { table: [] },
      'text',
    ]);
    const localized = entry('dwarf', [
      { option: 'Mężczyzna', table: [{ min: 1, max: 2, result: 'Adrik' }] },
      { option: 'Ród', table: [{ min: 1, max: 1, result: 'Balderk' }] },
    ]);
    const sets = nameSets(
      [
        localized,
        entry('empty', 'none'),
        entry('human', [{ option: 'A', table: [{ min: 1, max: 1, result: 'Ann' }] }]),
      ],
      [valid],
    );
    expect(sets.map((set) => [set.id, set.surname, set.tables.length])).toEqual([
      ['dwarf', 1, 2],
      ['human', -1, 1],
    ]);
  });

  it('rolls names with and without a surname', () => {
    const table = {
      option: 'Male',
      rows: [
        { min: 1, max: 2, result: 'Adrik' },
        { min: 4, max: 4, result: 'Baern' },
      ],
    };
    expect(pickRow(table.rows, () => 0.99).result).toBe('Baern');
    expect(pickRow(table.rows, () => 0.6).result).toBe('Adrik');
    const surname = { option: 'Clan', rows: [{ min: 1, max: 1, result: 'Balderk' }] };
    expect(rollNames(table, surname, 2, () => 0)).toEqual([
      'Adrik Balderk',
      'Adrik Balderk',
    ]);
    expect(rollNames(table, null, 1, () => 0)).toEqual(['Adrik']);
    const values = [0, 0, 0.99];
    expect(rollNames(table, null, 2, () => values.shift()!)).toEqual(['Adrik', 'Baern']);
    expect(rollNames(table, null, 1)).toHaveLength(1);
    expect(pickRow(table.rows)).toBeDefined();
    const glossed = {
      option: 'Clan',
      rows: [{ min: 1, max: 1, result: 'Vutha (black)' }],
    };
    expect(rollNames(glossed, glossed, 1)).toEqual(['Vutha Vutha']);
  });

  it('loads localized name lists', async () => {
    const sets = await loadNameSets('pl');
    const dwarf = sets.find((set) => set.id === 'name-dwarf-xge')!;
    expect(dwarf.surname).toBe(2);
    expect(dwarf.tables[0]!.option).not.toBe('Female');
  });
});

describe('life tables', () => {
  it('merges complete Polish rows and captions', () => {
    const base = {
      a: { caption: 'A', dice: 'd2', rows: [{ min: 1, max: 2, text: ['x'] }] },
    };
    expect(mergeLifeTables(base, null)).toBe(base);
    expect(mergeLifeTables(base, {})).toBe(base);
    expect(
      mergeLifeTables(base, { tables: { a: { caption: 'B', rows: [['y']] } } }).a,
    ).toEqual({
      caption: 'B',
      dice: 'd2',
      rows: [{ min: 1, max: 2, text: ['y'] }],
    });
    expect(mergeLifeTables(base, { tables: { a: { rows: [['y'], ['z']] } } }).a).toEqual(
      base.a,
    );
    expect(mergeLifeTables(base, { tables: {} }).a).toEqual(base.a);
  });

  it('loads English and Polish tables', async () => {
    const en = await loadLifeTables('en');
    const pl = await loadLifeTables('pl');
    expect(en.parents!.caption).toBe('Parents');
    expect(pl.parents!.caption).not.toBe('Parents');
    expect(pl.parents!.rows).toHaveLength(2);
  });

  it('rolls dice expressions and clamps table rolls', () => {
    expect(rollDice('{@dice 1d4+1}', () => 0.99)).toBe(5);
    expect(rollDice('2d6 - 1', () => 0)).toBe(1);
    expect(rollDice('d6', () => 0)).toBe(1);
    expect(rollDice('3', () => 0)).toBe(3);
    expect(rollDice('none', () => 0)).toBe(0);
    expect(rollDice('d4')).toBeGreaterThan(0);
    const home = tables['childhood-home']!;
    expect(rollOn(home, () => 0, -40)).toBe(0);
    expect(rollOn(home, () => 0.99, 40)).toBe(home.rows.length - 1);
    const gap = {
      caption: '',
      dice: 'd6',
      rows: [
        { min: 1, max: 1, text: [''] },
        { min: 6, max: 6, text: [''] },
      ],
    };
    expect(rollOn(gap, () => 0.5)).toBe(0);
    expect(lifestyleModifier('Wretched (-40)')).toBe(-40);
    expect(lifestyleModifier('Modest')).toBe(0);
  });

  it('follows the tables for chosen options', () => {
    const result = generateLife(
      tables,
      { race: 'dwarf', background: 'sage', className: 'wizard', charisma: 2, age: 9 },
      seeded(1),
    );
    expect(result).toMatchObject({
      race: 'dwarf',
      background: 'sage',
      className: 'wizard',
    });
    expect(result.decisions.map((line) => line.ref![0])).toEqual([
      'background-sage',
      'class-wizard',
    ]);
    expect(result.events[0]!.ref).toEqual(['life-events-by-age', 5]);
    expect(isLifeResult(result)).toBe(true);
  });

  it('falls back to a human when the race table keeps asking the DM', () => {
    const result = generateLife(tables, DEFAULT_LIFE_OPTIONS, () => 0.999);
    expect(result.race).toBe('human');
    expect(result.origins[0]!.ref).toEqual(['parents', 1]);
  });

  it('covers every branch of the tables over many lives', () => {
    const seen = new Set<string>();
    const rng = seeded(7);
    for (let index = 0; index < 1500; index++) {
      const result = generateLife(tables, DEFAULT_LIFE_OPTIONS, rng);
      for (const section of [result.origins, result.decisions, result.events])
        walk(section, (line) => {
          seen.add(line.label);
          if (line.ref) seen.add(`${line.ref[0]}:${line.ref[1]}`);
        });
      seen.add(`race:${result.race}`);
    }
    for (const key of [
      'heritage',
      'causeOfDeath',
      'absentMother',
      'absentFather',
      'sibling',
      'person',
      'crime',
      'punishment',
      'class',
      'life-events:12',
      'tragedies:10',
      'family:8',
      'family:9',
      'family:10',
      'race:half-orc',
      'race:elf',
    ])
      expect(seen).toContain(key);
  });

  it('settles half and half rows and drops the notes for the roller', () => {
    const half: LifeTables = {
      cause: {
        caption: 'Cause',
        dice: 'd1',
        rows: [{ min: 1, max: 1, text: ['a sword (50%) or a fall (50%)'] }],
      },
      next: {
        caption: 'Next',
        dice: 'd1',
        rows: [
          { min: 1, max: 1, text: ['You met a friend. Roll on the Friends table.'] },
        ],
      },
    };
    expect(lineText(half, { label: 'x', ref: ['cause', 0], half: 0 })).toBe('A sword');
    expect(lineText(half, { label: 'x', ref: ['cause', 0], half: 1 })).toBe('A fall');
    const met: LifeLine = { label: 'x', ref: ['next', 0] };
    expect(lineText(half, met)).toBe('You met a friend.');

    const rng = seeded(11);
    const halves = new Set<unknown>();
    for (let index = 0; index < 400; index++) {
      const result = generateLife(tables, DEFAULT_LIFE_OPTIONS, rng);
      for (const section of [result.origins, result.decisions, result.events])
        walk(section, (line) => {
          expect(lineText(tables, line)).not.toContain('(50%)');
          if (line.half !== undefined) halves.add(line.half);
        });
    }
    expect([...halves].sort()).toEqual([0, 1]);
  });

  it.each([
    ['en', tables],
    ['pl', mergeLifeTables(tables, polish as never)],
  ])('rolls every die left in the %s texts', (_, local) => {
    const rng = seeded(21);
    for (let index = 0; index < 400; index++) {
      const result = generateLife(tables, DEFAULT_LIFE_OPTIONS, rng);
      expect(isLifeResult(result)).toBe(true);
      for (const section of [result.origins, result.decisions, result.events])
        walk(section, (line) => {
          if (line.ref?.[0] === 'life-events-by-age') return;
          expect(lineText(local, line)).not.toMatch(/@dice|Roll|Rzuć |rzuć /);
        });
    }
  });

  it('settles the rolls inside the texts', () => {
    expect(settledTexts(tables)).toMatchInlineSnapshot(`
      {
        "ended": [
          "A romantic relationship ended. It ended with bad feelings.",
          "A romantic relationship ended. It ended amicably.",
        ],
        "enemy": [
          "You made an enemy of an adventurer. You are to blame for the rift.",
          "You made an enemy of an adventurer. You are blameless.",
        ],
        "fortune": "Your fortune was read by a diviner. The DM picks one event as a portent of your future (which might or might not come true).",
        "gold": "You found a considerable amount of treasure on your adventure. You have 51 gp left from your share of it.",
        "murdered": [
          "A current or prospective romantic partner of yours died. You were responsible, whether directly or indirectly.",
          "A current or prospective romantic partner of yours died.",
          "A current or prospective romantic partner of yours died.",
        ],
        "possessed": "You were briefly possessed. What kind of creature possessed you: devil.",
        "scars": "You nearly died. You have nasty scars on your body, and you are missing an ear, 1 finger, or 2 toes.",
        "weeks": "You were turned into a toad and remained in that form for 1 week.",
        "years": [
          "A distant relative left you a stipend that enables you to live at the comfortable lifestyle for 1 year. If you choose to live at a higher lifestyle, you reduce the price of the lifestyle by 2 gp during that time period.",
          "A distant relative left you a stipend that enables you to live at the comfortable lifestyle for 3 years. If you choose to live at a higher lifestyle, you reduce the price of the lifestyle by 2 gp during that time period.",
          "A distant relative left you a stipend that enables you to live at the comfortable lifestyle for 5 years. If you choose to live at a higher lifestyle, you reduce the price of the lifestyle by 2 gp during that time period.",
          "A distant relative left you a stipend that enables you to live at the comfortable lifestyle for 12 years. If you choose to live at a higher lifestyle, you reduce the price of the lifestyle by 2 gp during that time period.",
          "A distant relative left you a stipend that enables you to live at the comfortable lifestyle for 22 years. If you choose to live at a higher lifestyle, you reduce the price of the lifestyle by 2 gp during that time period.",
        ],
      }
    `);
    expect(settledTexts(mergeLifeTables(tables, polish as never))).toMatchInlineSnapshot(`
      {
        "ended": [
          "Skończył się twój związek. Rozstaliście się w złości.",
          "Skończył się twój związek. Rozstaliście się w zgodzie.",
        ],
        "enemy": [
          "Zyskałeś wroga wśród poszukiwaczy przygód. To ty zawiniłeś.",
          "Zyskałeś wroga wśród poszukiwaczy przygód. Jesteś bez winy.",
        ],
        "fortune": "Wróżbita odczytał twój los. MG wybiera jedno z tych wydarzeń jako zapowiedź twojej przyszłości (która może się spełnić lub nie).",
        "gold": "Podczas przygody znalazłeś sporo skarbów. Z twojej części zostało ci 51 sz.",
        "murdered": [
          "Zmarł twój obecny lub przyszły partner. To ty ponosisz winę, bezpośrednio lub pośrednio.",
          "Zmarł twój obecny lub przyszły partner.",
          "Zmarł twój obecny lub przyszły partner.",
        ],
        "possessed": "Na krótko zostałeś opętany. Co cię opętało: diabeł.",
        "scars": "Niemal zginąłeś. Masz na ciele paskudne blizny i brakuje ci ucha, 1 palca u rąk albo 2 palców u stóp.",
        "weeks": "Zamieniono cię w ropuchę i pozostałeś w tej postaci przez 1 tydzień.",
        "years": [
          "Daleki krewny zostawił ci rentę, która pozwala ci przez 1 rok prowadzić wygodny styl życia. Jeśli wybierzesz wyższy styl życia, przez ten czas płacisz za niego o 2 sz mniej.",
          "Daleki krewny zostawił ci rentę, która pozwala ci przez 3 lata prowadzić wygodny styl życia. Jeśli wybierzesz wyższy styl życia, przez ten czas płacisz za niego o 2 sz mniej.",
          "Daleki krewny zostawił ci rentę, która pozwala ci przez 5 lat prowadzić wygodny styl życia. Jeśli wybierzesz wyższy styl życia, przez ten czas płacisz za niego o 2 sz mniej.",
          "Daleki krewny zostawił ci rentę, która pozwala ci przez 12 lat prowadzić wygodny styl życia. Jeśli wybierzesz wyższy styl życia, przez ten czas płacisz za niego o 2 sz mniej.",
          "Daleki krewny zostawił ci rentę, która pozwala ci przez 22 lata prowadzić wygodny styl życia. Jeśli wybierzesz wyższy styl życia, przez ten czas płacisz za niego o 2 sz mniej.",
        ],
      }
    `);
  });

  it('checks stored rolls', () => {
    const result = generateLife(tables, DEFAULT_LIFE_OPTIONS, seeded(3));
    const withRolls = (rolls: unknown) => ({
      ...result,
      events: [{ label: 'event', rolls }],
    });
    expect(isLifeResult(withRolls([1, 6]))).toBe(true);
    for (const rolls of ['1', [1.5], [1, 2, 3, 4, 5, 6]])
      expect(isLifeResult(withRolls(rolls))).toBe(false);
    expect(
      lineText(tables, { label: 'x', ref: ['adventures', 0], rolls: [2] }),
    ).toContain('or  toes');
  });

  it('gives a met adventurer a class', () => {
    const rng = seeded(4);
    let met = 0;
    for (let index = 0; index < 200; index++)
      walk(generateLife(tables, DEFAULT_LIFE_OPTIONS, rng).events, (line) => {
        if (line.ref?.[0] !== 'life-events' || ![3, 4].includes(line.ref[1])) return;
        if (!line.children) return;
        met++;
        expect(line.children[0]!.children![1]).toMatchObject({
          ref: ['occupation', 1],
          children: [{ label: 'class' }],
        });
      });
    expect(met).toBeGreaterThan(0);
  });

  it('writes the result as text', () => {
    const result = generateLife(tables, DEFAULT_LIFE_OPTIONS, seeded(3));
    expect(lifeSummary(tables, result).race).toBeTruthy();
    const text = lifeText(
      tables,
      result,
      (key, number) => (number ? `${key} ${number}` : key),
      (value) => value.toUpperCase(),
    );
    expect(text.split('\n').slice(0, 3)).toEqual([
      `race: ${lifeSummary(tables, result).race}`,
      `background: ${lifeSummary(tables, result).background}`,
      `class: ${lifeSummary(tables, result).className}`,
    ]);
    expect(text).toContain('\norigins\n- parents: ');
    expect(lineText(tables, { label: 'x', ref: ['missing', 0] })).toBe('');
    expect(lineText(tables, { label: 'x', value: '3' })).toBe('3');
    expect(lineText(tables, { label: 'x' })).toBe('');
    expect(
      lifeText(
        tables,
        {
          ...result,
          origins: [{ label: 'person', children: [{ label: 'sibling', number: 2 }] }],
        },
        (key, number) => (number ? `${key} ${number}` : key),
        (value) => value,
      ),
    ).toContain('- person\n  - sibling 2');
  });

  it('validates stored options and results', () => {
    const result: LifeResult = generateLife(tables, DEFAULT_LIFE_OPTIONS, seeded(5));
    expect(isLifeResult(JSON.parse(JSON.stringify(result)))).toBe(true);
    expect(isLifeResult({ ...result, race: 'orc' })).toBe(false);
    expect(isLifeResult({ ...result, background: 'pirate' })).toBe(false);
    expect(isLifeResult({ ...result, className: 'pirate' })).toBe(false);
    expect(isLifeResult({ ...result, events: 'x' })).toBe(false);
    const bad = (line: unknown) => isLifeResult({ ...result, origins: [line] });
    expect(bad(null)).toBe(false);
    expect(bad({ label: 1 })).toBe(false);
    expect(bad({ label: 'x'.repeat(41) })).toBe(false);
    expect(bad({ label: 'x', ref: ['a'] })).toBe(false);
    expect(bad({ label: 'x', ref: [1, 1] })).toBe(false);
    expect(bad({ label: 'x', ref: ['a', 0.5] })).toBe(false);
    expect(bad({ label: 'x', ref: 'a' })).toBe(false);
    expect(bad({ label: 'x', value: 1 })).toBe(false);
    expect(bad({ label: 'x', number: 'one' })).toBe(false);
    expect(bad({ label: 'x', half: 2 })).toBe(false);
    expect(bad({ label: 'x', half: 1 })).toBe(true);
    expect(bad({ label: 'x', children: 'x' })).toBe(false);
    expect(bad({ label: 'x', children: [{ label: 2 }] })).toBe(false);
    const deep = (depth: number): LifeLine =>
      depth ? { label: 'x', children: [deep(depth - 1)] } : { label: 'x' };
    expect(bad(deep(5))).toBe(false);
    expect(bad(deep(4))).toBe(true);
    expect(
      isLifeResult({
        ...result,
        origins: Array.from({ length: 51 }, () => ({ label: 'x' })),
      }),
    ).toBe(false);

    expect(isLifeOptions(DEFAULT_LIFE_OPTIONS)).toBe(true);
    expect(
      isLifeOptions({
        race: 'elf',
        background: 'sage',
        className: 'monk',
        charisma: 3,
        age: 2,
      }),
    ).toBe(true);
    expect(isLifeOptions(null)).toBe(false);
    for (const change of [
      { race: 'orc' },
      { background: 'pirate' },
      { className: 'pirate' },
      { charisma: 1.5 },
      { charisma: -6 },
      { charisma: 11 },
      { age: 6 },
      { age: -1 },
      { age: 'old' },
    ])
      expect(isLifeOptions({ ...DEFAULT_LIFE_OPTIONS, ...change })).toBe(false);
  });

  it('appends text to character notes', () => {
    expect(appendNotes('', 'Story')).toBe('Story');
    expect(appendNotes('  ', 'Story')).toBe('Story');
    expect(appendNotes('Old\n', 'Story')).toBe('Old\n\nStory');
  });
});

describe('backstory store', () => {
  it('keeps options and results and validates backups', async () => {
    const store = useBackstoryStore.getState();
    store.setOptions({ charisma: 2 });
    expect(useBackstoryStore.getState().options).toEqual({
      ...DEFAULT_LIFE_OPTIONS,
      charisma: 2,
    });
    const result = generateLife(tables, DEFAULT_LIFE_OPTIONS, seeded(9));
    useBackstoryStore.getState().setResult(result);
    expect(useBackstoryStore.getState().result).toBe(result);
    const saved = JSON.parse(localStorage.getItem(BACKSTORY_KEY)!);
    expect(isBackstoryBackup(saved)).toBe(true);
    expect(isBackstoryBackup({ ...saved, version: 2 })).toBe(false);
    expect(isBackstoryBackup(null)).toBe(false);
    expect(isBackstoryData(null)).toBe(false);
    expect(
      isBackstoryData({ options: DEFAULT_LIFE_OPTIONS, result: { race: 'x' } }),
    ).toBe(false);

    localStorage.setItem(
      BACKSTORY_KEY,
      JSON.stringify({ state: { options: {} }, version: 1 }),
    );
    await useBackstoryStore.persist.rehydrate();
    expect(useBackstoryStore.getState().options.charisma).toBe(2);
    localStorage.setItem(
      BACKSTORY_KEY,
      JSON.stringify({
        state: { options: { ...DEFAULT_LIFE_OPTIONS, charisma: 4 }, result: null },
        version: 1,
      }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: BACKSTORY_KEY }));
    await vi.waitFor(() => expect(useBackstoryStore.getState().options.charisma).toBe(4));
  });
});

describe('decks', () => {
  it('loads only decks with cards', async () => {
    const decks = await loadPlayableDecks('en');
    expect(decks.length).toBeGreaterThan(10);
    expect(decks.every((item) => item.cards.length > 0)).toBe(true);
    expect(generatedItems('decks').length).toBeGreaterThanOrEqual(decks.length);
    const pl = await loadPlayableDecks('pl');
    expect(pl.find((item) => item.id === 'deck-of-many-things')!.cards[0]!.name).not.toBe(
      'Balance',
    );
  });

  it('draws cards, keeps returning and repeated cards, and limits history', () => {
    const empty = { removed: [], history: [] };
    expect(availableCards(deck, empty)).toEqual([0, 1, 2, 2]);
    const fool = drawCard(deck, empty, () => 0)!;
    expect(fool).toEqual({ index: 0, state: { removed: [], history: [0] } });
    const star = drawCard(deck, fool.state, () => 0.9)!;
    expect(star.state.removed).toEqual([]);
    const sun = drawCard(deck, star.state, () => 0.3)!;
    expect(sun.state).toEqual({ removed: [1], history: [1, 2, 0] });
    expect(drawCard(deck, { removed: [0, 1, 2], history: [] })).toBeNull();
    const long = {
      removed: [],
      history: Array.from({ length: DECK_HISTORY_LIMIT }, () => 1),
    };
    expect(drawCard(deck, long)!.state.history).toHaveLength(DECK_HISTORY_LIMIT);
  });

  it('validates stored decks', () => {
    expect(isDeckState({ removed: [1], history: [0] })).toBe(true);
    expect(isDeckState({ removed: [-1], history: [] })).toBe(false);
    expect(isDeckState({ removed: [1000], history: [] })).toBe(false);
    expect(isDeckState({ removed: [], history: Array(31).fill(0) })).toBe(false);
    expect(isDeckState({ removed: 'x', history: [] })).toBe(false);
    expect(isDeckState([])).toBe(false);
    const data = { deckId: 'a', decks: { a: { removed: [], history: [] } } };
    expect(isDecksData(data)).toBe(true);
    expect(isDecksData({ ...data, deckId: 1 })).toBe(false);
    expect(isDecksData({ ...data, deckId: 'x'.repeat(201) })).toBe(false);
    expect(isDecksData({ ...data, decks: null })).toBe(false);
    expect(isDecksData({ ...data, decks: { a: null } })).toBe(false);
    expect(
      isDecksData({
        ...data,
        decks: Object.fromEntries(
          Array.from({ length: 101 }, (_, index) => [
            index,
            { removed: [], history: [] },
          ]),
        ),
      }),
    ).toBe(false);
    expect(isDecksBackup({ version: 1, state: data })).toBe(true);
    expect(isDecksBackup({ version: 2, state: data })).toBe(false);
    expect(isDecksBackup(null)).toBe(false);
  });

  it('stores draws per deck', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const store = useDeckStore.getState();
    store.select('test-deck');
    expect(useDeckStore.getState().draw(deck)).toBe(0);
    expect(deckState(useDeckStore.getState(), 'test-deck').history).toEqual([0]);
    expect(deckState(useDeckStore.getState(), 'other')).toEqual({
      removed: [],
      history: [],
    });
    useDeckStore.setState({
      decks: {
        'test-deck': { removed: [0, 1, 2], history: [] },
        x: { removed: [], history: [] },
      },
    });
    expect(useDeckStore.getState().draw(deck)).toBeNull();
    useDeckStore.getState().shuffle('test-deck');
    expect(Object.keys(useDeckStore.getState().decks)).toEqual(['x']);
    localStorage.setItem(
      'fumble-decks',
      JSON.stringify({ state: { deckId: 2 }, version: 1 }),
    );
    await useDeckStore.persist.rehydrate();
    expect(useDeckStore.getState().deckId).toBe('test-deck');
    localStorage.setItem(
      'fumble-decks',
      JSON.stringify({ state: { deckId: 'b', decks: {} }, version: 1 }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: 'fumble-decks' }));
    await vi.waitFor(() => expect(useDeckStore.getState().deckId).toBe('b'));
  });
});
