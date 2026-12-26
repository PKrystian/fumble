import { create } from 'zustand';
import { followStoredChanges, writeLocalStorage } from '@/features/storage/safeStorage';
import {
  createPlan,
  emptyPlans,
  MAX_LEVEL,
  PLAN_LIMIT,
  PLANS_KEY,
  readPlansBackup,
  serializePlans,
  type Plan,
  type PlanSettings,
  type PlanStart,
  type PlansData,
} from './model';

function readPlans() {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(PLANS_KEY);
    if (raw === null)
      return { data: emptyPlans(), saved: true, blocked: false, raw: null };
    const data = readPlansBackup(JSON.parse(raw));
    if (!data) throw new Error('invalid-plans');
    return { data, saved: true, blocked: false, raw: null };
  } catch {
    return { data: emptyPlans(), saved: false, blocked: true, raw };
  }
}

interface PlansState {
  data: PlansData;
  saved: boolean;
  blocked: boolean;
  raw: string | null;
  deleted: { plan: Plan; index: number } | null;
  create: (settings: PlanSettings, classId: string, start?: PlanStart) => string | null;
  update: (id: string, settings: PlanSettings) => void;
  duplicate: (id: string, name: string) => string | null;
  remove: (id: string) => void;
  undoRemove: () => string | null;
  addLevel: (id: string, classId: string) => void;
  fillLevels: (id: string, classId: string) => void;
  removeLastLevel: (id: string) => void;
  setLevelClass: (id: string, index: number, classId: string) => void;
  setLevelNotes: (id: string, index: number, notes: string) => void;
  setSubclass: (id: string, classId: string, subclass: string) => void;
  retrySave: () => void;
  reload: () => void;
  replaceUnreadable: () => void;
  replaceData: (data: PlansData) => void;
}

export const usePlansStore = create<PlansState>((set, get) => {
  const commit = (data: PlansData) => {
    if (get().blocked) return false;
    const saved = writeLocalStorage(PLANS_KEY, serializePlans(data));
    set({ data, saved });
    return true;
  };
  const edit = (id: string, change: (plan: Plan) => Plan | null) => {
    const { data } = get();
    const current = data.plans.find((plan) => plan.id === id);
    const next = current && change(current);
    if (!next) return false;
    return commit({
      plans: data.plans.map((plan) =>
        plan.id === id ? { ...next, updatedAt: Date.now() } : plan,
      ),
    });
  };
  const level = (
    id: string,
    index: number,
    patch: { classId?: string; notes?: string },
  ) =>
    void edit(id, (plan) =>
      plan.levels[index]
        ? {
            ...plan,
            levels: plan.levels.map((item, position) =>
              position === index ? { ...item, ...patch } : item,
            ),
          }
        : null,
    );

  return {
    ...readPlans(),
    deleted: null,
    create: (settings, classId, start) => {
      const { data } = get();
      if (data.plans.length >= PLAN_LIMIT) return null;
      const plan = createPlan(crypto.randomUUID(), settings, classId, Date.now(), start);
      return commit({ plans: [...data.plans, plan] }) ? plan.id : null;
    },
    update: (id, settings) => void edit(id, (plan) => ({ ...plan, ...settings })),
    duplicate: (id, name) => {
      const { data } = get();
      const index = data.plans.findIndex((plan) => plan.id === id);
      if (index < 0 || data.plans.length >= PLAN_LIMIT) return null;
      const now = Date.now();
      const copy = {
        ...data.plans[index]!,
        id: crypto.randomUUID(),
        name,
        createdAt: now,
        updatedAt: now,
      };
      const plans = [...data.plans];
      plans.splice(index + 1, 0, copy);
      return commit({ plans }) ? copy.id : null;
    },
    remove: (id) => {
      const { data } = get();
      const index = data.plans.findIndex((plan) => plan.id === id);
      if (index < 0) return;
      if (commit({ plans: data.plans.filter((plan) => plan.id !== id) }))
        set({ deleted: { plan: data.plans[index]!, index } });
    },
    undoRemove: () => {
      const { data, deleted } = get();
      if (!deleted || data.plans.some((plan) => plan.id === deleted.plan.id)) return null;
      const plans = [...data.plans];
      plans.splice(Math.min(deleted.index, plans.length), 0, deleted.plan);
      if (!commit({ plans })) return null;
      set({ deleted: null });
      return deleted.plan.id;
    },
    addLevel: (id, classId) =>
      void edit(id, (plan) =>
        plan.levels.length >= MAX_LEVEL
          ? null
          : { ...plan, levels: [...plan.levels, { classId, notes: '' }] },
      ),
    fillLevels: (id, classId) =>
      void edit(id, (plan) => ({
        ...plan,
        levels: [
          ...plan.levels,
          ...Array.from({ length: MAX_LEVEL - plan.levels.length }, () => ({
            classId,
            notes: '',
          })),
        ],
      })),
    removeLastLevel: (id) =>
      void edit(id, (plan) =>
        plan.levels.length ? { ...plan, levels: plan.levels.slice(0, -1) } : null,
      ),
    setLevelClass: (id, index, classId) => level(id, index, { classId }),
    setLevelNotes: (id, index, notes) => level(id, index, { notes }),
    setSubclass: (id, classId, subclass) =>
      void edit(id, (plan) => ({
        ...plan,
        subclasses: { ...plan.subclasses, [classId]: subclass },
      })),
    retrySave: () => void commit(get().data),
    reload: () => set(readPlans()),
    replaceUnreadable: () => {
      const data = emptyPlans();
      if (writeLocalStorage(PLANS_KEY, serializePlans(data)))
        set({ data, saved: true, blocked: false, raw: null, deleted: null });
    },
    replaceData: (data) => {
      if (commit(data)) set({ deleted: null });
    },
  };
});

followStoredChanges(PLANS_KEY, () => {
  const state = usePlansStore.getState();
  if (state.saved && !state.blocked) state.reload();
});
