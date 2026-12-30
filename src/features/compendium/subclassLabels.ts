import type { SpellEntry } from '@/data/compendium/types';
import type { Locale } from '@/i18n/locales';
import { classFilterLabel } from './classNames';

const labels = new Map<string, string>();
const OLDER_VERSIONS: Readonly<Record<string, string>> = {
  'Druid: Circle of Stars': ' (TCE)',
};

export function rememberSubclassLabel(locale: Locale, english: string, label: string) {
  if (english !== label) labels.set(`${locale}|${english}`, label);
}

export function rememberSpellSubclassLabels(spells: SpellEntry[], locale: Locale) {
  if (locale === 'en') return;
  for (const spell of spells) {
    const english = spell._englishSubclasses;
    const localized = spell.subclasses;
    if (!english || !localized || english.length !== localized.length) continue;
    english.forEach((value, index) =>
      rememberSubclassLabel(locale, value, localized[index]!),
    );
  }
}

export function subclassFilterLabel(value: string, locale: Locale = 'en'): string {
  const known = labels.get(`${locale}|${value}`);
  if (known) return known + (OLDER_VERSIONS[value] ?? '');
  const index = typeof value === 'string' ? value.indexOf(': ') : -1;
  if (index < 0 || locale === 'en') return value;
  return `${classFilterLabel(value.slice(0, index), locale)}: ${value.slice(index + 2)}`;
}
