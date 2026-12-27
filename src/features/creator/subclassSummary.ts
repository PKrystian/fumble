import type { ClassSubclass } from '@/data/compendium/types';
import { entriesToPlainText } from '@/features/compendium/plainText';
import type { Locale } from '@/i18n/locales';

const SUMMARY_LENGTH = 120;

export function subclassSummary(subclass: ClassSubclass, locale: Locale): string {
  const first = subclass.features[0]?.entries.find((entry) => typeof entry === 'string');
  if (!first) return '';
  const text = entriesToPlainText([first], locale).trim();
  const sentence = text.match(/^.+?[.!?](?=\s|$)/s)?.[0] ?? text;
  if (sentence.length <= SUMMARY_LENGTH) return sentence;
  return `${sentence.slice(0, sentence.lastIndexOf(' ', SUMMARY_LENGTH))}...`;
}
