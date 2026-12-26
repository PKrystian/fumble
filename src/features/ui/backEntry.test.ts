import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let open = false;
let stopWatching = () => {};
const close = vi.fn(() => {
  open = false;
});

async function load() {
  vi.resetModules();
  const module = await import('./backEntry');
  module.connectDialogs(() => open, close);
  stopWatching = module.watchBack();
  return module;
}

function pop(state: unknown) {
  const event = new PopStateEvent('popstate', { state });
  const stop = vi.spyOn(event, 'stopImmediatePropagation');
  window.dispatchEvent(event);
  return stop.mock.calls.length > 0;
}

beforeEach(() => {
  open = false;
  close.mockClear();
});
afterEach(() => {
  stopWatching();
  vi.restoreAllMocks();
});

describe('back on a page opened directly', () => {
  it('adds no entry when the app already has a previous page', async () => {
    const { keepPageOnBack } = await load();
    window.history.replaceState({ idx: 2 }, '');
    const push = vi.spyOn(window.history, 'pushState');
    keepPageOnBack();
    expect(push).not.toHaveBeenCalled();
  });

  it('closes the window first and leaves the page on the next step back', async () => {
    const { keepPageOnBack } = await load();
    window.history.replaceState({ idx: 0, key: 'first' }, '');
    const push = vi.spyOn(window.history, 'pushState');
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    open = true;
    keepPageOnBack();
    keepPageOnBack();
    expect(push).toHaveBeenCalledOnce();
    expect(window.history.state).toEqual({ idx: 0, key: 'first', dialogEntry: true });

    expect(pop({ idx: 1 })).toBe(false);
    expect(pop(null)).toBe(false);
    expect(pop({ idx: 0, dialogEntry: true })).toBe(false);
    expect(close).not.toHaveBeenCalled();

    expect(pop({ idx: 0, key: 'first' })).toBe(true);
    expect(close).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledTimes(2);

    expect(pop({ idx: 0, key: 'first' })).toBe(true);
    expect(back).toHaveBeenCalledOnce();
    expect(pop({ idx: 0, key: 'first' })).toBe(false);
  });

  it('lets the router handle a step back to another address', async () => {
    const { keepPageOnBack } = await load();
    window.history.replaceState({ idx: 0 }, '', '/dice/');
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    keepPageOnBack();
    window.history.replaceState({ idx: 0 }, '', '/');
    expect(pop({ idx: 0 })).toBe(false);
    expect(back).not.toHaveBeenCalled();
  });

  it('has harmless defaults before the dialogs connect', async () => {
    vi.resetModules();
    const { keepPageOnBack, watchBack } = await import('./backEntry');
    stopWatching = watchBack();
    window.history.replaceState({ idx: 0 }, '');
    vi.spyOn(window.history, 'back').mockImplementation(() => {});
    keepPageOnBack();
    expect(pop({ idx: 0 })).toBe(true);
  });
});
