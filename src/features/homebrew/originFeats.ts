import type { FeatEntry } from '@/data/compendium/types';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import { sourceEdition } from '@/data/compendium/sources';
import { getCategory } from '@/features/compendium/categories';
import { cachedLoader } from '@/features/generators/useLocalizedData';
import { SUPPORTED_LOCALES, type Locale } from '@/i18n/locales';
import { formText, type Texts } from './forms';
import type { HomebrewEntry } from './store';

export interface OriginFeatOption {
  id: string;
  names: Texts;
}

export const loadOriginFeats = cachedLoader(async (): Promise<OriginFeatOption[]> => {
  const load = getCategory('feats')!.load as () => Promise<FeatEntry[]>;
  const english = await load();
  const localized = await Promise.all(
    SUPPORTED_LOCALES.filter(({ code }) => code !== 'en').map(async ({ code }) => ({
      code,
      names: new Map(
        (await loadLocalizedItems('feats', load, code)).map((feat) => [
          feat.id,
          feat.name,
        ]),
      ),
    })),
  );
  return english
    .filter(
      (feat) =>
        !feat.hidden &&
        feat.category === 'Origin' &&
        sourceEdition(feat.source) === '2024',
    )
    .map((feat) => ({
      id: feat.id,
      names: {
        en: feat.name,
        ...Object.fromEntries(
          localized.map(({ code, names }) => [code, names.get(feat.id)!]),
        ),
      },
    }));
});

export function homebrewOriginFeats(entries: HomebrewEntry[]): OriginFeatOption[] {
  return entries.flatMap((entry) =>
    entry.kind === 'imported' &&
    entry.form?.kind === 'feat' &&
    entry.form.category === 'Origin'
      ? [
          {
            id: entry.id,
            names: Object.fromEntries(
              SUPPORTED_LOCALES.map(({ code }) => [
                code,
                formText(entry.form!.name, code, entry.baseLocale),
              ]),
            ) as Partial<Record<Locale, string>>,
          },
        ]
      : [],
  );
}
