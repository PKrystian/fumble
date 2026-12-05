import { MAX_BACKUP_BYTES, parseBackup } from '@/features/data/backup';
import { TABLES_KEY, TABLES_VERSION, readTablesBackup, type TablesData } from './model';

export const TABLE_BACKUP_FILE = 'fumble-random-tables-backup.json';

export function tableBackupText(data: TablesData): string {
  return JSON.stringify(
    {
      app: 'fumble-random-tables',
      version: 1,
      exportedAt: new Date().toISOString(),
      tables: { state: data, version: TABLES_VERSION },
    },
    null,
    2,
  );
}

export function parseTableFile(text: string): {
  data: TablesData;
  exportedAt: string;
  version: number;
} {
  if (new Blob([text]).size > MAX_BACKUP_BYTES)
    throw new Error('tables-backup-too-large');
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== 'object') throw new Error('tables-backup-invalid');
  const backup = value as Record<string, unknown>;
  if (
    (backup.app !== 'fumble' && backup.app !== 'fumble-random-tables') ||
    backup.version !== 1 ||
    typeof backup.exportedAt !== 'string' ||
    !Number.isFinite(Date.parse(backup.exportedAt)) ||
    new Date(backup.exportedAt).toISOString() !== backup.exportedAt
  )
    throw new Error('tables-backup-invalid');
  const stored: unknown =
    backup.app === 'fumble'
      ? JSON.parse(parseBackup(text).data[TABLES_KEY] ?? 'null')
      : backup.tables;
  const data = readTablesBackup(stored);
  if (!data) throw new Error('tables-backup-invalid');
  return { data, exportedAt: backup.exportedAt, version: 1 };
}
