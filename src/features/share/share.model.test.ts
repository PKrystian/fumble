import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { ENCOUNTER_LIMIT, type SavedEncounter } from '@/features/dm/encounterModel';
import { useEncounterStore } from '@/features/dm/encounterStore';
import { createFaction, FACTION_LIMIT } from '@/features/factions/model';
import { useFactionsStore } from '@/features/factions/store';
import { newSetup, SETUP_LIMIT } from '@/features/dpr/model';
import { useDprStore } from '@/features/dpr/store';
import { defaultDraft } from '@/features/monsters/model';
import { useMonsterBuilderStore } from '@/features/monsters/store';
import { createPlan, PLAN_LIMIT } from '@/features/planner/model';
import { createNpc, NPC_LIMIT } from '@/features/npcs/model';
import { useNpcsStore } from '@/features/npcs/store';
import { usePlansStore } from '@/features/planner/store';
import { emptySheet, RESPONSE_LIMIT } from '@/features/safety/model';
import { useSafetyStore } from '@/features/safety/store';
import type { Shop } from '@/features/shops/model';
import { useShopsStore } from '@/features/shops/store';
import { createSpellbook, SPELLBOOK_LIMIT } from '@/features/spellbook/model';
import { useSpellbookStore } from '@/features/spellbook/store';
import { createTable, TABLE_LIMIT } from '@/features/tables/model';
import { useTablesStore } from '@/features/tables/store';
import { MEETING_LIMIT } from '@/features/schedule/model';
import { useScheduleStore } from '@/features/schedule/store';
import { canCompress, decodeShare, encodeShare, SHARE_TEXT_LIMIT } from './codec';
import {
  hasPrivateNotes,
  prepareShare,
  readShared,
  type ShareEntry,
  shareName,
  shareSummary,
} from './entries';
import { importShared } from './importShared';

const t = (key: string, values?: Record<string, string | number>) =>
  `${key}${values ? ` ${JSON.stringify(values)}` : ''}`;

const book = createSpellbook({
  name: 'Wizard book',
  edition: '2024',
  classId: 'wizard',
  subclass: '',
  level: 3,
  modifier: 3,
  multiclass: [],
});
const plan = createPlan(
  'p1',
  { name: 'Plan', edition: '2024', characterId: 'c9', con: 2 },
  'fighter',
  1,
);
const encounter: SavedEncounter = {
  id: 'e1',
  name: 'Ambush',
  target: 'moderate',
  party: [{ id: 'g1', count: '4', level: '3' }],
  monsters: [
    {
      id: 'm1',
      name: 'Goblin',
      original: 'Goblin',
      source: 'XMM',
      cr: '1/4',
      xp: 50,
      lairXp: null,
      ac: 15,
      hp: 10,
      initiative: 2,
      count: 3,
      inLair: false,
    },
  ],
};
const table = {
  ...createTable('t1', 'Weather', [{ id: 'r1', text: 'Rain', weight: 1 }], 1, 'd4'),
  history: [{ roll: 2, rowId: 'r1', text: 'Rain', at: 1 }],
};
const shop: Shop = {
  id: 's1',
  name: 'Curios',
  keeper: 'Ada',
  trait: 'kind',
  description: '',
  settings: {
    kind: 'magic',
    settlement: 'town',
    level: 5,
    theme: 'none',
    prices: 'fair',
  },
  lines: [{ kind: 'item', id: 'potion', name: 'Potion', price: 5000, quantity: 2 }],
  createdAt: 1,
};
const character = {
  ...createCharacter('Mira'),
  level: 4,
  species: 'Elf',
  className: 'Wizard',
};

const entries: ShareEntry[] = [
  { kind: 'character', data: character },
  { kind: 'spellbook', data: book },
  { kind: 'plan', data: plan },
  { kind: 'encounter', data: encounter },
  { kind: 'table', data: { ...table, history: [] } },
  { kind: 'shop', data: shop },
  { kind: 'dpr', data: { ...newSetup(), name: 'Fighter' } },
  {
    kind: 'monster',
    data: { ...defaultDraft(), name: 'Ogre', cr: '2', homebrewId: 'h1' },
  },
  { kind: 'faction', data: createFaction('Harpers', 'arcane', 1) },
  {
    kind: 'safety',
    data: { ...emptySheet(), name: 'Ana', ratings: { torture: 'line', insects: 'veil' } },
  },
  {
    kind: 'npc',
    data: createNpc({
      name: 'Volo',
      species: 'Human',
      location: 'Waterdeep',
      secret: 'Spy',
      factionId: 'f1',
      links: [{ id: 'l1', npcId: 'x', label: '' }],
    }),
  },
];

