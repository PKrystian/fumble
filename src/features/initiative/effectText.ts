import type { CombatEffect } from './model';

export function effectText(
  effect: Pick<CombatEffect, 'name' | 'rounds' | 'save'>,
  t: (key: string, values?: Record<string, string | number>) => string,
) {
  return [
    effect.name,
    effect.rounds === null
      ? t('initiative.effectUntilRemoved')
      : t('initiative.effectRoundsLeft', { count: effect.rounds }),
    effect.save.trim()
      ? t('initiative.effectSaveShort', { save: effect.save.trim() })
      : '',
  ]
    .filter(Boolean)
    .join(', ');
}
