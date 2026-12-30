import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import {
  CUSTOM_LIMIT,
  defaultSafety,
  type Expectations,
  isSafetyData,
  type Rating,
  RESPONSE_LIMIT,
  SAFETY_KEY,
  SAFETY_VERSION,
  type SafetyData,
  type SafetySheet,
  type Tool,
} from './model';

interface SafetyState extends SafetyData {
  setRating: (topic: string, rating: Rating) => void;
  updateSheet: (patch: Partial<Pick<SafetySheet, 'name' | 'notes'>>) => void;
  addCustom: (label: string) => boolean;
  removeCustom: (id: string) => void;
  setExpectations: (patch: Partial<Expectations>) => void;
  toggleTool: (tool: Tool) => void;
  addResponse: (sheet: SafetySheet, replaces?: string) => boolean;
  removeResponse: (id: string) => void;
  reset: () => void;
}

export const useSafetyStore = create<SafetyState>()(
  persist(
    (set, get) => {
      const sheet = (patch: Partial<SafetySheet>) =>
        set({ sheet: { ...get().sheet, ...patch } });
      return {
        ...defaultSafety(),
        setRating: (topic, rating) => {
          sheet({ ratings: { ...get().sheet.ratings, [topic]: rating } });
        },
        updateSheet: (patch) => sheet(patch),
        addCustom: (label) => {
          if (get().sheet.custom.length >= CUSTOM_LIMIT) return false;
          sheet({ custom: [...get().sheet.custom, { id: crypto.randomUUID(), label }] });
          return true;
        },
        removeCustom: (id) => {
          const ratings = { ...get().sheet.ratings };
          delete ratings[id];
          sheet({ custom: get().sheet.custom.filter((item) => item.id !== id), ratings });
        },
        setExpectations: (patch) =>
          set({ expectations: { ...get().expectations, ...patch } }),
        toggleTool: (tool) => {
          const { tools } = get().expectations;
          set({
            expectations: {
              ...get().expectations,
              tools: tools.includes(tool)
                ? tools.filter((item) => item !== tool)
                : [...tools, tool],
            },
          });
        },
        addResponse: (response, replaces) => {
          const others = get().responses.filter((item) => item.id !== replaces);
          if (others.length >= RESPONSE_LIMIT) return false;
          const { name, ratings, custom, notes } = response;
          set({
            responses: [
              ...others,
              {
                name,
                ratings,
                custom,
                notes,
                id: crypto.randomUUID(),
                receivedAt: Date.now(),
              },
            ],
          });
          return true;
        },
        removeResponse: (id) =>
          set({ responses: get().responses.filter((item) => item.id !== id) }),
        reset: () => set(defaultSafety()),
      };
    },
    {
      name: SAFETY_KEY,
      version: SAFETY_VERSION,
      storage: protectedStorage(SAFETY_VERSION),
      partialize: ({ sheet, responses, expectations }) => ({
        sheet,
        responses,
        expectations,
      }),
      merge: mergeStored(SAFETY_KEY, isSafetyData),
    },
  ),
);

followStoredChanges(SAFETY_KEY, () => void useSafetyStore.persist.rehydrate());
