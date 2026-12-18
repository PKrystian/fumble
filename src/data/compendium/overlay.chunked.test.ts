import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearChunkCache } from './chunks';
import {
  completeLocalizedEntries,
  loadCategoryOverlay,
  loadLocalizedIndex,
} from './overlay';
import type { CompendiumEntryBase } from './types';

vi.mock('virtual:compendium-chunks', () => ({
  default: {
    spells: {
      en: { index: '/spells-en-index.json', chunks: ['/spells-en-0.json'] },
      pl: { index: '/spells-pl-index.json', chunks: ['/spells-pl-0.json'] },
    },
    species: {
      en: { index: '/species-en-index.json', chunks: ['/species-en-0.json'] },
    },
  },
}));

const responses: Record<string, unknown> = {
  '/spells-en-index.json': {
    items: [
      { id: 'fireball', name: 'Fireball', source: 'XPHB', srd: true, _chunk: 0 },
      { id: 'light', name: 'Light', source: 'XPHB', srd: true, _chunk: 0 },
      { id: 'mending', name: 'Mending', source: 'XPHB', srd: true },
    ],
  },
  '/spells-en-0.json': {
    fireball: { entries: ['Boom'] },
    light: { entries: ['Glow'] },
  },
  '/spells-pl-index.json': { entries: { fireball: { name: 'Kula ognia' } } },
  '/spells-pl-0.json': { fireball: { entries: ['Bum'] } },
  '/species-en-index.json': {
    items: [
      { id: 'elf', name: 'Elf', source: 'PHB', srd: false, size: 'Medium' },
      {
        id: 'high-elf',
        name: 'High Elf',
        source: 'PHB',
        srd: false,
        parentRace: 'Elf',
        _chunk: 0,
      },
    ],
  },
  '/species-en-0.json': { 'high-elf': { entries: ['Cantrip'] } },
};

beforeEach(() => {
  clearChunkCache();
  vi.unstubAllGlobals();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => new Response(JSON.stringify(responses[url]))),
  );
});

describe('chunked compendium overlays', () => {
  it('assembles a full overlay from its chunks', async () => {
    await expect(loadCategoryOverlay('spells', 'pl')).resolves.toEqual({
      fireball: { name: 'Kula ognia', entries: ['Bum'] },
    });
  });

  it('completes selected Polish entries from the list index', async () => {
    const index = await loadLocalizedIndex<CompendiumEntryBase>('spells', 'pl');
    expect(index.items[0]).toMatchObject({ name: 'Kula ognia', _chunk: 0 });

    const completed = await completeLocalizedEntries(
      'spells',
      ['fireball', 'light', 'mending'],
      index,
      'pl',
    );
    const fireball = completed.items.find((item) => item.id === 'fireball')!;
    expect(fireball.name).toBe('Kula ognia');
    expect(fireball._chunk).toBeUndefined();
    expect((fireball as unknown as { entries: string[] }).entries).toEqual(['Bum']);
    expect(completed.overlay?.fireball).toEqual({ name: 'Kula ognia', entries: ['Bum'] });
    expect(completed.overlay?.light).toBeUndefined();
    expect(completed.items.find((item) => item.id === 'light')!._chunk).toBeUndefined();
    expect(completed.baseItems.find((item) => item.id === 'mending')).toEqual({
      id: 'mending',
      name: 'Mending',
      source: 'XPHB',
      srd: true,
    });
  });

  it('completes English entries and keeps parent species traits', async () => {
    const index = await loadLocalizedIndex<CompendiumEntryBase>('species', 'en');
    expect(index.overlay).toBeUndefined();
    const completed = await completeLocalizedEntries(
      'species',
      ['high-elf'],
      index,
      'en',
    );
    expect(completed.overlay).toBeUndefined();
    expect(completed.items.find((item) => item.id === 'high-elf')).toMatchObject({
      size: 'Medium',
      entries: ['Cantrip'],
    });
  });
});
