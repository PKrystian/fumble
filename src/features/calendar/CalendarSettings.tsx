import { Plus, Trash2, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { NumberField } from '@/features/character/fields';
import { SelectField, TextField } from '@/features/dpr/Fields';
import { Button, IconButton } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import {
  type CustomCalendar,
  defaultCustom,
  isCustomCalendar,
  MONTH_LIMIT,
  NAME_LIMIT,
  type Preset,
  PRESETS,
  SUFFIX_LIMIT,
  WEEKDAY_LIMIT,
} from './model';
import { confirmDialog } from '@/features/ui/confirmStore';
import { useCalendarStore } from './store';

type Notify = (text: string, tone: 'success' | 'error', undo?: () => void) => void;

function splitNames(text: string): string[] {
  return text
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
}

export function CalendarSettings({ notify }: { notify: Notify }) {
  const { t } = useT();
  const preset = useCalendarStore((state) => state.preset);
  const custom = useCalendarStore((state) => state.custom);
  const [draft, setDraft] = useState<CustomCalendar>(custom);
  const [weekdays, setWeekdays] = useState(custom.weekdays.join(', '));
  const candidate: CustomCalendar = { ...draft, weekdays: splitNames(weekdays) };
  const valid = isCustomCalendar(candidate);
  const localDefault = () =>
    defaultCustom(
      (n) => t('calendar.settings.defaultMonth', { n }),
      (n) => t('calendar.settings.defaultDay', { n }),
    );

  const change = (next: Preset, base: CustomCalendar, text: string) => {
    const before = useCalendarStore.getState();
    before.setCalendar(next, base);
    notify(text, 'success', () => useCalendarStore.getState().restoreCalendar(before));
  };
  const choose = async (next: Preset) => {
    const { events, weather } = useCalendarStore.getState();
    if (
      events.length + weather.length > 0 &&
      !(await confirmDialog(t('calendar.settings.changeConfirm'), {
        confirmLabel: t('calendar.settings.change'),
      }))
    )
      return;
    const untouched = JSON.stringify(custom) === JSON.stringify(defaultCustom());
    const base = next === 'custom' && untouched ? localDefault() : custom;
    change(next, base, t('calendar.settings.changed'));
    setDraft(base);
    setWeekdays(base.weekdays.join(', '));
  };
  const setMonth = (index: number, patch: Partial<CustomCalendar['months'][number]>) =>
    setDraft({
      ...draft,
      months: draft.months.map((month, position) =>
        position === index ? { ...month, ...patch } : month,
      ),
    });

  return (
    <section className={panelClass('flex flex-col gap-3 p-4')}>
      <h2 className="panel-title">{t('calendar.settings.title')}</h2>
      <SelectField
        label={t('calendar.settings.calendar')}
        value={preset}
        onChange={(value) => void choose(value as Preset)}
      >
        {PRESETS.map((item) => (
          <option key={item} value={item}>
            {t(`calendar.presets.${item}`)}
          </option>
        ))}
      </SelectField>
      <p className="text-xs text-ink-400">{t('calendar.settings.help')}</p>
      {preset === 'custom' && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            change('custom', candidate, t('calendar.settings.saved'));
          }}
        >
          <h3 className="text-sm font-semibold text-ink-100">
            {t('calendar.settings.months')}
          </h3>
          <ol className="flex flex-col gap-2">
            {draft.months.map((month, index) => (
              <li
                key={index}
                className="grid grid-cols-[minmax(0,1fr)_5rem_auto] items-end gap-2"
              >
                <TextField
                  label={t('calendar.settings.monthName', { n: index + 1 })}
                  value={month.name}
                  maxLength={NAME_LIMIT}
                  onChange={(name) => setMonth(index, { name })}
                />
                <NumberField
                  label={t('calendar.settings.monthDays', { n: index + 1 })}
                  value={month.days}
                  min={1}
                  max={100}
                  onChange={(days) => setMonth(index, { days })}
                />
                <IconButton
                  variant="remove"
                  label={t('calendar.settings.removeMonth', { n: index + 1 })}
                  disabled={draft.months.length <= 1}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      months: draft.months.filter((_, position) => position !== index),
                    })
                  }
                >
                  <Trash2 size={16} aria-hidden="true" />
                </IconButton>
              </li>
            ))}
          </ol>
          <Button
            size="sm"
            className="self-start"
            disabled={draft.months.length >= MONTH_LIMIT}
            onClick={() =>
              setDraft({
                ...draft,
                months: [
                  ...draft.months,
                  {
                    name: t('calendar.settings.defaultMonth', {
                      n: draft.months.length + 1,
                    }),
                    days: 30,
                  },
                ],
              })
            }
          >
            <Plus size={16} aria-hidden="true" /> {t('calendar.settings.addMonth')}
          </Button>
          <TextField
            label={t('calendar.settings.weekdays')}
            value={weekdays}
            maxLength={WEEKDAY_LIMIT * (NAME_LIMIT + 2)}
            hint={t('calendar.settings.weekdaysHint')}
            onChange={setWeekdays}
          />
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
            <NumberField
              label={t('calendar.settings.moon')}
              value={Math.round(draft.moon)}
              min={0}
              max={100}
              hint={t('calendar.settings.moonHint')}
              onChange={(moon) => setDraft({ ...draft, moon })}
            />
            <TextField
              label={t('calendar.settings.suffix')}
              value={draft.suffix}
              maxLength={SUFFIX_LIMIT}
              placeholder="DR"
              onChange={(suffix) => setDraft({ ...draft, suffix })}
            />
          </div>
          {!valid && (
            <p role="alert" className="text-sm text-red-300">
              {t('calendar.settings.invalid')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={!valid}>
              {t('calendar.settings.save')}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                const base = localDefault();
                setDraft(base);
                setWeekdays(base.weekdays.join(', '));
              }}
            >
              <RotateCcw size={16} aria-hidden="true" /> {t('calendar.settings.restore')}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
