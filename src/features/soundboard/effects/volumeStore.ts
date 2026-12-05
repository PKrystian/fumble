import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { fumbleStorage } from '@/features/storage/safeStorage';

export const SOUND_EFFECTS_KEY = 'fumble-sound-effects';
export const isVolume = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= 1;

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
      storage: fumbleStorage,
      partialize: ({ volume, musicVolume }) => ({ volume, musicVolume }),
      merge: (persisted, current) => {
        const stored = persisted as
          { volume?: unknown; musicVolume?: unknown } | undefined;
        return {
          ...current,
          ...(isVolume(stored?.volume) ? { volume: stored.volume } : {}),
          ...(isVolume(stored?.musicVolume) ? { musicVolume: stored.musicVolume } : {}),
        };
      },
    },
  ),
);
