import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import {
  CREATOR_KEY,
  CREATOR_VERSION,
  emptyDraft,
  emptyCustom,
  isCreatorDraft,
  type CreatorDraft,
  type CustomBackground,
} from './model';
import type { FeatSlot, FeatSpellPick } from './grants';
import { SPELL_SOURCES, type SpellSource } from './choices';

interface CreatorState {
  draft: CreatorDraft;
  edit: (patch: Partial<CreatorDraft>) => void;
  replace: (draft: CreatorDraft) => void;
  setClass: (classId: string) => void;
  setBackground: (backgroundId: string) => void;
  setCustom: (patch: Partial<CustomBackground>) => void;
  setSpecies: (speciesId: string) => void;
  setOriginFeat: (originFeat: string) => void;
  setFeatSpells: (slot: FeatSlot, pick: FeatSpellPick) => void;
  setSubclass: (subclass: string) => void;
  setGainPick: (key: string, value: string[]) => void;
  clearGains: (source: string) => void;
  setLevel: (level: number) => void;
  setLineage: (lineage: string) => void;
  setEquipment: (source: 'class' | 'background', key: string) => void;
  reset: () => void;
}

export const useCreatorStore = create<CreatorState>()(
  persist(
    (set, get) => {
      const edit = (patch: Partial<CreatorDraft>) =>
        set({ draft: { ...get().draft, ...patch } });
      const without = <K extends string, V>(
        value: Partial<Record<K, V>> | undefined,
        keys: readonly K[],
      ): Partial<Record<K, V>> => {
        const next = { ...value } as Partial<Record<K, V>>;
        for (const key of keys) delete next[key];
        return next;
      };
      const withoutPick = (...slots: FeatSlot[]) => {
        const draft = get().draft;
        return {
          featSpells: without(draft.featSpells, slots),
          featPicks: without(draft.featPicks, slots),
          spellAbilities: without(
            draft.spellAbilities,
            SPELL_SOURCES.filter((source): source is SpellSource =>
              (slots as readonly string[]).includes(source),
            ),
          ),
        };
      };
      const withoutEquipment = (source: 'class' | 'background') =>
        Object.fromEntries(
          Object.entries(get().draft.equipmentPicks ?? {}).filter(
            ([key]) => !key.startsWith(`${source}:`),
          ),
        );
      const classReset: Partial<CreatorDraft> = {
        improvements: [],
        masteries: [],
        fightingStyle: '',
        expertise: [],
        invocations: [],
        metamagic: [],
        bookSpells: [],
        schoolSpells: [],
        bonusSkills: [],
        strike: '',
        arcana: [],
        gainPicks: {},
      };
      return {
        draft: emptyDraft(),
        edit,
        replace: (draft) => set({ draft }),
        setClass: (classId) =>
          edit({
            classId,
            subclass: '',
            classSkills: [],
            classTools: [],
            classEquipment: '',
            cantrips: [],
            spells: [],
            order: '',
            ...classReset,
            equipmentPicks: withoutEquipment('class'),
            ...withoutPick('style', 'tome'),
          }),
        setBackground: (backgroundId) =>
          edit({
            backgroundId,
            plus2: null,
            plus1: null,
            backgroundEquipment: '',
            extraFeat: '',
            toolPicks: without(get().draft.toolPicks, ['background']),
            equipmentPicks: withoutEquipment('background'),
            ...withoutPick('background', 'extra'),
          }),
        setCustom: (patch) =>
          edit({
            custom: { ...(get().draft.custom ?? emptyCustom()), ...patch },
            ...(patch.abilities ? { plus2: null, plus1: null } : {}),
            ...(patch.feat !== undefined ? withoutPick('background', 'extra') : {}),
          }),
        setSpecies: (speciesId) =>
          edit({
            speciesId,
            size: null,
            lineage: '',
            originFeat: '',
            speciesSkills: [],
            speciesSpells: [],
            toolPicks: without(get().draft.toolPicks, ['species']),
            ...withoutPick('origin'),
            spellAbilities: without(get().draft.spellAbilities, ['species', 'origin']),
          }),
        setLineage: (lineage) =>
          edit({
            lineage,
            speciesSpells: [],
            spellAbilities: without(get().draft.spellAbilities, ['species']),
          }),
        setEquipment: (source, key) =>
          edit({
            [source === 'class' ? 'classEquipment' : 'backgroundEquipment']: key,
            equipmentPicks: withoutEquipment(source),
          }),
        setOriginFeat: (originFeat) => edit({ originFeat, ...withoutPick('origin') }),
        setFeatSpells: (slot, pick) =>
          edit({ featSpells: { ...get().draft.featSpells, [slot]: pick } }),
        setSubclass: (subclass) => {
          get().clearGains('subclass');
          edit({ subclass, schoolSpells: [] });
        },
        setGainPick: (key, value) =>
          edit({ gainPicks: { ...get().draft.gainPicks, [key]: value } }),
        clearGains: (source) =>
          edit({
            gainPicks: Object.fromEntries(
              Object.entries(get().draft.gainPicks ?? {}).filter(
                ([key]) => !key.startsWith(`${source}:`),
              ),
            ),
          }),
        setLevel: (level) =>
          edit({
            level,
            spells: [],
            cantrips: [],
            ...classReset,
            ...withoutPick('style', 'tome'),
            ...(level < 3 ? { subclass: '' } : {}),
          }),
        reset: () => set({ draft: emptyDraft() }),
      };
    },
    {
      name: CREATOR_KEY,
      version: CREATOR_VERSION,
      storage: protectedStorage(CREATOR_VERSION),
      partialize: ({ draft }) => ({ draft }),
      merge: mergeStored(CREATOR_KEY, (value): value is { draft: CreatorDraft } =>
        isCreatorDraft((value as { draft?: unknown } | null)?.draft),
      ),
    },
  ),
);

followStoredChanges(CREATOR_KEY, () => void useCreatorStore.persist.rehydrate());
