import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import {
  CALENDAR_KEY,
  CALENDAR_VERSION,
  type CalendarData,
  calendarDef,
  type CalendarEvent,
  type Climate,
  type CustomCalendar,
  DAY_MINUTES,
  daysBeforeYear,
  defaultCalendar,
  EVENT_LIMIT,
  isCalendarData,
  MAX_YEAR,
  migrateCalendar,
  type Preset,
  remap,
  WEATHER_LIMIT,
  type WeatherDay,
} from './model';

interface CalendarState extends CalendarData {
  setCalendar: (preset: Preset, custom: CustomCalendar) => void;
  restoreCalendar: (before: CalendarData) => void;
  setMoment: (day: number, minute: number) => void;
  advance: (minutes: number) => void;
  setClimate: (climate: Climate) => void;
  addEvent: (event: Omit<CalendarEvent, 'id'>) => boolean;
  updateEvent: (id: string, patch: Partial<Omit<CalendarEvent, 'id'>>) => void;
  removeEvent: (id: string) => void;
  setWeather: (weather: WeatherDay) => void;
  removeWeather: (day: number) => void;
  reset: () => void;
}

export const useCalendarStore = create<CalendarState>()(
  persist(
    (set, get) => {
      const limit = () => {
        const def = calendarDef(get().preset, get().custom, 'en');
        return daysBeforeYear(def, MAX_YEAR + 1) - 1;
      };
      return {
        ...defaultCalendar(),
        setCalendar: (preset, custom) => {
          const state = get();
          const from = calendarDef(state.preset, state.custom, 'en');
          const to = calendarDef(preset, custom, 'en');
          const move = (day: number) => remap(day, from, to);
          set({
            preset,
            custom,
            day: move(state.day),
            events: state.events.map((event) => ({ ...event, day: move(event.day) })),
            weather: [
              ...new Map(
                state.weather.map((weather) => [
                  move(weather.day),
                  { ...weather, day: move(weather.day) },
                ]),
              ).values(),
            ],
          });
        },
        restoreCalendar: (before) => {
          const changed = get();
          const from = calendarDef(before.preset, before.custom, 'en');
          const to = calendarDef(changed.preset, changed.custom, 'en');
          const days = new Map(before.events.map((event) => [event.id, event.day]));
          get().setCalendar(before.preset, before.custom);
          set({
            day: changed.day === remap(before.day, from, to) ? before.day : get().day,
            events: get().events.map((event) => ({
              ...event,
              day: days.get(event.id) ?? event.day,
            })),
            weather: before.weather,
          });
        },
        setMoment: (day, minute) =>
          set({
            day: Math.min(limit(), Math.max(0, day)),
            minute: Math.min(DAY_MINUTES - 1, Math.max(0, minute)),
          }),
        advance: (minutes) => {
          const total = Math.min(
            (limit() + 1) * DAY_MINUTES - 1,
            Math.max(0, get().day * DAY_MINUTES + get().minute + minutes),
          );
          set({ day: Math.floor(total / DAY_MINUTES), minute: total % DAY_MINUTES });
        },
        setClimate: (climate) => set({ climate }),
        addEvent: (event) => {
          if (get().events.length >= EVENT_LIMIT) return false;
          set({ events: [...get().events, { ...event, id: crypto.randomUUID() }] });
          return true;
        },
        updateEvent: (id, patch) =>
          set({
            events: get().events.map((event) =>
              event.id === id ? { ...event, ...patch } : event,
            ),
          }),
        removeEvent: (id) =>
          set({ events: get().events.filter((event) => event.id !== id) }),
        setWeather: (weather) =>
          set({
            weather: [
              ...get().weather.filter((item) => item.day !== weather.day),
              weather,
            ]
              .sort((a, b) => a.day - b.day)
              .slice(-WEATHER_LIMIT),
          }),
        removeWeather: (day) =>
          set({ weather: get().weather.filter((item) => item.day !== day) }),
        reset: () => set(defaultCalendar()),
      };
    },
    {
      name: CALENDAR_KEY,
      version: CALENDAR_VERSION,
      storage: protectedStorage(CALENDAR_VERSION),
      migrate: (persisted, version) =>
        migrateCalendar(persisted, version) as CalendarData,
      partialize: ({ preset, custom, day, minute, climate, events, weather }) => ({
        preset,
        custom,
        day,
        minute,
        climate,
        events,
        weather,
      }),
      merge: mergeStored(CALENDAR_KEY, isCalendarData),
    },
  ),
);

followStoredChanges(CALENDAR_KEY, () => void useCalendarStore.persist.rehydrate());
