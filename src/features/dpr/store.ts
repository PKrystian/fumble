import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import {
  ATTACK_LIMIT,
  type AttackDraft,
  copySetup,
  defaultDprData,
  DPR_KEY,
  DPR_VERSION,
  type DprAttack,
  type DprData,
  type DprRider,
  type DprSetup,
  type DprTarget,
  isDprData,
  isSample,
  newAttack,
  newSetup,
  RIDER_LIMIT,
  SETUP_LIMIT,
} from './model';

interface DprState extends DprData {
  setTarget: (patch: Partial<DprTarget>) => void;
  select: (id: string) => void;
  addSetup: (name: string, copy: boolean) => boolean;
  importSetup: (setup: DprSetup) => boolean;
  updateSetup: (patch: Partial<Pick<DprSetup, 'name' | 'lucky'>>) => void;
  removeSetup: (id: string) => void;
  addAttacks: (attacks: AttackDraft[]) => number;
  updateAttack: (id: string, patch: Partial<AttackDraft>) => void;
  removeAttack: (id: string) => void;
  moveAttack: (id: string, offset: number) => void;
  addRider: () => boolean;
  updateRider: (id: string, patch: Partial<Omit<DprRider, 'id'>>) => void;
  removeRider: (id: string) => void;
  reset: () => void;
}

export const useDprStore = create<DprState>()(
  persist(
    (set, get) => {
      const active = () => get().setups.find((setup) => setup.id === get().active)!;
      const change = (patch: Partial<DprSetup>) =>
        set({
          setups: get().setups.map((setup) =>
            setup.id === get().active ? { ...setup, ...patch } : setup,
          ),
        });
      const attacks = (map: (list: DprAttack[]) => DprAttack[]) =>
        change({ attacks: map(active().attacks) });
      const riders = (map: (list: DprRider[]) => DprRider[]) =>
        change({ riders: map(active().riders) });
      return {
        ...defaultDprData(),
        setTarget: (patch) => set({ target: { ...get().target, ...patch } }),
        select: (id) => {
          if (get().setups.some((setup) => setup.id === id)) set({ active: id });
        },
        addSetup: (name, copy) => {
          if (get().setups.length >= SETUP_LIMIT) return false;
          const setup = copy ? copySetup(active(), name) : { ...newSetup(), name };
          set({ setups: [...get().setups, setup], active: setup.id });
          return true;
        },
        importSetup: (source) => {
          if (get().setups.length >= SETUP_LIMIT) return false;
          const setup = copySetup(source, source.name);
          set({ setups: [...get().setups, setup], active: setup.id });
          return true;
        },
        updateSetup: (patch) => change(patch),
        removeSetup: (id) => {
          const { setups } = get();
          if (setups.length <= 1) return;
          const index = setups.findIndex((setup) => setup.id === id);
          const next = setups.filter((setup) => setup.id !== id);
          set({
            setups: next,
            active: get().active === id ? next[Math.max(0, index - 1)]!.id : get().active,
          });
        },
        addAttacks: (drafts) => {
          const sample = drafts.some((draft) => draft.name) && isSample(active());
          const room = sample
            ? ATTACK_LIMIT
            : Math.max(0, ATTACK_LIMIT - active().attacks.length);
          const added = drafts.slice(0, room).map((draft) => newAttack(draft));
          if (added.length) attacks((list) => [...(sample ? [] : list), ...added]);
          return added.length;
        },
        updateAttack: (id, patch) =>
          attacks((list) =>
            list.map((attack) => (attack.id === id ? { ...attack, ...patch } : attack)),
          ),
        removeAttack: (id) =>
          attacks((list) => list.filter((attack) => attack.id !== id)),
        moveAttack: (id, offset) =>
          attacks((list) => {
            const next = [...list];
            const index = next.findIndex((attack) => attack.id === id);
            const target = index + offset;
            if (index < 0 || target < 0 || target >= next.length) return list;
            next.splice(target, 0, ...next.splice(index, 1));
            return next;
          }),
        addRider: () => {
          if (active().riders.length >= RIDER_LIMIT) return false;
          riders((list) => [
            ...list,
            { id: crypto.randomUUID(), name: '', damage: '3d6' },
          ]);
          return true;
        },
        updateRider: (id, patch) =>
          riders((list) =>
            list.map((rider) => (rider.id === id ? { ...rider, ...patch } : rider)),
          ),
        removeRider: (id) => riders((list) => list.filter((rider) => rider.id !== id)),
        reset: () => set(defaultDprData()),
      };
    },
    {
      name: DPR_KEY,
      version: DPR_VERSION,
      storage: protectedStorage(DPR_VERSION),
      partialize: ({ setups, active, target }) => ({ setups, active, target }),
      merge: mergeStored(DPR_KEY, isDprData),
    },
  ),
);

followStoredChanges(DPR_KEY, () => void useDprStore.persist.rehydrate());
