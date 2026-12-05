import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createNpc,
  emptyNpcs,
  isNpc,
  isNpcsBackup,
  isNpcsData,
  LINK_LIMIT,
  matchesNpc,
  MEETING_LIMIT,
  type Npc,
  NPC_LIMIT,
  NPCS_KEY,
  NPCS_VERSION,
  rollTrait,
} from './model';
import { loadNpcTraits, useNpcsStore } from './store';

const npc = (patch: Partial<Npc> = {}) =>
  createNpc(
    { name: 'Volo', species: 'Human', role: 'Author', location: 'Waterdeep', ...patch },
    1,
  );

describe('npc model', () => {
  it('creates, searches, and rolls NPCs', () => {
    const volo = npc({ notes: 'Writes guides' });
    expect(volo).toMatchObject({
      status: 'alive',
      attitude: 'neutral',
      createdAt: 1,
      updatedAt: 1,
    });
    for (const query of ['', 'volo', 'HUMAN', 'author', 'water', 'guides'])
      expect(matchesNpc(volo, query)).toBe(true);
    expect(matchesNpc(npc({ name: 'Łucja' }), 'lucja')).toBe(true);
    expect(matchesNpc(volo, 'drow')).toBe(false);
    const traits = {
      appearance: ['a', 'b'],
      voice: ['c'],
      personality: ['d'],
      motivation: ['e'],
      secret: ['f'],
    };
    expect(rollTrait(traits, 'appearance', () => 0.99)).toBe('b');
    expect(['a', 'b']).toContain(rollTrait(traits, 'appearance'));
  });

  it('validates NPCs and backups', () => {
    const valid = npc({
      links: [{ id: 'l1', npcId: 'x', label: 'Friend' }],
      meetings: [{ id: 'm1', date: '', text: 'Hello', at: 1 }],
    });
    expect(isNpc(valid)).toBe(true);
    const broken: Partial<Record<keyof Npc, unknown>>[] = [
      { id: '' },
      { name: 'x'.repeat(81) },
      { species: 1 },
      { role: 'x'.repeat(201) },
      { location: null },
      { factionId: 'x'.repeat(101) },
      { status: 'ghost' },
      { attitude: 'smitten' },
      { appearance: 'x'.repeat(2001) },
      { secret: 1 },
      { statblock: 'x'.repeat(201) },
      { statblockName: 1 },
      { notes: 1 },
      { links: 'x' },
      {
        links: Array.from({ length: LINK_LIMIT + 1 }, (_, i) => ({
          id: `l${i}`,
          npcId: 'x',
          label: '',
        })),
      },
      { links: [{ id: 'l', npcId: '', label: '' }] },
      {
        links: [
          { id: 'l', npcId: 'x', label: '' },
          { id: 'l', npcId: 'y', label: '' },
        ],
      },
      { links: [null] },
      { meetings: 'x' },
      { meetings: [{ id: 'm', date: 'x'.repeat(61), text: '', at: 1 }] },
      { meetings: [{ id: 'm', date: '', text: '', at: 'x' }] },
      {
        meetings: [
          { id: 'm', date: '', text: '', at: 1 },
          { id: 'm', date: '', text: '', at: 1 },
        ],
      },
      { meetings: [null] },
      {
        meetings: Array.from({ length: MEETING_LIMIT + 1 }, (_, i) => ({
          id: `m${i}`,
          date: '',
          text: '',
          at: 1,
        })),
      },
      { createdAt: 'x' },
      { updatedAt: NaN },
    ];
    for (const patch of broken) expect(isNpc({ ...valid, ...patch })).toBe(false);
    expect(isNpc(null)).toBe(false);
    const data = { npcs: [valid], activeId: valid.id };
    expect(isNpcsData(data)).toBe(true);
    expect(isNpcsData({ ...data, activeId: null })).toBe(true);
    for (const value of [
      null,
      { ...data, npcs: 'x' },
      { ...data, npcs: [valid, valid] },
      { ...data, npcs: [null] },
      {
        ...data,
        npcs: Array.from({ length: NPC_LIMIT + 1 }, (_, i) => ({
          ...valid,
          id: `n${i}`,
        })),
      },
      { ...data, activeId: 'missing' },
      { ...data, activeId: 3 },
    ])
      expect(isNpcsData(value)).toBe(false);
    expect(isNpcsBackup({ version: NPCS_VERSION, state: data })).toBe(true);
    expect(isNpcsBackup({ version: 2, state: data })).toBe(false);
    expect(isNpcsBackup(null)).toBe(false);
  });

  it('loads trait tables in both languages', async () => {
    const english = await loadNpcTraits('en');
    const polish = await loadNpcTraits('pl');
    for (const traits of [english, polish])
      for (const list of Object.values(traits)) expect(list).toHaveLength(20);
    expect(polish.secret[0]).not.toBe(english.secret[0]);
  });
});

