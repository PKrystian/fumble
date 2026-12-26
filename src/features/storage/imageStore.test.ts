import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImageBackend, StoredImage } from './imageDatabase';
import {
  IMAGE_MIN_LENGTH,
  UNUSED_IMAGE_AGE,
  compactImages,
  expandImages,
  expandStored,
  hasInlineImages,
  imageUsage,
  isImageRef,
  prepareImages,
  removeUnusedImages,
  resetImages,
  saveWithImages,
  storeImage,
  storeImagesIn,
} from './imageStore';

const big = (letter: string) =>
  `data:image/jpeg;base64,${letter.repeat(IMAGE_MIN_LENGTH)}`;
const ref = (id: string) => `fumble-image:${id}`;
const ID = 'a'.repeat(24);

class MemoryStorage implements Storage {
  values = new Map<string, string>();
  get length() {
    return this.values.size;
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null;
  }
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
  clear() {
    this.values.clear();
  }
}

function memoryBackend(images: StoredImage[] = []) {
  const stored = new Map(images.map((image) => [image.id, image]));
  const backend: ImageBackend & { stored: typeof stored } = {
    stored,
    readAll: vi.fn(async () => [...stored.values()]),
    put: vi.fn(async (image: StoredImage) => {
      stored.set(image.id, image);
    }),
    remove: vi.fn(async (ids: string[]) => {
      for (const id of ids) stored.delete(id);
    }),
  };
  return backend;
}

async function prepared(images: StoredImage[] = [], storage = new MemoryStorage()) {
  const backend = memoryBackend(images);
  await prepareImages(storage, async () => backend);
  return { backend, storage };
}

