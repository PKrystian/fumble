import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type FieldList = Record<string, string[]>;

const present = new Map<string, Set<string>>();
const read = new Map<string, Set<string>>();

function fieldsOf(store: Map<string, Set<string>>, kind: string): Set<string> {
  const known = store.get(kind) ?? new Set<string>();
  store.set(kind, known);
  return known;
}

export function tracked<T extends object>(kind: string, raw: T): T {
  const all = fieldsOf(present, kind);
  for (const key of Object.keys(raw)) all.add(key);
  const used = fieldsOf(read, kind);
  return new Proxy(raw, {
    get(target, key, receiver) {
      if (typeof key === 'string') used.add(key);
      return Reflect.get(target, key, receiver) as unknown;
    },
  });
}

export function unreadFields(): FieldList {
  return Object.fromEntries(
    [...present]
      .map(([kind, keys]): [string, string[]] => {
        const used = fieldsOf(read, kind);
        return [kind, [...keys].filter((key) => !used.has(key)).sort()];
      })
      .filter(([, keys]) => keys.length > 0)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}

export function newUnreadFields(unread: FieldList, skipped: FieldList): string[] {
  return Object.entries(unread).flatMap(([kind, keys]) =>
    keys.filter((key) => !skipped[kind]?.includes(key)).map((key) => `${kind}.${key}`),
  );
}

export function reportUnreadFields(): void {
  const skipped = JSON.parse(
    readFileSync(join(import.meta.dirname, 'skippedFields.json'), 'utf8'),
  ) as FieldList;
  const missing = newUnreadFields(unreadFields(), skipped);
  if (missing.length === 0) return;
  console.error(
    `These source fields are lost. Read them in src/data/transform or add them to scripts/data/skippedFields.json:\n${missing.join('\n')}`,
  );
  process.exitCode = 1;
}
