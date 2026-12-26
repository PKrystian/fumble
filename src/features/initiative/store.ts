import { create } from 'zustand';
import {
  compactCombatant,
  EFFECT_LIMIT,
  emptyInitiative,
  INITIATIVE_KEY,
  isDefeated,
  parseStoredInitiative,
  serializeInitiative,
  sortCombatants,
  tied,
  type CombatEffect,
  type Combatant,
  type InitiativeData,
  type NewCombatant,
} from './model';

export type SaveStatus = 'saved' | 'unsaved' | 'unreadable' | 'conflict';

export type CombatAlert =
  | { id: string; kind: 'expired'; combatantId: string; effect: string }
  | {
      id: string;
      kind: 'save';
      combatantId: string;
      effectId: string;
      effect: string;
      save: string;
    }
  | {
      id: string;
      kind: 'concentration';
      combatantId: string;
      damage: number;
      spell: string;
    }
  | { id: string; kind: 'dropped'; combatantId: string; spell: string };

interface TurnStart {
  round: number;
  row: Combatant;
}

type AlertDraft = CombatAlert extends infer A
  ? A extends CombatAlert
    ? Omit<A, 'id'>
    : never
  : never;

interface InitiativeState extends InitiativeData {
  status: SaveStatus;
  raw: string | null;
  dirty: boolean;
  undoData: InitiativeData | null;
  alerts: CombatAlert[];
  addEffect: (id: string, effect: Omit<CombatEffect, 'id'>) => boolean;
  removeEffect: (id: string, effectId: string) => boolean;
  dismissAlert: (id: string) => void;
  addCombatant: (combatant: NewCombatant) => boolean;
  addCombatants: (combatants: NewCombatant[]) => boolean;
  updateCombatant: (id: string, patch: Partial<NewCombatant>) => boolean;
  updateCombatants: (patches: Record<string, Partial<NewCombatant>>) => boolean;
  removeCombatant: (id: string) => boolean;
  moveTie: (id: string, offset: -1 | 1) => void;
  clear: () => boolean;
  undo: () => boolean;
  next: () => void;
  previous: () => void;
  checkStorage: () => boolean;
  retrySave: () => void;
  reloadStored: () => boolean;
  replaceStored: (expected: string | null, data?: InitiativeData) => boolean;
  restore: (data: InitiativeData) => boolean;
}

function readRaw() {
  try {
    const raw =
      typeof window === 'undefined' ? null : window.localStorage.getItem(INITIATIVE_KEY);
    return { raw, readable: true };
  } catch {
    return { raw: null, readable: false };
  }
}

function decode(raw: string | null) {
  return raw === null ? emptyInitiative() : parseStoredInitiative(raw);
}

function snapshot({ combatants, round, turnId }: InitiativeData): InitiativeData {
  return { combatants, round, turnId };
}

const TURN_MEMORY = 200;

function beforeTurn(row: Combatant, start: Combatant): Combatant {
  const current = new Map((row.effects ?? []).map((effect) => [effect.id, effect]));
  const known = new Set(start.effects?.map((effect) => effect.id));
  const effects = (start.effects ?? []).flatMap((effect) => {
    const now = current.get(effect.id);
    if (now)
      return effect.rounds === null || now.rounds === null
        ? [now]
        : [{ ...now, rounds: now.rounds + 1 }];
    return effect.rounds === 1 ? [effect] : [];
  });
  return compactCombatant({
    ...row,
    effects: [
      ...effects,
      ...(row.effects ?? []).filter((effect) => !known.has(effect.id)),
    ].slice(0, EFFECT_LIMIT),
    ...(row.legendary && start.legendary
      ? { legendary: { ...row.legendary, used: start.legendary.used } }
      : {}),
  });
}

