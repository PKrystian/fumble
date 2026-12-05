import type { CalendarDate, CalendarDef } from './model';

type Translate = (key: string, values?: Record<string, string | number>) => string;

export function weekdayLabel(def: CalendarDef, index: number, t: Translate): string {
  return def.preset === 'harptos'
    ? t('calendar.tenday', { n: index + 1 })
    : def.weekdays[index]!;
}

export function formatDate(def: CalendarDef, date: CalendarDate, locale: string): string {
  const suffix = def.suffix ? ` ${def.suffix}` : '';
  const month = def.months[date.month]!;
  if (def.preset === 'gregorian')
    return `${new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    }).format(Date.UTC(2000, date.month, date.day))} ${date.year}${suffix}`;
  if (month.festival) return `${month.name} ${date.year}${suffix}`;
  return `${date.day} ${month.name} ${date.year}${suffix}`;
}

export function formatTime(minute: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(Date.UTC(2000, 0, 1, Math.floor(minute / 60), minute % 60));
}

export function parseTime(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

export function timeValue(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}
