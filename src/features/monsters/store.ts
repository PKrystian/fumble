import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import {
  type Ability,
  type CrSettings,
  defaultDraft,
  isMonsterDraft,
  MONSTER_DRAFT_KEY,
  MONSTER_DRAFT_VERSION,
  type MonsterDraft,
  SECTION_LIMIT,
  type SectionDraft,
  type SectionKind,
} from './model';

type DraftPatch = Partial<Omit<MonsterDraft, 'abilities' | 'sections' | 'calc'>>;

interface BuilderState {
  draft: MonsterDraft;
  update: (patch: DraftPatch) => void;
  setAbility: (ability: Ability, score: number) => void;
  toggleSave: (ability: Ability) => void;
  setCalc: (patch: Partial<CrSettings>) => void;
  addSection: (kind: SectionKind, section?: Omit<SectionDraft, 'id'>) => string | null;
  updateSection: (
    kind: SectionKind,
    id: string,
    patch: Partial<Omit<SectionDraft, 'id'>>,
  ) => void;
  removeSection: (kind: SectionKind, id: string) => void;
  moveSection: (kind: SectionKind, id: string, offset: number) => void;
  load: (draft: MonsterDraft) => void;
  reset: () => void;
}

export const useMonsterBuilderStore = create<BuilderState>()(
  persist(
    (set, get) => {
      const listOf = (kind: SectionKind) => get().draft.sections[kind] ?? [];
      const sections = (kind: SectionKind, list: SectionDraft[]) =>
        set({
          draft: { ...get().draft, sections: { ...get().draft.sections, [kind]: list } },
        });
      return {
        draft: defaultDraft(),
        update: (patch) => set({ draft: { ...get().draft, ...patch } }),
        setAbility: (ability, score) =>
          set({
            draft: {
              ...get().draft,
              abilities: { ...get().draft.abilities, [ability]: score },
            },
          }),
        toggleSave: (ability) => {
          const { saves } = get().draft;
          set({
            draft: {
              ...get().draft,
              saves: saves.includes(ability)
                ? saves.filter((save) => save !== ability)
                : [...saves, ability],
            },
          });
        },
        setCalc: (patch) =>
          set({ draft: { ...get().draft, calc: { ...get().draft.calc, ...patch } } }),
        addSection: (kind, section = { name: '', text: '' }) => {
          const list = listOf(kind);
          if (list.length >= SECTION_LIMIT) return null;
          const id = crypto.randomUUID();
          sections(kind, [...list, { id, ...section }]);
          return id;
        },
        updateSection: (kind, id, patch) =>
          sections(
            kind,
            listOf(kind).map((section) =>
              section.id === id ? { ...section, ...patch } : section,
            ),
          ),
        removeSection: (kind, id) =>
          sections(
            kind,
            listOf(kind).filter((section) => section.id !== id),
          ),
        moveSection: (kind, id, offset) => {
          const list = [...listOf(kind)];
          const index = list.findIndex((section) => section.id === id);
          const target = index + offset;
          if (index < 0 || target < 0 || target >= list.length) return;
          list.splice(target, 0, ...list.splice(index, 1));
          sections(kind, list);
        },
        load: (draft) => set({ draft }),
        reset: () => set({ draft: defaultDraft() }),
      };
    },
    {
      name: MONSTER_DRAFT_KEY,
      version: MONSTER_DRAFT_VERSION,
      storage: protectedStorage(MONSTER_DRAFT_VERSION),
      partialize: ({ draft }) => ({ draft }),
      merge: mergeStored(MONSTER_DRAFT_KEY, (value): value is { draft: MonsterDraft } =>
        isMonsterDraft((value as { draft?: unknown } | null)?.draft),
      ),
    },
  ),
);

followStoredChanges(
  MONSTER_DRAFT_KEY,
  () => void useMonsterBuilderStore.persist.rehydrate(),
);
