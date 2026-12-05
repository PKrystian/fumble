import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CALENDAR_KEY } from '@/features/calendar/model';
import { useCalendarStore } from '@/features/calendar/store';
import { campaignDate, COLOR_CLASSES, signed } from './format';
import {
  attitude,
  copyFaction,
  createFaction,
  currentRank,
  emptyFactions,
  type Faction,
  FACTION_LIMIT,
  FACTIONS_KEY,
  FACTIONS_VERSION,
  isFaction,
  isFactionsBackup,
  isFactionsData,
  LOG_LIMIT,
  nextRank,
  relationOf,
  turnAdvance,
} from './model';
import { useFactionsStore } from './store';

function faction(patch: Partial<Faction> = {}): Faction {
  return {
    ...createFaction('Harpers', 'arcane', 1),
    ranks: [
      { id: 'r2', name: 'Harpshadow', renown: 10 },
      { id: 'r1', name: 'Watcher', renown: 3 },
    ],
    members: [{ id: 'm1', name: 'Remallia', role: 'Leader', note: '' }],
    clocks: [{ id: 'c1', name: 'Expose the cult', segments: 6, filled: 2 }],
    log: [{ id: 'l1', date: '', text: 'Met', kind: 'note', at: 1 }],
    ...patch,
  };
}

describe('faction model', () => {
  it('creates and copies factions', () => {
    const original = faction();
    const copy = copyFaction(original, 5);
    expect(copy).toMatchObject({ name: 'Harpers', createdAt: 5, updatedAt: 5 });
    expect(copy.id).not.toBe(original.id);
    expect(copy.clocks[0]!.id).not.toBe('c1');
    expect(copy.ranks.map((rank) => rank.name)).toEqual(['Harpshadow', 'Watcher']);
    expect(createFaction('A', 'ember')).toMatchObject({
      standing: 0,
      renown: 0,
      color: 'ember',
    });
  });

  it('describes standing, ranks, relations, and turns', () => {
    expect([-10, -6, -5, -2, -1, 1, 2, 5, 6, 10].map(attitude)).toEqual([
      'hostile',
      'hostile',
      'unfriendly',
      'unfriendly',
      'neutral',
      'neutral',
      'friendly',
      'friendly',
      'allied',
      'allied',
    ]);
    expect(currentRank(faction())).toBeNull();
    expect(nextRank(faction())?.name).toBe('Watcher');
    expect(currentRank(faction({ renown: 5 }))?.name).toBe('Watcher');
    expect(nextRank(faction({ renown: 5 }))?.name).toBe('Harpshadow');
    expect(currentRank(faction({ renown: 40 }))?.name).toBe('Harpshadow');
    expect(nextRank(faction({ renown: 40 }))).toBeNull();
    const data = {
      ...emptyFactions(),
      relations: [{ a: 'x', b: 'y', value: 'war' as const }],
    };
    expect(relationOf(data, 'x', 'y')).toBe('war');
    expect(relationOf(data, 'y', 'x')).toBe('war');
    expect(relationOf(data, 'x', 'z')).toBe('neutral');
    expect([1, 2, 3, 4, 5, 6].map(turnAdvance)).toEqual([0, 0, 0, 1, 1, 2]);
  });

  it('validates factions and backups', () => {
    const valid = faction();
    const data = { factions: [valid], relations: [], activeId: valid.id };
    expect(isFactionsData(data)).toBe(true);
    expect(isFactionsData({ ...data, activeId: null })).toBe(true);
    expect(isFactionsBackup({ version: FACTIONS_VERSION, state: data })).toBe(true);
    expect(isFactionsBackup({ version: 2, state: data })).toBe(false);
    expect(isFactionsBackup(null)).toBe(false);
    const other = { ...faction(), id: 'other' };
    expect(
      isFactionsData({
        factions: [valid, other],
        relations: [{ a: valid.id, b: 'other', value: 'rival' }],
        activeId: null,
      }),
    ).toBe(true);
    const bad: unknown[] = [
      null,
      { ...data, factions: 'x' },
      { ...data, factions: [valid, valid] },
      { ...data, relations: 'x' },
      { ...data, relations: [{ a: valid.id, b: valid.id, value: 'war' }] },
      { ...data, relations: [{ a: valid.id, b: 'missing', value: 'war' }] },
      { ...data, relations: [{ a: valid.id, b: 'other', value: 'love' }] },
      { ...data, relations: [null] },
      {
        ...data,
        relations: Array.from({ length: 4951 }, () => ({ a: 'a', b: 'b', value: 'war' })),
      },
      { ...data, activeId: 'missing' },
      { ...data, activeId: 5 },
    ];
    for (const value of bad) expect(isFactionsData(value)).toBe(false);
    const broken: Partial<Record<keyof Faction, unknown>>[] = [
      { id: '' },
      { name: 'x'.repeat(81) },
      { color: 'pink' },
      { leader: 1 },
      { base: 'x'.repeat(201) },
      { goal: 'x'.repeat(2001) },
      { description: null },
      { standing: 11 },
      { renown: -1 },
      { renown: 1.5 },
      { ranks: [{ id: 'r', name: 'a', renown: 1000 }] },
      { ranks: [null] },
      {
        ranks: [
          { id: 'r', name: 'a', renown: 1 },
          { id: 'r', name: 'b', renown: 2 },
        ],
      },
      { members: [{ id: 'm', name: 'a', role: 'b', note: 1 }] },
      {
        members: [
          { id: 'm', name: 'a', role: 'b', note: '' },
          { id: 'm', name: 'a', role: 'b', note: '' },
        ],
      },
      { members: [null] },
      { clocks: [{ id: 'c', name: 'a', segments: 5, filled: 0 }] },
      { clocks: [{ id: 'c', name: 'a', segments: 4, filled: 5 }] },
      { clocks: [null] },
      {
        clocks: [
          { id: 'c', name: '', segments: 4, filled: 0 },
          { id: 'c', name: '', segments: 4, filled: 0 },
        ],
      },
      { log: [{ id: 'l', date: '', text: '', kind: 'gossip', at: 1 }] },
      { log: [{ id: 'l', date: '', text: '', kind: 'note', at: 'x' }] },
      { log: [null] },
      { log: 'x' },
      { createdAt: 'x' },
      { updatedAt: Infinity },
    ];
    for (const patch of broken) expect(isFaction({ ...valid, ...patch })).toBe(false);
    expect(isFaction(null)).toBe(false);
  });
});

