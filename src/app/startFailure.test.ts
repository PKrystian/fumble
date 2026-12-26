import { afterEach, describe, expect, it, vi } from 'vitest';
import { showStartFailure } from './startFailure';

describe('start failure notice', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('explains a missing connection above the static page', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    document.body.innerHTML =
      '<div id="app-root"></div><main id="prerendered-content"><h1>Dice</h1></main>';
    showStartFailure(document.getElementById('app-root')!, 'en');
    const page = document.getElementById('prerendered-content')!;
    expect(page.firstElementChild).toHaveAttribute('role', 'alert');
    expect(page).toHaveTextContent(/No internet connection.*Dice/);
  });

  it('asks for a reload when the page has no static content', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    document.body.innerHTML = '<div id="app-root"></div>';
    showStartFailure(document.getElementById('app-root')!, 'en');
    expect(document.body.firstElementChild).toHaveTextContent('Reload the page');
  });
});
