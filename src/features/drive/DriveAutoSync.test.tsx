import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTO_SYNC_MS } from './config';
import { DriveAutoSync } from './DriveAutoSync';
import { useDriveStore } from './driveStore';
import { EMPTY_SYNC_STATE } from './syncState';

const autoSync = vi.hoisted(() => vi.fn());

vi.mock('./driveStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./driveStore')>()),
  autoSyncDrive: autoSync,
}));

describe('drive auto sync', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    autoSync.mockReset();
    useDriveStore.setState({ token: null, sync: EMPTY_SYNC_STATE });
  });
  afterEach(() => vi.useRealTimers());

  it('runs only while connected with automatic sending on', () => {
    const { unmount } = render(<DriveAutoSync />);
    vi.advanceTimersByTime(AUTO_SYNC_MS);
    expect(autoSync).not.toHaveBeenCalled();
    act(() =>
      useDriveStore.setState({
        token: { accessToken: 'token', expiresAt: Date.now() + 3_600_000 },
        sync: { ...EMPTY_SYNC_STATE, auto: true },
      }),
    );
    vi.advanceTimersByTime(AUTO_SYNC_MS);
    expect(autoSync).toHaveBeenCalledOnce();
    act(() => useDriveStore.setState({ sync: EMPTY_SYNC_STATE }));
    vi.advanceTimersByTime(AUTO_SYNC_MS);
    expect(autoSync).toHaveBeenCalledOnce();
    unmount();
  });
});
