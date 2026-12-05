import { formatDate } from '@/features/calendar/format';
import { CALENDAR_KEY, calendarDef, fromAbsolute } from '@/features/calendar/model';
import { useCalendarStore } from '@/features/calendar/store';
import { readLocalStorage } from '@/features/storage/safeStorage';
import type { FactionColor } from './model';

export const COLOR_CLASSES: Record<FactionColor, { dot: string; text: string }> = {
  arcane: { dot: 'bg-arcane-400', text: 'text-arcane-300' },
  ember: { dot: 'bg-ember-400', text: 'text-ember-300' },
  cyan: { dot: 'bg-cyan-400', text: 'text-cyan-300' },
  violet: { dot: 'bg-violet-400', text: 'text-violet-300' },
  emerald: { dot: 'bg-emerald-400', text: 'text-emerald-300' },
  rose: { dot: 'bg-rose-400', text: 'text-rose-300' },
  amber: { dot: 'bg-amber-400', text: 'text-amber-300' },
  slate: { dot: 'bg-ink-300', text: 'text-ink-200' },
};

export function campaignDate(locale: string): string {
  if (readLocalStorage(CALENDAR_KEY) === null) return '';
  const { preset, custom, day } = useCalendarStore.getState();
  const def = calendarDef(preset, custom, locale);
  return formatDate(def, fromAbsolute(def, day), locale);
}

export function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}
