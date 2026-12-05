import { MAX_BACKUP_BYTES, parseBackup } from '@/features/data/backup';
import { PLANS_KEY, PLANS_VERSION, readPlansBackup, type PlansData } from './model';

export const PLAN_BACKUP_FILE = 'fumble-plans-backup.json';

export function planBackupText(data: PlansData): string {
  return JSON.stringify(
    {
      app: 'fumble-plans',
      version: 1,
      exportedAt: new Date().toISOString(),
      plans: { state: data, version: PLANS_VERSION },
    },
    null,
    2,
  );
}

export function parsePlanFile(text: string): {
  data: PlansData;
  exportedAt: string;
  version: number;
} {
  if (new Blob([text]).size > MAX_BACKUP_BYTES) throw new Error('plans-backup-too-large');
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== 'object') throw new Error('plans-backup-invalid');
  const backup = value as Record<string, unknown>;
  if (
    (backup.app !== 'fumble' && backup.app !== 'fumble-plans') ||
    backup.version !== 1 ||
    typeof backup.exportedAt !== 'string' ||
    !Number.isFinite(Date.parse(backup.exportedAt)) ||
    new Date(backup.exportedAt).toISOString() !== backup.exportedAt
  )
    throw new Error('plans-backup-invalid');
  const stored: unknown =
    backup.app === 'fumble'
      ? JSON.parse(parseBackup(text).data[PLANS_KEY] ?? 'null')
      : backup.plans;
  const data = readPlansBackup(stored);
  if (!data) throw new Error('plans-backup-invalid');
  return { data, exportedAt: backup.exportedAt, version: 1 };
}
