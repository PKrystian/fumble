import { FastForward, Rewind } from 'lucide-react';
import { useState } from 'react';
import { NumberField } from '@/features/character/fields';
import { SelectField, TextField } from '@/features/dpr/Fields';
import { Button } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { formatDate, formatTime, parseTime, timeValue, weekdayLabel } from './format';
import {
  type CalendarDef,
  fromAbsolute,
  MAX_YEAR,
  monthLength,
  moonPhase,
  season,
  toAbsolute,
  weekday,
} from './model';
import { useCalendarStore } from './store';

const UNITS = { minutes: 1, hours: 60, days: 1440 } as const;

export function TodayPanel({ def }: { def: CalendarDef }) {
  const { t, locale } = useT();
  const day = useCalendarStore((state) => state.day);
  const minute = useCalendarStore((state) => state.minute);
  const date = fromAbsolute(def, day);
  const weekIndex = weekday(def, day);
  const moon = moonPhase(def, day);
  const store = useCalendarStore.getState;
  const week = def.weekdays.length || 7;

  const [amount, setAmount] = useState(1);
  const [unit, setUnit] = useState<keyof typeof UNITS>('hours');
  const [year, setYear] = useState(date.year);
  const [month, setMonth] = useState(date.month);
  const [dayOfMonth, setDayOfMonth] = useState(date.day);
  const [time, setTime] = useState(timeValue(minute));
  const parsedTime = parseTime(time);
  const months = def.months
    .map((item, index) => ({ item, index }))
    .filter(({ index }) => monthLength(def, year, index) > 0);
  const length = monthLength(def, year, month);

  const syncForm = () => {
    const current = fromAbsolute(def, store().day);
    setYear(current.year);
    setMonth(current.month);
    setDayOfMonth(current.day);
    setTime(timeValue(store().minute));
  };
  const advance = (minutes: number) => {
    store().advance(minutes);
    syncForm();
  };

  return (
    <section
      className={panelClass('flex flex-col gap-4 p-4')}
      aria-labelledby="calendar-today"
    >
      <div>
        <h2 id="calendar-today" className="text-sm font-semibold uppercase text-ink-300">
          {t('calendar.today.title')}
        </h2>
        <p className="text-2xl font-bold text-ink-50" aria-live="polite">
          {formatDate(def, date, locale)}
        </p>
        <p className="text-sm text-ink-300">
          {[
            formatTime(minute, locale),
            weekIndex === null ? null : weekdayLabel(def, weekIndex, t),
            t(`calendar.seasons.${season(def, date)}`),
            moon ? t('calendar.moon', { phase: t(`calendar.moonPhases.${moon}`) }) : null,
          ]
            .filter(Boolean)
            .join(', ')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => advance(60)}>
          {t('calendar.today.hour')}
        </Button>
        <Button size="sm" onClick={() => advance(8 * 60)}>
          {t('calendar.today.longRest')}
        </Button>
        <Button size="sm" onClick={() => advance(1440)}>
          {t('calendar.today.day')}
        </Button>
        <Button size="sm" onClick={() => advance(week * 1440)}>
          {t('calendar.today.week', { n: week })}
        </Button>
      </div>
      <div className="grid items-end gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
        <NumberField
          label={t('calendar.today.amount')}
          value={amount}
          min={1}
          max={9999}
          onChange={setAmount}
        />
        <SelectField
          label={t('calendar.today.unit')}
          value={unit}
          onChange={(value) => setUnit(value as keyof typeof UNITS)}
        >
          {Object.keys(UNITS).map((key) => (
            <option key={key} value={key}>
              {t(`calendar.units.${key}`)}
            </option>
          ))}
        </SelectField>
        <Button size="sm" onClick={() => advance(-amount * UNITS[unit])}>
          <Rewind size={16} aria-hidden="true" /> {t('calendar.today.back')}
        </Button>
        <Button size="sm" onClick={() => advance(amount * UNITS[unit])}>
          <FastForward size={16} aria-hidden="true" /> {t('calendar.today.forward')}
        </Button>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-ink-200" onClick={syncForm}>
          {t('calendar.today.set')}
        </summary>
        <form
          className="mt-3 grid items-end gap-3 grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))]"
          onSubmit={(event) => {
            event.preventDefault();
            store().setMoment(toAbsolute(def, year, month, dayOfMonth), parsedTime!);
            syncForm();
          }}
        >
          <NumberField
            label={t('calendar.today.year')}
            value={year}
            min={1}
            max={MAX_YEAR}
            onChange={setYear}
          />
          <SelectField
            label={t('calendar.today.month')}
            value={String(month)}
            onChange={(value) => setMonth(Number(value))}
          >
            {months.map(({ item, index }) => (
              <option key={index} value={index}>
                {item.name}
              </option>
            ))}
          </SelectField>
          <NumberField
            label={t('calendar.today.dayOfMonth')}
            value={Math.min(dayOfMonth, Math.max(1, length))}
            min={1}
            max={Math.max(1, length)}
            onChange={setDayOfMonth}
          />
          <TextField
            label={t('calendar.today.time')}
            value={time}
            maxLength={5}
            placeholder="08:00"
            error={parsedTime === null ? t('calendar.today.timeInvalid') : null}
            onChange={setTime}
          />
          <Button type="submit" size="sm" disabled={parsedTime === null}>
            {t('calendar.today.apply')}
          </Button>
        </form>
      </details>
    </section>
  );
}
