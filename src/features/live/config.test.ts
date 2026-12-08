import { describe, expect, it } from 'vitest';
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  generateCode,
  normalizeCode,
  roomPeerId,
} from './config';

describe('live config', () => {
  it('generates readable room codes', () => {
    const code = generateCode();
    expect(code).toHaveLength(CODE_LENGTH);
    expect([...code].every((letter) => CODE_ALPHABET.includes(letter))).toBe(true);
  });

  it('normalizes typed codes', () => {
    expect(normalizeCode(' abc-d23 ')).toBe('ABCD23');
    expect(normalizeCode('ABC')).toBeNull();
    expect(normalizeCode('ABCDE0')).toBeNull();
  });

  it('builds the room peer id', () => {
    expect(roomPeerId('ABCD23')).toBe('fumble-live-abcd23');
  });
});
