import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  loadLocalizedIndex: vi.fn(),
  completeLocalizedEntries: vi.fn(),
}));

vi.mock('@/data/compendium/overlay', () => ({
  loadLocalizedItems: vi.fn(),
  loadLocalizedIndex: mocks.loadLocalizedIndex,
  completeLocalizedEntries: mocks.completeLocalizedEntries,
}));

vi.mock('@/data/compendium/chunks', () => ({
  isChunked: () => true,
  isPartial: (item: { _chunk?: number }) => item._chunk !== undefined,
}));

vi.mock('./categories', () => ({
  getCategory: (id: string) => ({
    id,
    load: vi.fn(),
    subtitle: () => 'Spell',
  }),
}));

vi.mock('@/i18n/useT', () => ({
  translate: (_locale: string, key: string) => key,
}));

const index = {
  baseItems: [],
  overlay: undefined,
  items: [
    { id: 'fireball', name: 'Fireball', source: 'XPHB', srd: true, _chunk: 0 },
    { id: 'light', name: 'Light', source: 'XPHB', srd: true, entries: ['Glow.'] },
  ],
};

describe('reference hints for listed categories', () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.loadLocalizedIndex.mockReset();
    mocks.completeLocalizedEntries.mockReset();
    mocks.loadLocalizedIndex.mockResolvedValue(index);
    mocks.completeLocalizedEntries.mockResolvedValue({
      ...index,
      items: [
        {
          id: 'fireball',
          name: 'Fireball',
          source: 'XPHB',
          srd: true,
          entries: ['Boom.'],
        },
        index.items[1],
      ],
    });
  });

  it('resolves references from the list index and completes the previewed entry', async () => {
    const { loadReferenceHint, resolveReference } = await import('./referenceHint');
    await expect(
      resolveReference('spells', 'fireball', 'en', 'Fireball'),
    ).resolves.toEqual({
      item: index.items[0],
      slug: 'fireball',
    });
    await expect(loadReferenceHint('spells', 'fireball', 'en')).resolves.toMatchObject({
      description: 'Boom.',
    });
    await expect(loadReferenceHint('spells', 'light', 'en')).resolves.toMatchObject({
      description: 'Glow.',
    });
    expect(mocks.loadLocalizedIndex).toHaveBeenCalledTimes(1);
    expect(mocks.completeLocalizedEntries).toHaveBeenCalledTimes(1);
  });

  it('falls back to the list entry when its details cannot load', async () => {
    mocks.completeLocalizedEntries.mockRejectedValueOnce(new Error('offline'));
    const { loadReferenceHint } = await import('./referenceHint');
    await expect(loadReferenceHint('spells', 'fireball', 'en')).resolves.toMatchObject({
      name: 'Fireball',
      description: '',
    });
  });

  it('retries a list index that failed to load', async () => {
    mocks.loadLocalizedIndex.mockRejectedValueOnce(new Error('offline'));
    const { resolveReference } = await import('./referenceHint');
    await expect(
      resolveReference('spells', 'fireball', 'en', 'Fireball'),
    ).resolves.toBeNull();
    await expect(
      resolveReference('spells', 'fireball', 'en', 'Fireball'),
    ).resolves.toMatchObject({ slug: 'fireball' });
  });

  it('keeps the list entry when the completed entry is missing', async () => {
    mocks.completeLocalizedEntries.mockResolvedValueOnce({ ...index, items: [] });
    const { loadReferenceHint } = await import('./referenceHint');
    await expect(loadReferenceHint('spells', 'fireball', 'en')).resolves.toMatchObject({
      name: 'Fireball',
    });
  });
});
