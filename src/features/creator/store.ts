import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { followStoredChanges, fumbleStorage } from '@/features/storage/safeStorage';
import {
  CREATOR_KEY,
  CREATOR_VERSION,
  emptyDraft,
  emptyCustom,
  isCreatorDraft,
  type CreatorDraft,
  type CustomBackground,
} from './model';

interface CreatorState {
  draft: CreatorDraft;
  edit: (patch: Partial<CreatorDraft>) => void;
  setClass: (classId: string) => void;
  setBackground: (backgroundId: string) => void;
  setCustom: (patch: Partial<CustomBackground>) => void;
  setSpecies: (speciesId: string) => void;
  setLevel: (level: number) => void;
  reset: () => void;
}

export const useCreatorStore = create<CreatorState>()(
  persist(
    (set, get) => {
      const edit = (patch: Partial<CreatorDraft>) =>
        set({ draft: { ...get().draft, ...patch } });
      return {
        draft: emptyDraft(),
        edit,
        setClass: (classId) =>
          edit({
            classId,
            subclass: '',
            classSkills: [],
            classEquipment: '',
            cantrips: [],
            spells: [],
          }),
        setBackground: (backgroundId) =>
          edit({ backgroundId, plus2: null, plus1: null, backgroundEquipment: '' }),
        setCustom: (patch) =>
          edit({
            custom: { ...(get().draft.custom ?? emptyCustom()), ...patch },
            ...(patch.abilities ? { plus2: null, plus1: null } : {}),
          }),
        setSpecies: (speciesId) =>
          edit({ speciesId, size: null, lineage: '', originFeat: '', speciesSkills: [] }),
        setLevel: (level) =>
          edit({
            level,
            spells: [],
            cantrips: [],
            ...(level < 3 ? { subclass: '' } : {}),
          }),
        reset: () => set({ draft: emptyDraft() }),
      };
    },
    {
      name: CREATOR_KEY,
      version: CREATOR_VERSION,
      storage: fumbleStorage,
      partialize: ({ draft }) => ({ draft }),
      merge: (persisted, current) =>
        typeof persisted === 'object' &&
        persisted !== null &&
        isCreatorDraft((persisted as { draft?: unknown }).draft)
          ? { ...current, draft: (persisted as { draft: CreatorDraft }).draft }
          : current,
    },
  ),
);

followStoredChanges(CREATOR_KEY, () => void useCreatorStore.persist.rehydrate());
