import { describe, expect, it, vi } from 'vitest';
import { isPrivateRoute, restoreSpaRoute, spaFallbackScript } from './spaFallback';

function runFallback(pathname: string, search = '', hash = '') {
  const replace = vi.fn();
  new Function('location', spaFallbackScript())({ pathname, search, hash, replace });
  return replace;
}

function restore(search: string) {
  const replaceState = vi.fn();
  restoreSpaRoute({ search, origin: 'https://fumble.test' }, { replaceState, state: 1 });
  return replaceState;
}

describe('private route fallback', () => {
  it('recognises routes that exist only in this browser', () => {
    for (const path of [
      '/character/abc',
      '/pl/spellbooks/abc/',
      '/plans/abc',
      '/bastions/abc',
      '/dm/tables/abc',
      '/print/spells/fireball',
      '/pl/wiki/local/note',
      '/compendium/feats/hb-trick-1',
      '/compendium/classes/wizard/hb-school-2',
    ])
      expect(isPrivateRoute(path)).toBe(true);
    for (const path of [
      '/',
      '/pl',
      '/character',
      '/compendium/feats/alert',
      '/nowhere/x',
    ])
      expect(isPrivateRoute(path)).toBe(false);
  });

  it('sends private routes to the app and leaves other missing pages alone', () => {
    expect(
      runFallback('/pl/character/abc', '?tab=spells', '#notes'),
    ).toHaveBeenCalledWith(
      `/pl/?spa=${encodeURIComponent('/pl/character/abc?tab=spells#notes')}`,
    );
    expect(runFallback('/dm/tables/abc')).toHaveBeenCalledWith(
      `/?spa=${encodeURIComponent('/dm/tables/abc')}`,
    );
    expect(runFallback('/missing/page')).not.toHaveBeenCalled();
    expect(runFallback('/pl')).not.toHaveBeenCalled();
  });

  it('translates the static error page under the Polish prefix', () => {
    const polish = { title: 'Tytuł', message: 'Opis', backLink: 'Wróć' };
    const page = () => {
      document.title = 'x';
      document.body.innerHTML =
        '<a data-not-found-home href="/">Fumble</a><h1 data-not-found="title">T</h1><p data-not-found="message">M</p><a data-not-found-home data-not-found="backLink" href="/">B</a>';
    };
    const run = (pathname: string) => {
      page();
      new Function('location', spaFallbackScript(polish))({
        pathname,
        search: '',
        hash: '',
        replace: vi.fn(),
      });
      document.dispatchEvent(new Event('DOMContentLoaded'));
    };
    run('/missing');
    expect(document.body.textContent).toBe('FumbleTMB');
    run('/pl/missing');
    expect(document.body.textContent).toBe('FumbleTytułOpisWróć');
    expect(document.title).toBe('Tytuł - Fumble');
    expect([...document.links].map((link) => link.getAttribute('href'))).toEqual([
      '/pl/',
      '/pl/',
    ]);
    document.documentElement.lang = 'en';
  });

  it('restores only a private route on this site', () => {
    expect(
      restore(`?spa=${encodeURIComponent('/pl/character/abc?tab=spells#notes')}`),
    ).toHaveBeenCalledWith(1, '', '/pl/character/abc?tab=spells#notes');
    expect(restore('')).not.toHaveBeenCalled();
    expect(restore('?spa=character%2Fabc')).not.toHaveBeenCalled();
    expect(
      restore(`?spa=${encodeURIComponent('//evil.test/character/x')}`),
    ).not.toHaveBeenCalled();
    expect(restore(`?spa=${encodeURIComponent('/missing/page')}`)).not.toHaveBeenCalled();
    expect(
      restore(`?spa=${encodeURIComponent('/\\evil.test/character/x')}`),
    ).not.toHaveBeenCalled();
  });
});
