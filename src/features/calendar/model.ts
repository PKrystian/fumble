export const CALENDAR_KEY = 'fumble-calendar';
export const CALENDAR_VERSION = 2;
export const EVENT_LIMIT = 500;
export const WEATHER_LIMIT = 400;
export const TITLE_LIMIT = 120;
export const NOTE_LIMIT = 2000;
export const NAME_LIMIT = 40;
export const SUFFIX_LIMIT = 12;
export const MONTH_LIMIT = 30;
export const WEEKDAY_LIMIT = 20;
export const MAX_YEAR = 99999;
export const DAY_MINUTES = 1440;

export const PRESETS = ['harptos', 'galifar', 'gregorian', 'custom'] as const;
export const EVENT_KINDS = ['event', 'session', 'deadline', 'travel'] as const;
export const CLIMATES = [
  'temperate',
  'arctic',
  'mountain',
  'desert',
  'tropical',
] as const;
export const WINDS = ['calm', 'light', 'strong'] as const;
export const PRECIPITATIONS = ['none', 'light', 'heavy'] as const;
export const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const;
export const MOON_PHASES = [
  'new',
  'waxingCrescent',
  'firstQuarter',
  'waxingGibbous',
  'full',
  'waningGibbous',
  'lastQuarter',
  'waningCrescent',
] as const;

export type Preset = (typeof PRESETS)[number];
export type EventKind = (typeof EVENT_KINDS)[number];
export type Climate = (typeof CLIMATES)[number];
export type Wind = (typeof WINDS)[number];
export type Precipitation = (typeof PRECIPITATIONS)[number];
export type Season = (typeof SEASONS)[number];
export type MoonPhase = (typeof MOON_PHASES)[number];

export interface MonthDef {
  name: string;
  days: number;
  festival?: boolean;
  leap?: boolean;
}

export interface CalendarDef {
  preset: Preset;
  months: MonthDef[];
  weekdays: string[];
  weekdaysShort?: string[];
  weekMode: 'month' | 'continuous';
  moon: number;
  firstNewMoon?: number;
  suffix: string;
}

export interface CustomCalendar {
  months: { name: string; days: number }[];
  weekdays: string[];
  moon: number;
  suffix: string;
}

export interface CalendarEvent {
  id: string;
  day: number;
  title: string;
  note: string;
  kind: EventKind;
}

export interface WeatherDay {
  day: number;
  climate: Climate;
  temperature: number;
  wind: Wind;
  precipitation: Precipitation;
}

export interface CalendarData {
  preset: Preset;
  custom: CustomCalendar;
  day: number;
  minute: number;
  climate: Climate;
  events: CalendarEvent[];
  weather: WeatherDay[];
}

export interface CalendarDate {
  year: number;
  month: number;
  day: number;
  dayOfYear: number;
}

const festival = (name: string, leap = false): MonthDef => ({
  name,
  days: leap ? 0 : 1,
  festival: true,
  ...(leap ? { leap: true } : {}),
});
const month = (name: string, days: number): MonthDef => ({ name, days });

const HARPTOS: CalendarDef = {
  preset: 'harptos',
  months: [
    month('Hammer', 30),
    festival('Midwinter'),
    month('Alturiak', 30),
    month('Ches', 30),
    month('Tarsakh', 30),
    festival('Greengrass'),
    month('Mirtul', 30),
    month('Kythorn', 30),
    month('Flamerule', 30),
    festival('Midsummer'),
    festival('Shieldmeet', true),
    month('Eleasis', 30),
    month('Eleint', 30),
    festival('Highharvestide'),
    month('Marpenoth', 30),
    month('Uktar', 30),
    festival('Feast of the Moon'),
    month('Nightal', 30),
  ],
  weekdays: Array.from({ length: 10 }, (_, index) => String(index + 1)),
  weekMode: 'month',
  moon: 30.4375,
  suffix: 'DR',
};

const FESTIVALS_PL: Readonly<Record<string, string>> = {
  Midwinter: 'Środek zimy',
  Greengrass: 'Zielone Święto',
  Midsummer: 'Środek lata',
  Shieldmeet: 'Spotkanie Tarcz',
  Highharvestide: 'Wysokie Żniwa',
  'Feast of the Moon': 'Święto Księżyca',
};

const HARPTOS_PL: CalendarDef = {
  ...HARPTOS,
  months: HARPTOS.months.map((entry) => ({
    ...entry,
    name: FESTIVALS_PL[entry.name] ?? entry.name,
  })),
};

const GALIFAR: CalendarDef = {
  preset: 'galifar',
  months: [
    'Zarantyr',
    'Olarune',
    'Therendor',
    'Eyre',
    'Dravago',
    'Nymm',
    'Lharvion',
    'Barrakas',
    'Rhaan',
    'Sypheros',
    'Aryth',
    'Vult',
  ].map((name) => month(name, 28)),
  weekdays: ['Sul', 'Mol', 'Zol', 'Wir', 'Zor', 'Far', 'Sar'],
  weekMode: 'month',
  moon: 0,
  suffix: 'YK',
};

