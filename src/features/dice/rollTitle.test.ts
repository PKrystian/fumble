import { expect, it } from 'vitest';
import { rollTitle } from './rollTitle';

it('names the roller once', () => {
  expect(rollTitle('Mira', 'Stealth')).toBe('Mira: Stealth');
  expect(rollTitle('Mira', 'Mira: Stealth')).toBe('Mira: Stealth');
  expect(rollTitle('Mira', '')).toBe('Mira');
  expect(rollTitle(undefined, 'Stealth')).toBe('Stealth');
  expect(rollTitle(undefined)).toBe('');
});
