import type { Climate, Season, WeatherDay } from './model';

export type Roll = (sides: number) => number;

export const randomRoll: Roll = (sides) => Math.floor(Math.random() * sides) + 1;

export const CLIMATE_BASE: Record<Climate, Record<Season, number>> = {
  temperate: { winter: 0, spring: 12, summer: 24, autumn: 12 },
  arctic: { winter: -28, spring: -12, summer: 4, autumn: -12 },
  mountain: { winter: -10, spring: 4, summer: 14, autumn: 4 },
  desert: { winter: 16, spring: 28, summer: 40, autumn: 28 },
  tropical: { winter: 26, spring: 28, summer: 31, autumn: 28 },
};

export function rollWeather(
  day: number,
  climate: Climate,
  season: Season,
  roll: Roll = randomRoll,
): WeatherDay {
  const temperature = roll(20);
  const shift = temperature <= 14 ? 0 : roll(4) * 6 * (temperature <= 17 ? -1 : 1);
  const wind = roll(20);
  const rain = roll(20);
  return {
    day,
    climate,
    temperature: CLIMATE_BASE[climate][season] + shift,
    wind: wind <= 12 ? 'calm' : wind <= 17 ? 'light' : 'strong',
    precipitation: rain <= 12 ? 'none' : rain <= 17 ? 'light' : 'heavy',
  };
}

export const TEMPERATURE_TIERS = [
  'extremeCold',
  'freezing',
  'cold',
  'mild',
  'warm',
  'hot',
  'extremeHeat',
] as const;
export type TemperatureTier = (typeof TEMPERATURE_TIERS)[number];

export function temperatureTier(celsius: number): TemperatureTier {
  if (celsius <= -18) return 'extremeCold';
  if (celsius <= 0) return 'freezing';
  if (celsius <= 10) return 'cold';
  if (celsius <= 20) return 'mild';
  if (celsius <= 30) return 'warm';
  if (celsius < 38) return 'hot';
  return 'extremeHeat';
}

export function formatTemperature(celsius: number, locale: string): string {
  return locale === 'pl' ? `${celsius} °C` : `${Math.round((celsius * 9) / 5 + 32)} °F`;
}

export const PACES = {
  slow: 18,
  normal: 24,
  fast: 30,
} as const;

export const VEHICLES = {
  airship: 8,
  galley: 4,
  keelboat: 1,
  longship: 3,
  rowboat: 1.5,
  sailingShip: 2,
  warship: 2.5,
} as const;

export type Pace = keyof typeof PACES;
export type TravelMode = 'foot' | keyof typeof VEHICLES;
export const TRAVEL_MODES = ['foot', ...Object.keys(VEHICLES)] as TravelMode[];

export interface TravelInput {
  distance: number;
  mode: TravelMode;
  pace: Pace;
  hours: number;
  difficult: boolean;
  travelers: number;
  hot: boolean;
}

export interface TravelPlan {
  hourly: number;
  daily: number;
  hours: number;
  days: number;
  elapsed: number;
  forcedDc: number | null;
  food: number;
  water: number;
}

export function travelPlan(input: TravelInput): TravelPlan {
  const speed = input.mode === 'foot' ? PACES[input.pace] / 8 : VEHICLES[input.mode];
  const hourly = speed * (input.difficult ? 0.5 : 1);
  const total = input.distance / hourly;
  const full = Math.floor(total / input.hours + 1e-9);
  const rest = Math.max(0, total - full * input.hours);
  const partial = rest > 1e-9;
  const days = full + (partial ? 1 : 0);
  const elapsed = partial
    ? full * 1440 + Math.round(rest * 60)
    : days
      ? (days - 1) * 1440 + input.hours * 60
      : 0;
  return {
    hourly,
    daily: hourly * input.hours,
    hours: total,
    days,
    elapsed,
    forcedDc: input.mode === 'foot' && input.hours > 8 ? 10 + input.hours - 8 : null,
    food: input.travelers * days,
    water: input.travelers * days * (input.hot ? 2 : 1),
  };
}
