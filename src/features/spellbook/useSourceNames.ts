import { useEffect, useState } from 'react';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import { getCategory } from '@/features/compendium/categories';
import { SUPPORTED_LOCALES, type Locale } from '@/i18n/locales';
import { useLocale } from '@/i18n/pathUtils';

const CATEGORIES = ['feats', 'species', 'optionalfeatures', 'backgrounds'] as const;

async function loadNames(locale: Locale): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  await Promise.all(
    CATEGORIES.map(async (id) => {
      const lists = await Promise.all(
        SUPPORTED_LOCALES.map(({ code }) =>
          loadLocalizedItems(id, getCategory(id)!.load, code),
        ),
      );
      const own = new Map(
        lists[SUPPORTED_LOCALES.findIndex(({ code }) => code === locale)]!.map(
          (entry) => [entry.id, entry.name],
        ),
      );
      for (const list of lists)
        for (const entry of list) names.set(entry.name, own.get(entry.id)!);
    }),
  );
  return names;
}

export function useSourceNames(wanted: boolean): (source: string) => string {
  const locale = useLocale();
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    if (!wanted) return;
    let active = true;
    void loadNames(locale).then(
      (loaded) => {
        if (active) setNames(loaded);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [locale, wanted]);
  return (source) => names.get(source) ?? source;
}