beforeEach(() => {
  resetImages();
  vi.unstubAllGlobals();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('image storage', () => {
  it('leaves text alone when no image is known', () => {
    const text = JSON.stringify({ portrait: big('x'), other: ref(ID) });
    expect(compactImages('{"name":"Mira"}')).toBe('{"name":"Mira"}');
    expect(compactImages(text)).toBe(text);
    expect(expandImages('{"name":"Mira"}')).toBe('{"name":"Mira"}');
    expect(expandImages(text)).toBe(text);
    expect(expandStored(null)).toBeNull();
    expect(isImageRef(ref(ID))).toBe(true);
    expect(isImageRef('data:image/png;base64,AA')).toBe(false);
    expect(isImageRef(4)).toBe(false);
  });

  it('swaps stored images for short references and back', async () => {
    await prepared([{ id: ID, data: big('a'), savedAt: Date.now() }]);
    const text = JSON.stringify({ portrait: big('a') });
    const compact = compactImages(text);
    expect(compact).toBe(JSON.stringify({ portrait: ref(ID) }));
    expect(expandImages(compact)).toBe(text);
    expect(expandStored(compact)).toBe(text);
    expect(imageUsage()).toEqual({ count: 1, bytes: big('a').length });
  });

  it('stores only large images and only once', async () => {
    expect(await storeImage(big('n'))).toBe(false);
    const { backend } = await prepared();
    expect(await storeImage('data:image/png;base64,AAAA')).toBe(false);
    expect(await storeImage(`text/plain,${'x'.repeat(IMAGE_MIN_LENGTH)}`)).toBe(false);
    expect(await storeImage(big('b'))).toBe(true);
    expect(await storeImage(big('b'))).toBe(true);
    expect(backend.put).toHaveBeenCalledOnce();
    expect(compactImages(`"${big('b')}"`)).toMatch(/^"fumble-image:[a-f0-9]{24}"$/);
    vi.mocked(backend.put).mockRejectedValueOnce(new Error('quota'));
    expect(await storeImage(big('c'))).toBe(false);
  });

  it('stores every new image found in a text', async () => {
    const { backend } = await prepared();
    expect(
      hasInlineImages(JSON.stringify([big('d'), big('d'), 'data:image/png;base64,AA'])),
    ).toBe(true);
    expect(hasInlineImages('{}')).toBe(false);
    await storeImagesIn(JSON.stringify([big('d'), big('d'), big('e')]));
    expect(backend.put).toHaveBeenCalledTimes(2);
  });

  it('saves known images as references at once', async () => {
    const { storage } = await prepared([{ id: ID, data: big('a'), savedAt: Date.now() }]);
    saveWithImages(storage, 'fumble-x', JSON.stringify([big('a')]));
    expect(storage.getItem('fumble-x')).toBe(JSON.stringify([ref(ID)]));
  });

  it('keeps new images inline until they are stored, then shortens the saved text', async () => {
    const { storage, backend } = await prepared();
    const text = JSON.stringify([big('f')]);
    saveWithImages(storage, 'fumble-x', text);
    expect(storage.getItem('fumble-x')).toBe(text);
    await vi.waitFor(() => expect(storage.getItem('fumble-x')).toMatch(/fumble-image:/));
    expect(backend.put).toHaveBeenCalledOnce();
  });

  it('does not overwrite a text that changed while its images were stored', async () => {
    const { storage } = await prepared();
    saveWithImages(storage, 'fumble-x', JSON.stringify([big('g')]));
    storage.setItem('fumble-x', 'newer');
    await vi.waitFor(() => expect(imageUsage().count).toBe(1));
    await Promise.resolve();
    expect(storage.getItem('fumble-x')).toBe('newer');
  });

  it('ignores a failed shortening and stores images when the first save fails', async () => {
    const { storage } = await prepared();
    const setItem = vi.spyOn(storage, 'setItem');
    setItem.mockImplementationOnce((key, value) => storage.values.set(key, value));
    setItem.mockImplementationOnce(() => {
      throw new Error('quota');
    });
    saveWithImages(storage, 'fumble-x', JSON.stringify([big('h')]));
    await vi.waitFor(() => expect(setItem).toHaveBeenCalledTimes(2));
    expect(storage.getItem('fumble-x')).toContain('data:image/');

    setItem.mockImplementationOnce(() => {
      throw new Error('quota');
    });
    expect(() => saveWithImages(storage, 'fumble-y', JSON.stringify([big('i')]))).toThrow(
      'quota',
    );
    await vi.waitFor(() => expect(imageUsage().count).toBe(2));
    expect(() => saveWithImages(storage, 'fumble-z', 'plain')).not.toThrow();
  });

  it('rethrows a failed save without an image database', async () => {
    const storage = new MemoryStorage();
    vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => saveWithImages(storage, 'fumble-x', JSON.stringify([big('j')]))).toThrow(
      'quota',
    );
  });

  it('moves inline images of saved data into the image store on start', async () => {
    const storage = new MemoryStorage();
    storage.setItem('fumble-characters', JSON.stringify({ portrait: big('k') }));
    storage.setItem('fumble-empty', '{}');
    storage.setItem('fumble-small', JSON.stringify(['data:image/png;base64,AA']));
    storage.setItem('other', JSON.stringify([big('l')]));
    const { backend } = await prepared([], storage);
    expect(storage.getItem('fumble-characters')).toMatch(/"fumble-image:[a-f0-9]{24}"/);
    expect(storage.getItem('other')).toContain('data:image/');
    expect(backend.put).toHaveBeenCalledOnce();
  });

  it('shortens saved data that holds an image already in the store', async () => {
    const storage = new MemoryStorage();
    storage.setItem('fumble-a', JSON.stringify([big('v')]));
    await prepared([{ id: ID, data: big('v'), savedAt: Date.now() }], storage);
    expect(storage.getItem('fumble-a')).toBe(JSON.stringify([ref(ID)]));
  });

  it('skips data that changed or cannot be shortened on start', async () => {
    const storage = new MemoryStorage();
    storage.setItem('fumble-a', JSON.stringify([big('m')]));
    storage.setItem('fumble-b', JSON.stringify([big('o')]));
    const getItem = storage.getItem.bind(storage);
    let reads = 0;
    vi.spyOn(storage, 'getItem').mockImplementation((key) => {
      if (key === 'fumble-a' && ++reads === 2) return 'changed';
      return getItem(key);
    });
    vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    await prepared([], storage);
    expect(getItem('fumble-a')).toContain('data:image/');
    expect(getItem('fumble-b')).toContain('data:image/');
    expect(imageUsage().count).toBe(2);
  });

  it('removes old images that no saved data uses', async () => {
    const old = Date.now() - UNUSED_IMAGE_AGE - 1;
    const storage = new MemoryStorage();
    const kept = 'b'.repeat(24);
    const inline = 'c'.repeat(24);
    const unused = 'd'.repeat(24);
    const young = 'e'.repeat(24);
    storage.setItem(
      'fumble-a',
      JSON.stringify([ref(kept), big('i'), 'data:image/png;base64,AA']),
    );
    vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const { backend } = await prepared(
      [
        { id: kept, data: big('h'), savedAt: old },
        { id: inline, data: big('i'), savedAt: old },
        { id: unused, data: big('j'), savedAt: old },
        { id: young, data: big('k'), savedAt: Date.now() },
      ],
      storage,
    );
    expect(backend.remove).toHaveBeenCalledWith([unused]);
    expect(imageUsage().count).toBe(3);
    await removeUnusedImages(storage);
    expect(backend.remove).toHaveBeenCalledOnce();
  });

  it('keeps images of kept unreadable originals', async () => {
    const old = Date.now() - UNUSED_IMAGE_AGE - 1;
    const kept = 'b'.repeat(24);
    const storage = new MemoryStorage();
    storage.setItem(
      'fumble.unreadable.fumble-battle-map',
      `{"map":${JSON.stringify(ref(kept))},`,
    );
    storage.setItem('other', JSON.stringify([ref('d'.repeat(24))]));
    const { backend } = await prepared(
      [
        { id: kept, data: big('h'), savedAt: old },
        { id: 'd'.repeat(24), data: big('j'), savedAt: old },
      ],
      storage,
    );
    expect(backend.remove).toHaveBeenCalledWith(['d'.repeat(24)]);
    expect(imageUsage().count).toBe(1);
  });

  it('keeps images when they cannot be removed', async () => {
    const old = Date.now() - UNUSED_IMAGE_AGE - 1;
    const backend = memoryBackend([{ id: ID, data: big('p'), savedAt: old }]);
    vi.mocked(backend.remove).mockRejectedValueOnce(new Error('blocked'));
    await prepareImages(new MemoryStorage(), async () => backend);
    expect(imageUsage().count).toBe(1);
  });

  it('does nothing without an image database', async () => {
    const storage = new MemoryStorage();
    await removeUnusedImages(storage);
    await prepareImages(storage, async () => null);
    await prepareImages(storage, async () => {
      throw new Error('denied');
    });
    expect(imageUsage().count).toBe(0);
    expect(await storeImage(big('q'))).toBe(false);
  });

  it('gives up on a database that does not open in time', async () => {
    vi.useFakeTimers();
    const ready = prepareImages(new MemoryStorage(), () => new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(3000);
    await expect(ready).resolves.toBeUndefined();
    expect(await storeImage(big('r'))).toBe(false);
  });

  it('shares stored images with other tabs', async () => {
    const channels: Array<{
      postMessage: ReturnType<typeof vi.fn>;
      close: ReturnType<typeof vi.fn>;
      onmessage: ((event: MessageEvent) => void) | null;
    }> = [];
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        postMessage = vi.fn();
        close = vi.fn();
        onmessage: ((event: MessageEvent) => void) | null = null;
        constructor() {
          channels.push(this);
        }
      },
    );
    await prepared();
    await storeImage(big('s'));
    expect(channels[0]!.postMessage).toHaveBeenCalledOnce();
    channels[0]!.onmessage!({
      data: { id: ID, data: big('t'), savedAt: 1 },
    } as MessageEvent);
    expect(expandImages(`"${ref(ID)}"`)).toBe(`"${big('t')}"`);
    resetImages();
    expect(channels[0]!.close).toHaveBeenCalledOnce();
  });

  it('works where tabs cannot talk to each other', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    await prepared();
    expect(await storeImage(big('u'))).toBe(true);
  });
});