const GREGORIAN_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function gregorian(locale: string): CalendarDef {
  const monthName = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  const weekdayNames = (weekday: 'long' | 'short') => {
    const format = new Intl.DateTimeFormat(locale, { weekday, timeZone: 'UTC' });
    return Array.from({ length: 7 }, (_, index) =>
      format.format(Date.UTC(2024, 0, 1 + index)),
    );
  };
  return {
    preset: 'gregorian',
    months: GREGORIAN_DAYS.map((days, index) => ({
      name: monthName.format(Date.UTC(2000, index, 1)),
      days,
      ...(index === 1 ? { leap: true } : {}),
    })),
    weekdays: weekdayNames('long'),
    weekdaysShort: weekdayNames('short'),
    weekMode: 'continuous',
    moon: 29.530589,
    firstNewMoon: 9.98,
    suffix: '',
  };
}

export function defaultCustom(
  monthName = (n: number) => `Month ${n}`,
  dayName = (n: number) => `Day ${n}`,
): CustomCalendar {
  return {
    months: Array.from({ length: 12 }, (_, index) => ({
      name: monthName(index + 1),
      days: 30,
    })),
    weekdays: Array.from({ length: 7 }, (_, index) => dayName(index + 1)),
    moon: 28,
    suffix: '',
  };
}

export function calendarDef(
  preset: Preset,
  custom: CustomCalendar,
  locale: string,
): CalendarDef {
  if (preset === 'harptos') return locale === 'pl' ? HARPTOS_PL : HARPTOS;
  if (preset === 'galifar') return GALIFAR;
  if (preset === 'gregorian') return gregorian(locale);
  return {
    preset,
    months: custom.months.map(({ name, days }) => ({ name, days })),
    weekdays: custom.weekdays,
    weekMode: 'continuous',
    moon: custom.moon,
    suffix: custom.suffix,
  };
}

type LeapRule = 'fourth' | 'gregorian';

function leapRule(def: CalendarDef): LeapRule {
  return def.preset === 'gregorian' ? 'gregorian' : 'fourth';
}

function leapYearsBefore(year: number, rule: LeapRule): number {
  const last = year - 1;
  const fourth = Math.floor(last / 4);
  return rule === 'fourth'
    ? fourth
    : fourth - Math.floor(last / 100) + Math.floor(last / 400);
}

export function isLeapYear(def: CalendarDef, year: number): boolean {
  return leapYearsBefore(year + 1, leapRule(def)) > leapYearsBefore(year, leapRule(def));
}

export function monthLength(def: CalendarDef, year: number, index: number): number {
  const month = def.months[index]!;
  return month.days + (month.leap && isLeapYear(def, year) ? 1 : 0);
}

export function yearLength(def: CalendarDef, year: number): number {
  return def.months.reduce((sum, _, index) => sum + monthLength(def, year, index), 0);
}

export function daysBeforeYear(
  def: CalendarDef,
  year: number,
  rule: LeapRule = leapRule(def),
): number {
  const days = def.months.reduce((sum, month) => sum + month.days, 0);
  const leaps = def.months.filter((month) => month.leap).length;
  return days * (year - 1) + leaps * leapYearsBefore(year, rule);
}

export function fromAbsolute(def: CalendarDef, absolute: number): CalendarDate {
  const average = daysBeforeYear(def, 401) / 400;
  let year = Math.max(1, Math.floor(absolute / average) + 1);
  while (year > 1 && daysBeforeYear(def, year) > absolute) year -= 1;
  while (daysBeforeYear(def, year + 1) <= absolute) year += 1;
  const dayOfYear = absolute - daysBeforeYear(def, year);
  let rest = dayOfYear;
  let index = 0;
  while (rest >= monthLength(def, year, index)) {
    rest -= monthLength(def, year, index);
    index += 1;
  }
  return { year, month: index, day: rest + 1, dayOfYear };
}

export function toAbsolute(
  def: CalendarDef,
  year: number,
  month: number,
  day: number,
): number {
  const safeYear = Math.min(MAX_YEAR, Math.max(1, year));
  const safeMonth = Math.min(def.months.length - 1, Math.max(0, month));
  let offset = 0;
  for (let index = 0; index < safeMonth; index += 1)
    offset += monthLength(def, safeYear, index);
  const length = monthLength(def, safeYear, safeMonth);
  return (
    daysBeforeYear(def, safeYear) +
    offset +
    Math.min(Math.max(1, day), Math.max(1, length)) -
    1
  );
}

export function remap(absolute: number, from: CalendarDef, to: CalendarDef): number {
  const { year, dayOfYear } = fromAbsolute(from, absolute);
  return daysBeforeYear(to, year) + Math.min(dayOfYear, yearLength(to, year) - 1);
}

export function weekday(def: CalendarDef, absolute: number): number | null {
  if (!def.weekdays.length) return null;
  const date = fromAbsolute(def, absolute);
  if (def.weekMode === 'continuous') return absolute % def.weekdays.length;
  if (def.months[date.month]!.festival) return null;
  return (date.day - 1) % def.weekdays.length;
}

