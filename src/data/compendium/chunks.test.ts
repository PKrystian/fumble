import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chunkOf,
  clearChunkCache,
  completeOverlay,
  hasChunkedOverlay,
  isChunked,
  isPartial,
  loadChunk,
  loadDetails,
  loadFullCategory,
  loadFullOverlay,
  loadIndex,
  loadOverlayIndex,
} from './chunks';

vi.mock('virtual:compendium-chunks', () => ({
  default: {
    spells: {
      en: { index: '/spells-en-index.json', chunks: ['/spells-en-0.json'] },
      pl: { index: '/spells-pl-index.json', chunks: ['/spells-pl-0.json'] },
    },
    rules: {
      en: { index: '/rules-en-index.json', chunks: ['/rules-en-0.json'] },
    },
  },
}));

const responses: Record<string, unknown> = {
  '/spells-en-index.json': {
    items: [
      { id: 'fireball', name: 'Fireball', _chunk: 0 },
      { id: 'light', name: 'Light' },
    ],
  },
  '/spells-en-0.json': { fireball: { entries: ['Boom'] } },
  '/spells-pl-index.json': { entries: { fireball: { name: 'Kula ognia' } } },
  '/spells-pl-0.json': { fireball: { entries: ['Bum'] } },
  '/rules-en-index.json': { items: [{ id: 'cover', name: 'Cover', _chunk: 0 }] },
  '/rules-en-0.json': { cover: { entries: ['Half'] } },
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  clearChunkCache();
  vi.unstubAllGlobals();
  fetchMock = vi.fn(async (url: string) =>
    url in responses
      ? new Response(JSON.stringify(responses[url]))
      : new Response('', { status: 404 }),
  );
  vi.stubGlobal('fetch', fetchMock);
});

describe('compendium chunks', () => {
  it('reports chunked categories and partial entries', () => {
    expect(isChunked('spells')).toBe(true);
    expect(isChunked('feats')).toBe(false);
    expect(hasChunkedOverlay('spells', 'pl')).toBe(true);
    expect(hasChunkedOverlay('spells', 'en')).toBe(false);
    expect(hasChunkedOverlay('rules', 'pl')).toBe(false);
    expect(chunkOf({ _chunk: 3 })).toBe(3);
    expect(chunkOf({ _chunk: '3' })).toBeUndefined();
    expect(isPartial({ _chunk: 0 })).toBe(true);
    expect(isPartial({})).toBe(false);
  });

  it('loads and caches an index', async () => {
    const first = loadIndex('spells');
    const second = loadIndex('spells');
    await expect(first).resolves.toHaveLength(2);
    await second;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('forgets a failed request so it can be retried', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 503 }));
    await expect(loadIndex('rules')).rejects.toThrow('Failed to load JSON');
    await expect(loadIndex('rules')).resolves.toEqual([
      { id: 'cover', name: 'Cover', _chunk: 0 },
    ]);
  });

  it('keeps a newer request when an older one fails after a reset', async () => {
    let fail: (() => void) | undefined;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          fail = () => resolve(new Response('', { status: 503 }));
        }),
    );
    const failing = loadIndex('rules');
    clearChunkCache();
    const fresh = loadIndex('rules');
    fail!();
    await expect(failing).rejects.toThrow('Failed to load JSON');
    await expect(fresh).resolves.toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('loads overlay indexes only for translated locales', async () => {
    await expect(loadOverlayIndex('spells', 'en')).resolves.toBeUndefined();
    await expect(loadOverlayIndex('rules', 'pl')).resolves.toBeUndefined();
    await expect(loadOverlayIndex('spells', 'pl')).resolves.toEqual({
      fireball: { name: 'Kula ognia' },
    });
  });

  it('returns an empty chunk when none exists', async () => {
    await expect(loadChunk('rules', 'pl', 0)).resolves.toEqual({});
    await expect(loadChunk('spells', 'en', 0)).resolves.toEqual({
      fireball: { entries: ['Boom'] },
    });
  });

  it('assembles full categories and overlays', async () => {
    await expect(loadFullCategory('spells')).resolves.toEqual([
      { id: 'fireball', name: 'Fireball', entries: ['Boom'] },
      { id: 'light', name: 'Light' },
    ]);
    await expect(loadFullOverlay('spells', 'pl')).resolves.toEqual({
      fireball: { name: 'Kula ognia', entries: ['Bum'] },
    });
    await expect(loadFullOverlay('rules', 'pl')).resolves.toBeUndefined();
  });

  it('loads entry details with and without an overlay', async () => {
    await expect(loadDetails('spells', 'pl', 0)).resolves.toEqual({
      base: { fireball: { entries: ['Boom'] } },
      overlay: { fireball: { entries: ['Bum'] } },
    });
    await expect(loadDetails('spells', 'en', 0)).resolves.toEqual({
      base: { fireball: { entries: ['Boom'] } },
      overlay: undefined,
    });
  });

  it('completes overlay entries', () => {
    expect(completeOverlay(undefined, undefined)).toBeUndefined();
    expect(completeOverlay(undefined, { entries: ['x'] })).toEqual({ entries: ['x'] });
    expect(completeOverlay({ name: 'N' }, undefined)).toEqual({ name: 'N' });
  });
});
