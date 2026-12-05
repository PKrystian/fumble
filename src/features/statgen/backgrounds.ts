import { useCallback, useEffect, useState } from 'react';
import type { BackgroundEntry } from '@/data/compendium/types';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import type { AbilityKey } from '@/features/character/model';
import { getCategory } from '@/features/compendium/categories';
import type { Locale } from '@/i18n/locales';
import { useLocale } from '@/i18n/pathUtils';

export interface BackgroundOption {
  id: string;
  name: string;
  source: string;
  abilities: AbilityKey[];
}

const ABILITY_NAMES: Readonly<Record<string, AbilityKey>> = {
  strength: 'str',
  dexterity: 'dex',
  constitution: 'con',
  intelligence: 'int',
  wisdom: 'wis',
  charisma: 'cha',
};

export function backgroundAbilities(text: string): AbilityKey[] {
  const keys = text
    .toLowerCase()
    .split(/[^a-z]+/)
    .map((word) => ABILITY_NAMES[word])
    .filter((key): key is AbilityKey => Boolean(key));
  return [...new Set(keys)];
}

const cache = new Map<Locale, Promise<BackgroundOption[]>>();

export function loadBackgroundOptions(locale: Locale): Promise<BackgroundOption[]> {
  const cached = cache.get(locale);
  if (cached) return cached;
  const load = getCategory('backgrounds')!.load as () => Promise<BackgroundEntry[]>;
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  const promise = Promise.all([
    load(),
    loadLocalizedItems('backgrounds', load, locale),
  ]).then(([english, localized]) => {
    const names = new Map(localized.map((item) => [item.id, item.name]));
    return english
      .filter((item) => !item.hidden)
      .map((item) => ({
        id: item.id,
        name: names.get(item.id)!,
        source: item.source,
        abilities: backgroundAbilities(item.abilityScores),
      }))
      .filter((item) => item.abilities.length === 3)
      .sort((a, b) => collator.compare(a.name, b.name));
  });
  cache.set(locale, promise);
  promise.catch(() => cache.delete(locale));
  return promise;
}

export function clearBackgroundOptions(): void {
  cache.clear();
}

export function useBackgroundOptions() {
  const locale = useLocale();
  const [state, setState] = useState<{
    locale: Locale | null;
    status: 'loading' | 'ready' | 'error';
    options: BackgroundOption[];
  }>({ locale: null, status: 'loading', options: [] });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadBackgroundOptions(locale).then(
      (options) => {
        if (!cancelled) setState({ locale, status: 'ready', options });
      },
      () => {
        if (!cancelled) setState({ locale, status: 'error', options: [] });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [locale, attempt]);

  const retry = useCallback(() => {
    setState({ locale: null, status: 'loading', options: [] });
    setAttempt((value) => value + 1);
  }, []);

  return {
    status: state.locale === locale ? state.status : 'loading',
    options: state.locale === locale ? state.options : [],
    retry,
  } as const;
}
