import { CloudSun, Route } from 'lucide-react';
import { useState } from 'react';
import { NumberField } from '@/features/character/fields';
import { CheckField, SelectField } from '@/features/dpr/Fields';
import { Button } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { formatDate } from './format';
import { type CalendarDef, type Climate, CLIMATES, fromAbsolute, season } from './model';
import { useCalendarStore } from './store';
import { WeatherSummary } from './WeatherSummary';
import {
  PACES,
  type Pace,
  rollWeather,
  TRAVEL_MODES,
  type TravelMode,
  travelPlan,
} from './world';

type Notify = (text: string, tone: 'success' | 'error') => void;

function number(value: number, locale: string, digits = 1): string {
  return value.toLocaleString(locale, { maximumFractionDigits: digits });
}

export function WeatherPanel({ def }: { def: CalendarDef }) {
  const { t } = useT();
  const day = useCalendarStore((state) => state.day);
  const climate = useCalendarStore((state) => state.climate);
  const weather = useCalendarStore((state) =>
    state.weather.find((item) => item.day === day),
  );
  const currentSeason = season(def, fromAbsolute(def, day));
  return (
    <section className={panelClass('flex flex-col gap-3 p-4')}>
      <h2 className="panel-title">{t('calendar.weather.title')}</h2>
      <SelectField
        label={t('calendar.weather.climate')}
        value={climate}
        onChange={(value) => useCalendarStore.getState().setClimate(value as Climate)}
      >
        {CLIMATES.map((item) => (
          <option key={item} value={item}>
            {t(`calendar.climates.${item}`)}
          </option>
        ))}
      </SelectField>
      <p className="text-sm text-ink-300">
        {t('calendar.weather.season', { season: t(`calendar.seasons.${currentSeason}`) })}
      </p>
      {weather ? (
        <WeatherSummary weather={weather} />
      ) : (
        <p className="text-sm text-ink-300">{t('calendar.weather.none')}</p>
      )}
      <Button
        className="self-start"
        onClick={() =>
          useCalendarStore.getState().setWeather(rollWeather(day, climate, currentSeason))
        }
      >
        <CloudSun size={16} aria-hidden="true" />{' '}
        {weather ? t('calendar.weather.reroll') : t('calendar.weather.roll')}
      </Button>
    </section>
  );
}

