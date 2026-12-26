import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import {
  DEFAULT_LIFE_OPTIONS,
  isLifeOptions,
  isLifeResult,
  type LifeOptions,
  type LifeResult,
} from './lifegen';

export const BACKSTORY_KEY = 'fumble-backstory';
export const BACKSTORY_VERSION = 1;

export interface BackstoryData {
  options: LifeOptions;
  result: LifeResult | null;
}

export function isBackstoryData(value: unknown): value is BackstoryData {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Record<string, unknown>;
  return (
    isLifeOptions(data.options) && (data.result === null || isLifeResult(data.result))
  );
}

export function isBackstoryBackup(
  value: unknown,
): value is { state: BackstoryData; version: number } {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Record<string, unknown>;
  return data.version === BACKSTORY_VERSION && isBackstoryData(data.state);
}

interface BackstoryState extends BackstoryData {
  setOptions: (options: Partial<LifeOptions>) => void;
  setResult: (result: LifeResult) => void;
}

export const useBackstoryStore = create<BackstoryState>()(
  persist(
    (set, get) => ({
      options: DEFAULT_LIFE_OPTIONS,
      result: null,
      setOptions: (options) => set({ options: { ...get().options, ...options } }),
      setResult: (result) => set({ result }),
    }),
    {
      name: BACKSTORY_KEY,
      version: BACKSTORY_VERSION,
      storage: protectedStorage(BACKSTORY_VERSION),
      partialize: ({ options, result }) => ({ options, result }),
      merge: mergeStored(BACKSTORY_KEY, isBackstoryData),
    },
  ),
);

followStoredChanges(BACKSTORY_KEY, () => void useBackstoryStore.persist.rehydrate());
