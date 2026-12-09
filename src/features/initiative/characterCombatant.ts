import {
  ABILITY_KEYS,
  armorClass,
  effectiveMaxHp,
  initiativeBonus,
  isDmCharacter,
  savingThrowBonus,
  type Character,
} from '@/features/character/model';
import { characterInitiativeMode } from './initiativeRoll';
import type { NewCombatant } from './model';

type Translate = (key: string, values?: Record<string, string | number>) => string;

export function characterCombatant(character: Character, t: Translate): NewCombatant {
  return {
    name: character.name.trim() || t('initiative.unnamed'),
    initiative: null,
    initiativeBonus: initiativeBonus(character),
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
      ABILITY_KEYS.map((key) => [key, savingThrowBonus(character, key)]),
    ),
    isPlayer: !isDmCharacter(character),
    characterId: character.id,
  };
}
