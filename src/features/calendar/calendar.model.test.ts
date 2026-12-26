import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDate, formatTime, parseTime, timeValue, weekdayLabel } from './format';
import {
  CALENDAR_KEY,
  CALENDAR_VERSION,
  type CalendarData,
  calendarDef,
  type CalendarEvent,
  daysBeforeYear,
  defaultCalendar,
  defaultCustom,
  EVENT_LIMIT,
  fromAbsolute,
  isCalendarBackup,
  isCalendarData,
  MAX_YEAR,
  migrateCalendar,
  monthLength,
  moonPhase,
  remap,
  season,
  shiftView,
  startDay,
  toAbsolute,
  WEATHER_LIMIT,
  weekday,
  yearLength,
} from './model';
import { useCalendarStore } from './store';
import {
  formatTemperature,
  randomRoll,
  rollWeather,
  temperatureTier,
  travelPlan,
  type TravelInput,
} from './world';

const harptos = calendarDef('harptos', defaultCustom(), 'en');
const galifar = calendarDef('galifar', defaultCustom(), 'en');
const gregorian = calendarDef('gregorian', defaultCustom(), 'en');
const custom = calendarDef(
  'custom',
  { months: [{ name: 'Frost', days: 40 }], weekdays: [], moon: 0, suffix: 'AF' },
  'en',
);

