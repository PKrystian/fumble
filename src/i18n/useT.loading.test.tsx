import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ ready: false, listeners: new Set<() => void>() }));

vi.mock('./translate', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./translate')>();
  return {
    ...actual,
    hasDictionary: (locale: string) => locale === 'en' || state.ready,
    subscribeDictionaries: (listener: () => void) => {
      state.listeners.add(listener);
      return () => state.listeners.delete(listener);
    },
    loadDictionary: vi.fn(async () => {
      state.ready = true;
      for (const listener of state.listeners) listener();
    }),
  };
});

import { loadDictionary } from './translate';
import { useT } from './useT';

function Probe() {
  const { t } = useT();
  return <p>{t('nav.home')}</p>;
}

describe('useT dictionary loading', () => {
  it('loads a missing dictionary and renders again once it arrives', async () => {
    render(
      <MemoryRouter initialEntries={['/pl/']}>
        <Probe />
      </MemoryRouter>,
    );
    await act(async () => {});
    expect(loadDictionary).toHaveBeenCalledWith('pl');
    expect(await screen.findByText('Strona główna')).toBeInTheDocument();
  });
});
