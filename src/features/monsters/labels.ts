import { useMemo } from 'react';
import { useT } from '@/i18n/useT';
import { ABILITIES, DEFAULT_SPEED, type EntryLabels } from './model';

export function localSpeed(value: string, t: ReturnType<typeof useT>['t']): string {
  return value === DEFAULT_SPEED
    ? t('npcStatblock.speed.walk', { value: Number.parseInt(DEFAULT_SPEED, 10) })
    : value;
}

export function useEntryLabels(): EntryLabels {
  const { t, locale } = useT();
  return useMemo(
    () => ({
      abilities: Object.fromEntries(
        ABILITIES.map((ability) => [ability, t(`monsterBuilder.saveNames.${ability}`)]),
      ) as EntryLabels['abilities'],
      crDisplay: (cr, xp, pb) => t('monsterBuilder.crDisplay', { cr, xp, pb }),
      speed: (value) => localSpeed(value, t),
      legendaryIntro: (uses) => t('monsterBuilder.legendaryIntro', { uses }),
      locale,
    }),
    [t, locale],
  );
}
