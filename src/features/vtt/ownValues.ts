import {
  ABILITY_KEYS,
  abilityScore,
  effectiveMaxHp,
  type AbilityKey,
  type Character,
} from '@/features/character/model';

export const OWN_VALUES = 'fumble_values';

export interface OwnValues {
  maxHp: number;
  maxHpBonus: number;
  abilities: Record<AbilityKey, number>;
  attuned: string[];
  tools?: string;
  shown: { maxHp: number; abilities: Record<AbilityKey, number> };
}

export function ownSheetValues(character: Character): OwnValues {
  return {
    maxHp: character.hp.max,
    maxHpBonus: character.hp.maxBonus ?? 0,
    abilities: { ...character.abilities },
    attuned: character.inventory.flatMap((item) =>
      item.attuned && item.name.trim() ? [item.name.trim()] : [],
    ),
    ...(character.toolProficiencies ? { tools: character.toolProficiencies } : {}),
    shown: {
      maxHp: effectiveMaxHp(character.hp),
      abilities: Object.fromEntries(
        ABILITY_KEYS.map((key) => [key, abilityScore(character, key)]),
      ) as Record<AbilityKey, number>,
    },
  };
}

const whole = (value: unknown, min: number, max: number): value is number =>
  Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max;

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

function scores(value: unknown): Record<AbilityKey, number> | null {
  const read = record(value);
  return ABILITY_KEYS.every((key) => whole(read[key], 1, 30))
    ? (read as Record<AbilityKey, number>)
    : null;
}

export function readOwnSheetValues(value: unknown): OwnValues | null {
  const { maxHp, maxHpBonus, attuned, tools, ...rest } = record(value);
  const shown = record(rest.shown);
  const abilities = scores(rest.abilities);
  const shownAbilities = scores(shown.abilities);
  if (
    !abilities ||
    !shownAbilities ||
    !whole(maxHp, 0, 99999) ||
    !whole(maxHpBonus, 0, 99999) ||
    !whole(shown.maxHp, 0, 99999) ||
    !Array.isArray(attuned) ||
    !attuned.every((name) => typeof name === 'string')
  )
    return null;
  return {
    maxHp,
    maxHpBonus,
    abilities,
    attuned,
    ...(typeof tools === 'string' ? { tools } : {}),
    shown: { maxHp: shown.maxHp, abilities: shownAbilities },
  };
}
