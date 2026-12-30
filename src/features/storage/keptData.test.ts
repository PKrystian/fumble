import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dismissKeptNotice,
  keptCopies,
  mergeStored,
  protectedStorage,
  useKeptDataStore,
} from './keptData';
import { useCalendarStore } from '@/features/calendar/store';
import { useFactionsStore } from '@/features/factions/store';
import { useNpcsStore } from '@/features/npcs/store';
import { useEffectVolume } from '@/features/soundboard/effects/volumeStore';
import { useTreasuryStore } from '@/features/treasury/store';

const KEY = 'fumble-kept-test';
const COPY = `fumble.unreadable.${KEY}`;

interface State {
  list: string[];
  add: (item: string) => void;
}

const isList = (value: unknown): value is { list: string[] } =>
  Array.isArray((value as { list?: unknown } | null)?.list);

const makeStore = () =>
  create<State>()(
    persist(
      (set) => ({
        list: [],
        add: (item) => set((state) => ({ list: [...state.list, item] })),
      }),
      {
        name: KEY,
        version: 2,
        storage: protectedStorage<Partial<State>>(2),
        partialize: ({ list }) => ({ list }),
        migrate: (state) => state as State,
        merge: mergeStored(KEY, isList),
      },
    ),
  );

const saved = (state: unknown, version = 2) => JSON.stringify({ state, version });

beforeEach(() => {
  localStorage.clear();
  useKeptDataStore.setState({ notices: [] });
});
afterEach(() => vi.restoreAllMocks());

describe('protected storage', () => {
  it('reads and writes data it understands', () => {
    localStorage.setItem(KEY, saved({ list: ['a'] }));
    const store = makeStore();
    store.getState().add('b');
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({
      state: { list: ['a', 'b'] },
      version: 2,
    });
    store.persist.clearStorage();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(makeStore().getState().list).toEqual([]);
    expect(useKeptDataStore.getState().notices).toEqual([]);
    expect(keptCopies()).toEqual([]);
  });

  it.each(['{broken', 'null', '[]', '"text"', saved({ list: 'a' }), saved(null)])(
    'keeps the original of %s before anything is saved',
    (raw) => {
      localStorage.setItem(KEY, raw);
      const store = makeStore();
      expect(store.getState().list).toEqual([]);
      expect(localStorage.getItem(COPY)).toBe(raw);
      expect(useKeptDataStore.getState().notices).toEqual([
        { key: KEY, reason: 'unreadable' },
      ]);
      store.getState().add('new');
      expect(JSON.parse(localStorage.getItem(KEY)!).state.list).toEqual(['new']);
      expect(keptCopies()).toEqual([{ id: COPY, key: KEY, text: raw }]);
      dismissKeptNotice(KEY);
      expect(useKeptDataStore.getState().notices).toEqual([]);
    },
  );

  it('keeps every different original once', () => {
    for (const raw of ['one', 'two', 'one']) {
      localStorage.setItem(KEY, raw);
      makeStore();
    }
    expect(keptCopies().map(({ id, key, text }) => [id, key, text])).toEqual([
      [COPY, KEY, 'one'],
      [`${COPY}.2`, KEY, 'two'],
    ]);
  });

  it('does not overwrite data saved by a newer version', () => {
    const raw = saved({ list: ['future'] }, 3);
    localStorage.setItem(KEY, raw);
    const store = makeStore();
    store.getState().add('old tab');
    expect(store.getState().list).toEqual(['old tab']);
    expect(localStorage.getItem(KEY)).toBe(raw);
    expect(useKeptDataStore.getState().notices).toEqual([{ key: KEY, reason: 'newer' }]);
    expect(keptCopies()).toEqual([]);
  });

  it('stops saving when there is no room for a copy', () => {
    localStorage.setItem(KEY, '{broken');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const store = makeStore();
    vi.restoreAllMocks();
    store.getState().add('new');
    expect(localStorage.getItem(KEY)).toBe('{broken');
    expect(useKeptDataStore.getState().notices).toEqual([
      { key: KEY, reason: 'blocked' },
    ]);
  });

  it('works without access to storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(makeStore().getState().list).toEqual([]);
    vi.restoreAllMocks();
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(keptCopies()).toEqual([]);
  });

  it('ignores an invalid state that did not come from storage', () => {
    const merged = mergeStored<State>('fumble-other', isList)(
      null,
      makeStore().getState(),
    );
    expect(merged.list).toEqual([]);
    expect(keptCopies()).toEqual([]);
  });

  it.each([
    ['fumble-npcs', useNpcsStore.persist, () => useNpcsStore.setState({})],
    ['fumble-factions', useFactionsStore.persist, () => useFactionsStore.setState({})],
    ['fumble-treasury', useTreasuryStore.persist, () => useTreasuryStore.setState({})],
    ['fumble-calendar', useCalendarStore.persist, () => useCalendarStore.setState({})],
  ])('protects the data of %s', async (key, store, change) => {
    for (const raw of ['{broken', saved({ nothing: true }, 1)]) {
      localStorage.clear();
      localStorage.setItem(key, raw);
      await store.rehydrate();
      expect(keptCopies()).toEqual([{ id: `fumble.unreadable.${key}`, key, text: raw }]);
    }
    localStorage.clear();
    const newer = saved({}, 999);
    localStorage.setItem(key, newer);
    await store.rehydrate();
    change();
    expect(localStorage.getItem(key)).toBe(newer);
    localStorage.clear();
    await store.rehydrate();
  });

  it('keeps the original of damaged sound effect volumes', async () => {
    for (const raw of ['{broken', saved({ volume: 5 }, 1)]) {
      localStorage.clear();
      localStorage.setItem('fumble-sound-effects', raw);
      await useEffectVolume.persist.rehydrate();
      expect(keptCopies().map(({ text }) => text)).toEqual([raw]);
    }
  });

  it('protects every store except plain preferences', () => {
    const root = join(process.cwd(), 'src');
    const plain = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .map((path) => path.replaceAll('\\', '/'))
      .filter((path) => /(?<!\.test)\.tsx?$/.test(path))
      .filter((path) =>
        readFileSync(join(root, path), 'utf8').includes('storage: fumbleStorage'),
      )
      .sort();
    expect(plain).toEqual([
      'features/character/layoutStore.ts',
      'features/dice/animationStore.ts',
      'features/dice/rollStore.ts',
      'features/discord/settings.ts',
      'features/ui/contentModeStore.ts',
      'features/ui/readingStore.ts',
      'features/ui/sidebarStore.ts',
      'features/ui/themeStore.ts',
      'i18n/store.ts',
    ]);
  });
});
