import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FumbleBackup } from '@/features/data/backup';
import { DrivePanel } from './DrivePanel';
import { useDriveStore } from './driveStore';
import { EMPTY_SYNC_STATE } from './syncState';

const m = vi.hoisted(() => ({
  load: vi.fn(),
  connect: vi.fn(),
  check: vi.fn(),
  upload: vi.fn(),
  download: vi.fn(),
  remove: vi.fn(),
  disconnect: vi.fn(),
  auto: vi.fn(),
  confirm: vi.fn(),
}));

vi.mock('./googleAuth', () => ({ loadGoogleAuth: m.load }));
vi.mock('./driveStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./driveStore')>()),
  connectDrive: m.connect,
  checkDrive: m.check,
  uploadToDrive: m.upload,
  downloadFromDrive: m.download,
  deleteFromDrive: m.remove,
  disconnectDrive: m.disconnect,
  setAutoSync: m.auto,
}));
vi.mock('@/features/ui/confirmStore', () => ({ confirmDialog: m.confirm }));
vi.mock('@/i18n/useT', () => ({
  useT: () => ({
    locale: 'en',
    t: (key: string, params?: Record<string, string>) =>
      params ? `${key} ${Object.values(params).join(' ')}` : key,
  }),
}));

const remote = { id: 'file', modifiedTime: '2026-12-07T10:00:00.000Z' };
const token = { accessToken: 'token', expiresAt: Date.now() + 3_600_000 };
const copy: FumbleBackup = {
  app: 'fumble',
  version: 1,
  exportedAt: '2026-12-07T10:00:00.000Z',
  data: { 'fumble-notes-test': '"remote"' },
};

function renderPanel(disabled = false) {
  const onPreview = vi.fn();
  const onUploaded = vi.fn();
  render(
    <DrivePanel disabled={disabled} onPreview={onPreview} onUploaded={onUploaded} />,
  );
  return { onPreview, onUploaded };
}

function button(name: string) {
  return screen.getByRole('button', { name });
}

function connected(state: Partial<ReturnType<typeof useDriveStore.getState>>) {
  useDriveStore.setState({ token, remote, plan: 'inSync', ...state });
}

