export const ROOM_PREFIX = 'fumble-live-';
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const MAX_PLAYERS = 12;
export const MAX_ROLLS = 50;
export const MAX_MESSAGE_CHARS = 400_000;
export const PORTRAIT_CHARS = 200_000;
export const NOTE_CHARS = 1000;
export const MAX_NOTES = 20;
export const SEND_DELAY_MS = 400;
export const PROTOCOL_VERSION = 1;
export const OPEN_ATTEMPTS = 3;
export const RESUME_ATTEMPTS = 6;
export const RESUME_DELAY_MS = 3000;
export const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 15000, 30000];
export const HP_CHANGE_MAX = 10000;

export function generateCode(): string {
  const values = crypto.getRandomValues(new Uint32Array(CODE_LENGTH));
  return Array.from(values, (value) => CODE_ALPHABET[value % CODE_ALPHABET.length]).join(
    '',
  );
}

export function normalizeCode(text: string): string | null {
  const code = text.replace(/[\s-]/g, '').toUpperCase();
  if (code.length !== CODE_LENGTH) return null;
  return [...code].every((letter) => CODE_ALPHABET.includes(letter)) ? code : null;
}

export function roomPeerId(code: string): string {
  return `${ROOM_PREFIX}${code.toLowerCase()}`;
}
