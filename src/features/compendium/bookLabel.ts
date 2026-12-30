import type { Locale } from '@/i18n/locales';

const POLISH_LABEL =
  /[ąćęłńóśźż]|\b(?:rozdzia|tabel|dodat|zasad|sekcj|ramc|ksi[eę]g|podr[eę]cznik|przewodnik)/i;

const STEM_LENGTH = 4;
const stem = (text: string) => text.slice(0, STEM_LENGTH).toLowerCase();

export function bookLabel(content: string, locale: Locale): string {
  const parts = content.split('|').map((part) => part.trim());
  const first = parts[0]!;
  const section = parts[3];
  if (!section || locale === 'en') return first;
  const own =
    /^\p{Ll}/u.test(first) || POLISH_LABEL.test(first) || stem(first) === stem(section);
  return own ? first : section;
}
