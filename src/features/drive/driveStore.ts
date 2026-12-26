import { create } from 'zustand';
import { currentBackup } from '@/features/data/currentBackup';
import { recordFullBackup } from '@/features/data/backupReminder';
import {
  MAX_FULL_BACKUP_BYTES,
  serializeBackup,
  type FumbleBackup,
} from '@/features/data/backupFile';
import { summarizeBackup } from '@/features/data/backupSummary';
import { driveClientId } from './config';
import {
  deleteRemote,
  DriveError,
  findRemote,
  readRemote,
  writeRemote,
  type RemoteFile,
} from './driveApi';
import { requestDriveToken, revokeDriveToken, type DriveToken } from './googleAuth';
import {
  backupHash,
  EMPTY_SYNC_STATE,
  planSync,
  readSyncState,
  writeSyncState,
  type DriveSyncState,
  type SyncPlan,
} from './syncState';

export type DriveActivity =
  'idle' | 'connecting' | 'checking' | 'uploading' | 'downloading' | 'deleting';

export type DriveMessage =
  | 'uploaded'
  | 'deleted'
  | 'remoteChanged'
  | 'autoPaused'
  | 'expired'
  | 'denied'
  | 'closed'
  | 'scope'
  | 'authLoad'
  | 'network'
  | 'tooLarge'
  | 'invalid'
  | 'error';

interface DriveState {
  token: DriveToken | null;
  activity: DriveActivity;
  remote: RemoteFile | null | undefined;
  plan: SyncPlan | null;
  message: DriveMessage | null;
  sync: DriveSyncState;
}

export const useDriveStore = create<DriveState>(() => ({
  token: null,
  activity: 'idle',
  remote: undefined,
  plan: null,
  message: null,
  sync: readSyncState(),
}));

const set = useDriveStore.setState;
const get = useDriveStore.getState;

function errorMessage(error: unknown): DriveMessage {
  if (error instanceof DriveError) {
    if (error.status === 401) return 'expired';
    return error.status === 403 ? 'denied' : 'error';
  }
  if (error instanceof TypeError) return 'network';
  if (error instanceof SyntaxError) return 'invalid';
  if (!(error instanceof Error)) return 'error';
  const messages: Record<string, DriveMessage> = {
    'drive-auth-load': 'authLoad',
    'drive-auth-denied': 'denied',
    'drive-auth-closed': 'closed',
    'drive-auth-scope': 'scope',
    'backup-too-large': 'tooLarge',
    'backup-too-many-keys': 'tooLarge',
    'backup-invalid': 'invalid',
    'backup-invalid-data': 'invalid',
    'backup-version': 'invalid',
  };
  return messages[error.message] ?? 'error';
}

function fail(error: unknown): void {
  const message = errorMessage(error);
  set(
    message === 'expired'
      ? { activity: 'idle', message, token: null }
      : { activity: 'idle', message },
  );
}

function updateSync(patch: Partial<DriveSyncState>): void {
  const sync = { ...get().sync, ...patch };
  writeSyncState(sync);
  set({ sync });
}

function validToken(): string | null {
  const { token } = get();
  if (token && Date.now() < token.expiresAt) return token.accessToken;
  if (token) set({ token: null, message: 'expired' });
  return null;
}

function isEmpty(backup: FumbleBackup): boolean {
  try {
    const summary = summarizeBackup(backup);
    return Object.entries(summary).every(
      ([group, count]) => group === 'settings' || count === 0,
    );
  } catch {
    return false;
  }
}

function localPlan(remote: RemoteFile | null): SyncPlan {
  const backup = currentBackup();
  return planSync(remote, get().sync, backupHash(backup), isEmpty(backup));
}

export async function checkDrive(): Promise<void> {
  const token = validToken();
  if (!token) return;
  set({ activity: 'checking', message: null });
  try {
    const remote = await findRemote(token);
    set({ activity: 'idle', remote, plan: localPlan(remote) });
  } catch (error) {
    fail(error);
  }
}

export function connectDrive(): Promise<void> {
  set({ activity: 'connecting', message: null });
  return requestDriveToken(driveClientId()).then((token) => {
    set({ token, activity: 'idle' });
    return checkDrive();
  }, fail);
}

export function disconnectDrive(): void {
  const { token } = get();
  if (token) revokeDriveToken(token.accessToken);
  set({ token: null, remote: undefined, plan: null, message: null, activity: 'idle' });
}

export function setAutoSync(auto: boolean): void {
  updateSync({ auto });
}

export async function uploadToDrive(force = false): Promise<boolean> {
  const token = validToken();
  if (!token) return false;
  set({ activity: 'uploading', message: null });
  try {
    const backup = currentBackup();
    const text = serializeBackup(backup);
    const remote = await findRemote(token);
    if (!force && remote && remote.modifiedTime !== get().sync.remoteModified) {
      set({
        activity: 'idle',
        remote,
        plan: localPlan(remote),
        message: 'remoteChanged',
      });
      return false;
    }
    const saved = await writeRemote(token, text, remote?.id ?? null);
    recordFullBackup();
    updateSync({
      remoteModified: saved.modifiedTime,
      hash: backupHash(backup),
      syncedAt: new Date().toISOString(),
    });
    set({ activity: 'idle', remote: saved, plan: 'inSync', message: 'uploaded' });
    return true;
  } catch (error) {
    fail(error);
    return false;
  }
}

export interface DriveDownload {
  backup: FumbleBackup;
  markRestored: () => void;
}

export async function downloadFromDrive(): Promise<DriveDownload | null> {
  const token = validToken();
  const remote = get().remote;
  if (!token || !remote) return null;
  set({ activity: 'downloading', message: null });
  try {
    const { parseBackup } = await import('@/features/data/backup');
    const backup = parseBackup(await readRemote(token, remote.id), MAX_FULL_BACKUP_BYTES);
    summarizeBackup(backup);
    set({ activity: 'idle' });
    return {
      backup,
      markRestored: () =>
        writeSyncState({
          ...readSyncState(),
          remoteModified: remote.modifiedTime,
          hash: backupHash(backup),
          syncedAt: new Date().toISOString(),
        }),
    };
  } catch (error) {
    fail(error);
    return null;
  }
}

export async function deleteFromDrive(): Promise<void> {
  const token = validToken();
  const remote = get().remote;
  if (!token || !remote) return;
  set({ activity: 'deleting', message: null });
  try {
    await deleteRemote(token, remote.id);
    updateSync({ ...EMPTY_SYNC_STATE, auto: get().sync.auto });
    set({ activity: 'idle', remote: null, plan: 'upload', message: 'deleted' });
  } catch (error) {
    fail(error);
  }
}

export async function autoSyncDrive(): Promise<void> {
  const { activity, sync } = get();
  if (activity !== 'idle' || !sync.auto) return;
  const token = validToken();
  if (!token) return;
  if (backupHash(currentBackup()) === sync.hash) return;
  try {
    const remote = await findRemote(token);
    if (remote && remote.modifiedTime !== sync.remoteModified) {
      set({ remote, plan: localPlan(remote), message: 'autoPaused' });
      return;
    }
  } catch (error) {
    fail(error);
    return;
  }
  await uploadToDrive(true);
}
