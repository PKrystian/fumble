import { describe, expect, it } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import {
  averageHitPoints,
  classLevel,
  createCharacter,
  hitDicePools,
  hitDiceText,
  hitDieSize,
  multiclassLevels,
  type Character,
} from './model';
import {
  MULTICLASS_MINIMUM,
  meetsRequirement,
  multiclassRequirement,
} from './multiclass';

const scores = { str: 8, dex: 14, con: 12, int: 13, wis: 12, cha: 10 };

function hero(changes: Partial<Character> = {}): Character {
  return { ...createCharacter('Hero'), ...changes };
}

function entry(changes: Partial<ClassEntry>): ClassEntry {
  return { name: 'Fighter', ...changes } as ClassEntry;
}

describe('multiclass levels', () => {
  it('splits the total level between the main class and the others', () => {
    const character = hero({
      level: 7,
      multiclass: [
        { id: 'a', className: 'wizard', subclass: '', level: 2 },
        { id: 'b', className: 'rogue', subclass: '', level: 1 },
      ],
    });
    expect(multiclassLevels(character)).toBe(3);
    expect(classLevel(character)).toBe(4);
    expect(classLevel({ level: 2, multiclass: [{ ...character.multiclass[0]! }] })).toBe(
      1,
    );
  });

  it('reads and merges hit dice pools', () => {
    expect(hitDicePools('3d10 + d6 + 2 D 6 + 1d0')).toEqual([
      { count: 3, size: 10 },
      { count: 1, size: 6 },
      { count: 2, size: 6 },
    ]);
    expect(hitDiceText(hitDicePools('3d10 + d6 + 2d6'))).toBe('3d10 + 3d6');
    expect(hitDiceText([])).toBe('');
    expect(hitDieSize(hero({ hitDice: '2d6 + 3d10' }))).toBe(10);
    expect(hitDieSize(hero({ hitDice: '' }))).toBeNull();
  });

  it('averages hit points with the first die at its maximum', () => {
    const base = { abilities: { ...createCharacter().abilities, con: 14 } };
    expect(averageHitPoints(hero({ ...base, level: 3, hitDice: '1d10 + 2d6' }))).toBe(
      10 + 2 + (4 + 2) * 2,
    );
    expect(averageHitPoints(hero({ ...base, level: 3, hitDice: '1d8' }))).toBe(
      8 + 2 + (5 + 2) * 2,
    );
    expect(averageHitPoints(hero({ ...base, level: 1, hitDice: '2d8' }))).toBe(10);
    expect(averageHitPoints(hero({ hitDice: '' }))).toBeNull();
  });
});

describe('multiclass requirements', () => {
  it('reads the primary ability or the class default', () => {
    expect(multiclassRequirement(undefined)).toBeNull();
    expect(
      multiclassRequirement(entry({ primaryAbility: 'Strength or Dexterity' })),
    ).toEqual({ abilities: ['str', 'dex'], any: true });
    expect(multiclassRequirement(entry({ name: 'Monk', primaryAbility: ' ' }))).toEqual({
      abilities: ['dex', 'wis'],
      any: false,
    });
    expect(
      multiclassRequirement(entry({ name: 'Mnich', englishName: 'Paladin' })),
    ).toEqual({ abilities: ['str', 'cha'], any: false });
    expect(multiclassRequirement(entry({ name: 'Homebrew' }))).toBeNull();
    expect(multiclassRequirement(entry({ primaryAbility: 'Luck' }))).toBeNull();
  });

  it('checks the scores against the minimum', () => {
    expect(MULTICLASS_MINIMUM).toBe(13);
    expect(meetsRequirement(scores, { abilities: ['str', 'dex'], any: true })).toBe(true);
    expect(meetsRequirement(scores, { abilities: ['str', 'int'], any: false })).toBe(
      false,
    );
    expect(meetsRequirement(scores, { abilities: ['dex', 'int'], any: false })).toBe(
      true,
    );
  });
});
