import {
  ABILITY_KEYS,
  armorClass,
  effectRoll,
  effectiveMaxHp,
  initiativeBonus,
  isDmCharacter,
  mergeRolls,
  savingThrowBonus,
  type Character,
} from '@/features/character/model';
import { d20Penalty, situationRoll } from '@/features/character/situations';
import type { InitiativeMode, NewCombatant } from './model';

type Translate = (key: string, values?: Record<string, string | number>) => string;

export function characterInitiativeMode(character: Character): InitiativeMode {
  return mergeRolls(
    effectRoll(character, 'initiative'),
    situationRoll(character, { target: 'initiative' }),
  );
}

export function characterCombatant(character: Character, t: Translate): NewCombatant {
  const penalty = d20Penalty(character);
  return {
    name: character.name.trim() || t('initiative.unnamed'),
    initiative: null,
    initiativeBonus: initiativeBonus(character) - penalty,
    initiativeMode: characterInitiativeMode(character),
    ac: armorClass(character),
    hpCurrent: character.hp.current,
    hpMax: effectiveMaxHp(character.hp),
    conditions: [
      character.exhaustion > 0
        ? t('character.sheet.effects.exhaustion', { level: character.exhaustion })
        : '',
      character.conditions.trim(),
    ]
      .filter(Boolean)
      .join(', '),
    conditionIds: character.conditionIds,
    saves: Object.fromEntries(
      ABILITY_KEYS.map((key) => [key, savingThrowBonus(character, key) - penalty]),
    ),
    isPlayer: !isDmCharacter(character),
    characterId: character.id,
  };
}
