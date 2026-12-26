import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const MODULE = /\.(?:tsx?|jsx?|mjs|json)$/;

function clashes(folder: string): string[] {
  const entries = readdirSync(folder, { withFileTypes: true });
  const names = new Map<string, string>();
  return entries.flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return clashes(path);
    if (!MODULE.test(entry.name)) return [];
    const key = entry.name.replace(MODULE, '').toLowerCase();
    const other = names.get(key);
    names.set(key, path);
    return other ? [`${other} and ${path}`] : [];
  });
}

describe('module file names', () => {
  it('do not differ only in letter case or extension', () => {
    expect(['src', 'scripts', 'e2e'].flatMap(clashes)).toEqual([]);
  });
});
