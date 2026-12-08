import { normalizeCode } from './config';

const HOST_KEY = 'fumble.live-host';
const PLAYER_KEY = 'fumble.live-player';

export interface PlayerSession {
  code: string;
  characterId: string;
}

function read(key: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    return typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function write(key: string, value: object | null): void {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch {
    // Live sessions work without remembering the room.
  }
}

export function readHostSession(): string | null {
  const value = read(HOST_KEY);
  return typeof value?.code === 'string' ? normalizeCode(value.code) : null;
}

export function saveHostSession(code: string | null): void {
  write(HOST_KEY, code ? { code } : null);
}

export function readPlayerSession(): PlayerSession | null {
  const value = read(PLAYER_KEY);
  const code = typeof value?.code === 'string' ? normalizeCode(value.code) : null;
  const characterId = value?.characterId;
  return code && typeof characterId === 'string' && characterId
    ? { code, characterId }
    : null;
}

export function savePlayerSession(session: PlayerSession | null): void {
  write(PLAYER_KEY, session);
}
