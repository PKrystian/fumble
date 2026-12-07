import { beforeEach, describe, expect, it } from 'vitest';
import type { FumbleBackup } from '@/features/data/backup';
import {
  backupHash,
  DRIVE_SYNC_KEY,
  EMPTY_SYNC_STATE,
  planSync,
  readSyncState,
  writeSyncState,
} from './syncState';

function backup(data: Record<string, string>): FumbleBackup {
  return { app: 'fumble', version: 1, exportedAt: '2026-12-07T10:00:00.000Z', data };
}

const remote = { id: 'f', modifiedTime: '2026-12-07T10:00:00.000Z' };
const synced = { ...EMPTY_SYNC_STATE, remoteModified: remote.modifiedTime, hash: 'h' };

describe('drive sync state', () => {
  beforeEach(() => localStorage.clear());

  it('reads defaults for missing, damaged, and partial state', () => {
    expect(readSyncState()).toEqual(EMPTY_SYNC_STATE);
    localStorage.setItem(DRIVE_SYNC_KEY, '{');
    expect(readSyncState()).toEqual(EMPTY_SYNC_STATE);
    localStorage.setItem(DRIVE_SYNC_KEY, '{"hash":3,"auto":"yes"}');
    expect(readSyncState()).toEqual(EMPTY_SYNC_STATE);
  });

  it('writes and reads the state outside backups', () => {
    const state = {
      remoteModified: remote.modifiedTime,
      hash: 'h',
      syncedAt: '2026-12-07T11:00:00.000Z',
      auto: true,
    };
    writeSyncState(state);
    expect(readSyncState()).toEqual(state);
    expect(DRIVE_SYNC_KEY.startsWith('fumble-')).toBe(false);
  });

  it('hashes data independent of order, export date, and volatile keys', () => {
    const first = backup({ 'fumble-a': '1', 'fumble-b': '2' });
    const second = {
      ...backup({
        'fumble-b': '2',
        'fumble-a': '1',
        'fumble-sidebar': 'x',
        'fumble-backup-reminder': 'y',
      }),
      exportedAt: '2027-01-01T00:00:00.000Z',
    };
    expect(backupHash(first)).toBe(backupHash(second));
    expect(backupHash(first)).not.toBe(backupHash(backup({ 'fumble-a': '1' })));
    expect(backupHash(first)).not.toBe(
      backupHash(backup({ 'fumble-a': '1', 'fumble-b': '3' })),
    );
  });

  it('plans the sync direction', () => {
    expect(planSync(null, synced, 'h', false)).toBe('upload');
    expect(planSync(remote, synced, 'h', false)).toBe('inSync');
    expect(planSync(remote, synced, 'other', false)).toBe('upload');
    const changed = { ...remote, modifiedTime: '2026-12-08T10:00:00.000Z' };
    expect(planSync(changed, synced, 'h', false)).toBe('download');
    expect(planSync(changed, synced, 'other', true)).toBe('download');
    expect(planSync(changed, synced, 'other', false)).toBe('conflict');
    expect(planSync(remote, EMPTY_SYNC_STATE, 'h', false)).toBe('conflict');
  });
});