describe('drive panel', () => {
  beforeEach(() => {
    Object.values(m).forEach((mock) => mock.mockReset());
    m.load.mockResolvedValue(undefined);
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client');
    useDriveStore.setState({
      token: null,
      activity: 'idle',
      remote: undefined,
      plan: null,
      message: null,
      sync: EMPTY_SYNC_STATE,
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it('stays hidden in builds without a Google client id', () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    const { container } = render(
      <DrivePanel disabled={false} onPreview={vi.fn()} onUploaded={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(m.load).not.toHaveBeenCalled();
  });

  it('waits for Google sign-in before connecting', async () => {
    let finish = () => undefined as void;
    m.load.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    renderPanel();
    expect(button('drive.loading')).toBeDisabled();
    await act(async () => finish());
    fireEvent.click(button('drive.connect'));
    expect(m.connect).toHaveBeenCalledOnce();
    expect(screen.queryByText(/drive.lastSyncValue/)).toBeNull();
  });

  it('offers a retry when Google sign-in cannot load', async () => {
    m.load.mockRejectedValueOnce(new Error('drive-auth-load'));
    renderPanel();
    expect(await screen.findByRole('alert')).toHaveTextContent('drive.messages.authLoad');
    fireEvent.click(button('drive.retryLoad'));
    expect(await screen.findByRole('button', { name: 'drive.connect' })).toBeEnabled();
    expect(m.load).toHaveBeenCalledTimes(2);
  });

  it('shows the last sync while disconnected', async () => {
    useDriveStore.setState({
      sync: { ...EMPTY_SYNC_STATE, syncedAt: '2026-12-07T10:00:00.000Z' },
      message: 'expired',
    });
    renderPanel();
    expect(await screen.findByText(/drive.lastSyncValue/)).toBeVisible();
    expect(screen.getByText('drive.messages.expired')).not.toHaveAttribute('role');
  });

  it('creates the first copy and refreshes the page data', async () => {
    connected({ remote: null, plan: 'upload' });
    m.upload.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const { onUploaded } = renderPanel();
    expect(screen.getByText('drive.plans.first')).toBeVisible();
    expect(screen.getByText('drive.remoteNone')).toBeVisible();
    expect(screen.getByText('drive.never')).toBeVisible();
    expect(button('drive.download')).toBeDisabled();
    expect(button('drive.deleteAction')).toBeDisabled();
    fireEvent.click(button('drive.upload'));
    await waitFor(() => expect(onUploaded).toHaveBeenCalledOnce());
    expect(m.upload).toHaveBeenCalledWith(false);
    fireEvent.click(button('drive.upload'));
    await waitFor(() => expect(m.upload).toHaveBeenCalledTimes(2));
    expect(onUploaded).toHaveBeenCalledOnce();
  });

  it('asks before replacing a changed copy', async () => {
    connected({ plan: 'conflict' });
    m.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    m.upload.mockResolvedValue(true);
    renderPanel();
    expect(screen.getByText('drive.plans.conflict')).toHaveClass('notice-warning');
    fireEvent.click(button('drive.replaceRemoteAction'));
    await waitFor(() => expect(m.confirm).toHaveBeenCalledOnce());
    expect(m.upload).not.toHaveBeenCalled();
    fireEvent.click(button('drive.replaceRemoteAction'));
    await waitFor(() => expect(m.upload).toHaveBeenCalledWith(true));
  });

  it('opens the shared preview for a downloaded copy', async () => {
    connected({ plan: 'download' });
    const markRestored = vi.fn();
    m.download
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ backup: copy, markRestored });
    const { onPreview } = renderPanel();
    expect(screen.getByText('drive.plans.download')).toBeVisible();
    fireEvent.click(button('drive.download'));
    await waitFor(() => expect(m.download).toHaveBeenCalledOnce());
    expect(onPreview).not.toHaveBeenCalled();
    fireEvent.click(button('drive.download'));
    await waitFor(() =>
      expect(onPreview).toHaveBeenCalledWith(
        expect.objectContaining({
          backup: copy,
          filename: 'drive.previewName',
          onRestored: markRestored,
        }),
      ),
    );
  });

  it('checks, deletes, disconnects, and toggles automatic sending', async () => {
    connected({ sync: { ...EMPTY_SYNC_STATE, syncedAt: '2026-12-07T11:00:00.000Z' } });
    m.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderPanel();
    expect(screen.getByText('drive.plans.inSync')).toHaveClass('notice-success');
    fireEvent.click(button('drive.check'));
    expect(m.check).toHaveBeenCalledOnce();
    fireEvent.click(button('drive.deleteAction'));
    await waitFor(() => expect(m.confirm).toHaveBeenCalledOnce());
    expect(m.remove).not.toHaveBeenCalled();
    fireEvent.click(button('drive.deleteAction'));
    await waitFor(() => expect(m.remove).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('checkbox', { name: 'drive.auto' }));
    expect(m.auto).toHaveBeenCalledWith(true);
    fireEvent.click(button('drive.disconnect'));
    expect(m.disconnect).toHaveBeenCalledOnce();
  });

  it('hides the plan until the copy is checked', () => {
    connected({ remote: undefined, plan: 'upload' });
    renderPanel();
    expect(screen.queryByText('drive.plans.upload')).toBeNull();
  });

  it('shows activity and disables actions while busy', () => {
    connected({ activity: 'uploading' });
    renderPanel();
    expect(screen.getByText('drive.activity.uploading')).toBeVisible();
    expect(button('drive.upload')).toBeDisabled();
  });

  it('disables actions while the page is busy', () => {
    connected({});
    renderPanel(true);
    expect(button('drive.check')).toBeDisabled();
  });

  it.each([
    ['uploaded', 'notice-success', null],
    ['autoPaused', 'notice-warning', null],
    ['network', 'notice-error', 'alert'],
  ] as const)('shows the %s message', (message, tone, role) => {
    connected({ message });
    renderPanel();
    const notice = screen.getByText(`drive.messages.${message}`);
    expect(notice).toHaveClass(tone);
    if (role) expect(notice).toHaveAttribute('role', role);
    else expect(notice).not.toHaveAttribute('role');
  });
});
