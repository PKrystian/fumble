import { create } from 'zustand';
import type { PersistStorage, StorageValue } from 'zustand/middleware';
import { expandStored, KEPT_PREFIX as PREFIX } from './imageStore';
import { fumbleStorage, notifyStorageError } from './safeStorage';

export type KeptReason = 'unreadable' | 'newer' | 'blocked';

export interface KeptNotice {
  key: string;
  reason: KeptReason;
}

export interface KeptCopy {
  id: string;
  key: string;
  text: string;
}

export const useKeptDataStore = create<{ notices: KeptNotice[] }>(() => ({
  notices: [],
}));

const blocked = new Set<string>();
const lastRead = new Map<string, string>();

function announce(key: string, reason: KeptReason): void {
  useKeptDataStore.setState(({ notices }) => ({
    notices: [...notices.filter((notice) => notice.key !== key), { key, reason }],
  }));
}

export function dismissKeptNotice(key: string): void {
  useKeptDataStore.setState(({ notices }) => ({
    notices: notices.filter((notice) => notice.key !== key),
  }));
}

function saveCopy(key: string, raw: string): boolean {
  try {
    const storage = window.localStorage;
    for (let copy = 1; ; copy += 1) {
      const id = `${PREFIX}${key}${copy === 1 ? '' : `.${copy}`}`;
      const existing = storage.getItem(id);
      if (existing === raw) return true;
      if (existing !== null) continue;
      storage.setItem(id, raw);
      return true;
    }
  } catch {
    return false;
  }
}

function keepOriginal(key: string): void {
  const raw = lastRead.get(key);
  if (raw === undefined) return;
  if (saveCopy(key, raw)) {
    announce(key, 'unreadable');
    return;
  }
  blocked.add(key);
  announce(key, 'blocked');
}

function parseStored(raw: string): StorageValue<unknown> | null {
  try {
    const value = JSON.parse(expandStored(raw)!) as StorageValue<unknown> | null;
    return value && typeof value === 'object' && 'state' in value ? value : null;
  } catch {
    return null;
  }
}

export function protectedStorage<T>(version: number): PersistStorage<T> {
  return {
    getItem: (key) => {
      let raw: string | null;
      try {
        raw = window.localStorage.getItem(key);
      } catch {
        notifyStorageError(key);
        return null;
      }
      blocked.delete(key);
      if (raw === null) return null;
      lastRead.set(key, raw);
      const value = parseStored(raw);
      if (!value) {
        keepOriginal(key);
        return null;
      }
      if (Number(value.version) > version) {
        blocked.add(key);
        announce(key, 'newer');
        return null;
      }
      return value as StorageValue<T>;
    },
    setItem: (key, value) => {
      if (!blocked.has(key)) void fumbleStorage!.setItem(key, value);
    },
    removeItem: (key) => fumbleStorage!.removeItem(key),
  };
}

export function readable<T>(
  key: string,
  persisted: unknown,
  read: (value: unknown) => T | null,
): T | null {
  if (persisted === undefined) return null;
  const value = read(persisted);
  if (value === null) keepOriginal(key);
  return value;
}

export function mergeStored<T extends object, D extends object = Partial<T>>(
  key: string,
  isValid: (value: unknown) => value is D,
) {
  return (persisted: unknown, current: T): T => ({
    ...current,
    ...readable(key, persisted, (value) => (isValid(value) ? value : null)),
  });
}

export function keptCopies(): KeptCopy[] {
  try {
    const storage = window.localStorage;
    return Object.keys(storage)
      .filter((id) => id.startsWith(PREFIX))
      .sort()
      .map((id) => ({
        id,
        key: id.slice(PREFIX.length).replace(/\.\d+$/, ''),
        text: expandStored(storage.getItem(id))!,
      }));
  } catch {
    return [];
  }
}