describe('share codec', () => {
  it('round trips every kind of entry', async () => {
    for (const entry of entries) {
      const fragment = await encodeShare(entry.kind, entry.data);
      expect(fragment.startsWith(`2.${entry.kind}.z`)).toBe(true);
      const received = readShared((await decodeShare(`#${fragment}`))!)!;
      expect(received.kind).toBe(entry.kind);
      expect(shareName(received)).toBe(shareName(entry));
    }
    expect(canCompress()).toBe(true);
  });

  it('falls back to plain links without compression', async () => {
    const setup = { ...newSetup(), name: 'Łucznik' };
    const fragment = await encodeShare('dpr', setup);
    vi.stubGlobal('CompressionStream', undefined);
    expect(canCompress()).toBe(false);
    const plain = await encodeShare('dpr', setup);
    expect(plain.startsWith('2.dpr.j')).toBe(true);
    expect(readShared((await decodeShare(plain))!)!.data.name).toBe('Łucznik');
    expect(await decodeShare(fragment)).toBeNull();
    vi.unstubAllGlobals();
  });

  it('rejects broken links', async () => {
    const valid = await encodeShare('shop', shop);
    for (const text of [
      '',
      'hello',
      valid.replace(/^2\./, '3.'),
      valid.replace('.shop.', '.boat.'),
      valid.replace('.z', '.x'),
      `1.shop.z${'A'.repeat(SHARE_TEXT_LIMIT)}`,
      '1.shop.zAAAA',
      '1.shop.jA',
      '1.shop.jbm90IGpzb24',
    ])
      expect(await decodeShare(text)).toBeNull();
    expect(
      await decodeShare(await encodeShare('shop', 'a'.repeat(4_000_001))),
    ).toBeNull();
  });
});

describe('shared entries', () => {
  it('reads valid entries and rejects the rest', () => {
    for (const entry of entries) expect(readShared(entry)).toEqual(entry);
    expect(readShared({ kind: 'character', data: { name: 1 } })).toBeNull();
    expect(readShared({ kind: 'shop', data: { ...shop, lines: 'x' } })).toBeNull();
    expect(readShared({ kind: 'monster', data: null })).toBeNull();
  });

  it('prepares entries for sharing', () => {
    const portrait = { ...character, portrait: 'data:image/png;base64,AAAA' };
    expect(prepareShare({ kind: 'character', data: portrait }).data).toMatchObject({
      portrait: '',
    });
    const linked = { ...character, portrait: 'https://example.com/a.png' };
    expect(prepareShare({ kind: 'character', data: linked }).data).toEqual(linked);
    const noted: ShareEntry = {
      kind: 'character',
      data: { ...character, notes: 'Secret pact' },
    };
    expect(hasPrivateNotes(noted)).toBe(true);
    expect(hasPrivateNotes({ kind: 'character', data: character })).toBe(false);
    expect(prepareShare(noted).data).toMatchObject({ notes: '', downtime: [] });
    expect(prepareShare(noted, true).data).toMatchObject({ notes: 'Secret pact' });
    expect(prepareShare({ kind: 'table', data: table }).data).toMatchObject({
      history: [],
    });
    expect(prepareShare(entries[7]!).data).toMatchObject({ homebrewId: '' });
    expect(prepareShare(entries[10]!).data).toMatchObject({
      secret: '',
      factionId: '',
      links: [],
    });
    expect(prepareShare(entries[1]!)).toBe(entries[1]);
  });

  it('names and summarizes entries', () => {
    expect(entries.map(shareName)).toEqual([
      'Mira',
      'Wizard book',
      'Plan',
      'Ambush',
      'Weather',
      'Curios',
      'Fighter',
      'Ogre',
      'Harpers',
      'Ana',
      'Volo',
    ]);
    expect(entries.map((entry) => shareSummary(entry, t))).toEqual([
      'share.summary.character {"level":4,"details":"Elf, Wizard"}',
      'share.summary.spellbook {"count":0}',
      'share.summary.plan {"count":1}',
      'share.summary.encounter {"count":3}',
      'share.summary.table {"count":1,"dice":"d4"}',
      'share.summary.shop {"count":1}',
      'share.summary.dpr {"count":1}',
      'share.summary.monster {"cr":"2"}',
      'share.summary.faction {"clocks":0,"members":0}',
      'share.summary.safety {"lines":1,"veils":1}',
      'Human, Waterdeep',
    ]);
  });
});

