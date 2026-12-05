import { MAX_BACKUP_BYTES, parseBackup } from '@/features/data/backup';
import {
  readSpellbookBackup,
  SPELLBOOKS_KEY,
  SPELLBOOKS_VERSION,
  type SpellbookData,
} from './model';

export const SPELLBOOK_BACKUP_FILE = 'fumble-spellbooks-backup.json';

export function spellbookBackupText(data: SpellbookData): string {
  return JSON.stringify(
    {
      app: 'fumble-spellbooks',
      version: 1,
      exportedAt: new Date().toISOString(),
      spellbooks: { state: data, version: SPELLBOOKS_VERSION },
    },
    null,
    2,
  );
}

export function parseSpellbookFile(text: string): {
  data: SpellbookData;
  exportedAt: string;
  version: number;
} {
  if (new Blob([text]).size > MAX_BACKUP_BYTES)
    throw new Error('spellbook-backup-too-large');
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== 'object') throw new Error('spellbook-backup-invalid');
  const backup = value as Record<string, unknown>;
  const stored: unknown =
    backup.app === 'fumble'
      ? JSON.parse(parseBackup(text).data[SPELLBOOKS_KEY] ?? 'null')
      : backup.spellbooks;
  if (
    (backup.app !== 'fumble' && backup.app !== 'fumble-spellbooks') ||
    backup.version !== 1 ||
    typeof backup.exportedAt !== 'string' ||
    !Number.isFinite(Date.parse(backup.exportedAt)) ||
    new Date(backup.exportedAt).toISOString() !== backup.exportedAt
  )
    throw new Error('spellbook-backup-invalid');
  const data = readSpellbookBackup(stored);
  if (!data) throw new Error('spellbook-backup-invalid');
  return { data, exportedAt: backup.exportedAt, version: 1 };
}
