import type { Locale } from '@/i18n/locales';
import { sortedByLabel } from '@/i18n/sortedByLabel';

const PHYSICAL = ['bludgeoning', 'slashing', 'piercing'];

export function sortedDamageTypes<T extends string>(
  types: readonly T[],
  label: (type: T) => string,
  locale: Locale,
): T[] {
  return [
    ...PHYSICAL.flatMap((type) => types.filter((item) => item === type)),
    ...sortedByLabel(
      types.filter((type) => !PHYSICAL.includes(type)),
      label,
      locale,
    ),
  ];
}