export function season(def: CalendarDef, date: CalendarDate): Season {
  const share = (date.dayOfYear + 0.5) / yearLength(def, date.year);
  if (share < 2 / 12 || share >= 11 / 12) return 'winter';
  if (share < 5 / 12) return 'spring';
  if (share < 8 / 12) return 'summer';
  return 'autumn';
}

export function moonPhase(def: CalendarDef, absolute: number): MoonPhase | null {
  if (!def.moon) return null;
  const days = (absolute - (def.firstNewMoon ?? 0)) % def.moon;
  const age = (days < 0 ? days + def.moon : days) / def.moon;
  return MOON_PHASES[Math.floor(age * 8 + 0.5) % 8]!;
}

export interface View {
  year: number;
  month: number;
}

export function shiftView(def: CalendarDef, view: View, offset: number): View {
  let { year, month } = view;
  do {
    month += offset;
    if (month < 0) {
      month = def.months.length - 1;
      year -= 1;
    } else if (month >= def.months.length) {
      month = 0;
      year += 1;
    }
  } while (monthLength(def, year, month) === 0);
  return year < 1 || year > MAX_YEAR ? view : { year, month };
}

export function startDay(): number {
  return toAbsolute(HARPTOS, 1492, 0, 1);
}

export function defaultCalendar(): CalendarData {
  return {
    preset: 'harptos',
    custom: defaultCustom(),
    day: startDay(),
    minute: 8 * 60,
    climate: 'temperate',
    events: [],
    weather: [],
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit: number, required = false): value is string {
  return (
    typeof value === 'string' &&
    value.length <= limit &&
    (!required || value.trim() !== '')
  );
}

function integer(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

function oneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return options.includes(value as T);
}

export const MAX_DAY = 40_000_000;

export function isCustomCalendar(value: unknown): value is CustomCalendar {
  return (
    record(value) &&
    Array.isArray(value.months) &&
    value.months.length >= 1 &&
    value.months.length <= MONTH_LIMIT &&
    value.months.every(
      (item) =>
        record(item) && text(item.name, NAME_LIMIT, true) && integer(item.days, 1, 100),
    ) &&
    Array.isArray(value.weekdays) &&
    value.weekdays.length <= WEEKDAY_LIMIT &&
    value.weekdays.every((item) => text(item, NAME_LIMIT, true)) &&
    typeof value.moon === 'number' &&
    value.moon >= 0 &&
    value.moon <= 100 &&
    text(value.suffix, SUFFIX_LIMIT)
  );
}

export function isCalendarEvent(value: unknown): value is CalendarEvent {
  return (
    record(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    value.id.length <= 64 &&
    integer(value.day, 0, MAX_DAY) &&
    text(value.title, TITLE_LIMIT, true) &&
    text(value.note, NOTE_LIMIT) &&
    oneOf(value.kind, EVENT_KINDS)
  );
}

export function isWeatherDay(value: unknown): value is WeatherDay {
  return (
    record(value) &&
    integer(value.day, 0, MAX_DAY) &&
    oneOf(value.climate, CLIMATES) &&
    integer(value.temperature, -80, 80) &&
    oneOf(value.wind, WINDS) &&
    oneOf(value.precipitation, PRECIPITATIONS)
  );
}

export function isCalendarData(value: unknown): value is CalendarData {
  return (
    record(value) &&
    oneOf(value.preset, PRESETS) &&
    isCustomCalendar(value.custom) &&
    integer(value.day, 0, MAX_DAY) &&
    integer(value.minute, 0, DAY_MINUTES - 1) &&
    oneOf(value.climate, CLIMATES) &&
    Array.isArray(value.events) &&
    value.events.length <= EVENT_LIMIT &&
    value.events.every(isCalendarEvent) &&
    Array.isArray(value.weather) &&
    value.weather.length <= WEATHER_LIMIT &&
    value.weather.every(isWeatherDay)
  );
}

function withoutCenturyLeapDays(day: number, def: CalendarDef): number {
  let year = Math.floor(day / 365.25) + 1;
  while (daysBeforeYear(def, year + 1, 'fourth') <= day) year += 1;
  const dayOfYear = day - daysBeforeYear(def, year, 'fourth');
  const february = 59;
  const dropped = year % 4 === 0 && !isLeapYear(def, year) && dayOfYear >= february;
  return daysBeforeYear(def, year) + dayOfYear - (dropped ? 1 : 0);
}

export function migrateCalendar(value: unknown, version: number): unknown {
  if (version !== 1 || !isCalendarData(value) || value.preset !== 'gregorian')
    return value;
  const def = calendarDef(value.preset, value.custom, 'en');
  const move = (day: number) => withoutCenturyLeapDays(day, def);
  return {
    ...value,
    day: move(value.day),
    events: value.events.map((event) => ({ ...event, day: move(event.day) })),
    weather: value.weather.map((weather) => ({ ...weather, day: move(weather.day) })),
  };
}

export function isCalendarBackup(
  value: unknown,
): value is { state: CalendarData; version: number } {
  return (
    record(value) &&
    (value.version === CALENDAR_VERSION || value.version === 1) &&
    isCalendarData(value.state)
  );
}
