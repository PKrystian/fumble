import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';

export const SOUND_EFFECTS_KEY = 'fumble-sound-effects';
export const isVolume = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= 1;

interface Volumes {
  volume?: number;
  musicVolume?: number;
}

const isStored = (value: unknown): value is Volumes =>
  typeof value === 'object' &&
  value !== null &&
  ['volume', 'musicVolume'].every((key) => {
    const volume = (value as Record<string, unknown>)[key];
    return volume === undefined || isVolume(volume);
  });

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export const useEffectVolume = create<{
  volume: number;
  musicVolume: number;
  setVolume: (volume: number) => void;
  setMusicVolume: (volume: number) => void;
}>()(
  persist(
    (set) => ({
      volume: 0.8,
      musicVolume: 1,
      setVolume: (volume) => set({ volume: clamp(volume) }),
      setMusicVolume: (volume) => set({ musicVolume: clamp(volume) }),
    }),
    {
      name: SOUND_EFFECTS_KEY,
      version: 1,
      storage: protectedStorage(1),
      partialize: ({ volume, musicVolume }) => ({ volume, musicVolume }),
      merge: mergeStored(SOUND_EFFECTS_KEY, isStored),
    },
  ),
);
