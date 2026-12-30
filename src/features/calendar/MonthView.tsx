import { ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { NumberField } from '@/features/character/fields';
import { SelectField, TextField } from '@/features/dpr/Fields';
import { Button, IconButton } from '@/features/ui/primitives';
import { inputClass, panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { formatDate, weekdayLabel } from './format';
import {
  type CalendarDef,
  type CalendarEvent,
  EVENT_KINDS,
  type EventKind,
  fromAbsolute,
  monthLength,
  MAX_YEAR,
  NOTE_LIMIT,
  shiftView,
  TITLE_LIMIT,
  toAbsolute,
  type View,
  weekday,
} from './model';
import { useCalendarStore } from './store';
import { WeatherSummary } from './WeatherSummary';

function EventForm({
  def,
  day,
  editing,
  onDone,
  onMove,
  notify,
}: {
  def: CalendarDef;
  day: number;
  editing: CalendarEvent | null;
  onDone: () => void;
  onMove: (day: number) => void;
  notify: (text: string, tone: 'success' | 'error') => void;
}) {
  const { t } = useT();
  const [title, setTitle] = useState(editing?.title ?? '');
  const [kind, setKind] = useState<EventKind>(editing?.kind ?? 'event');
  const [note, setNote] = useState(editing?.note ?? '');
  const [date, setDate] = useState(() => fromAbsolute(def, day));
  const length = Math.max(1, monthLength(def, date.year, date.month));
  const store = useCalendarStore.getState;

  return (
    <form
      className="flex flex-col gap-3 rounded-lg border border-ink-700 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        const value = { title: title.trim(), kind, note: note.trim() };
        if (editing) {
          const target = toAbsolute(def, date.year, date.month, date.day);
          store().updateEvent(editing.id, { ...value, day: target });
          if (target !== day) onMove(target);
        } else if (!store().addEvent({ ...value, day })) {
          notify(t('calendar.events.limit'), 'error');
          return;
        }
        setTitle('');
        setNote('');
        setKind('event');
        onDone();
      }}
    >
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <TextField
          label={t('calendar.events.name')}
          value={title}
          maxLength={TITLE_LIMIT}
          onChange={setTitle}
        />
        <SelectField
          label={t('calendar.events.kind')}
          value={kind}
          onChange={(value) => setKind(value as EventKind)}
        >
          {EVENT_KINDS.map((item) => (
            <option key={item} value={item}>
              {t(`calendar.kinds.${item}`)}
            </option>
          ))}
        </SelectField>
      </div>
      {editing && (
        <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))]">
          <NumberField
            label={t('calendar.today.dayOfMonth')}
            value={Math.min(date.day, length)}
            min={1}
            max={length}
            onChange={(value) => setDate({ ...date, day: value })}
          />
          <SelectField
            label={t('calendar.today.month')}
            value={String(date.month)}
            onChange={(value) => setDate({ ...date, month: Number(value) })}
          >
            {def.months.map((item, index) =>
              monthLength(def, date.year, index) > 0 ? (
                <option key={index} value={index}>
                  {item.name}
                </option>
              ) : null,
            )}
          </SelectField>
          <NumberField
            label={t('calendar.today.year')}
            value={date.year}
            min={1}
            max={MAX_YEAR}
            onChange={(value) => setDate({ ...date, year: value })}
          />
        </div>
      )}
      <label className="flex flex-col gap-1 text-sm">
        <span className="field-label">{t('calendar.events.note')}</span>
        <textarea
          className={inputClass('resize-y')}
          value={note}
          maxLength={NOTE_LIMIT}
          rows={3}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {editing && (
          <Button size="sm" onClick={onDone}>
            {t('common.cancel')}
          </Button>
        )}
        <Button type="submit" variant="primary" size="sm" disabled={!title.trim()}>
          {editing ? t('calendar.events.save') : t('calendar.events.add')}
        </Button>
      </div>
    </form>
  );
}

