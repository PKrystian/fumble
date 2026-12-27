import type { Pair } from './data';
import { HOMEBREW_SOURCE } from '@/features/homebrew/store';

export const CORE_SOURCE = 'XPHB';

export const isCoreSource = (source: string) =>
  source === CORE_SOURCE || source === HOMEBREW_SOURCE;

export function coreSubclasses<T extends { source: string }>(
  subclasses: readonly T[],
  classSource: string,
): T[] {
  const own = subclasses.filter(
    ({ source }) =>
      isCoreSource(source) || (source === classSource && !isCoreSource(classSource)),
  );
  return own.length ? own : [...subclasses];
}

export function corePairs<T extends { source: string }>(
  pairs: Pair<T>[],
  more: boolean,
  selected: string,
) {
  return pairs.filter(
    (pair) => more || isCoreSource(pair.en.source) || pair.id === selected,
  );
}
