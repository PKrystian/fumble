import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FumbleBackup } from '@/features/data/backup';
import { BACKUP_REMINDER_KEY } from '@/features/data/backupReminder';
import { DriveError } from './driveApi';
import {
  autoSyncDrive,
  checkDrive,
  connectDrive,
  deleteFromDrive,
  disconnectDrive,
  downloadFromDrive,
  setAutoSync,
  uploadToDrive,
  useDriveStore,
} from './driveStore';
import { backupHash, EMPTY_SYNC_STATE, readSyncState } from './syncState';

const m = vi.hoisted(() => ({
  current: vi.fn(),
  findRemote: vi.fn(),
  readRemote: vi.fn(),
  writeRemote: vi.fn(),
  deleteRemote: vi.fn(),
  request: vi.fn(),
  revoke: vi.fn(),
}));

vi.mock('@/features/data/currentBackup', () => ({ currentBackup: m.current }));
vi.mock('./config', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./config')>()),
  driveClientId: () => 'client',
}));
vi.mock('./driveApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./driveApi')>()),
  findRemote: m.findRemote,
  readRemote: m.readRemote,
  writeRemote: m.writeRemote,
  deleteRemote: m.deleteRemote,
}));
vi.mock('./googleAuth', () => ({
  requestDriveToken: m.request,
  revokeDriveToken: m.revoke,
}));

function backup(data: Record<string, string>): FumbleBackup {
  return { app: 'fumble', version: 1, exportedAt: '2026-12-07T10:00:00.000Z', data };
}

const local = backup({ 'fumble-notes-test': '"local"' });
const remote = { id: 'file', modifiedTime: '2026-12-07T10:00:00.000Z' };
const newer = { id: 'file', modifiedTime: '2026-12-08T10:00:00.000Z' };
const token = { accessToken: 'token', expiresAt: Date.now() + 3_600_000 };

function state() {
  return useDriveStore.getState();
}

function connect(sync: Partial<typeof EMPTY_SYNC_STATE> = {}) {
  useDriveStore.setState({ token, sync: { ...EMPTY_SYNC_STATE, ...sync } });
}

