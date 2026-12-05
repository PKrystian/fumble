import { useCallback, useEffect, useState } from 'react';
import type { Locale } from '@/i18n/locales';
import { useLocale } from '@/i18n/pathUtils';

export type DataStatus = 'loading' | 'ready' | 'error';

export function cachedLoader<T>(load: (locale: Locale) => Promise<T>) {
  const cache = new Map<Locale, Promise<T>>();
  const get = (locale: Locale) => {
    const cached = cache.get(locale);
    if (cached) return cached;
    const promise = load(locale);
    cache.set(locale, promise);
    promise.catch(() => cache.delete(locale));
    return promise;
  };
  get.clear = () => cache.clear();
  return get;
}

export function useLocalizedData<T>(load: (locale: Locale) => Promise<T>) {
  const locale = useLocale();
  const [state, setState] = useState<{
    locale: Locale | null;
    status: DataStatus;
    data: T | null;
  }>({ locale: null, status: 'loading', data: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    load(locale).then(
      (data) => {
        if (!cancelled) setState({ locale, status: 'ready', data });
      },
      () => {
        if (!cancelled) setState({ locale, status: 'error', data: null });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [load, locale, attempt]);

  const retry = useCallback(() => {
    setState({ locale: null, status: 'loading', data: null });
    setAttempt((value) => value + 1);
  }, []);

  return {
    status: state.locale === locale ? state.status : 'loading',
    data: state.locale === locale ? state.data : null,
    retry,
  } as const;
}