describe('calendar math', () => {
  it('knows the length of years and months', () => {
    expect(yearLength(harptos, 1491)).toBe(365);
    expect(yearLength(harptos, 1492)).toBe(366);
    expect(yearLength(galifar, 998)).toBe(336);
    expect(yearLength(gregorian, 2024)).toBe(366);
    expect(yearLength(gregorian, 2023)).toBe(365);
    expect(yearLength(gregorian, 1900)).toBe(365);
    expect(yearLength(gregorian, 2000)).toBe(366);
    expect(yearLength(harptos, 1500)).toBe(366);
    expect(monthLength(harptos, 1491, 10)).toBe(0);
    expect(monthLength(harptos, 1492, 10)).toBe(1);
    expect(daysBeforeYear(harptos, 1)).toBe(0);
    expect(daysBeforeYear(harptos, 6)).toBe(365 * 5 + 1);
  });

  it('converts between absolute days and dates', () => {
    for (const def of [harptos, galifar, gregorian, custom]) {
      for (const absolute of [0, 1, 364, 365, 1460, 1461, 545_000]) {
        const date = fromAbsolute(def, absolute);
        expect(toAbsolute(def, date.year, date.month, date.day)).toBe(absolute);
      }
    }
    expect(fromAbsolute(harptos, startDay())).toEqual({
      year: 1492,
      month: 0,
      day: 1,
      dayOfYear: 0,
    });
    const shieldmeet = toAbsolute(harptos, 1492, 10, 1);
    expect(fromAbsolute(harptos, shieldmeet)).toMatchObject({ month: 10, day: 1 });
    expect(fromAbsolute(harptos, toAbsolute(harptos, 1491, 10, 1))).toMatchObject({
      month: 11,
      day: 1,
    });
    expect(fromAbsolute(gregorian, toAbsolute(gregorian, 2024, 1, 29))).toMatchObject({
      month: 1,
      day: 29,
    });
    expect(fromAbsolute(gregorian, toAbsolute(gregorian, 2023, 1, 29))).toMatchObject({
      month: 1,
      day: 28,
    });
    expect(toAbsolute(harptos, 0, -1, 0)).toBe(0);
    expect(
      fromAbsolute(harptos, toAbsolute(harptos, MAX_YEAR + 5, 99, 99)),
    ).toMatchObject({
      year: MAX_YEAR,
      month: 17,
      day: 30,
    });
  });

  it('keeps the year and day of the year when switching calendars', () => {
    const day = toAbsolute(harptos, 1492, 17, 30);
    expect(fromAbsolute(galifar, remap(day, harptos, galifar))).toEqual({
      year: 1492,
      month: 11,
      day: 28,
      dayOfYear: 335,
    });
    expect(
      fromAbsolute(harptos, remap(toAbsolute(galifar, 998, 2, 3), galifar, harptos)),
    ).toMatchObject({
      year: 998,
      dayOfYear: 58,
    });
  });

  it('gives real weekdays in the Gregorian calendar', () => {
    for (const [year, month, day] of [
      [1900, 1, 28],
      [1900, 2, 1],
      [2000, 1, 29],
      [2024, 1, 29],
      [2026, 11, 24],
    ] as const) {
      const absolute = toAbsolute(gregorian, year, month, day);
      const real = new Date(Date.UTC(year, month, day)).getUTCDay();
      expect(weekday(gregorian, absolute)).toBe((real + 6) % 7);
      expect(fromAbsolute(gregorian, absolute)).toMatchObject({ year, month, day });
    }
  });

  it('keeps the dates of calendars saved before the century rule', () => {
    const oldDay = (year: number, dayOfYear: number) =>
      365 * (year - 1) + Math.floor((year - 1) / 4) + dayOfYear;
    const data: CalendarData = {
      ...defaultCalendar(),
      preset: 'gregorian',
      day: oldDay(2026, 357),
      events: [
        { id: 'a', day: oldDay(1900, 59), title: 'x', note: '', kind: 'event' },
        { id: 'b', day: oldDay(1900, 365), title: 'y', note: '', kind: 'event' },
      ],
    };
    const moved = migrateCalendar(data, 1) as CalendarData;
    expect(fromAbsolute(gregorian, moved.day)).toMatchObject({
      year: 2026,
      month: 11,
      day: 24,
    });
    expect(fromAbsolute(gregorian, moved.events[0]!.day)).toMatchObject({
      year: 1900,
      month: 1,
      day: 28,
    });
    expect(fromAbsolute(gregorian, moved.events[1]!.day)).toMatchObject({
      year: 1900,
      month: 11,
      day: 31,
    });
    expect(migrateCalendar(data, CALENDAR_VERSION)).toBe(data);
    const harptosData = defaultCalendar();
    expect(migrateCalendar(harptosData, 1)).toBe(harptosData);
    expect(isCalendarBackup({ version: 1, state: data })).toBe(true);
  });

  it('finds weekdays, seasons, and moon phases', () => {
    expect(weekday(harptos, toAbsolute(harptos, 1492, 0, 11))).toBe(0);
    expect(weekday(harptos, toAbsolute(harptos, 1492, 1, 1))).toBeNull();
    expect(weekday(galifar, toAbsolute(galifar, 998, 3, 9))).toBe(1);
    expect(weekday(gregorian, 8)).toBe(1);
    expect(weekday(custom, 8)).toBeNull();
    expect(season(harptos, fromAbsolute(harptos, toAbsolute(harptos, 1492, 0, 1)))).toBe(
      'winter',
    );
    expect(season(harptos, fromAbsolute(harptos, toAbsolute(harptos, 1492, 4, 1)))).toBe(
      'spring',
    );
    expect(season(harptos, fromAbsolute(harptos, toAbsolute(harptos, 1492, 8, 1)))).toBe(
      'summer',
    );
    expect(season(harptos, fromAbsolute(harptos, toAbsolute(harptos, 1492, 14, 1)))).toBe(
      'autumn',
    );
    expect(
      season(harptos, fromAbsolute(harptos, toAbsolute(harptos, 1492, 17, 30))),
    ).toBe('winter');
    expect(moonPhase(galifar, 10)).toBeNull();
    expect(moonPhase(gregorian, 10)).toBe('new');
    expect(moonPhase(gregorian, 25)).toBe('full');
    expect(moonPhase(gregorian, 0)).toBe('waningGibbous');
    expect(moonPhase(gregorian, toAbsolute(gregorian, 2026, 11, 24))).toBe('full');
  });

  it('moves the month view and skips missing leap days', () => {
    expect(shiftView(harptos, { year: 1492, month: 17 }, 1)).toEqual({
      year: 1493,
      month: 0,
    });
    expect(shiftView(harptos, { year: 1492, month: 0 }, -1)).toEqual({
      year: 1491,
      month: 17,
    });
    expect(shiftView(harptos, { year: 1491, month: 9 }, 1)).toEqual({
      year: 1491,
      month: 11,
    });
    expect(shiftView(harptos, { year: 1492, month: 9 }, 1)).toEqual({
      year: 1492,
      month: 10,
    });
    expect(shiftView(harptos, { year: 1, month: 0 }, -1)).toEqual({ year: 1, month: 0 });
    expect(shiftView(harptos, { year: MAX_YEAR, month: 17 }, 1)).toEqual({
      year: MAX_YEAR,
      month: 17,
    });
  });

  it('builds localized Gregorian and custom calendars', () => {
    const polish = calendarDef('gregorian', defaultCustom(), 'pl');
    expect(polish.months[0]!.name).toBe('styczeń');
    expect(polish.weekdays[0]).toBe('poniedziałek');
    expect(
      defaultCustom(
        (n) => `M${n}`,
        (n) => `D${n}`,
      ),
    ).toMatchObject({
      months: expect.arrayContaining([{ name: 'M12', days: 30 }]),
      weekdays: expect.arrayContaining(['D7']),
    });
  });
});

