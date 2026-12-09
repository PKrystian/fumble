import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { followStoredChanges, fumbleStorage } from '@/features/storage/safeStorage';

export const DICE_ANIMATION_KEY = 'fumble-dice-animation';

interface DiceAnimationState {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
}

export const useDiceAnimationStore = create<DiceAnimationState>()(
  persist(
    (set) => ({
      enabled: false,
      setEnabled: (enabled) => set({ enabled }),
    }),
    {
      name: DICE_ANIMATION_KEY,
      version: 1,
      storage: fumbleStorage,
      partialize: ({ enabled }) => ({ enabled }),
      merge: (persisted, current) => {
        const enabled = (persisted as { enabled?: unknown } | null)?.enabled;
        return typeof enabled === 'boolean' ? { ...current, enabled } : current;
      },
    },
  ),
);

followStoredChanges(
  DICE_ANIMATION_KEY,
  () => void useDiceAnimationStore.persist.rehydrate(),
);