describe('npc store', () => {
  const state = () => useNpcsStore.getState();

  beforeEach(() => {
    localStorage.clear();
    useNpcsStore.setState(emptyNpcs());
  });

  it('adds, selects, updates, and removes NPCs', () => {
    const a = state().add({ name: 'A' })!;
    const b = state().add({ name: 'B' })!;
    const c = state().add({ name: 'C' })!;
    state().update(a, { links: [{ id: 'l1', npcId: b, label: 'Brother' }] });
    state().update(c, { links: [{ id: 'l2', npcId: a, label: 'Rival' }] });
    state().select('missing');
    state().select(a);
    expect(state().activeId).toBe(a);
    state().remove(b);
    expect(state().npcs.find((item) => item.id === a)!.links).toEqual([]);
    expect(state().npcs.find((item) => item.id === c)!.links).toHaveLength(1);
    expect(state().activeId).toBe(a);
    state().remove(a);
    expect(state().activeId).toBe(c);
    state().remove(c);
    expect(state().activeId).toBeNull();
    useNpcsStore.setState({
      npcs: Array.from({ length: NPC_LIMIT }, (_, i) => ({ ...npc(), id: `n${i}` })),
    });
    expect(state().add()).toBeNull();
    expect(state().importNpc(npc())).toBeNull();
  });

  it('imports shared NPCs as fresh copies', () => {
    const source = npc({
      factionId: 'f1',
      links: [{ id: 'l1', npcId: 'x', label: '' }],
      meetings: [{ id: 'm1', date: '', text: 'Hi', at: 1 }],
    });
    const id = state().importNpc(source)!;
    const copy = state().npcs[0]!;
    expect(copy.id).toBe(id);
    expect(id).not.toBe(source.id);
    expect(copy).toMatchObject({ name: 'Volo', factionId: '', links: [] });
    expect(copy.meetings[0]!.id).not.toBe('m1');
  });

  it('keeps a capped meeting history', () => {
    const id = state().add()!;
    for (let index = 0; index < MEETING_LIMIT + 2; index += 1)
      state().addMeeting(id, { date: '', text: `Meeting ${index}` });
    const meetings = state().npcs[0]!.meetings;
    expect(meetings).toHaveLength(MEETING_LIMIT);
    expect(meetings[0]!.text).toBe(`Meeting ${MEETING_LIMIT + 1}`);
    state().removeMeeting(id, meetings[0]!.id);
    expect(state().npcs[0]!.meetings).toHaveLength(MEETING_LIMIT - 1);
  });

  it('restores stored data and follows other tabs', async () => {
    const stored = { npcs: [npc()], activeId: null };
    localStorage.setItem(
      NPCS_KEY,
      JSON.stringify({ state: stored, version: NPCS_VERSION }),
    );
    await useNpcsStore.persist.rehydrate();
    expect(state().npcs).toHaveLength(1);
    localStorage.setItem(NPCS_KEY, JSON.stringify({ state: { npcs: 'x' }, version: 1 }));
    await useNpcsStore.persist.rehydrate();
    expect(state().npcs).toHaveLength(1);
    const rehydrate = vi.spyOn(useNpcsStore.persist, 'rehydrate');
    window.dispatchEvent(new StorageEvent('storage', { key: NPCS_KEY }));
    expect(rehydrate).toHaveBeenCalled();
  });
});
