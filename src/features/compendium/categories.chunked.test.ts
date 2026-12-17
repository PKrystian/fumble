import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearChunkCache } from '@/data/compendium/chunks';
import { getCategory } from './categories';

vi.mock('virtual:compendium-chunks', () => ({
  default: {
    rules: { en: { index: '/rules-index.json', chunks: ['/rules-0.json'] } },
  },
}));

describe('chunked compendium categories', () => {
  beforeEach(() => {
    clearChunkCache();
    vi.unstubAllGlobals();
  });

  it('assembles a whole category from its index and chunks', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (url: string) =>
          new Response(
            JSON.stringify(
              url === '/rules-index.json'
                ? { items: [{ id: 'cover', name: 'Cover', _chunk: 0 }] }
                : { cover: { entries: ['Half cover'] } },
            ),
          ),
      ),
    );
    await expect(getCategory('rules')!.load()).resolves.toEqual([
      { id: 'cover', name: 'Cover', entries: ['Half cover'] },
    ]);
  });

  it('reports a category whose chunks cannot load', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 503 })),
    );
    await expect(getCategory('rules')!.load()).rejects.toThrow(
      'Failed to load compendium data: rules',
    );
  });
});