describe('importing shared entries', () => {
  beforeEach(() => {
    localStorage.clear();
    useSpellbookStore.getState().replaceUnreadable();
    usePlansStore.getState().replaceUnreadable();
    useTablesStore.getState().replaceUnreadable();
    useShopsStore.setState({ shops: [] });
    useDprStore.getState().reset();
    useMonsterBuilderStore.getState().reset();
  });

  afterEach(() => {
    useSpellbookStore.setState({ blocked: false });
    usePlansStore.setState({ blocked: false });
    useTablesStore.setState({ blocked: false });
  });

  it('brings the tables a shared table refers to, once each', () => {
    const nouns = createTable('n1', 'Nouns', [{ id: 'r', text: 'Bear', weight: 1 }], 1);
    const entry = prepareShare({
      kind: 'table',
      data: {
        ...table,
        rows: [{ id: 'r1', text: '[[@Nouns]]', weight: 1 }],
        linked: [{ ...nouns, history: [{ roll: 1, rowId: 'r', text: 'Bear', at: 1 }] }],
      },
    });
    expect(entry.data).toMatchObject({ linked: [{ name: 'Nouns', history: [] }] });
    const names = () =>
      useTablesStore
        .getState()
        .data.tables.map(({ name }) => name)
        .sort();
    expect(importShared(entry)).toMatchObject({ ok: true });
    expect(names()).toEqual(['Nouns', 'Weather']);
    expect(importShared(entry)).toMatchObject({ ok: true });
    expect(names().filter((name) => name === 'Nouns')).toHaveLength(1);
  });

  it('adds every kind as a new copy', () => {
    const paths = entries.map((entry) => {
      const result = importShared(entry);
      expect(result.ok).toBe(true);
      return result.ok ? result.path : '';
    });
    const characterId = paths[0]!.split('/')[2]!;
    expect(characterId).not.toBe(character.id);
    expect(useCharacterStore.getState().characters[characterId]).toMatchObject({
      name: 'Mira',
    });
    const spellbook = useSpellbookStore.getState().data;
    expect(paths[1]).toBe(`/spellbooks/${spellbook.activeId}`);
    expect(spellbook.books[0]!.id).not.toBe(book.id);
    expect(usePlansStore.getState().data.plans[0]).toMatchObject({
      name: 'Plan',
      characterId: '',
    });
    expect(paths[2]).toBe(`/plans/${usePlansStore.getState().data.plans[0]!.id}`);
    expect(paths[3]).toBe('/dm/encounter');
    expect(useEncounterStore.getState().data.draft.name).toBe('Ambush');
    expect(useTablesStore.getState().data.tables[0]).toMatchObject({
      name: 'Weather',
      history: [],
    });
    expect(paths[4]).toBe(`/dm/tables/${useTablesStore.getState().data.tables[0]!.id}`);
    expect(paths[5]).toBe(`/dm/shops?shop=${useShopsStore.getState().shops[0]!.id}`);
    expect(paths[6]).toBe('/damage-calculator');
    expect(useDprStore.getState().setups).toHaveLength(2);
    expect(paths[7]).toBe('/dm/monster-builder');
    expect(useMonsterBuilderStore.getState().draft).toMatchObject({
      name: 'Ogre',
      homebrewId: '',
    });
  });

  it('reports full tools and blocked storage', () => {
    useSpellbookStore.setState({
      data: {
        books: Array.from({ length: SPELLBOOK_LIMIT }, () => book),
        activeId: null,
      },
    });
    usePlansStore.setState({
      data: { plans: Array.from({ length: PLAN_LIMIT }, () => plan) },
    });
    useTablesStore.setState({
      data: { tables: Array.from({ length: TABLE_LIMIT }, () => table) },
    });
    useEncounterStore.setState({
      data: {
        ...useEncounterStore.getState().data,
        library: Array.from({ length: ENCOUNTER_LIMIT }, () => encounter),
      },
    });
    useShopsStore.setState({ shops: Array.from({ length: 50 }, () => shop) });
    for (let index = 1; index < SETUP_LIMIT; index += 1)
      useDprStore.getState().addSetup('', false);
    useFactionsStore.setState({
      factions: Array.from({ length: FACTION_LIMIT }, (_, index) => ({
        ...createFaction('F', 'ember'),
        id: `f${index}`,
      })),
    });
    for (
      let index = useSafetyStore.getState().responses.length;
      index < RESPONSE_LIMIT;
      index += 1
    )
      useSafetyStore.getState().addResponse(emptySheet());
    useNpcsStore.setState({
      npcs: Array.from({ length: NPC_LIMIT }, (_, index) => ({
        ...createNpc(),
        id: `n${index}`,
      })),
    });
    for (const index of [1, 2, 3, 4, 5, 6, 8, 9, 10])
      expect(importShared(entries[index]!)).toEqual({ ok: false, reason: 'limit' });

    useSpellbookStore.setState({ data: { books: [], activeId: null }, blocked: true });
    usePlansStore.setState({ data: { plans: [] }, blocked: true });
    useTablesStore.setState({ data: { tables: [] }, blocked: true });
    for (const index of [1, 2, 4])
      expect(importShared(entries[index]!)).toEqual({ ok: false, reason: 'storage' });
  });
});

