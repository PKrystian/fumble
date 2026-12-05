import { useMemo } from 'react';
import { useT } from '@/i18n/useT';
import { ABILITIES, type EntryLabels } from './model';

export function useEntryLabels(): EntryLabels {
  const { t, locale } = useT();
  return useMemo(
    () => ({
      abilities: Object.fromEntries(
        ABILITIES.map((ability) => [ability, t(`monsterBuilder.saveNames.${ability}`)]),
      ) as EntryLabels['abilities'],
      crDisplay: (cr, xp, pb) => t('monsterBuilder.crDisplay', { cr, xp, pb }),
      legendaryIntro: (uses) => t('monsterBuilder.legendaryIntro', { uses }),
      locale,
    }),
    [t, locale],
  );
}
