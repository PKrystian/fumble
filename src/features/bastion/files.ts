import { MAX_BACKUP_BYTES, parseBackup } from '@/features/data/backup';
import {
  BASTIONS_KEY,
  BASTIONS_VERSION,
  readBastionBackup,
  type BastionData,
} from './model';

export const BASTION_BACKUP_FILE = 'fumble-bastions-backup.json';

export function bastionBackupText(data: BastionData): string {
  return JSON.stringify(
    {
      app: 'fumble-bastions',
      version: 1,
      exportedAt: new Date().toISOString(),
      bastions: { state: data, version: BASTIONS_VERSION },
    },
    null,
    2,
  );
}

export function parseBastionFile(text: string): {
  data: BastionData;
  exportedAt: string;
  version: number;
} {
  if (new Blob([text]).size > MAX_BACKUP_BYTES)
    throw new Error('bastion-backup-too-large');
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== 'object') throw new Error('bastion-backup-invalid');
  const backup = value as Record<string, unknown>;
  if (
    (backup.app !== 'fumble' && backup.app !== 'fumble-bastions') ||
    backup.version !== 1 ||
    typeof backup.exportedAt !== 'string' ||
    !Number.isFinite(Date.parse(backup.exportedAt)) ||
    new Date(backup.exportedAt).toISOString() !== backup.exportedAt
  )
    throw new Error('bastion-backup-invalid');
  const stored: unknown =
    backup.app === 'fumble'
      ? JSON.parse(parseBackup(text).data[BASTIONS_KEY] ?? 'null')
      : backup.bastions;
  const data = readBastionBackup(stored);
  if (!data) throw new Error('bastion-backup-invalid');
  return { data, exportedAt: backup.exportedAt, version: 1 };
}
