import type { Character } from './model';

type Translate = (key: string, vars?: Record<string, string | number>) => string;

export function conditionSummary(character: Character, t: Translate): string {
  return [
    ...character.conditionIds.map((id) => t(`character.sheet.conditionNames.${id}`)),
    character.exhaustion > 0
      ? t('character.sheet.effects.exhaustion', { level: character.exhaustion })
      : '',
    character.conditions.trim(),
  ]
    .filter(Boolean)
    .join(', ');
}