export function MonthView({
  def,
  view,
  onView,
  selected,
  onSelect,
  onMove,
  notify,
}: {
  def: CalendarDef;
  view: View;
  onView: (view: View) => void;
  selected: number;
  onSelect: (day: number) => void;
  onMove: (day: number) => void;
  notify: (text: string, tone: 'success' | 'error') => void;
}) {
  const { t, locale } = useT();
  const today = useCalendarStore((state) => state.day);
  const events = useCalendarStore((state) => state.events);
  const weather = useCalendarStore((state) => state.weather);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const month = def.months[view.month]!;
  const length = monthLength(def, view.year, view.month);
  const first = toAbsolute(def, view.year, view.month, 1);
  const days = Array.from({ length }, (_, index) => first + index);
  const columns = def.weekdays.length || 7;
  const abbreviations = def.weekdaysShort ?? def.weekdays.map((name) => name.slice(0, 3));
  const short =
    new Set(abbreviations).size === abbreviations.length
      ? abbreviations
      : def.weekdays.map((_, index) => String(index + 1));
  const lead = month.festival ? 0 : (weekday(def, first) ?? 0);
  const counts = new Map<number, number>();
  for (const event of events) counts.set(event.day, (counts.get(event.day) ?? 0) + 1);
  const selectedDate = fromAbsolute(def, selected);
  const selectedEvents = events.filter((event) => event.day === selected);
  const selectedWeather = weather.find((item) => item.day === selected);
  const title = `${month.name} ${view.year}${def.suffix ? ` ${def.suffix}` : ''}`;

  return (
    <section
      className={panelClass('flex flex-col gap-4 p-4')}
      aria-labelledby="calendar-month"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="calendar-month" className="flex-1 text-lg font-semibold text-ink-50">
          {title}
        </h2>
        <IconButton
          label={t('calendar.month.previous')}
          size="sm"
          onClick={() => onView(shiftView(def, view, -1))}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </IconButton>
        <Button
          size="sm"
          onClick={() => {
            const date = fromAbsolute(def, today);
            onView({ year: date.year, month: date.month });
            onSelect(today);
          }}
        >
          {t('calendar.month.today')}
        </Button>
        <IconButton
          label={t('calendar.month.next')}
          size="sm"
          onClick={() => onView(shiftView(def, view, 1))}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </IconButton>
      </div>
      <div
        className="grid gap-1"
        style={{
          gridTemplateColumns: `repeat(${month.festival ? 1 : columns}, minmax(0, 1fr))`,
        }}
      >
        {!month.festival &&
          def.weekdays.map((_, index) => (
            <abbr
              key={index}
              title={weekdayLabel(def, index, t)}
              className="truncate text-center text-xs font-semibold text-ink-400 no-underline"
            >
              {short[index]}
            </abbr>
          ))}
        {Array.from({ length: lead }, (_, index) => (
          <span key={`lead-${index}`} aria-hidden="true" />
        ))}
        {days.map((absolute) => {
          const date = fromAbsolute(def, absolute);
          const count = counts.get(absolute) ?? 0;
          const label = [
            formatDate(def, date, locale),
            absolute === today ? t('calendar.month.isToday') : null,
            count ? t('calendar.month.events', { count }) : null,
          ]
            .filter(Boolean)
            .join(', ');
          return (
            <button
              key={absolute}
              type="button"
              aria-label={label}
              aria-pressed={absolute === selected}
              onClick={() => {
                onSelect(absolute);
                setEditing(null);
              }}
              className={`relative flex min-h-11 flex-col items-center justify-center rounded-md border text-sm tabular-nums transition-colors ${
                absolute === selected
                  ? 'border-arcane-400 bg-arcane-500/20 text-ink-50'
                  : 'border-ink-700 text-ink-200 hover:border-ink-500'
              } ${absolute === today ? 'font-bold ring-1 ring-ember-400' : ''}`}
            >
              {month.festival ? month.name : date.day}
              {count > 0 && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-ember-400"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 border-t border-ink-700 pt-4">
        <h3 className="text-base font-semibold text-ink-50">
          {formatDate(def, selectedDate, locale)}
        </h3>
        {selectedWeather && <WeatherSummary weather={selectedWeather} />}
        {selectedEvents.length === 0 ? (
          <p className="text-sm text-ink-300">{t('calendar.events.none')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {selectedEvents.map((event) => (
              <li key={event.id} className="rounded-lg border border-ink-700 p-3">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink-50">{event.title}</p>
                    <p className="text-xs text-ink-400">
                      {t(`calendar.kinds.${event.kind}`)}
                    </p>
                  </div>
                  <IconButton
                    label={t('calendar.events.edit', { name: event.title })}
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditing(event)}
                  >
                    <Pencil size={16} aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    variant="remove"
                    label={t('calendar.events.remove', { name: event.title })}
                    size="sm"
                    onClick={() => {
                      useCalendarStore.getState().removeEvent(event.id);
                      if (editing?.id === event.id) setEditing(null);
                    }}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </IconButton>
                </div>
                {event.note && (
                  <p className="mt-2 whitespace-pre-wrap text-sm text-ink-200">
                    {event.note}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        <EventForm
          key={editing?.id ?? `new-${selected}`}
          def={def}
          day={editing?.day ?? selected}
          editing={editing}
          onDone={() => setEditing(null)}
          onMove={onMove}
          notify={notify}
        />
      </div>
    </section>
  );
}
