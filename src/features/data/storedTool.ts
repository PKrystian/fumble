import { downloadTextFile } from '@/features/storage/downloadFile';
import { readLocalStorage, writeLocalStorage } from '@/features/storage/safeStorage';
import { parseBackup } from './backup';
import { MAX_BACKUP_BYTES } from './backupFile';
import { isRecord, validateBackupEntry } from './backupValidation';
import type { ToolBackup } from './toolBackupAdapters';

interface StoredToolOptions {
  id: string;
  labelKey: string;
  to: string;
  storageKey: string;
  field: string;
  reload: () => unknown;
}

function storedValue(key: string): unknown {
  const raw = readLocalStorage(key);
  return raw === null ? null : JSON.parse(raw);
}

function countIn(value: unknown, field: string): number {
  const state = isRecord(value) && isRecord(value.state) ? value.state : {};
  return Object.keys(state[field] ?? {}).length;
}

function readFile(
  text: string,
  app: string,
  key: string,
): { exportedAt: string; stored: unknown } {
  if (new Blob([text]).size > MAX_BACKUP_BYTES) throw new Error('backup-too-large');
  const value: unknown = JSON.parse(text);
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    typeof value.exportedAt !== 'string' ||
    !Number.isFinite(Date.parse(value.exportedAt))
  )
    throw new Error('backup-invalid-data');
  const stored: unknown =
    value.app === 'fumble'
      ? JSON.parse(parseBackup(text).data[key] ?? 'null')
      : value.app === app
        ? value.stored
        : null;
  if (!isRecord(stored)) throw new Error('backup-invalid-data');
  validateBackupEntry(key, stored);
  return { exportedAt: value.exportedAt, stored };
}

export function storedTool({
  id,
  labelKey,
  to,
  storageKey,
  field,
  reload,
}: StoredToolOptions): ToolBackup {
  const app = `fumble-${id}`;
  const countKey = `data.counts.${id}`;
  const count = () => {
    try {
      return countIn(storedValue(storageKey), field);
    } catch {
      return 0;
    }
  };
  return {
    id,
    labelKey,
    to,
    countKey,
    scopeKey: 'data.tools.scope',
    emptyKey: 'data.tools.emptyAccept',
    count,
    available: () => {
      try {
        const stored = storedValue(storageKey);
        if (stored !== null) validateBackupEntry(storageKey, stored);
        return true;
      } catch {
        return false;
      }
    },
    download: () =>
      downloadTextFile(
        JSON.stringify(
          {
            app,
            version: 1,
            exportedAt: new Date().toISOString(),
            stored: storedValue(storageKey),
          },
          null,
          2,
        ),
        `${app}-backup.json`,
      ),
    parse: (text, t) => {
      const { exportedAt, stored } = readFile(text, app, storageKey);
      const found = countIn(stored, field);
      return {
        exportedAt,
        version: 1,
        details: [{ label: t(countKey), value: found }],
        empty: found === 0,
        apply: async () => {
          if (!writeLocalStorage(storageKey, JSON.stringify(stored))) return false;
          await reload();
          return true;
        },
      };
    },
  };
}
