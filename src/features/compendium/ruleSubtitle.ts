import type { Locale } from '@/i18n/locales';
import { localizeCompendiumValue } from '@/data/compendium/localizeValue';

export function ruleSubtitle(
  ruleType: string | undefined,
  t: (key: string, params?: Record<string, string | number>) => string,
  locale: Locale,
): string {
  if (!ruleType) return t('compendium.catalog.rule');
  const type = localizeCompendiumValue(ruleType, locale, 'ruleType') ?? ruleType;
  const plain = t('compendium.catalog.rule');
  return type.toLowerCase() === plain.toLowerCase()
    ? plain
    : t('compendium.detail.ruleType', { type });
}
