import { useMemo } from 'react';
import { useT } from '@/i18n/useT';
import type { GainContext } from './gains';

type GainNames = Pick<
  GainContext,
  'skillName' | 'abilityName' | 'variantName' | 'proficiencies'
>;

const ALIGNMENTS = ['Good', 'Neutral', 'Evil'];

export function useGainNames(): GainNames {
  const { t } = useT();
  return useMemo(
    () => ({
      skillName: (id) => t(`character.sheet.skillNames.${id}` as never),
      abilityName: (key) => t(`character.sheet.abilities.${key}`),
      variantName: (name) =>
        ALIGNMENTS.includes(name)
          ? t(`character.gains.alignments.${name.toLowerCase()}` as never)
          : name,
      proficiencies: t('creator.choices.proficiencies'),
    }),
    [t],
  );
}
