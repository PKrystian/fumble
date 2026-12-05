import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReadingSettings } from './ReadingSettings';
import {
  applyReading,
  defaultReading,
  isReadingBackup,
  isReadingSettings,
  READING_KEY,
  useReadingStore,
} from './readingStore';

function mount(compact = false) {
  render(
    <MemoryRouter>
      <ReadingSettings compact={compact} />
    </MemoryRouter>,
  );
}

const root = document.documentElement;

beforeEach(() => {
  act(() => useReadingStore.getState().reset());
});

describe('reading settings', () => {
  it('validates settings and backups', () => {
    expect(isReadingSettings(defaultReading())).toBe(true);
    for (const patch of [{ font: 'comic' }, { size: 90 }, { spacing: 'tight' }])
      expect(isReadingSettings({ ...defaultReading(), ...patch })).toBe(false);
    expect(isReadingSettings(null)).toBe(false);
    expect(isReadingBackup({ version: 1, state: defaultReading() })).toBe(true);
    expect(isReadingBackup({ version: 2, state: defaultReading() })).toBe(false);
    expect(isReadingBackup(null)).toBe(false);
  });

  it('applies the font, size, and spacing to the page', () => {
    applyReading({ font: 'dyslexic', size: 125, spacing: 'wide' });
    expect(root.dataset.font).toBe('dyslexic');
    expect(root.dataset.spacing).toBe('wide');
    expect(root.style.fontSize).toBe('125%');
    applyReading(defaultReading());
    expect(root.dataset.font).toBeUndefined();
    expect(root.dataset.spacing).toBeUndefined();
    expect(root.style.fontSize).toBe('');
  });

  it('changes and resets the settings from the dialog', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Reading settings' }));
    expect(screen.getByRole('dialog', { name: 'Reading settings' })).toBeInTheDocument();
    expect(screen.getByLabelText('Default')).toHaveFocus();
    fireEvent.click(screen.getByLabelText('Atkinson Hyperlegible'));
    fireEvent.click(screen.getByLabelText('150%'));
    fireEvent.click(screen.getByLabelText('Wider letters and lines'));
    expect(useReadingStore.getState()).toMatchObject({
      font: 'hyperlegible',
      size: 150,
      spacing: 'wide',
    });
    expect(root.dataset.font).toBe('hyperlegible');
    expect(JSON.parse(localStorage.getItem(READING_KEY)!).state.size).toBe(150);
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(useReadingStore.getState().font).toBe('default');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows an icon button when compact and follows other tabs', async () => {
    mount(true);
    expect(
      screen.getByRole('button', { name: 'Reading settings' }),
    ).not.toHaveTextContent('Reading');
    const rehydrate = vi.spyOn(useReadingStore.persist, 'rehydrate');
    localStorage.setItem(
      READING_KEY,
      JSON.stringify({
        state: { font: 'dyslexic', size: 112, spacing: 'normal' },
        version: 1,
      }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: READING_KEY }));
    await waitFor(() => expect(rehydrate).toHaveBeenCalled());
    await waitFor(() => expect(useReadingStore.getState().font).toBe('dyslexic'));
    localStorage.setItem(
      READING_KEY,
      JSON.stringify({ state: { font: 'x' }, version: 1 }),
    );
    await act(async () => useReadingStore.persist.rehydrate());
    expect(useReadingStore.getState().font).toBe('dyslexic');
  });
});
