import { sourceAbbrev } from '@/data/compendium/sources';
import { HOMEBREW_SOURCE } from '@/features/homebrew/store';

export function sourceLabel(source: string, t: (key: string) => string): string {
  return source === HOMEBREW_SOURCE ? t('nav.homebrew') : sourceAbbrev(source);
}
