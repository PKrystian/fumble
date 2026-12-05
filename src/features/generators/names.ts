import type { SourceDataEntry } from '@/data/compendium/types';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import { getCategory } from '@/features/compendium/categories';
import { cachedLoader } from './useLocalizedData';

export interface NameRow {
  min: number;
  max: number;
  result: string;
}

export interface NameTable {
  option: string;
  rows: NameRow[];
}

export interface NameSet {
  id: string;
  name: string;
  tables: NameTable[];
  surname: number;
}

export type Rng = () => number;

export const NAME_COUNTS = [1, 5, 10, 20] as const;

const SURNAME = /clan|family|klan|rod/i;

function nameTables(entry: SourceDataEntry): NameTable[] {
  const tables = (entry.data as { tables?: unknown }).tables;
  if (!Array.isArray(tables)) return [];
  return tables.flatMap((table) => {
    const value = table as { option?: unknown; table?: unknown };
    if (typeof value.option !== 'string' || !Array.isArray(value.table)) return [];
    const rows = (value.table as NameRow[]).filter(
      (row) => typeof row.result === 'string' && row.min <= row.max,
    );
    return rows.length ? [{ option: value.option, rows }] : [];
  });
}

export function nameSets(
  entries: SourceDataEntry[],
  english: SourceDataEntry[],
): NameSet[] {
  const options = new Map(english.map((entry) => [entry.id, nameTables(entry)]));
  return entries.flatMap((entry) => {
    const tables = nameTables(entry);
    const englishTables = options.get(entry.id) ?? tables;
    const surname = englishTables.findIndex((table) => SURNAME.test(table.option));
    return tables.length ? [{ id: entry.id, name: entry.name, tables, surname }] : [];
  });
}

export const loadNameSets = cachedLoader(async (locale) => {
  const load = getCategory('names')!.load as () => Promise<SourceDataEntry[]>;
  const [english, localized] = await Promise.all([
    load(),
    loadLocalizedItems('names', load, locale),
  ]);
  return nameSets(localized, english);
});

export function pickRow(rows: NameRow[], rng: Rng = Math.random): NameRow {
  const min = rows[0]!.min;
  const max = rows.reduce((top, row) => Math.max(top, row.max), min);
  const roll = min + Math.floor(rng() * (max - min + 1));
  return rows.find((row) => roll >= row.min && roll <= row.max) ?? rows[0]!;
}

export function rollNames(
  table: NameTable,
  surname: NameTable | null,
  count: number,
  rng: Rng = Math.random,
): string[] {
  return Array.from({ length: count }, () => {
    const first = pickRow(table.rows, rng).result;
    return surname ? `${first} ${pickRow(surname.rows, rng).result}` : first;
  });
}
