import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useLocale } from './pathUtils';
import {
  hasDictionary,
  loadDictionary,
  subscribeDictionaries,
  translate,
} from './translate';

export { translate } from './translate';

export function useT() {
  const locale = useLocale();
  const ready = useSyncExternalStore(
    subscribeDictionaries,
    () => hasDictionary(locale),
    () => hasDictionary(locale),
  );
  useEffect(() => {
    if (!ready) void loadDictionary(locale);
  }, [locale, ready]);
  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, ready],
  );
  return { locale, t };
}
