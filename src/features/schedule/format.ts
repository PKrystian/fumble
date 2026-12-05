import type { Meeting } from './model';

export function dateText(date: string, locale: string, long = false) {
  return new Intl.DateTimeFormat(locale === 'pl' ? 'pl-PL' : 'en-US', {
    timeZone: 'UTC',
    weekday: long ? 'long' : 'short',
    day: 'numeric',
    month: long ? 'long' : 'short',
    year: 'numeric',
  }).format(new Date(date + 'T00:00:00Z'));
}

export function monthText(month: string, locale: string) {
  return new Intl.DateTimeFormat(locale === 'pl' ? 'pl-PL' : 'en-US', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(new Date(month + '-01T00:00:00Z'));
}

export function weekdayNames(locale: string, weekStart: 0 | 1) {
  const format = new Intl.DateTimeFormat(locale === 'pl' ? 'pl-PL' : 'en-US', {
    timeZone: 'UTC',
    weekday: 'short',
  });
  return Array.from({ length: 7 }, (_, index) =>
    format.format(new Date(Date.UTC(2023, 0, 1 + weekStart + index))),
  );
}

export function whenText(meeting: Meeting, locale: string, hoursLabel: string) {
  return [
    dateText(meeting.date, locale),
    meeting.time,
    meeting.hours === null ? '' : hoursLabel,
  ]
    .filter(Boolean)
    .join(', ');
}
