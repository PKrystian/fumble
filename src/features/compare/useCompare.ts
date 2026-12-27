import { useMemo } from 'react';
import { getCategory } from '@/features/compendium/categories';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import { diceText } from '@/features/dice/diceText';
import { useT } from '@/i18n/useT';
import {
  comparePairs,
  type ComparableItem,
  type CompareCategory,
  type CompareFormat,
} from './compare';

export function useComparePairs(category: CompareCategory) {
  const { status, items } = useCategoryItems(getCategory(category), true);
  const pairs = useMemo(
    () => comparePairs(items as unknown as ComparableItem[]),
    [items],
  );
  return { status, pairs };
}

export function useCompareFormat(): CompareFormat {
  const { t, locale } = useT();
  return useMemo(
    () => ({
      yes: t('compare.yes'),
      no: t('compare.no'),
      none: t('compare.none'),
      dice: (text: string) => diceText(text, locale),
      spellLevel: (level: number) =>
        level === 0 ? t('compare.cantrip') : t('compare.spellLevel', { level }),
      featureLevel: (level: number) => t('compare.level', { level }),
    }),
    [t, locale],
  );
}