describe('formatting', () => {
  it('formats dates, times, and weekdays', () => {
    const t = (key: string, values?: Record<string, string | number>) =>
      `${key}:${values?.n}`;
    expect(formatDate(harptos, fromAbsolute(harptos, startDay() + 2), 'en')).toBe(
      '3 Hammer 1492 DR',
    );
    expect(
      formatDate(harptos, fromAbsolute(harptos, toAbsolute(harptos, 1492, 1, 1)), 'en'),
    ).toBe('Midwinter 1492 DR');
    const leap = fromAbsolute(gregorian, toAbsolute(gregorian, 1492, 1, 29));
    expect(formatDate(gregorian, leap, 'en')).toBe('February 29 1492');
    expect(formatDate(calendarDef('gregorian', defaultCustom(), 'pl'), leap, 'pl')).toBe(
      '29 lutego 1492',
    );
    expect(formatDate(custom, fromAbsolute(custom, 3), 'en')).toBe('4 Frost 1 AF');
    expect(formatDate(galifar, fromAbsolute(galifar, 0), 'en')).toBe('1 Zarantyr 1 YK');
    expect(formatTime(14 * 60 + 5, 'en')).toBe('2:05 PM');
    expect(formatTime(14 * 60 + 5, 'pl')).toBe('14:05');
    expect(parseTime('7:30')).toBe(450);
    expect(parseTime('24:00')).toBeNull();
    expect(parseTime('12:60')).toBeNull();
    expect(parseTime('noon')).toBeNull();
    expect(timeValue(450)).toBe('07:30');
    expect(weekdayLabel(harptos, 2, t)).toBe('calendar.tenday:3');
    expect(weekdayLabel(galifar, 2, t)).toBe('Zol');
  });
});

describe('weather and travel', () => {
  const sequence = (...values: number[]) => {
    const queue = [...values];
    return () => queue.shift()!;
  };

  it('rolls weather from the d20 tables', () => {
    expect(rollWeather(5, 'temperate', 'summer', sequence(3, 5, 5))).toEqual({
      day: 5,
      climate: 'temperate',
      temperature: 24,
      wind: 'calm',
      precipitation: 'none',
    });
    expect(rollWeather(5, 'arctic', 'winter', sequence(16, 2, 14, 15))).toMatchObject({
      temperature: -40,
      wind: 'light',
      precipitation: 'light',
    });
    expect(rollWeather(5, 'desert', 'summer', sequence(19, 3, 20, 20))).toMatchObject({
      temperature: 58,
      wind: 'strong',
      precipitation: 'heavy',
    });
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    expect(randomRoll(20)).toBe(20);
    expect(rollWeather(1, 'tropical', 'spring').wind).toBe('strong');
    vi.restoreAllMocks();
  });

  it('describes temperatures', () => {
    expect([-30, -5, 5, 15, 25, 35, 40].map(temperatureTier)).toEqual([
      'extremeCold',
      'freezing',
      'cold',
      'mild',
      'warm',
      'hot',
      'extremeHeat',
    ]);
    expect(formatTemperature(20, 'pl')).toBe('20 °C');
    expect(formatTemperature(20, 'en')).toBe('68 °F');
  });

  it('plans journeys', () => {
    const base: TravelInput = {
      distance: 50,
      mode: 'foot',
      pace: 'normal',
      hours: 8,
      difficult: false,
      travelers: 4,
      hot: false,
    };
    expect(travelPlan(base)).toEqual({
      hourly: 3,
      daily: 24,
      hours: 50 / 3,
      days: 3,
      elapsed: 2 * 1440 + 40,
      forcedDc: null,
      food: 12,
      water: 12,
    });
    expect(travelPlan({ ...base, distance: 48 }).elapsed).toBe(1440 + 480);
    expect(travelPlan({ ...base, distance: 0 })).toMatchObject({ days: 0, elapsed: 0 });
    expect(travelPlan({ ...base, pace: 'fast', hours: 10, hot: true })).toMatchObject({
      hourly: 3.75,
      forcedDc: 12,
      water: 16,
    });
    expect(travelPlan({ ...base, difficult: true, pace: 'slow' }).hourly).toBe(1.125);
    expect(
      travelPlan({ ...base, mode: 'airship', hours: 24, distance: 400 }),
    ).toMatchObject({
      hourly: 8,
      days: 3,
      forcedDc: null,
    });
  });
});

