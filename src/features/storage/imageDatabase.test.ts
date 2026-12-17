import { afterEach, describe, expect, it, vi } from 'vitest';
import { openImageDatabase } from './imageDatabase';

type Handler = (() => void) | null;

class FakeRequest<T> {
  result: T;
  onsuccess: Handler = null;
  onerror: Handler = null;
  onblocked: Handler = null;
  onupgradeneeded: Handler = null;
  constructor(result: T) {
    this.result = result;
  }
}

function fakeDatabase(outcome: 'complete' | 'error' | 'abort' = 'complete') {
  const records = new Map<string, unknown>();
  const created: string[] = [];
  const db = {
    createObjectStore: (name: string) => created.push(name),
    transaction: () => {
      const transaction = {
        error: outcome === 'complete' ? null : new Error(outcome),
        oncomplete: null as Handler,
        onerror: null as Handler,
        onabort: null as Handler,
        objectStore: () => ({
          getAll: () => new FakeRequest([...records.values()]),
          put: (value: { id: string }) => {
            records.set(value.id, value);
            return new FakeRequest(value.id);
          },
          delete: (id: string) => {
            records.delete(id);
          },
        }),
      };
      queueMicrotask(() => {
        if (outcome === 'error') transaction.onerror?.();
        else if (outcome === 'abort') transaction.onabort?.();
        else transaction.oncomplete?.();
      });
      return transaction;
    },
  };
  return { db, records, created };
}

function stubOpen(react: (request: FakeRequest<unknown>) => void) {
  vi.stubGlobal('indexedDB', {
    open: () => {
      const request = new FakeRequest<unknown>(undefined);
      queueMicrotask(() => react(request));
      return request;
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('image database', () => {
  it('is unavailable without IndexedDB', async () => {
    vi.stubGlobal('indexedDB', undefined);
    await expect(openImageDatabase()).resolves.toBeNull();
  });

  it('is unavailable when the browser refuses to open it', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new Error('denied');
      },
    });
    await expect(openImageDatabase()).resolves.toBeNull();
    stubOpen((request) => request.onerror?.());
    await expect(openImageDatabase()).resolves.toBeNull();
    stubOpen((request) => request.onblocked?.());
    await expect(openImageDatabase()).resolves.toBeNull();
  });

  it('creates the image table and reads, writes and removes images', async () => {
    const { db, records, created } = fakeDatabase();
    stubOpen((request) => {
      request.result = db;
      request.onupgradeneeded?.();
      request.onsuccess?.();
    });
    const backend = (await openImageDatabase())!;
    expect(created).toEqual(['images']);
    await backend.put({ id: 'a', data: 'data:image/png;base64,AA', savedAt: 1 });
    await expect(backend.readAll()).resolves.toEqual([
      { id: 'a', data: 'data:image/png;base64,AA', savedAt: 1 },
    ]);
    await backend.remove(['a']);
    expect(records.size).toBe(0);
  });

  it('reports failed and aborted transactions', async () => {
    for (const outcome of ['error', 'abort'] as const) {
      const { db } = fakeDatabase(outcome);
      stubOpen((request) => {
        request.result = db;
        request.onsuccess?.();
      });
      const backend = (await openImageDatabase())!;
      await expect(backend.readAll()).rejects.toThrow(outcome);
    }
  });
});
