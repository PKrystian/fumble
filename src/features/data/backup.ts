import { isRecord, validateBackupEntry } from './backupValidation';
import { compactImages } from '@/features/storage/imageStore';
import {
  BACKUP_VERSION,
  MAX_BACKUP_BYTES,
  MAX_BACKUP_KEYS,
  createBackup,
  type FumbleBackup,
} from './backupFile';

export { SUMMARY_GROUPS, summarizeBackup, type BackupSummary } from './backupSummary';
export {
  BACKUP_VERSION,
  MAX_BACKUP_BYTES,
  MAX_FULL_BACKUP_BYTES,
  MAX_BACKUP_KEYS,
  backupFilename,
  createBackup,
  serializeBackup,
  type FumbleBackup,
} from './backupFile';

export function parseBackup(text: string, limit = MAX_BACKUP_BYTES): FumbleBackup {
  if (new Blob([text]).size > limit) throw new Error('backup-too-large');

  const value = JSON.parse(text) as unknown;
  if (!isRecord(value)) throw new Error('backup-invalid');
  const backup = value as Partial<FumbleBackup>;
  if (
    backup.app !== 'fumble' ||
    typeof backup.exportedAt !== 'string' ||
    !Number.isFinite(Date.parse(backup.exportedAt)) ||
    new Date(backup.exportedAt).toISOString() !== backup.exportedAt ||
    !isRecord(backup.data)
  ) {
    throw new Error('backup-invalid');
  }
  if (backup.version !== BACKUP_VERSION) throw new Error('backup-version');
  const keys = Object.keys(backup.data);
  if (keys.length > MAX_BACKUP_KEYS) throw new Error('backup-too-many-keys');
  for (const [key, item] of Object.entries(backup.data)) {
    if (!key.startsWith('fumble-') || typeof item !== 'string') {
      throw new Error('backup-invalid');
    }
    validateBackupEntry(key, JSON.parse(item));
  }
  return backup as FumbleBackup;
}

export function restoreBackup(storage: Storage, backup: FumbleBackup): void {
  const previous = createBackup(storage);
  const currentKeys = Object.keys(previous.data);
  try {
    for (const key of currentKeys) storage.removeItem(key);
    for (const [key, value] of Object.entries(backup.data)) {
      storage.setItem(key, compactImages(value));
    }
  } catch (error) {
    for (const key of Object.keys(backup.data)) storage.removeItem(key);
    for (const [key, value] of Object.entries(previous.data)) {
      storage.setItem(key, value);
    }
    throw error;
  }
}

export const STORAGE_CHARACTER_LIMIT = 5_000_000;

export function storageUsage(storage: Storage): number {
  let characters = 0;
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index)!;
    characters += key.length + storage.getItem(key)!.length;
  }
  return characters / STORAGE_CHARACTER_LIMIT;
}
