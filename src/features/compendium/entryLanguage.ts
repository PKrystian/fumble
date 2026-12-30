import { createContext, useContext } from 'react';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import type { Locale } from '@/i18n/locales';
import { useLocale } from '@/i18n/pathUtils';

export const EntryLanguage = createContext<Locale | undefined>(undefined);

export function useEntryLocale(): Locale {
  const routeLocale = useLocale();
  return useContext(EntryLanguage) ?? routeLocale;
}

const ENGLISH_WORDS =
  /\b(?:the|and|or|you|your|of|with|this|that|see|deals?|damage|target|creature|can|must|takes?)\b/i;
const POLISH_TEXT = /[ąćęłńóśźż]|\b(?:i|w|z|na|nie|lub|do|jest|od|za|po)\b/i;

function proseOf(entries: unknown): string {
  if (typeof entries === 'string') return entries.replace(/\{@[^}]*\}/g, ' ');
  if (Array.isArray(entries)) return entries.map(proseOf).join(' ');
  if (!entries || typeof entries !== 'object') return '';
  const { entries: nested, entry, items, rows } = entries as Record<string, unknown>;
  return [nested, entry, items, rows].map(proseOf).join(' ');
}

export function ownTextLanguage(
  item: CompendiumEntryBase & { entries?: unknown; _homebrew?: boolean },
): Locale | undefined {
  if (!item._homebrew) return undefined;
  const text = proseOf(item.entries);
  return ENGLISH_WORDS.test(text) && !POLISH_TEXT.test(text) ? 'en' : undefined;
}
