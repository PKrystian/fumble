import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import {
  copyFaction,
  createFaction,
  emptyFactions,
  type Faction,
  type FactionClock,
  type FactionColor,
  type FactionLog,
  FACTION_LIMIT,
  FACTIONS_KEY,
  FACTIONS_VERSION,
  type FactionsData,
  isFactionsData,
  LOG_LIMIT,
  type Relation,
  turnAdvance,
} from './model';

export interface TurnResult {
  factionId: string;
  clockId: string;
  roll: number;
  advance: number;
  filled: number;
  segments: number;
}

interface FactionsState extends FactionsData {
  create: (name: string, color: FactionColor) => string | null;
  importFaction: (faction: Faction) => string | null;
  select: (id: string) => void;
  edit: (id: string, change: (faction: Faction) => Faction) => void;
  remove: (id: string) => void;
  addLog: (id: string, entry: Omit<FactionLog, 'id' | 'at'>) => void;
  removeLog: (id: string, logId: string) => void;
  setRelation: (a: string, b: string, value: Relation) => void;
  runTurn: (
    roll: () => number,
    entry: (
      faction: Faction,
      clock: FactionClock,
      result: TurnResult,
    ) => Omit<FactionLog, 'id' | 'at'>,
  ) => TurnResult[];
}

function withLog(
  faction: Faction,
  entry: Omit<FactionLog, 'id' | 'at'>,
  now: number,
): Faction {
  return {
    ...faction,
    log: [{ ...entry, id: crypto.randomUUID(), at: now }, ...faction.log].slice(
      0,
      LOG_LIMIT,
    ),
    updatedAt: now,
  };
}

export const useFactionsStore = create<FactionsState>()(
  persist(
    (set, get) => {
      const add = (faction: Faction) => {
        if (get().factions.length >= FACTION_LIMIT) return null;
        set({ factions: [...get().factions, faction], activeId: faction.id });
        return faction.id;
      };
      const map = (id: string, change: (faction: Faction) => Faction) =>
        set({
          factions: get().factions.map((faction) =>
            faction.id === id ? change(faction) : faction,
          ),
        });
      return {
        ...emptyFactions(),
        create: (name, color) => add(createFaction(name, color)),
        importFaction: (faction) => add(copyFaction(faction)),
        select: (id) => {
          if (get().factions.some((faction) => faction.id === id)) set({ activeId: id });
        },
        edit: (id, change) =>
          map(id, (faction) => ({ ...change(faction), id, updatedAt: Date.now() })),
        remove: (id) => {
          const { factions, relations, activeId } = get();
          const index = factions.findIndex((faction) => faction.id === id);
          const next = factions.filter((faction) => faction.id !== id);
          set({
            factions: next,
            relations: relations.filter(
              (relation) => relation.a !== id && relation.b !== id,
            ),
            activeId:
              activeId === id ? (next[Math.max(0, index - 1)]?.id ?? null) : activeId,
          });
        },
        addLog: (id, entry) => map(id, (faction) => withLog(faction, entry, Date.now())),
        removeLog: (id, logId) =>
          map(id, (faction) => ({
            ...faction,
            log: faction.log.filter((item) => item.id !== logId),
          })),
        setRelation: (a, b, value) => {
          const others = get().relations.filter(
            (relation) =>
              !(
                (relation.a === a && relation.b === b) ||
                (relation.a === b && relation.b === a)
              ),
          );
          set({ relations: value === 'neutral' ? others : [...others, { a, b, value }] });
        },
        runTurn: (roll, entry) => {
          const results: TurnResult[] = [];
          const now = Date.now();
          set({
            factions: get().factions.map((faction) => {
              let next = faction;
              for (const clock of faction.clocks) {
                if (clock.filled >= clock.segments) continue;
                const value = roll();
                const advance = turnAdvance(value);
                const filled = Math.min(clock.segments, clock.filled + advance);
                const result = {
                  factionId: faction.id,
                  clockId: clock.id,
                  roll: value,
                  advance,
                  filled,
                  segments: clock.segments,
                };
                results.push(result);
                next = withLog(
                  {
                    ...next,
                    clocks: next.clocks.map((item) =>
                      item.id === clock.id ? { ...item, filled } : item,
                    ),
                  },
                  entry(faction, clock, result),
                  now,
                );
              }
              return next;
            }),
          });
          return results;
        },
      };
    },
    {
      name: FACTIONS_KEY,
      version: FACTIONS_VERSION,
      storage: protectedStorage(FACTIONS_VERSION),
      partialize: ({ factions, relations, activeId }) => ({
        factions,
        relations,
        activeId,
      }),
      merge: mergeStored(FACTIONS_KEY, isFactionsData),
    },
  ),
);

followStoredChanges(FACTIONS_KEY, () => void useFactionsStore.persist.rehydrate());
