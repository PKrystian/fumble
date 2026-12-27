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

  it('picks plural forms for each language', async () => {
    const module = await import('./translate');
    module.registerDictionary('pl', {
      test: '{{count}} {{count:kość|kości|kości wielu}}',
      short: '{{count:raz|razy}}',
      missing: '{{other:a|b}}',
      weight: '{{count:funt|funty|funtów|funta}}',
    });
    expect(module.translate('pl', 'test', { count: 1 })).toBe('1 kość');
    expect(module.translate('pl', 'test', { count: 3 })).toBe('3 kości');
    expect(module.translate('pl', 'test', { count: 5 })).toBe('5 kości wielu');
    expect(module.translate('pl', 'short', { count: 5 })).toBe('razy');
    expect(module.translate('pl', 'missing', { count: 5 })).toBe('{{other:a|b}}');
    expect(module.translate('pl', 'weight', { count: 0.5 })).toBe('funta');
    expect(module.translate('pl', 'weight', { count: 10 })).toBe('funtów');
    module.registerDictionary('en', { test: '{{count}} {{count:die|dice}}' });
    expect(module.translate('en', 'test', { count: 1 })).toBe('1 die');
    expect(module.translate('en', 'test', { count: 2 })).toBe('2 dice');
  });
});
