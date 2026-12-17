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