export function TravelPanel({ notify }: { notify: Notify }) {
  const { t, locale } = useT();
  const [distance, setDistance] = useState(60);
  const [mode, setMode] = useState<TravelMode>('foot');
  const [pace, setPace] = useState<Pace>('normal');
  const [hours, setHours] = useState(8);
  const [travelers, setTravelers] = useState(4);
  const [difficult, setDifficult] = useState(false);
  const [hot, setHot] = useState(false);
  const plan = travelPlan({ distance, mode, pace, hours, difficult, travelers, hot });
  const days = Math.floor(plan.elapsed / 1440);
  const rest = plan.elapsed % 1440;

  const start = () => {
    const store = useCalendarStore.getState();
    const title = t('calendar.travel.eventTitle', {
      distance,
      mode: t(`calendar.travel.modes.${mode}`),
    });
    const added = store.addEvent({
      day: store.day,
      title,
      kind: 'travel',
      note: t('calendar.travel.eventNote', {
        days: plan.days,
        food: plan.food,
        water: plan.water,
      }),
    });
    store.advance(plan.elapsed);
    if (added) notify(t('calendar.travel.started', { title }), 'success');
    else notify(t('calendar.travel.startedFull'), 'error');
  };

  return (
    <section className={panelClass('flex flex-col gap-3 p-4')}>
      <h2 className="panel-title">{t('calendar.travel.title')}</h2>
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]">
        <NumberField
          label={t('calendar.travel.distance')}
          value={distance}
          min={1}
          max={10000}
          onChange={setDistance}
        />
        <SelectField
          label={t('calendar.travel.mode')}
          value={mode}
          onChange={(value) => {
            const next = value as TravelMode;
            setMode(next);
            setHours(next === 'foot' ? 8 : 24);
          }}
        >
          {TRAVEL_MODES.map((item) => (
            <option key={item} value={item}>
              {t(`calendar.travel.modes.${item}`)}
            </option>
          ))}
        </SelectField>
        {mode === 'foot' && (
          <div className="col-span-full">
            <SelectField
              label={t('calendar.travel.pace')}
              value={pace}
              onChange={(value) => setPace(value as Pace)}
            >
              {Object.keys(PACES).map((item) => (
                <option key={item} value={item}>
                  {t(`calendar.travel.paces.${item}`)}
                </option>
              ))}
            </SelectField>
          </div>
        )}
        <NumberField
          key={mode === 'foot' ? 'foot' : 'vehicle'}
          label={t('calendar.travel.hours')}
          value={hours}
          min={1}
          max={24}
          onChange={setHours}
        />
        <NumberField
          label={t('calendar.travel.travelers')}
          value={travelers}
          min={1}
          max={100}
          onChange={setTravelers}
        />
      </div>
      <CheckField
        label={t('calendar.travel.difficult')}
        checked={difficult}
        onChange={setDifficult}
      />
      <CheckField label={t('calendar.travel.hot')} checked={hot} onChange={setHot} />
      <dl className="grid grid-cols-1 gap-x-3 gap-y-1 text-sm xs:grid-cols-[auto_minmax(0,1fr)]">
        <dt className="text-ink-400">{t('calendar.travel.speed')}</dt>
        <dd className="text-ink-100">
          {t('calendar.travel.speedValue', {
            hourly: number(plan.hourly, locale),
            daily: number(plan.daily, locale),
            hours: plan.hourly,
            days: plan.daily,
          })}
        </dd>
        <dt className="text-ink-400">{t('calendar.travel.duration')}</dt>
        <dd className="text-ink-100">
          {t('calendar.travel.durationValue', {
            hours: number(plan.hours, locale),
            days: plan.days,
          })}
        </dd>
        <dt className="text-ink-400">{t('calendar.travel.arrival')}</dt>
        <dd className="text-ink-100">
          {t('calendar.travel.arrivalValue', {
            days,
            hours: Math.floor(rest / 60),
            minutes: rest % 60,
          })}
        </dd>
        <dt className="text-ink-400">{t('calendar.travel.supplies')}</dt>
        <dd className="text-ink-100">
          {t('calendar.travel.suppliesValue', { food: plan.food, water: plan.water })}
        </dd>
      </dl>
      {plan.forcedDc !== null && (
        <p role="note" className="notice notice-warning text-sm">
          {t('calendar.travel.forced', { dc: plan.forcedDc })}
        </p>
      )}
      <Button className="self-start" onClick={start}>
        <Route size={16} aria-hidden="true" /> {t('calendar.travel.start')}
      </Button>
    </section>
  );
}

export function UpcomingPanel({
  def,
  onSelect,
}: {
  def: CalendarDef;
  onSelect: (day: number) => void;
}) {
  const { t, locale } = useT();
  const today = useCalendarStore((state) => state.day);
  const events = useCalendarStore((state) => state.events);
  const sorted = [...events].sort((a, b) => a.day - b.day);
  const upcoming = sorted.filter((event) => event.day >= today).slice(0, 8);
  const past = sorted
    .filter((event) => event.day < today)
    .reverse()
    .slice(0, 20);
  const item = (event: (typeof events)[number]) => (
    <li key={event.id}>
      <button
        type="button"
        className="flex w-full flex-col rounded-md px-2 py-1.5 text-left hover:bg-ink-800"
        onClick={() => onSelect(event.day)}
      >
        <span className="font-semibold text-ink-100">{event.title}</span>
        <span className="text-xs text-ink-400">
          {t('calendar.upcoming.meta', {
            date: formatDate(def, fromAbsolute(def, event.day), locale),
            kind: t(`calendar.kinds.${event.kind}`),
          })}
        </span>
      </button>
    </li>
  );
  return (
    <section className={panelClass('flex flex-col gap-3 p-4')}>
      <h2 className="panel-title">{t('calendar.upcoming.title')}</h2>
      {upcoming.length ? (
        <ul className="flex flex-col gap-1 text-sm">{upcoming.map(item)}</ul>
      ) : (
        <p className="text-sm text-ink-300">{t('calendar.upcoming.none')}</p>
      )}
      {past.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-ink-200">
            {t('calendar.upcoming.past', { count: past.length })}
          </summary>
          <ul className="mt-2 flex flex-col gap-1">{past.map(item)}</ul>
        </details>
      )}
    </section>
  );
}