export function createInitiativeStore() {
  return create<InitiativeState>((set, get) => {
    const initial = readRaw();
    const initialData = initial.readable ? decode(initial.raw) : null;
    let lastStored = initial.raw;
    let hasBaseline = Boolean(initialData);
    let confirmedUnreadable = false;
    let turnStarts: TurnStart[] = [];

    const checkStorage = () => {
      const { raw, readable } = readRaw();
      if (readable && hasBaseline && raw === lastStored) {
        const { status, dirty } = get();
        if (status === 'conflict' || status === 'unreadable') {
          set({
            status: dirty ? 'unsaved' : 'saved',
            raw: confirmedUnreadable ? raw : null,
          });
        }
        return true;
      }
      set({ status: readable && decode(raw) ? 'conflict' : 'unreadable', raw });
      return false;
    };

    const write = (data: InitiativeData, undoData: InitiativeData | null) => {
      const serialized = serializeInitiative(data);
      try {
        window.localStorage.setItem(INITIATIVE_KEY, serialized);
      } catch {
        set({
          ...data,
          undoData,
          status: 'unsaved',
          raw: confirmedUnreadable ? lastStored : null,
          dirty: true,
        });
        return;
      }
      lastStored = serialized;
      hasBaseline = true;
      confirmedUnreadable = false;
      set({ ...data, undoData, status: 'saved', raw: null, dirty: false });
    };

    const commit = (
      data: InitiativeData,
      undoData: InitiativeData | null = null,
      alerts: AlertDraft[] = [],
    ) => {
      if (!checkStorage()) return false;
      write(data, undoData);
      if (alerts.length)
        set({
          alerts: [
            ...get().alerts,
            ...alerts.map(
              (alert) => ({ ...alert, id: crypto.randomUUID() }) as CombatAlert,
            ),
          ],
        });
      return true;
    };

    const damageAlerts = (before: Combatant[], after: Combatant[]): AlertDraft[] =>
      after.flatMap((row) => {
        const old = before.find((item) => item.id === row.id);
        const spell = row.concentration?.trim();
        return spell &&
          old?.hpCurrent !== null &&
          old?.hpCurrent !== undefined &&
          row.hpCurrent !== null &&
          row.hpCurrent < old.hpCurrent
          ? [
              row.hpCurrent <= 0
                ? { kind: 'dropped' as const, combatantId: row.id, spell }
                : {
                    kind: 'concentration' as const,
                    combatantId: row.id,
                    damage: old.hpCurrent - row.hpCurrent,
                    spell,
                  },
            ]
          : [];
      });

    const addCombatants = (rows: NewCombatant[]) => {
      if (rows.length === 0) return false;
      const data = snapshot(get());
      return commit({
        ...data,
        combatants: [
          ...data.combatants,
          ...rows.map((row) => compactCombatant({ ...row, id: crypto.randomUUID() })),
        ],
      });
    };

    return {
      ...(initialData ?? emptyInitiative()),
      status: initialData ? 'saved' : 'unreadable',
      raw: initialData ? null : initial.raw,
      dirty: false,
      undoData: null,
      alerts: [],
      addEffect: (id, effect) => {
        const row = get().combatants.find((item) => item.id === id);
        if (!row || (row.effects?.length ?? 0) >= EFFECT_LIMIT) return false;
        return get().updateCombatant(id, {
          effects: [...(row.effects ?? []), { ...effect, id: crypto.randomUUID() }],
        });
      },
      removeEffect: (id, effectId) => {
        const row = get().combatants.find((item) => item.id === id);
        if (!row?.effects?.some((effect) => effect.id === effectId)) return false;
        const removed = get().updateCombatant(id, {
          effects: row.effects.filter((effect) => effect.id !== effectId),
        });
        if (removed)
          set({
            alerts: get().alerts.filter(
              (alert) => alert.kind !== 'save' || alert.effectId !== effectId,
            ),
          });
        return removed;
      },
      dismissAlert: (id) =>
        set({ alerts: get().alerts.filter((alert) => alert.id !== id) }),
      addCombatant: (row) => addCombatants([row]),
      addCombatants,
      updateCombatant: (id, patch) => get().updateCombatants({ [id]: patch }),
      updateCombatants: (patches) => {
        const data = snapshot(get());
        const ids = Object.keys(patches);
        if (
          ids.length === 0 ||
          !ids.every((id) => data.combatants.some((row) => row.id === id))
        )
          return false;
        const combatants = data.combatants.map((row) =>
          Object.hasOwn(patches, row.id)
            ? compactCombatant({ ...row, ...patches[row.id] })
            : row,
        );
        const alerts = damageAlerts(data.combatants, combatants);
        const dropped = new Set(
          alerts.flatMap((alert) => (alert.kind === 'dropped' ? alert.combatantId : [])),
        );
        const saved = commit(
          {
            ...data,
            combatants: dropped.size
              ? combatants.map((row) =>
                  dropped.has(row.id)
                    ? compactCombatant({ ...row, concentration: undefined })
                    : row,
                )
              : combatants,
          },
          null,
          alerts,
        );
        if (saved && dropped.size)
          set({
            alerts: get().alerts.filter(
              (alert) =>
                alert.kind !== 'concentration' || !dropped.has(alert.combatantId),
            ),
          });
        return saved;
      },
      removeCombatant: (id) => {
        const data = snapshot(get());
        const index = data.combatants.findIndex((row) => row.id === id);
        if (index < 0) return false;
        const combatants = data.combatants.filter((row) => row.id !== id);
        if (combatants.length === 0) return commit(emptyInitiative(), data);
        if (data.turnId !== id) return commit({ ...data, combatants }, data);
        const ordered = sortCombatants(data.combatants);
        const successor = ordered[ordered.findIndex((row) => row.id === id) + 1];
        return commit(
          {
            combatants,
            turnId: successor?.id ?? ordered[0]!.id,
            round: successor
              ? data.round
              : Math.min(data.round + 1, Number.MAX_SAFE_INTEGER),
          },
          data,
        );
      },
      moveTie: (id, offset) => {
        const data = snapshot(get());
        const ordered = sortCombatants(data.combatants);
        const index = ordered.findIndex((row) => row.id === id);
        const row = ordered[index];
        const neighbor = ordered[index + offset];
        if (!row || !tied(row, neighbor)) return;
        const combatants = data.combatants.map((item) =>
          item.id === row.id ? neighbor : item.id === neighbor.id ? row : item,
        );
        commit({ ...data, combatants });
      },
      clear: () => {
        if (get().combatants.length === 0 || !commit(emptyInitiative(), snapshot(get())))
          return false;
        set({ alerts: [] });
        return true;
      },
      undo: () => {
        const data = get().undoData;
        return data ? commit(data) : false;
      },
      next: () => {
        const data = snapshot(get());
        const ordered = sortCombatants(data.combatants);
        if (ordered.length === 0) return;
        const index = ordered.findIndex((row) => row.id === data.turnId);
        const outgoing = ordered[index];
        const later = ordered.slice(index + 1);
        const standing = later.find((row) => !isDefeated(row));
        const incoming =
          standing ?? ordered.find((row) => !isDefeated(row)) ?? later[0] ?? ordered[0]!;
        const sameRound = later.includes(incoming);
        const alerts: AlertDraft[] = (outgoing?.effects ?? [])
          .filter((effect) => effect.save.trim())
          .map((effect) => ({
            kind: 'save',
            combatantId: outgoing!.id,
            effectId: effect.id,
            effect: effect.name,
            save: effect.save.trim(),
          }));
        const effects = (incoming.effects ?? []).flatMap((effect) => {
          if (effect.rounds === null) return [effect];
          if (effect.rounds > 1) return [{ ...effect, rounds: effect.rounds - 1 }];
          alerts.push({ kind: 'expired', combatantId: incoming.id, effect: effect.name });
          return [];
        });
        const combatants = data.combatants.map((row) =>
          row.id === incoming.id
            ? compactCombatant({
                ...row,
                effects,
                ...(row.legendary ? { legendary: { ...row.legendary, used: 0 } } : {}),
              })
            : row,
        );
        const round =
          index === -1
            ? Math.max(1, data.round)
            : sameRound
              ? data.round
              : Math.min(data.round + 1, Number.MAX_SAFE_INTEGER);
        if (commit({ combatants, round, turnId: incoming.id }, null, alerts))
          turnStarts = [...turnStarts, { round, row: incoming }].slice(-TURN_MEMORY);
      },
      previous: () => {
        const data = snapshot(get());
        if (!data.turnId) return;
        const ordered = sortCombatants(data.combatants);
        const index = ordered.findIndex((row) => row.id === data.turnId);
        if (index < 0 || (index === 0 && data.round <= 1)) return;
        const earlier = ordered.slice(0, index);
        const previous = earlier.findLast((item) => !isDefeated(item));
        if (!previous && data.round <= 1) return;
        const row =
          previous ??
          ordered.findLast((item) => !isDefeated(item)) ??
          ordered[index - 1] ??
          ordered.at(-1);
        if (!row) return;
        const start = turnStarts.findLast(
          (entry) => entry.row.id === data.turnId && entry.round === data.round,
        );
        const saved = commit({
          combatants: start
            ? data.combatants.map((item) =>
                item.id === start.row.id ? beforeTurn(item, start.row) : item,
              )
            : data.combatants,
          turnId: row.id,
          round: previous ? data.round : data.round - 1,
        });
        if (!saved || !start) return;
        turnStarts = turnStarts.filter((entry) => entry !== start);
        set({
          alerts: get().alerts.filter(
            (alert) => alert.kind !== 'expired' || alert.combatantId !== start.row.id,
          ),
        });
      },
      checkStorage,
      retrySave: () => {
        if (checkStorage() && get().dirty) write(snapshot(get()), get().undoData);
      },
      reloadStored: () => {
        const { raw, readable } = readRaw();
        const data = readable ? decode(raw) : null;
        if (!data) {
          set({ status: 'unreadable', raw });
          return false;
        }
        lastStored = raw;
        hasBaseline = true;
        confirmedUnreadable = false;
        set({
          ...data,
          status: 'saved',
          raw: null,
          dirty: false,
          undoData: null,
          alerts: [],
        });
        return true;
      },
      replaceStored: (expected, replacement = snapshot(get())) => {
        const { raw, readable } = readRaw();
        if (!readable || raw !== expected) {
          checkStorage();
          return false;
        }
        lastStored = raw;
        hasBaseline = true;
        confirmedUnreadable = !decode(raw);
        write(replacement, null);
        return true;
      },
      restore: (data) => commit(data),
    };
  });
}

export const useInitiativeStore = createInitiativeStore();
