import { useCallback, useEffect, useState } from 'react';
import type { Locale } from '@/i18n/locales';
import type { FumbleHomebrewItem } from './fumbleIndex';

type Content = typeof import('./fumbleHomebrew');

let content: Content | undefined;
let pending: Promise<void> | undefined;

export function loadFumbleContent(): Promise<void> {
  pending ??= import('./fumbleHomebrew').then(
    (module) => {
      content = module;
    },
    (error: unknown) => {
      pending = undefined;
      throw error;
    },
  );
  return pending;
}

type Status = 'loading' | 'ready' | 'error';

export function useFumbleContent(): { status: Status; retry: () => void } {
  const [status, setStatus] = useState<Status>(content ? 'ready' : 'loading');
  const retry = useCallback(() => setStatus('loading'), []);
  useEffect(() => {
    if (status !== 'loading') return;
    let active = true;
    const settle = (next: Status) => {
      if (active) setStatus(next);
    };
    loadFumbleContent().then(
      () => settle('ready'),
      () => settle('error'),
    );
    return () => {
      active = false;
    };
  }, [status]);
  return { status, retry };
}

export function fumbleHomebrewItems(locale: Locale): FumbleHomebrewItem[] {
  return content?.fumbleHomebrewItems(locale) ?? [];
}
