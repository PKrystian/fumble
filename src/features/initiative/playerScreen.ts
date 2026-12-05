import { useSyncExternalStore } from 'react';
import {
  INITIATIVE_KEY,
  parseStoredInitiative,
  type Combatant,
  type InitiativeData,
} from './model';

export const PLAYER_SCREEN_KEY = 'fumble-initiative-screen';
const CHANGE_EVENT = 'fumble-initiative-screen';

export const PLAYER_HEALTH = ['numbers', 'status', 'hidden'] as const;
export const MONSTER_HEALTH = ['status', 'hidden'] as const;

export interface PlayerScreenOptions {
  playerHealth: (typeof PLAYER_HEALTH)[number];
  monsterHealth: (typeof MONSTER_HEALTH)[number];
  conditions: boolean;
}

export const DEFAULT_SCREEN_OPTIONS: PlayerScreenOptions = {
  playerHealth: 'numbers',
  monsterHealth: 'status',
  conditions: true,
};

export type HealthStatus = 'unhurt' | 'wounded' | 'bloodied' | 'down';

export function healthStatus({ hpCurrent, hpMax }: Combatant): HealthStatus | null {
  if (hpCurrent === null) return null;
  if (hpCurrent <= 0) return 'down';
  if (hpMax === null || hpMax <= 0) return null;
  if (hpCurrent >= hpMax) return 'unhurt';
  return hpCurrent * 2 <= hpMax ? 'bloodied' : 'wounded';
}

export function readScreenOptions(raw: string | null): PlayerScreenOptions {
  try {
    const value = JSON.parse(raw ?? '{}') as Partial<Record<string, unknown>>;
    return {
      playerHealth: PLAYER_HEALTH.includes(value.playerHealth as never)
        ? (value.playerHealth as PlayerScreenOptions['playerHealth'])
        : DEFAULT_SCREEN_OPTIONS.playerHealth,
      monsterHealth: MONSTER_HEALTH.includes(value.monsterHealth as never)
        ? (value.monsterHealth as PlayerScreenOptions['monsterHealth'])
        : DEFAULT_SCREEN_OPTIONS.monsterHealth,
      conditions:
        typeof value.conditions === 'boolean'
          ? value.conditions
          : DEFAULT_SCREEN_OPTIONS.conditions,
    };
  } catch {
    return DEFAULT_SCREEN_OPTIONS;
  }
}

function readKey(key: string): string | null | undefined {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return undefined;
  }
}

function subscribe(keys: string[]) {
  return (callback: () => void) => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || keys.includes(event.key)) callback();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(CHANGE_EVENT, callback);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(CHANGE_EVENT, callback);
    };
  };
}

const subscribeOptions = subscribe([PLAYER_SCREEN_KEY]);
const subscribeInitiative = subscribe([INITIATIVE_KEY]);

let optionsCache: { raw: string | null | undefined; value: PlayerScreenOptions } | null =
  null;

function optionsSnapshot(): PlayerScreenOptions {
  const raw = readKey(PLAYER_SCREEN_KEY);
  if (!optionsCache || optionsCache.raw !== raw)
    optionsCache = { raw, value: readScreenOptions(raw ?? null) };
  return optionsCache.value;
}

export function usePlayerScreenOptions(): PlayerScreenOptions {
  return useSyncExternalStore(
    subscribeOptions,
    optionsSnapshot,
    () => DEFAULT_SCREEN_OPTIONS,
  );
}

export function saveScreenOptions(options: PlayerScreenOptions): boolean {
  try {
    window.localStorage.setItem(PLAYER_SCREEN_KEY, JSON.stringify(options));
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export type StoredInitiative =
  { status: 'ready'; data: InitiativeData } | { status: 'unreadable' };

let initiativeCache: { raw: string | null | undefined; value: StoredInitiative } | null =
  null;

function initiativeSnapshot(): StoredInitiative {
  const raw = readKey(INITIATIVE_KEY);
  if (!initiativeCache || initiativeCache.raw !== raw) {
    const data =
      raw === undefined
        ? null
        : raw === null
          ? { combatants: [], round: 0, turnId: null }
          : parseStoredInitiative(raw);
    initiativeCache = {
      raw,
      value: data ? { status: 'ready', data } : { status: 'unreadable' },
    };
  }
  return initiativeCache.value;
}

const EMPTY: StoredInitiative = {
  status: 'ready',
  data: { combatants: [], round: 0, turnId: null },
};

export function useStoredInitiative(): StoredInitiative {
  return useSyncExternalStore(subscribeInitiative, initiativeSnapshot, () => EMPTY);
}
