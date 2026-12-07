import { BACKUP_REMINDER_KEY } from '@/features/data/backupReminder';
import type { FumbleBackup } from '@/features/data/backup';
import { readLocalStorage, writeLocalStorage } from '@/features/storage/safeStorage';
import type { RemoteFile } from './driveApi';

export const DRIVE_SYNC_KEY = 'fumble.drive-sync';
const UNHASHED_KEYS = new Set([BACKUP_REMINDER_KEY, 'fumble-sidebar']);

export interface DriveSyncState {
  remoteModified: string | null;
  hash: string | null;
  syncedAt: string | null;
  auto: boolean;
}

export type SyncPlan = 'upload' | 'download' | 'inSync' | 'conflict';

export const EMPTY_SYNC_STATE: DriveSyncState = {
  remoteModified: null,
  hash: null,
  syncedAt: null,
  auto: false,
};

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export function readSyncState(): DriveSyncState {
  try {
    const value = JSON.parse(readLocalStorage(DRIVE_SYNC_KEY) ?? 'null') as Record<
      string,
      unknown
    > | null;
    return {
      remoteModified: text(value?.remoteModified),
      hash: text(value?.hash),
      syncedAt: text(value?.syncedAt),
      auto: value?.auto === true,
    };
  } catch {
    return EMPTY_SYNC_STATE;
  }
}

export function writeSyncState(state: DriveSyncState): void {
  writeLocalStorage(DRIVE_SYNC_KEY, JSON.stringify(state));
}

export function backupHash(backup: FumbleBackup): string {
  let hash = 0x811c9dc5;
  const entries = Object.entries(backup.data)
    .filter(([key]) => !UNHASHED_KEYS.has(key))
    .sort(([a], [b]) => (a < b ? -1 : 1));
  for (const [key, value] of entries) {
    for (const part of [key, '\u0000', value, '\u0001']) {
      for (let index = 0; index < part.length; index++) {
        hash ^= part.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193);
      }
    }
  }
  return `${entries.length}-${(hash >>> 0).toString(16)}`;
}

export function planSync(
  remote: RemoteFile | null,
  state: DriveSyncState,
  localHash: string,
  localEmpty: boolean,
): SyncPlan {
  if (!remote) return 'upload';
  const localSame = state.hash === localHash;
  if (state.remoteModified === remote.modifiedTime)
    return localSame ? 'inSync' : 'upload';
  return localSame || localEmpty ? 'download' : 'conflict';
}
