import { act, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import { useFumbleHomebrewStore } from '@/features/homebrew/fumbleHomebrewStore';
import {
  bookContext,
  bookKeep,
  clearSpellbookCatalog,
  loadSpellbookCatalog,
  useSpellbookCatalog,
  useVisibleSpellbookCatalog,
  visibleSpellbookCatalog,
  withFumbleClasses,
  type SpellbookCatalog,
} from './catalog';
import { generatedItems } from './testCatalog';

const mocks = vi.hoisted(() => ({
  fail: false,
  resolve: [] as Array<() => void>,
  deferred: false,
}));

vi.mock('@/features/compendium/categories', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/compendium/categories')>();
  return {
    ...actual,
    getCategory: (id: string) => ({
      ...actual.getCategory(id)!,
      load: () =>
        new Promise((resolve, reject) => {
          const finish = () =>
            mocks.fail ? reject(new Error('offline')) : resolve(generatedItems(id));
          if (mocks.deferred) mocks.resolve.push(finish);
          else finish();
        }),
    }),
  };
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter>{children}</MemoryRouter>
);

beforeEach(() => {
  clearSpellbookCatalog();
  mocks.fail = false;
  mocks.deferred = false;
  mocks.resolve = [];
});

describe('spellbook catalog', () => {
  it('caches loaded catalogs per locale', async () => {
    const first = loadSpellbookCatalog('en');
    expect(loadSpellbookCatalog('en')).toBe(first);
    expect((await first).spells.length).toBeGreaterThan(100);
  });

  it('ignores results that arrive after unmounting', async () => {
    mocks.deferred = true;
    const success = renderHook(() => useSpellbookCatalog(), { wrapper });
    success.unmount();
    await act(async () => mocks.resolve.splice(0).forEach((finish) => finish()));
    clearSpellbookCatalog();
    mocks.fail = true;
    const failure = renderHook(() => useSpellbookCatalog(), { wrapper });
    expect(failure.result.current.status).toBe('loading');
    failure.unmount();
    await act(async () => mocks.resolve.splice(0).forEach((finish) => finish()));
  });

  it('keeps a newer request cached when an older one fails', async () => {
    mocks.deferred = true;
    mocks.fail = true;
    const older = loadSpellbookCatalog('en');
    clearSpellbookCatalog();
    const newer = loadSpellbookCatalog('en');
    mocks.resolve.splice(0).forEach((finish) => finish());
    await expect(older).rejects.toThrow('offline');
    await expect(newer).rejects.toThrow('offline');
    mocks.fail = false;
    mocks.deferred = false;
    await expect(loadSpellbookCatalog('en')).resolves.toBeDefined();
  });

  it('falls back to English subclass names', () => {
    const classes = generatedItems('classes') as ClassEntry[];
    const cleric = classes.find((item) => item.id === 'cleric')!;
    const catalog: SpellbookCatalog = {
      classes,
      localizedClasses: [{ ...cleric, subclasses: [] }],
      spells: [],
    };
    const life = cleric.subclasses.find((sub) => sub.name === 'Life Domain')!;
    expect(
      bookContext(catalog, {
        classId: 'cleric',
        subclass: `${life.name}|${life.source}`,
        level: 1,
        modifier: 3,
        edition: '2024',
        multiclass: [],
      }).localizedSubclass,
    ).toBe('Life Domain');
  });

  it('adds Fumble classes, subclasses and spells to the catalog', async () => {
    const catalog = await loadSpellbookCatalog('en');
    const ids = catalog.classes.map((item) => item.id);
    expect(ids).toEqual(expect.arrayContaining(['witch', 'apothecary', 'talent']));
    for (const id of ['warlock', 'warlock-phb'])
      expect(
        catalog.classes.find((item) => item.id === id)!.subclasses.map((sub) => sub.name),
      ).toContain('Great Serpent');
    expect(catalog.spells.some((spell) => spell.id === 'cackle')).toBe(true);
    const classes = generatedItems('classes') as ClassEntry[];
    const warlock = classes.find((item) => item.id === 'warlock')!;
    const serpent = withFumbleClasses([warlock], 'en')[0]!.subclasses.at(-1)!;
    const again = withFumbleClasses(
      [{ ...warlock, subclasses: [...warlock.subclasses, serpent] }],
      'en',
    )[0]!;
    expect(again.subclasses.filter((sub) => sub.name === 'Great Serpent')).toHaveLength(
      1,
    );
    const polish = withFumbleClasses([], 'pl');
    expect(polish.find((item) => item.id === 'witch')!.name).toBe('Wiedźma');
  });
});

describe('visible spellbook catalog', () => {
  const sub = (name: string, id?: string) => ({
    name,
    source: id ? 'Fumble' : 'XPHB',
    features: [],
    ...(id ? { id } : {}),
  });
  const cls = (id: string, subclasses: ReturnType<typeof sub>[]) =>
    ({ id, name: id, subclasses }) as unknown as ClassEntry;
  const catalog = {
    classes: [
      cls('warlock', [sub('Fiend'), sub('Great Serpent', 'warlock-great-serpent')]),
      cls('witch', []),
      cls('wizard', [sub('Evoker')]),
    ],
    localizedClasses: [
      cls('wizard', [sub('Wieszczbiarz')]),
      cls('warlock', [sub('Czart'), sub('Wielki Wąż', 'warlock-great-serpent')]),
      cls('witch', []),
    ],
    spells: [{ id: 'fireball' }, { id: 'cackle' }],
  } as unknown as SpellbookCatalog;
  const names = (result: SpellbookCatalog) => ({
    classes: result.classes.map((item) => [item.id, item.subclasses.map((s) => s.name)]),
    localized: result.localizedClasses.map((item) => [
      item.id,
      item.subclasses.map((s) => s.name),
    ]),
    spells: result.spells.map((item) => item.id),
  });

  it('hides Fumble entries unless they are visible or kept', () => {
    const hidden = (id: string) =>
      !['witch', 'warlock-great-serpent', 'cackle'].includes(id);
    expect(names(visibleSpellbookCatalog(catalog, hidden, new Set()))).toEqual({
      classes: [
        ['warlock', ['Fiend']],
        ['wizard', ['Evoker']],
      ],
      localized: [
        ['wizard', ['Wieszczbiarz']],
        ['warlock', ['Czart']],
      ],
      spells: ['fireball'],
    });
    const kept = visibleSpellbookCatalog(
      catalog,
      hidden,
      new Set(['witch', 'Great Serpent|Fumble', 'cackle']),
    );
    expect(kept.classes).toEqual(catalog.classes);
    expect(kept.localizedClasses).toEqual(catalog.localizedClasses);
    expect(kept.spells).toEqual(catalog.spells);
  });

  it('lists what a book already uses', () => {
    expect(
      bookKeep({
        name: '',
        edition: '2024',
        classId: 'warlock',
        subclass: 'Great Serpent|Fumble',
        level: 3,
        modifier: 3,
        multiclass: [{ classId: 'witch', subclass: '', level: 1, modifier: 3 }],
        spells: [
          { id: 'cackle', name: 'Cackle', level: 0, prepared: false, classId: '' },
        ],
      }),
    ).toEqual(['warlock', 'Great Serpent|Fumble', 'witch', 'cackle']);
    expect(
      bookKeep({
        name: '',
        edition: '2024',
        classId: '',
        subclass: '',
        level: 1,
        modifier: 0,
        multiclass: [],
      }),
    ).toEqual([]);
  });

  it('follows the Fumble visibility setting', () => {
    useFumbleHomebrewStore.setState({ showInCompendium: false });
    const { result, rerender } = renderHook(
      ({ source, keep }: { source: SpellbookCatalog | null; keep?: string[] }) =>
        useVisibleSpellbookCatalog(source, keep),
      {
        initialProps: { source: null } as {
          source: SpellbookCatalog | null;
          keep?: string[];
        },
      },
    );
    expect(result.current).toBeNull();
    rerender({ source: catalog });
    expect(result.current!.spells.map((item) => item.id)).toEqual(['fireball']);
    rerender({ source: catalog, keep: ['cackle'] });
    expect(result.current!.spells.map((item) => item.id)).toEqual(['fireball', 'cackle']);
    act(() => useFumbleHomebrewStore.getState().setShowInCompendium(true));
    rerender({ source: catalog });
    expect(result.current!.classes.map((item) => item.id)).toContain('witch');
    act(() => useFumbleHomebrewStore.getState().setShowInCompendium(false));
  });
});
