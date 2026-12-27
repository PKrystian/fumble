import type { Locale } from './locales';

export function sortedByLabel<T>(
  items: readonly T[],
  label: (item: T) => string,
  locale: Locale,
): T[] {
  return [...items].sort((a, b) => label(a).localeCompare(label(b), locale));
}
