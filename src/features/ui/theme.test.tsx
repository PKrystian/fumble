import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeSwitcher } from './ThemeSwitcher';
import { THEME_KEY, applyTheme, resolveTheme, useThemeStore } from './themeStore';

const root = document.documentElement;

function media(light: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches: light }));
}

describe('theme', () => {
  beforeEach(() => {
    localStorage.clear();
    act(() => useThemeStore.getState().setTheme('dark'));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('resolves the system theme and marks the page', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
    media(false);
    expect(resolveTheme('light')).toBe('light');
    expect(resolveTheme('system')).toBe('dark');
    media(true);
    expect(resolveTheme('system')).toBe('light');
    applyTheme('system');
    expect(root.dataset.theme).toBe('light');
    expect(meta.content).toBe('#ffffff');
    media(false);
    applyTheme('system');
    expect(root.dataset.theme).toBe('dark');
    expect(meta.content).toBe('#0a0a0a');
    meta.remove();
    applyTheme('light');
    expect(root.dataset.theme).toBe('light');
  });

  it('switches and remembers the theme from the sidebar', async () => {
    render(
      <MemoryRouter>
        <ThemeSwitcher />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Change theme/ }));
    expect(screen.getByRole('option', { name: 'Dark' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('option', { name: 'Dark' }), { key: 'ArrowDown' });
    expect(screen.getByRole('option', { name: 'Light' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('option', { name: 'Light' }), { key: 'End' });
    fireEvent.keyDown(screen.getByRole('option', { name: 'Light' }), { key: 'Home' });
    expect(screen.getByRole('option', { name: 'Like the system' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('option', { name: 'Like the system' }), {
      key: 'ArrowUp',
    });
    expect(screen.getByRole('option', { name: 'Light' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('option', { name: 'Light' }), { key: 'x' });
    fireEvent.keyDown(screen.getByRole('option', { name: 'Light' }), { key: 'Enter' });
    expect(useThemeStore.getState().theme).toBe('light');
    expect(root.dataset.theme).toBe('light');
    expect(JSON.parse(localStorage.getItem(THEME_KEY)!).state.theme).toBe('light');
    expect(screen.getByRole('button', { name: /^Change theme/ })).toHaveTextContent(
      'Light',
    );

    fireEvent.keyDown(screen.getByRole('button', { name: /^Change theme/ }), {
      key: 'x',
    });
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.keyDown(screen.getByRole('button', { name: /^Change theme/ }), {
      key: ' ',
    });
    fireEvent.keyDown(screen.getByRole('option', { name: 'Light' }), { key: ' ' });
    fireEvent.keyDown(screen.getByRole('button', { name: /^Change theme/ }), {
      key: 'Enter',
    });
    fireEvent.keyDown(screen.getByRole('option', { name: 'Light' }), { key: 'Escape' });
    fireEvent.keyDown(screen.getByRole('button', { name: /^Change theme/ }), {
      key: 'ArrowDown',
    });
    fireEvent.click(screen.getByRole('listbox'));
    fireEvent.keyDown(window, { key: 'Tab' });
    fireEvent.click(screen.getByRole('option', { name: 'Dark' }));
    expect(useThemeStore.getState().theme).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: /^Change theme/ }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Change theme/ }));
    fireEvent.click(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('shows an icon only when compact and reads other tabs', async () => {
    render(
      <MemoryRouter>
        <ThemeSwitcher compact />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: /^Change theme/ })).not.toHaveTextContent(
      'Dark',
    );
    fireEvent.click(screen.getByRole('button', { name: /^Change theme/ }));
    expect(screen.getByRole('listbox')).toHaveClass('fixed');
    localStorage.setItem(
      THEME_KEY,
      JSON.stringify({ state: { theme: 'system' }, version: 1 }),
    );
    await act(async () => useThemeStore.persist.rehydrate());
    expect(useThemeStore.getState().theme).toBe('system');
    localStorage.setItem(
      THEME_KEY,
      JSON.stringify({ state: { theme: 'pink' }, version: 1 }),
    );
    await act(async () => useThemeStore.persist.rehydrate());
    expect(useThemeStore.getState().theme).toBe('system');
    localStorage.setItem(THEME_KEY, 'null');
    await act(async () => useThemeStore.persist.rehydrate());
    expect(useThemeStore.getState().theme).toBe('system');
  });

  it('follows the system and other tabs when loaded', async () => {
    let onChange: (() => void) | undefined;
    let light = false;
    vi.stubGlobal('matchMedia', () => ({
      get matches() {
        return light;
      },
      addEventListener: (_: string, listener: () => void) => {
        onChange = listener;
      },
    }));
    vi.resetModules();
    const fresh = await import('./themeStore');
    fresh.useThemeStore.getState().setTheme('system');
    expect(root.dataset.theme).toBe('dark');
    light = true;
    onChange!();
    expect(root.dataset.theme).toBe('light');
    localStorage.setItem(
      THEME_KEY,
      JSON.stringify({ state: { theme: 'dark' }, version: 1 }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY }));
    await vi.waitFor(() => expect(fresh.useThemeStore.getState().theme).toBe('dark'));
  });
});
