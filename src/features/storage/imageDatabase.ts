export interface StoredImage {
  id: string;
  data: string;
  savedAt: number;
}

export interface ImageBackend {
  readAll(): Promise<StoredImage[]>;
  put(image: StoredImage): Promise<void>;
  remove(ids: string[]): Promise<void>;
}

const DB_NAME = 'fumble-images';
const STORE = 'images';

function backendFor(db: IDBDatabase): ImageBackend {
  const run = <T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => IDBRequest<T> | void,
  ): Promise<T | undefined> =>
    new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request ? request.result : undefined);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  return {
    readAll: async () =>
      (await run('readonly', (store) => store.getAll())) as StoredImage[],
    put: async (image) => {
      await run('readwrite', (store) => store.put(image));
    },
    remove: async (ids) => {
      await run('readwrite', (store) => {
        for (const id of ids) store.delete(id);
      });
    },
  };
}

export function openImageDatabase(): Promise<ImageBackend | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, 1);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(backendFor(request.result));
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}
