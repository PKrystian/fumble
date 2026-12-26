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
  surnames: number[];
}

export type Rng = () => number;

const NAME_RETRIES = 40;

export const NAME_COUNTS = [1, 5, 10, 20] as const;

const SURNAME = /clan|family|klan|rod/i;
const GIVEN = /\b(male|female|child|virtue|general)\b/i;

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
    const surnames = tables.flatMap((_, index) =>
      GIVEN.test(englishTables[index]?.option ?? '') ? [] : [index],
    );
    return tables.length
      ? [{ id: entry.id, name: entry.name, tables, surname, surnames }]
      : [];
  });
}

export const loadNameSets = cachedLoader(async (locale) => {
  const load = getCategory('names')!.load as () => Promise<SourceDataEntry[]>;
  const [english, localized] = await Promise.all([
    load(),
    loadLocalizedItems('names', load, locale),
  ]);
  return nameSets(localized, english).sort((a, b) =>
    a.name.localeCompare(b.name, locale),
  );
});

export function pickRow(rows: NameRow[], rng: Rng = Math.random): NameRow {
  const min = rows[0]!.min;
  const max = rows.reduce((top, row) => Math.max(top, row.max), min);
  const roll = min + Math.floor(rng() * (max - min + 1));
  return rows.find((row) => roll >= row.min && roll <= row.max) ?? rows[0]!;
}

function bareName(name: string): string {
  return name.replace(/ \([^)]*\)$/, '');
}

export function rollNames(
  table: NameTable,
  surname: NameTable | null,
  count: number,
  rng: Rng = Math.random,
): string[] {
  const roll = () => {
    const first = bareName(pickRow(table.rows, rng).result);
    return surname ? `${first} ${bareName(pickRow(surname.rows, rng).result)}` : first;
  };
  const names: string[] = [];
  for (let index = 0; index < count; index += 1) {
    let name = roll();
    for (let retry = 0; retry < NAME_RETRIES && names.includes(name); retry += 1)
      name = roll();
    names.push(name);
  }
  return names;
}