describe('stored data', () => {
  it('validates calendars and backups', () => {
    const data = defaultCalendar();
    const event: CalendarEvent = {
      id: 'a',
      day: 1,
      title: 'Fair',
      note: '',
      kind: 'event',
    };
    expect(
      isCalendarData({
        ...data,
        events: [event],
        weather: [rollWeather(1, 'temperate', 'summer')],
      }),
    ).toBe(true);
    expect(isCalendarBackup({ version: CALENDAR_VERSION, state: data })).toBe(true);
    expect(isCalendarBackup({ version: 9, state: data })).toBe(false);
    expect(isCalendarBackup(null)).toBe(false);
    const variants: unknown[] = [
      null,
      { ...data, preset: 'x' },
      { ...data, day: -1 },
      { ...data, minute: 1440 },
      { ...data, climate: 'x' },
      { ...data, events: 'x' },
      { ...data, events: Array.from({ length: EVENT_LIMIT + 1 }, () => event) },
      { ...data, events: [{ ...event, id: '' }] },
      { ...data, events: [{ ...event, title: ' ' }] },
      { ...data, events: [{ ...event, kind: 'x' }] },
      { ...data, events: [{ ...event, note: 1 }] },
      { ...data, events: [null] },
      { ...data, weather: 'x' },
      {
        ...data,
        weather: [
          {
            day: 1,
            climate: 'temperate',
            temperature: 1.5,
            wind: 'calm',
            precipitation: 'none',
          },
        ],
      },
      {
        ...data,
        weather: [
          { day: 1, climate: 'x', temperature: 1, wind: 'calm', precipitation: 'none' },
        ],
      },
      {
        ...data,
        weather: [
          { day: 1, climate: 'arctic', temperature: 1, wind: 'x', precipitation: 'none' },
        ],
      },
      {
        ...data,
        weather: [
          { day: 1, climate: 'arctic', temperature: 1, wind: 'calm', precipitation: 'x' },
        ],
      },
      {
        ...data,
        weather: Array.from({ length: WEATHER_LIMIT + 1 }, () => ({
          day: 1,
          climate: 'arctic',
          temperature: 1,
          wind: 'calm',
          precipitation: 'none',
        })),
      },
      { ...data, custom: null },
      { ...data, custom: { ...data.custom, months: [] } },
      { ...data, custom: { ...data.custom, months: [{ name: '', days: 30 }] } },
      { ...data, custom: { ...data.custom, months: [{ name: 'A', days: 101 }] } },
      { ...data, custom: { ...data.custom, months: [null] } },
      { ...data, custom: { ...data.custom, months: 'x' } },
      { ...data, custom: { ...data.custom, weekdays: [''] } },
      { ...data, custom: { ...data.custom, weekdays: 'x' } },
      {
        ...data,
        custom: { ...data.custom, weekdays: Array.from({ length: 21 }, () => 'a') },
      },
      { ...data, custom: { ...data.custom, moon: -1 } },
      { ...data, custom: { ...data.custom, moon: '1' } },
      { ...data, custom: { ...data.custom, suffix: 'x'.repeat(13) } },
    ];
    for (const variant of variants) expect(isCalendarData(variant)).toBe(false);
  });
});

