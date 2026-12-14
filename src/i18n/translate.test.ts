import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.resetModules();
});

describe('dictionary loading', () => {
  it('starts with English only and loads Polish on demand', async () => {
    const module = await import('./translate');
    expect(module.hasDictionary('en')).toBe(true);
    expect(module.hasDictionary('pl')).toBe(false);
    expect(module.translate('pl', 'nav.home')).toBe('Home');
    const listener = vi.fn();
    const unsubscribe = module.subscribeDictionaries(listener);
    await module.loadDictionary('pl');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(module.hasDictionary('pl')).toBe(true);
    expect(module.translate('pl', 'nav.home')).toBe('Strona główna');
    await module.loadDictionary('pl');
    await module.loadDictionary('en');
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    module.registerDictionary('pl', {});
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
