import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { fumbleStorage } from '@/features/storage/safeStorage';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from './locales';

interface LocaleState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

export function browserLocale(): Locale {
  if (typeof window === 'undefined') return DEFAULT_LOCALE;
  const preferred = window.navigator.languages[0]?.split('-')[0]?.toLowerCase();
  return SUPPORTED_LOCALES.find(({ code }) => code === preferred)?.code ?? DEFAULT_LOCALE;
}

export const useLocaleStore = create<LocaleState>()(
  persist(
    (set) => ({
      locale: browserLocale(),
      setLocale: (locale) => set({ locale }),
    }),
    { name: 'fumble-locale', version: 1, storage: fumbleStorage },
  ),
);
