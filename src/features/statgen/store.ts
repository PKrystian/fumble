import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AbilityKey } from '@/features/character/model';
import { protectedStorage, readable } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import {
  assignValue,
  BONUS_RANGE,
  BUDGET_RANGE,
  canRaise,
  defaultStatgen,
  fill,
  isStatgenData,
  MANUAL_RANGE,
  POINT_BUY_RANGE,
  rollScores,
  STATGEN_KEY,
  STATGEN_VERSION,
  type BackgroundChoice,
  type RollSettings,
  type StatgenData,
  type StatgenMethod,
} from './model';

interface StatgenState extends StatgenData {
  setMethod: (method: StatgenMethod) => void;
  setRoll: (roll: RollSettings) => void;
  rollAll: () => void;
  assignRolled: (ability: AbilityKey, index: number | null) => void;
  assignArray: (ability: AbilityKey, index: number | null) => void;
  setBudget: (budget: number) => void;
  raise: (ability: AbilityKey) => void;
  lower: (ability: AbilityKey) => void;
  setManual: (ability: AbilityKey, value: number) => void;
  setBackground: (background: BackgroundChoice | null) => void;
  setBonus: (ability: AbilityKey, value: number) => void;
  resetMethod: () => void;
  resetAll: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function dataOf(state: StatgenState): StatgenData {
  const {
    method,
    roll,
    rolled,
    rolledAssign,
    arrayAssign,
    budget,
    pointBuy,
    manual,
    background,
    bonus,
  } = state;
  return {
    method,
    roll,
    rolled,
    rolledAssign,
    arrayAssign,
    budget,
    pointBuy,
    manual,
    background,
    bonus,
  };
}

export const useStatgenStore = create<StatgenState>()(
  persist(
    (set, get) => ({
      ...defaultStatgen(),
      setMethod: (method) => set({ method }),
      setRoll: (roll) =>
        set({
          roll: {
            ...roll,
            drop: Math.min(roll.drop, roll.dice - 1),
          },
        }),
      rollAll: () => set({ rolled: rollScores(get().roll), rolledAssign: fill(null) }),
      assignRolled: (ability, index) =>
        set({ rolledAssign: assignValue(get().rolledAssign, ability, index) }),
      assignArray: (ability, index) =>
        set({ arrayAssign: assignValue(get().arrayAssign, ability, index) }),
      setBudget: (budget) =>
        set({ budget: clamp(budget, BUDGET_RANGE.min, BUDGET_RANGE.max) }),
      raise: (ability) => {
        const { pointBuy, budget } = get();
        if (canRaise(pointBuy, ability, budget))
          set({ pointBuy: { ...pointBuy, [ability]: pointBuy[ability] + 1 } });
      },
      lower: (ability) => {
        const { pointBuy } = get();
        if (pointBuy[ability] > POINT_BUY_RANGE.min)
          set({ pointBuy: { ...pointBuy, [ability]: pointBuy[ability] - 1 } });
      },
      setManual: (ability, value) =>
        set({
          manual: {
            ...get().manual,
            [ability]: clamp(value, MANUAL_RANGE.min, MANUAL_RANGE.max),
          },
        }),
      setBackground: (background) => set({ background }),
      setBonus: (ability, value) =>
        set({
          bonus: {
            ...get().bonus,
            [ability]: clamp(value, BONUS_RANGE.min, BONUS_RANGE.max),
          },
        }),
      resetMethod: () => {
        const fresh = defaultStatgen();
        const method = get().method;
        if (method === 'rolled')
          set({ rolled: fresh.rolled, rolledAssign: fresh.rolledAssign });
        else if (method === 'array') set({ arrayAssign: fresh.arrayAssign });
        else if (method === 'pointbuy')
          set({ pointBuy: fresh.pointBuy, budget: fresh.budget });
        else set({ manual: fresh.manual });
      },
      resetAll: () => set({ ...defaultStatgen(), method: get().method }),
    }),
    {
      name: STATGEN_KEY,
      version: STATGEN_VERSION,
      storage: protectedStorage(STATGEN_VERSION),
      partialize: dataOf,
      merge: (persisted, current) => ({
        ...current,
        ...(readable(STATGEN_KEY, persisted, (value) =>
          isStatgenData(value) ? value : null,
        ) ?? defaultStatgen()),
      }),
    },
  ),
);

followStoredChanges(STATGEN_KEY, () => void useStatgenStore.persist.rehydrate());
