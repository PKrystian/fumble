import { expandImages } from '@/features/storage/imageStore';

export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
export const MAX_FULL_BACKUP_BYTES = 200 * 1024 * 1024;
export const MAX_BACKUP_KEYS = 100;

export interface FumbleBackup {
  app: 'fumble';
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  data: Record<string, string>;
}

export function createBackup(storage: Storage): FumbleBackup {
  const data: Record<string, string> = {};
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith('fumble-')) continue;
    const value = storage.getItem(key);
    if (value !== null) data[key] = expandImages(value);
  }
  return {
    app: 'fumble',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function serializeBackup(
  backup: FumbleBackup,
  limit = MAX_FULL_BACKUP_BYTES,
): string {
  if (Object.keys(backup.data).length > MAX_BACKUP_KEYS)
    throw new Error('backup-too-many-keys');
  const text = JSON.stringify(backup, null, 2);
  if (new Blob([text]).size > limit) throw new Error('backup-too-large');
  return text;
}

export function backupFilename(date = new Date()): string {
  return `fumble-backup-${date.toISOString().slice(0, 10)}.json`;
}
