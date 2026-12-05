import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, IconButton } from '@/features/ui/primitives';
import { classes, panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { dateText, monthText, weekdayNames } from './format';
import { monthCells, shiftMonth } from './model';

export function MonthCalendar({
  month,
  today,
  selected,
  meetings,
  sessions,
  onMonth,
  onSelect,
}: {
  month: string;
  today: string;
  selected: string | null;
  meetings: Map<string, number>;
  sessions: Map<string, number>;
  onMonth: (month: string) => void;
  onSelect: (date: string | null) => void;
}) {
  const { t, locale } = useT();
  const weekStart = locale === 'pl' ? 1 : 0;
  const cells = monthCells(month, weekStart);

  return (
    <section
      className={panelClass('space-y-3 p-3 sm:p-4')}
      aria-labelledby="schedule-month"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="schedule-month" className="section-title capitalize" aria-live="polite">
          {monthText(month, locale)}
        </h2>
        <div className="flex items-center gap-1">
          <IconButton
            size="sm"
            label={t('schedule.previousMonth')}
            onClick={() => onMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </IconButton>
          <Button size="sm" onClick={() => onMonth(today.slice(0, 7))}>
            {t('schedule.thisMonth')}
          </Button>
          <IconButton
            size="sm"
            label={t('schedule.nextMonth')}
            onClick={() => onMonth(shiftMonth(month, 1))}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </IconButton>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {weekdayNames(locale, weekStart).map((name) => (
          <span
            key={name}
            className="text-xs font-semibold text-ink-300"
            aria-hidden="true"
          >
            {name}
          </span>
        ))}
        {cells.map((date, index) => {
          if (!date) return <span key={'empty-' + index} aria-hidden="true" />;
          const planned = meetings.get(date) ?? 0;
          const logged = sessions.get(date) ?? 0;
          const details = [
            planned ? t('schedule.dayMeetings', { count: planned }) : '',
            logged ? t('schedule.daySessions', { count: logged }) : '',
          ].filter(Boolean);
          return (
            <button
              key={date}
              type="button"
              aria-pressed={selected === date}
              aria-current={date === today ? 'date' : undefined}
              aria-label={[dateText(date, locale, true), ...details].join(', ')}
              onClick={() => onSelect(selected === date ? null : date)}
              className={classes(
                'flex min-h-11 flex-col items-center justify-start gap-1 rounded-lg border p-1 text-sm tabular-nums transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-arcane-400',
                selected === date
                  ? 'border-arcane-400 bg-arcane-950 text-ink-50'
                  : 'border-ink-700 text-ink-200 hover:bg-ink-800',
                date === today && 'font-bold text-arcane-200',
              )}
            >
              <span>{Number(date.slice(8))}</span>
              <span className="flex gap-1" aria-hidden="true">
                {planned > 0 && <span className="h-2 w-2 rounded-full bg-arcane-400" />}
                {logged > 0 && <span className="h-2 w-2 rounded-full bg-ember-400" />}
              </span>
            </button>
          );
        })}
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-300">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-arcane-400" aria-hidden="true" />
          {t('schedule.legendMeeting')}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-ember-400" aria-hidden="true" />
          {t('schedule.legendSession')}
        </span>
      </p>
    </section>
  );
}
