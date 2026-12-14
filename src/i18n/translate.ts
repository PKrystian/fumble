import en from './dictionaries/en';
import { DEFAULT_LOCALE, type Locale } from './locales';

const dictionaries: Partial<Record<Locale, unknown>> = { en };
const loaders: Partial<Record<Locale, () => Promise<{ default: unknown }>>> = {
  pl: () => import('./dictionaries/pl'),
};
const listeners = new Set<() => void>();

export function hasDictionary(locale: Locale): boolean {
  return locale in dictionaries;
}

export function registerDictionary(locale: Locale, dictionary: unknown): void {
  dictionaries[locale] = dictionary;
  for (const listener of listeners) listener();
}

export async function loadDictionary(locale: Locale): Promise<void> {
  const loader = loaders[locale];
  if (!loader || hasDictionary(locale)) return;
  registerDictionary(locale, (await loader()).default);
}

export function subscribeDictionaries(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function lookup(dict: unknown, path: string[]): unknown {
  return path.reduce<unknown>((node, key) => {
    if (node && typeof node === 'object' && key in node) {
      return (node as Record<string, unknown>)[key];
    }
    return undefined;
  }, dict);
}

function interpolate(value: string, vars?: Record<string, string | number>): string {
  if (!vars) return value;
  return value.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

export function translate(
  locale: Locale,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const path = key.split('.');
  const value =
    lookup(dictionaries[locale], path) ?? lookup(dictionaries[DEFAULT_LOCALE], path);
  return typeof value === 'string' ? interpolate(value, vars) : key;
}
