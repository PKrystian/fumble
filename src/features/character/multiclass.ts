import type { ClassEntry } from '@/data/compendium/types';
import type { AbilityKey } from './model';

export const MULTICLASS_MINIMUM = 13;

export interface Requirement {
  abilities: AbilityKey[];
  any: boolean;
}

const WORDS: Record<string, AbilityKey> = {
  strength: 'str',
  dexterity: 'dex',
  constitution: 'con',
  intelligence: 'int',
  wisdom: 'wis',
  charisma: 'cha',
};

const DEFAULTS: Record<string, string> = {
  Artificer: 'Intelligence',
  Barbarian: 'Strength',
  Bard: 'Charisma',
  Cleric: 'Wisdom',
  Druid: 'Wisdom',
  Fighter: 'Strength or Dexterity',
  Monk: 'Dexterity and Wisdom',
  Paladin: 'Strength and Charisma',
  Ranger: 'Dexterity and Wisdom',
  Rogue: 'Dexterity',
  Sorcerer: 'Charisma',
  Warlock: 'Charisma',
  Wizard: 'Intelligence',
};

export function multiclassRequirement(cls: ClassEntry | undefined): Requirement | null {
  if (!cls) return null;
  const text = cls.primaryAbility?.trim() || DEFAULTS[cls.englishName ?? cls.name] || '';
  const abilities = text
    .toLowerCase()
    .split(/[^a-z]+/)
    .flatMap((word) => WORDS[word] ?? []);
  return abilities.length ? { abilities, any: /\bor\b/i.test(text) } : null;
}

export function meetsRequirement(
  scores: Record<AbilityKey, number>,
  requirement: Requirement,
): boolean {
  const passes = (key: AbilityKey) => scores[key] >= MULTICLASS_MINIMUM;
  return requirement.any
    ? requirement.abilities.some(passes)
    : requirement.abilities.every(passes);
}
