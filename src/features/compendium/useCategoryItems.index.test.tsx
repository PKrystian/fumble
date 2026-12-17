import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import type { CompendiumCategory } from './categories';
import { useCategoryItems } from './useCategoryItems';

const mocks = vi.hoisted(() => ({
  loadLocalizedIndex: vi.fn(),
  completeLocalizedEntries: vi.fn(),
  loadLocalizedCategory: vi.fn(),
}));

vi.mock('@/data/compendium/overlay', () => ({
  loadLocalizedIndex: mocks.loadLocalizedIndex,
  completeLocalizedEntries: mocks.completeLocalizedEntries,
  loadLocalizedCategory: mocks.loadLocalizedCategory,
}));

vi.mock('@/data/compendium/chunks', () => ({
  isChunked: (id: string) => id === 'rules',
  isPartial: (item: { _chunk?: number }) => item._chunk !== undefined,
}));

vi.mock('@/i18n/pathUtils', () => ({
  useLocale: () => 'en',
}));

const rules = { id: 'rules', load: vi.fn() } as unknown as CompendiumCategory;
const feats = { id: 'feats', load: vi.fn() } as unknown as CompendiumCategory;

function entry(
  id: string,
  extra: Partial<CompendiumEntryBase> = {},
): CompendiumEntryBase {
  return { id, name: id.toUpperCase(), source: 'XPHB', srd: true, ...extra };
}

const lightItems = [
  entry('cover', { _chunk: 0, otherVersions: [{ id: 'cover-old', source: 'PHB' }] }),
  entry('cover-old', { _chunk: 0 }),
  entry('falling', { _chunk: 1 }),
];

function complete(ids: string[], index: { baseItems: CompendiumEntryBase[] }) {
  const items = index.baseItems.map((item) =>
    ids.includes(item.id) ? entry(item.id, { name: `${item.name} full` }) : item,
  );
  return { baseItems: items, overlay: undefined, items };
}

describe('useCategoryItems index mode', () => {
  beforeEach(() => {
    mocks.loadLocalizedIndex.mockReset();
    mocks.completeLocalizedEntries.mockReset();
    mocks.loadLocalizedCategory.mockReset();
    mocks.loadLocalizedIndex.mockResolvedValue({
      baseItems: lightItems,
      overlay: undefined,
      items: lightItems,
    });
    mocks.completeLocalizedEntries.mockImplementation(
      async (
        _category: string,
        ids: string[],
        index: { baseItems: CompendiumEntryBase[] },
      ) => complete(ids, index),
    );
  });

  it('loads the list index with the selected entry and its other printings', async () => {
    const { result } = renderHook(() =>
      useCategoryItems(rules, false, 'cover', undefined, 0, 'index'),
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(mocks.completeLocalizedEntries.mock.calls[0]![1]).toEqual([
      'cover',
      'cover-old',
    ]);
    expect(result.current.detailStatus).toBe('ready');
    expect(result.current.items.find((item) => item.id === 'cover')!.name).toBe(
      'COVER full',
    );
    expect(result.current.items.find((item) => item.id === 'falling')!._chunk).toBe(1);
  });

  it('completes a newly selected entry and reports when its details fail', async () => {
    const { result, rerender } = renderHook(
      ({ id }: { id: string | undefined }) =>
        useCategoryItems(rules, false, id, undefined, 0, 'index'),
      { initialProps: { id: undefined as string | undefined } },
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(mocks.completeLocalizedEntries.mock.calls[0]![1]).toEqual([]);

    rerender({ id: 'unknown' });
    expect(result.current.detailStatus).toBe('ready');

    let finish: (() => void) | undefined;
    mocks.completeLocalizedEntries.mockImplementationOnce(
      (_category: string, ids: string[], index: { baseItems: CompendiumEntryBase[] }) =>
        new Promise((resolve) => {
          finish = () => resolve(complete(ids, index));
        }),
    );
    rerender({ id: 'falling' });
    expect(result.current.detailStatus).toBe('loading');
    await waitFor(() => expect(finish).toBeDefined());
    finish!();
    await waitFor(() => expect(result.current.detailStatus).toBe('ready'));
    expect(result.current.items.find((item) => item.id === 'falling')!.name).toBe(
      'FALLING full',
    );

    mocks.completeLocalizedEntries.mockRejectedValueOnce(new Error('offline'));
    rerender({ id: 'cover' });
    await waitFor(() => expect(result.current.detailStatus).toBe('error'));
    expect(result.current.status).toBe('ready');
  });

  it('ignores details that arrive after another entry was selected', async () => {
    const { result, rerender } = renderHook(
      ({ id }: { id: string }) =>
        useCategoryItems(rules, false, id, undefined, 0, 'index'),
      { initialProps: { id: 'nothing' } },
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));
    let finish: (() => void) | undefined;
    mocks.completeLocalizedEntries.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ baseItems: [], overlay: undefined, items: [] });
        }),
    );
    rerender({ id: 'falling' });
    rerender({ id: 'cover' });
    await waitFor(() => expect(result.current.detailStatus).toBe('ready'));
    finish!();
    await Promise.resolve();
    expect(result.current.items).toHaveLength(3);

    let reject: (() => void) | undefined;
    mocks.completeLocalizedEntries.mockImplementationOnce(
      () =>
        new Promise((_resolve, rejectPromise) => {
          reject = () => rejectPromise(new Error('offline'));
        }),
    );
    rerender({ id: 'falling' });
    rerender({ id: 'nothing' });
    reject!();
    await Promise.resolve();
    expect(result.current.detailStatus).toBe('ready');
  });

  it('reports a failed list index', async () => {
    mocks.loadLocalizedIndex.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() =>
      useCategoryItems(rules, false, undefined, undefined, 0, 'index'),
    );
    await waitFor(() => expect(result.current.status).toBe('error'));
  });

  it('loads whole categories that have no index', async () => {
    mocks.loadLocalizedCategory.mockResolvedValue({
      baseItems: [entry('alert')],
      overlay: undefined,
      items: [entry('alert')],
    });
    const { result } = renderHook(() =>
      useCategoryItems(feats, false, 'alert', undefined, 0, 'index'),
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(mocks.loadLocalizedIndex).not.toHaveBeenCalled();
    expect(result.current.detailStatus).toBe('ready');
  });
});