describe('store', () => {
  const state = () => useCalendarStore.getState();

  beforeEach(() => {
    localStorage.clear();
    state().reset();
  });

  it('moves through time within the calendar', () => {
    state().advance(90);
    expect(state()).toMatchObject({ day: startDay(), minute: 8 * 60 + 90 });
    state().advance(-24 * 60);
    expect(state()).toMatchObject({ day: startDay() - 1, minute: 8 * 60 + 90 });
    state().advance(-1e12);
    expect(state()).toMatchObject({ day: 0, minute: 0 });
    state().advance(1e12);
    expect(fromAbsolute(harptos, state().day)).toMatchObject({
      year: MAX_YEAR,
      month: 17,
      day: 30,
    });
    expect(state().minute).toBe(1439);
    state().setMoment(-5, 5000);
    expect(state()).toMatchObject({ day: 0, minute: 1439 });
    state().setMoment(1e12, -1);
    expect(state()).toMatchObject({ minute: 0 });
    expect(fromAbsolute(harptos, state().day).year).toBe(MAX_YEAR);
    state().setClimate('desert');
    expect(state().climate).toBe('desert');
  });

  it('keeps events and weather when the calendar changes', () => {
    const day = toAbsolute(harptos, 1492, 17, 30);
    state().setMoment(day, 0);
    expect(state().addEvent({ day, title: 'Feast', note: '', kind: 'event' })).toBe(true);
    const id = state().events[0]!.id;
    state().updateEvent(id, { title: 'Great Feast' });
    state().updateEvent('missing', { title: 'x' });
    state().setWeather(rollWeather(day, 'temperate', 'winter'));
    state().setWeather(rollWeather(day - 1, 'temperate', 'winter'));
    state().setWeather({ ...rollWeather(day, 'temperate', 'winter'), climate: 'arctic' });
    expect(state().weather.map((item) => [item.day, item.climate])).toEqual([
      [day - 1, 'temperate'],
      [day, 'arctic'],
    ]);
    state().setCalendar('galifar', state().custom);
    expect(fromAbsolute(galifar, state().day)).toMatchObject({
      year: 1492,
      month: 11,
      day: 28,
    });
    expect(state().events[0]).toMatchObject({ title: 'Great Feast', day: state().day });
    expect(state().weather).toEqual([
      expect.objectContaining({ day: state().day, climate: 'arctic' }),
    ]);
    state().removeWeather(state().day);
    expect(state().weather).toHaveLength(0);
    state().removeEvent(id);
    expect(state().events).toHaveLength(0);
  });

  it('limits events and weather', () => {
    useCalendarStore.setState({
      events: Array.from({ length: EVENT_LIMIT }, (_, index) => ({
        id: `e${index}`,
        day: 1,
        title: 'x',
        note: '',
        kind: 'event' as const,
      })),
      weather: Array.from({ length: WEATHER_LIMIT }, (_, index) =>
        rollWeather(index, 'temperate', 'summer'),
      ),
    });
    expect(state().addEvent({ day: 1, title: 'y', note: '', kind: 'event' })).toBe(false);
    state().setWeather(rollWeather(5000, 'temperate', 'summer'));
    expect(state().weather).toHaveLength(WEATHER_LIMIT);
    expect(state().weather[0]!.day).toBe(1);
  });

  it('restores valid stored data only and follows other tabs', async () => {
    const data: CalendarData = { ...defaultCalendar(), minute: 600 };
    localStorage.setItem(
      CALENDAR_KEY,
      JSON.stringify({ state: data, version: CALENDAR_VERSION }),
    );
    await useCalendarStore.persist.rehydrate();
    expect(state().minute).toBe(600);
    localStorage.setItem(
      CALENDAR_KEY,
      JSON.stringify({ state: { day: 'x' }, version: 1 }),
    );
    await useCalendarStore.persist.rehydrate();
    expect(state().minute).toBe(600);
    const rehydrate = vi.spyOn(useCalendarStore.persist, 'rehydrate');
    window.dispatchEvent(new StorageEvent('storage', { key: CALENDAR_KEY }));
    expect(rehydrate).toHaveBeenCalled();
  });
});

describe('Polish calendar names', () => {
  it('translates the festivals of Harptos and keeps the lengths', () => {
    const en = calendarDef('harptos', defaultCustom(), 'en');
    const pl = calendarDef('harptos', defaultCustom(), 'pl');
    expect(pl.months.map((entry) => entry.days)).toEqual(
      en.months.map((entry) => entry.days),
    );
    expect(pl.months.map((entry) => entry.name)).toContain('Spotkanie Tarcz');
    expect(pl.months.map((entry) => entry.name)).not.toContain('Shieldmeet');
  });
});
