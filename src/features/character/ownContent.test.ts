import { describe, expect, it } from 'vitest';
import type { HomebrewEntry } from '@/features/homebrew/store';
import { createCharacter, type Character } from './model';
import {
  charactersUsing,
  isOwnValue,
  ownNameFor,
  ownNames,
  ownNamesPatch,
  ownValues,
} from './ownContent';

const RUNE = 'hb-rune-smith-0f4e1b2c-1111-4222-8333-944445555666';
const rune = {
  kind: 'imported',
  id: RUNE,
  category: 'classes',
  name: 'Rune Smith',
  baseLocale: 'en',
  data: { id: RUNE, name: 'Rune Smith', source: 'Homebrew' },
  createdAt: 1,
} as HomebrewEntry;
const archivist = {
  kind: 'subclass',
  id: 'hb-archivist-1',
  className: 'Wizard',
  subclass: { id: 'archivist', name: 'Archivist', source: 'MINE', features: [] },
  createdAt: 1,
} as HomebrewEntry;

const hero = (changes: Partial<Character> = {}): Character => ({
  ...createCharacter('Ada'),
  className: RUNE,
  ...changes,
});

describe('own entries on a character', () => {
  it('remembers names of the entries a character uses', () => {
    const wizard = hero({
      className: 'wizard',
      subclass: 'Archivist|MINE',
      multiclass: [{ id: 'm', className: RUNE, subclass: '', level: 1 }],
    });
    expect(ownNames(wizard, [rune, archivist])).toEqual({
      [RUNE]: 'Rune Smith',
      'Archivist|MINE': 'Archivist',
    });
    expect(ownNames(hero({ className: 'wizard' }), [rune])).toBeUndefined();
    expect(ownNamesPatch(hero(), [])).toBeNull();
    const named = { ...hero(), ...ownNamesPatch(hero(), [rune]) };
    expect(named.ownNames).toEqual({ [RUNE]: 'Rune Smith' });
    expect(ownNamesPatch(named, [])).toBeNull();
    expect(ownNamesPatch({ ...named, className: 'bard' }, [])).toEqual({
      ownNames: undefined,
    });
  });

  it('recognises own classes and subclasses', () => {
    expect(isOwnValue(RUNE, undefined)).toBe(true);
    expect(isOwnValue('Archivist|Homebrew', undefined)).toBe(true);
    expect(isOwnValue('Archivist|MINE', undefined)).toBe(false);
    expect(isOwnValue('Archivist|MINE', { 'Archivist|MINE': 'Archivist' })).toBe(true);
    expect(ownValues(hero({ species: 'elf' }))).toEqual([RUNE]);
  });

  it('finds the characters that use an entry', () => {
    const plain = hero({ className: 'wizard' });
    const user = hero();
    expect(charactersUsing([plain, user], rune)).toEqual([user]);
    expect(
      charactersUsing([hero({ subclass: 'Archivist|MINE' })], archivist),
    ).toHaveLength(1);
  });

  it('never shows a raw id', () => {
    expect(ownNameFor(RUNE, { [RUNE]: 'Runotw\u00f3rca' })).toBe('Runotw\u00f3rca');
    expect(ownNameFor(RUNE, undefined)).toBe('Rune smith');
    expect(ownNameFor('wizard', undefined)).toBeUndefined();
  });
});