describe('format helpers', () => {
  beforeEach(() => localStorage.clear());

  it('uses the calendar date only once the calendar is in use', () => {
    expect(campaignDate('en')).toBe('');
    localStorage.setItem(CALENDAR_KEY, '{}');
    useCalendarStore.getState().reset();
    expect(campaignDate('en')).toBe('1 Hammer 1492 DR');
    expect(signed(3)).toBe('+3');
    expect(signed(-2)).toBe('-2');
    expect(signed(0)).toBe('0');
    expect(COLOR_CLASSES.slate.dot).toBe('bg-ink-300');
  });
});

describe('faction store', () => {
  const state = () => useFactionsStore.getState();

  beforeEach(() => {
    localStorage.clear();
    useFactionsStore.setState(emptyFactions());
  });

  it('adds, selects, edits, and removes factions', () => {
    const a = state().create('A', 'arcane')!;
    const b = state().importFaction(faction())!;
    const c = state().create('C', 'rose')!;
    expect(state().activeId).toBe(c);
    expect(state().factions[1]!.id).toBe(b);
    state().select('missing');
    state().select(a);
    expect(state().activeId).toBe(a);
    state().edit(a, (item) => ({ ...item, name: 'Alpha', id: 'ignored' }));
    expect(state().factions[0]).toMatchObject({ id: a, name: 'Alpha' });
    state().setRelation(a, b, 'rival');
    state().setRelation(b, a, 'allied');
    expect(state().relations).toEqual([{ a: b, b: a, value: 'allied' }]);
    state().setRelation(c, a, 'war');
    state().setRelation(a, c, 'neutral');
    expect(state().relations).toHaveLength(1);
    state().setRelation(c, b, 'war');
    state().setRelation(c, a, 'rival');
    expect(state().relations).toHaveLength(3);
    state().remove(c);
    expect(state().activeId).toBe(a);
    state().remove(a);
    expect(state().activeId).toBe(b);
    expect(state().relations).toEqual([]);
    state().remove(b);
    expect(state().activeId).toBeNull();
    useFactionsStore.setState({
      factions: Array.from({ length: FACTION_LIMIT }, (_, index) => ({
        ...faction(),
        id: `f${index}`,
      })),
    });
    expect(state().create('Z', 'amber')).toBeNull();
    expect(state().importFaction(faction())).toBeNull();
  });

  it('keeps a capped history', () => {
    const id = state().create('A', 'arcane')!;
    for (let index = 0; index < LOG_LIMIT + 5; index += 1)
      state().addLog(id, { kind: 'note', date: '', text: `Entry ${index}` });
    const log = state().factions[0]!.log;
    expect(log).toHaveLength(LOG_LIMIT);
    expect(log[0]!.text).toBe(`Entry ${LOG_LIMIT + 4}`);
    state().removeLog(id, log[0]!.id);
    expect(state().factions[0]!.log[0]!.text).toBe(`Entry ${LOG_LIMIT + 3}`);
  });

  it('runs faction turns', () => {
    const id = state().importFaction(
      faction({
        clocks: [
          { id: 'c1', name: 'A', segments: 4, filled: 3 },
          { id: 'c2', name: 'B', segments: 6, filled: 6 },
          { id: 'c3', name: 'C', segments: 8, filled: 0 },
        ],
      }),
    )!;
    state().create('Quiet', 'slate');
    const rolls = [6, 2];
    const results = state().runTurn(
      () => rolls.shift()!,
      (_, clock, result) => ({
        kind: 'clock',
        date: 'today',
        text: `${clock.name} ${result.roll}`,
      }),
    );
    expect(
      results.map(({ roll, advance, filled, segments }) => [
        roll,
        advance,
        filled,
        segments,
      ]),
    ).toEqual([
      [6, 2, 4, 4],
      [2, 0, 0, 8],
    ]);
    const updated = state().factions.find((item) => item.id === id)!;
    expect(updated.clocks.map((clock) => clock.filled)).toEqual([4, 6, 0]);
    expect(updated.log.slice(0, 2).map((entry) => entry.text)).toEqual(['C 2', 'A 6']);
  });

  it('restores stored data and follows other tabs', async () => {
    const stored = { factions: [faction()], relations: [], activeId: null };
    localStorage.setItem(
      FACTIONS_KEY,
      JSON.stringify({ state: stored, version: FACTIONS_VERSION }),
    );
    await useFactionsStore.persist.rehydrate();
    expect(state().factions).toHaveLength(1);
    localStorage.setItem(
      FACTIONS_KEY,
      JSON.stringify({ state: { factions: 'x' }, version: 1 }),
    );
    await useFactionsStore.persist.rehydrate();
    expect(state().factions).toHaveLength(1);
    const rehydrate = vi.spyOn(useFactionsStore.persist, 'rehydrate');
    window.dispatchEvent(new StorageEvent('storage', { key: FACTIONS_KEY }));
    expect(rehydrate).toHaveBeenCalled();
  });
});
