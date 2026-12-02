import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDialogStore } from '@/features/ui/confirmStore';
import { SPELLBOOKS_KEY } from './model';
import { SpellbookDataNotice } from './SpellbookDataNotice';
import { useSpellbookStore } from './store';

const mocks = vi.hoisted(() => ({ download: vi.fn() }));

vi.mock('@/features/storage/downloadFile', () => ({
  downloadTextFile: (...args: unknown[]) => mocks.download(...args),
}));

function mount() {
  render(
    <MemoryRouter>
      <SpellbookDataNotice />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  useSpellbookStore.getState().reload();
  mocks.download.mockReset();
});

describe('spellbook data notice', () => {
  it('stays hidden while data is saved', () => {
    mount();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('offers a retry and a backup download after a failed write', () => {
    useSpellbookStore.setState({ saved: false });
    mount();
    expect(screen.getByRole('alert')).toHaveTextContent('could not save your spellbooks');
    fireEvent.click(screen.getByRole('button', { name: 'Download spellbook backup' }));
    expect(mocks.download).toHaveBeenCalledWith(
      expect.stringContaining('fumble-spellbooks'),
      'fumble-spellbooks-backup.json',
    );
    expect(screen.getByRole('status')).toHaveTextContent('Backup download started');
    mocks.download.mockImplementation(() => {
      throw new Error('blocked');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Download spellbook backup' }));
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Retry saving' }));
    expect(screen.queryByText(/could not save/)).not.toBeInTheDocument();
  });

  it('protects unreadable data until it is explicitly replaced', async () => {
    localStorage.setItem(SPELLBOOKS_KEY, '{broken');
    useSpellbookStore.getState().reload();
    mount();
    fireEvent.click(
      screen.getByRole('button', { name: 'Download original stored contents' }),
    );
    expect(mocks.download).toHaveBeenCalledWith(
      '{broken',
      'fumble-spellbooks-original.json',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry reading stored data' }));
    expect(useSpellbookStore.getState().blocked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Replace stored spellbooks' }));
    await act(async () => useDialogStore.getState().respond(false));
    expect(useSpellbookStore.getState().blocked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Replace stored spellbooks' }));
    await act(async () => useDialogStore.getState().respond(true));
    expect(useSpellbookStore.getState().blocked).toBe(false);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('disables the original download when nothing could be read', () => {
    useSpellbookStore.setState({ blocked: true, saved: false, raw: null });
    mount();
    expect(
      screen.getByRole('button', { name: 'Download original stored contents' }),
    ).toBeDisabled();
  });
});
