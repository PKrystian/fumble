import { RotateCcw, Undo2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { CalendarSettings } from './CalendarSettings';
import { calendarDef, fromAbsolute, type View } from './model';
import { MonthView } from './MonthView';
import { TravelPanel, UpcomingPanel, WeatherPanel } from './SidePanels';
import { useCalendarStore } from './store';
import { TodayPanel } from './TodayPanel';

type Message = {
  text: string;
  tone: 'success' | 'error';
  undo?: (() => void) | undefined;
};

export function CalendarPage() {
  const { t, locale } = useT();
  useSeo(t('calendar.title'), t('calendar.seoDescription'));
  const preset = useCalendarStore((state) => state.preset);
  const custom = useCalendarStore((state) => state.custom);
  const today = useCalendarStore((state) => state.day);
  const def = useMemo(
    () => calendarDef(preset, custom, locale),
    [preset, custom, locale],
  );
  const [selected, setSelected] = useState<{ key: string; day: number } | null>(null);
  const [view, setView] = useState<{ key: string; view: View } | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const key = JSON.stringify([preset, custom]);
  const day = selected?.key === key ? selected.day : today;
  const date = fromAbsolute(def, day);
  const shown = view?.key === key ? view.view : { year: date.year, month: date.month };
  const notify = (text: string, tone: Message['tone'], undo?: () => void) =>
    setMessage({ text, tone, undo });

  const select = (absolute: number) => {
    const target = fromAbsolute(def, absolute);
    setSelected({ key, day: absolute });
    setView({ key, view: { year: target.year, month: target.month } });
  };

  const reset = async () => {
    if (
      !(await confirmDialog(t('calendar.resetConfirm'), {
        tone: 'danger',
        confirmLabel: t('calendar.reset'),
        initialFocus: 'cancel',
      }))
    )
      return;
    useCalendarStore.getState().reset();
    setSelected(null);
    setView(null);
    setMessage(null);
  };

  return (
    <div className="page-shell page-shell-wide">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4 sm:mb-8">
        <div className="min-w-0">
          <h1 className="page-title">{t('calendar.title')}</h1>
          <p className="page-description">{t('calendar.description')}</p>
        </div>
        <Button className="w-full sm:w-auto" onClick={() => void reset()}>
          <RotateCcw size={16} aria-hidden="true" /> {t('calendar.reset')}
        </Button>
      </header>
      {message && (
        <div
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={`notice ${message.tone === 'error' ? 'notice-error' : 'notice-success'} mb-6 flex flex-wrap items-center justify-between gap-3`}
        >
          <span>{message.text}</span>
          {message.undo && (
            <Button
              size="sm"
              onClick={() => {
                message.undo?.();
                notify(t('calendar.settings.restored'), 'success');
              }}
            >
              <Undo2 size={16} aria-hidden="true" /> {t('calendar.settings.undo')}
            </Button>
          )}
        </div>
      )}
      <div className="grid items-start gap-6 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="flex min-w-0 flex-col gap-6">
          <TodayPanel key={key} def={def} />
          <MonthView
            def={def}
            view={shown}
            onView={(next) => setView({ key, view: next })}
            selected={day}
            onSelect={(absolute) => setSelected({ key, day: absolute })}
            onMove={select}
            notify={notify}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <UpcomingPanel def={def} onSelect={select} />
          <WeatherPanel def={def} />
          <TravelPanel notify={notify} />
          <CalendarSettings key={preset} notify={notify} />
        </div>
      </div>
    </div>
  );
}