describe('shared loot', () => {
  const loot: ShareEntry = {
    kind: 'loot',
    data: {
      name: 'Mira',
      coins: { cp: 0, sp: 0, ep: 0, gp: 12, pp: 0 },
      items: [{ id: 'r', name: 'Rope', quantity: 2, notes: '', itemId: 'rope' }],
    },
  };

  it('reads, names, and summarizes loot', () => {
    expect(readShared(loot)).toEqual(loot);
    expect(
      readShared({ kind: 'loot', data: { name: 'x', coins: {}, items: [] } }),
    ).toBeNull();
    expect(shareName(loot)).toBe('Mira');
    expect(shareSummary(loot, t)).toBe('12 treasury.short.gp, 2 x Rope');
  });

  it('adds loot to a chosen character', () => {
    const mira = { ...createCharacter('Mira'), id: 'mira' };
    useCharacterStore.setState({ characters: { mira }, order: ['mira'] });
    expect(importShared(loot)).toEqual({ ok: false, reason: 'character' });
    expect(importShared(loot, 'missing')).toEqual({ ok: false, reason: 'character' });
    expect(importShared(loot, 'mira')).toEqual({
      ok: true,
      path: '/character/mira?tab=inventory',
    });
    expect(useCharacterStore.getState().characters.mira).toMatchObject({
      currency: { gp: 12 },
      inventory: [{ name: 'Rope', quantity: 2 }],
    });
  });
});

describe('shared schedule', () => {
  const date = (patch: Record<string, unknown> = {}) => ({
    id: 'd1',
    date: '2999-01-05',
    time: '18:00',
    hours: 4,
    title: 'Temple',
    campaign: 'Thymera',
    place: '',
    plan: 'Secret ambush',
    recap: '',
    sessionId: 's1',
    createdAt: 1,
    updatedAt: 1,
    ...patch,
  });
  const schedule: ShareEntry = {
    kind: 'schedule',
    data: { name: 'Thymera', meetings: [date()] },
  };

  beforeEach(() => useScheduleStore.setState({ meetings: [] }));

  it('reads, strips, and summarizes a schedule', () => {
    expect(readShared(schedule)).toEqual(schedule);
    expect(
      readShared({ kind: 'schedule', data: { name: 'x', meetings: [] } }),
    ).toBeNull();
    expect(prepareShare(schedule).data).toEqual({
      name: 'Thymera',
      meetings: [date({ plan: '', sessionId: null })],
    });
    expect(shareName(schedule)).toBe('Thymera');
    expect(shareSummary(schedule, t)).toBe(
      'share.summary.scheduleNext {"count":1,"date":"Sat, Jan 5, 2999"}',
    );
    expect(
      shareSummary(
        {
          kind: 'schedule',
          data: { name: '', meetings: [date({ date: '2000-01-01' })] },
        },
        t,
      ),
    ).toBe('share.summary.schedule {"count":1,"date":""}');
  });

  it('adds shared dates to the schedule until it is full', () => {
    expect(importShared(schedule)).toEqual({ ok: true, path: '/schedule' });
    expect(useScheduleStore.getState().meetings).toEqual([
      date({ plan: '', sessionId: null }),
    ]);
    useScheduleStore.setState({
      meetings: Array.from({ length: MEETING_LIMIT }, (_, i) => date({ id: 'x' + i })),
    });
    expect(importShared(schedule)).toEqual({ ok: false, reason: 'limit' });
  });
});