describe('drive store', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.values(m).forEach((mock) => mock.mockReset());
    m.current.mockReturnValue(local);
    useDriveStore.setState({
      token: null,
      activity: 'idle',
      remote: undefined,
      plan: null,
      message: null,
      sync: EMPTY_SYNC_STATE,
    });
  });

  it('connects and checks the copy on Drive', async () => {
    m.request.mockResolvedValue(token);
    m.findRemote.mockResolvedValue(null);
    await connectDrive();
    expect(m.request).toHaveBeenCalledWith('client');
    expect(state()).toMatchObject({
      token,
      remote: null,
      plan: 'upload',
      activity: 'idle',
    });
  });

  it.each([
    ['drive-auth-closed', 'closed'],
    ['drive-auth-load', 'authLoad'],
    ['drive-auth-scope', 'scope'],
    ['drive-auth-denied', 'denied'],
    ['other', 'error'],
  ])('reports a failed sign-in %s', async (code, message) => {
    m.request.mockRejectedValue(new Error(code));
    await connectDrive();
    expect(state()).toMatchObject({ token: null, activity: 'idle', message });
  });

  it('reports a sign-in failure that is not an error object', async () => {
    m.request.mockRejectedValue('nope');
    await connectDrive();
    expect(state().message).toBe('error');
  });

  it('skips checks without a connection and ends an expired one', async () => {
    await checkDrive();
    expect(m.findRemote).not.toHaveBeenCalled();
    useDriveStore.setState({ token: { accessToken: 'old', expiresAt: 0 } });
    await checkDrive();
    expect(state()).toMatchObject({ token: null, message: 'expired' });
    expect(m.findRemote).not.toHaveBeenCalled();
  });

  it('plans a download for a browser without data', async () => {
    m.current.mockReturnValue(
      backup({ 'fumble-locale': '{"state":{"locale":"pl"},"version":1}' }),
    );
    connect();
    m.findRemote.mockResolvedValue(remote);
    await checkDrive();
    expect(state().plan).toBe('download');
  });

  it('treats unreadable local data as changed', async () => {
    m.current.mockReturnValue(backup({ 'fumble-characters': '"x"' }));
    connect();
    m.findRemote.mockResolvedValue(remote);
    await checkDrive();
    expect(state().plan).toBe('conflict');
  });

  it.each([
    [new DriveError(401), 'expired'],
    [new DriveError(403), 'denied'],
    [new DriveError(500), 'error'],
    [new TypeError('offline'), 'network'],
  ])('reports a failed check', async (error, message) => {
    connect();
    m.findRemote.mockRejectedValue(error);
    await checkDrive();
    expect(state()).toMatchObject({ activity: 'idle', message });
    expect(state().token).toBe(message === 'expired' ? null : token);
  });

  it('disconnects and revokes the token', () => {
    disconnectDrive();
    expect(m.revoke).not.toHaveBeenCalled();
    connect();
    useDriveStore.setState({ remote, plan: 'inSync', message: 'uploaded' });
    disconnectDrive();
    expect(m.revoke).toHaveBeenCalledWith('token');
    expect(state()).toMatchObject({
      token: null,
      remote: undefined,
      plan: null,
      message: null,
    });
  });

  it('remembers the automatic sync choice', () => {
    setAutoSync(true);
    expect(state().sync.auto).toBe(true);
    expect(readSyncState().auto).toBe(true);
  });

  it('creates the first copy and records the backup', async () => {
    expect(await uploadToDrive()).toBe(false);
    connect();
    m.findRemote.mockResolvedValue(null);
    m.writeRemote.mockResolvedValue(remote);
    expect(await uploadToDrive()).toBe(true);
    expect(m.writeRemote).toHaveBeenCalledWith(
      'token',
      expect.stringContaining('fumble-notes-test'),
      null,
    );
    expect(state()).toMatchObject({ remote, plan: 'inSync', message: 'uploaded' });
    expect(readSyncState()).toMatchObject({
      remoteModified: remote.modifiedTime,
      hash: backupHash(local),
    });
    expect(localStorage.getItem(BACKUP_REMINDER_KEY)).not.toBeNull();
  });

  it('updates the existing copy when Drive is unchanged', async () => {
    connect({ remoteModified: remote.modifiedTime });
    m.findRemote.mockResolvedValue(remote);
    m.writeRemote.mockResolvedValue(newer);
    expect(await uploadToDrive()).toBe(true);
    expect(m.writeRemote).toHaveBeenCalledWith('token', expect.any(String), 'file');
  });

  it('refuses to overwrite a changed copy unless forced', async () => {
    connect({ remoteModified: remote.modifiedTime, hash: backupHash(local) });
    m.findRemote.mockResolvedValue(newer);
    expect(await uploadToDrive()).toBe(false);
    expect(state()).toMatchObject({ plan: 'download', message: 'remoteChanged' });
    m.writeRemote.mockResolvedValue(newer);
    expect(await uploadToDrive(true)).toBe(true);
  });

  it('reports data that is too large and failed uploads', async () => {
    const data: Record<string, string> = {};
    for (let index = 0; index < 101; index++) data[`fumble-x${index}`] = '1';
    m.current.mockReturnValue(backup(data));
    connect();
    expect(await uploadToDrive()).toBe(false);
    expect(state().message).toBe('tooLarge');
    m.current.mockReturnValue(local);
    m.findRemote.mockResolvedValue(null);
    m.writeRemote.mockRejectedValue(new DriveError(500));
    expect(await uploadToDrive()).toBe(false);
    expect(state().message).toBe('error');
  });

  it('downloads a valid copy and marks it synced after restore', async () => {
    expect(await downloadFromDrive()).toBeNull();
    connect({ auto: true });
    expect(await downloadFromDrive()).toBeNull();
    useDriveStore.setState({ remote });
    const copy = backup({ 'fumble-notes-test': '"remote"' });
    m.readRemote.mockResolvedValue(JSON.stringify(copy));
    const result = await downloadFromDrive();
    expect(result?.backup).toEqual(copy);
    expect(state().activity).toBe('idle');
    localStorage.setItem('fumble.drive-sync', JSON.stringify({ auto: true }));
    result!.markRestored();
    expect(readSyncState()).toMatchObject({
      remoteModified: remote.modifiedTime,
      hash: backupHash(copy),
      auto: true,
    });
  });

  it.each([['{'], ['{"app":"other"}'], [JSON.stringify({ ...local, version: 9 })]])(
    'rejects an invalid copy %s',
    async (text) => {
      connect();
      useDriveStore.setState({ remote });
      m.readRemote.mockResolvedValue(text);
      expect(await downloadFromDrive()).toBeNull();
      expect(state().message).toBe('invalid');
    },
  );

  it('deletes the copy and keeps the automatic choice', async () => {
    await deleteFromDrive();
    connect({ auto: true, hash: 'h', remoteModified: remote.modifiedTime });
    await deleteFromDrive();
    expect(m.deleteRemote).not.toHaveBeenCalled();
    useDriveStore.setState({ remote });
    m.deleteRemote.mockResolvedValue(undefined);
    await deleteFromDrive();
    expect(m.deleteRemote).toHaveBeenCalledWith('token', 'file');
    expect(state()).toMatchObject({ remote: null, plan: 'upload', message: 'deleted' });
    expect(readSyncState()).toEqual({ ...EMPTY_SYNC_STATE, auto: true });
  });

  it('reports a failed delete', async () => {
    connect();
    useDriveStore.setState({ remote });
    m.deleteRemote.mockRejectedValue(new DriveError(404));
    await deleteFromDrive();
    expect(state()).toMatchObject({ remote, message: 'error' });
  });

  it('sends changes automatically only when it is safe', async () => {
    await autoSyncDrive();
    connect({ auto: true, remoteModified: remote.modifiedTime });
    useDriveStore.setState({ activity: 'checking' });
    await autoSyncDrive();
    useDriveStore.setState({ activity: 'idle', token: null });
    await autoSyncDrive();
    expect(m.findRemote).not.toHaveBeenCalled();

    connect({ auto: true, remoteModified: remote.modifiedTime, hash: backupHash(local) });
    await autoSyncDrive();
    expect(m.findRemote).not.toHaveBeenCalled();

    connect({ auto: true, remoteModified: remote.modifiedTime, hash: 'old' });
    m.findRemote.mockResolvedValue(newer);
    await autoSyncDrive();
    expect(state()).toMatchObject({ plan: 'conflict', message: 'autoPaused' });
    expect(m.writeRemote).not.toHaveBeenCalled();

    m.findRemote.mockResolvedValue(remote);
    m.writeRemote.mockResolvedValue(newer);
    await autoSyncDrive();
    expect(m.writeRemote).toHaveBeenCalledWith('token', expect.any(String), 'file');
  });

  it('stops automatic sending when the check fails', async () => {
    connect({ auto: true });
    m.findRemote.mockRejectedValue(new DriveError(401));
    await autoSyncDrive();
    expect(state()).toMatchObject({ token: null, message: 'expired' });
    expect(m.writeRemote).not.toHaveBeenCalled();
  });
});
