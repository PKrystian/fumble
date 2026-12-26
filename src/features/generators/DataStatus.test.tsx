import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { useOfflineStore } from '@/features/offline/register';
import { DataStatusNotice } from './DataStatus';

afterEach(() => {
  act(() => useOfflineStore.setState({ online: true }));
});

const show = (status: 'loading' | 'error' | 'ready', retry = vi.fn()) => {
  render(
    <MemoryRouter>
      <DataStatusNotice status={status} retry={retry} />
    </MemoryRouter>,
  );
  return retry;
};

it('shows loading and nothing when the data is ready', () => {
  show('loading');
  expect(screen.getByRole('status')).toHaveTextContent('Loading');
  show('ready');
  expect(screen.queryByRole('alert')).toBeNull();
});

it('explains a failed download and points to offline downloads without a connection', () => {
  const retry = show('error');
  expect(screen.getByRole('alert')).not.toHaveTextContent('offline');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(retry).toHaveBeenCalledOnce();
  act(() => useOfflineStore.setState({ online: false }));
  expect(screen.getByRole('alert')).toHaveTextContent('You are offline');
  expect(screen.getByRole('link')).toHaveAttribute('href', '/data/#offline');
});
