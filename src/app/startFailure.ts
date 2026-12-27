import type { Locale } from '@/i18n/locales';
import { translate } from '@/i18n/translate';

export function showStartFailure(root: HTMLElement, locale: Locale): void {
  const notice = document.createElement('p');
  notice.setAttribute('role', 'alert');
  notice.className = 'bg-ink-800 px-4 py-3 text-center text-sm text-ink-50';
  notice.textContent = translate(
    locale,
    navigator.onLine ? 'startFailure.online' : 'startFailure.offline',
  );
  const page = document.getElementById('prerendered-content');
  if (page) page.prepend(notice);
  else root.before(notice);
}
