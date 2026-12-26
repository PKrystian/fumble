export const TABLES_KEY = 'fumble-random-tables';
export const TABLES_VERSION = 1;
export const TABLE_LIMIT = 200;
export const ROW_LIMIT = 500;
export const NAME_LIMIT = 80;
export const TEXT_LIMIT = 1000;
export const DESCRIPTION_LIMIT = 2000;
export const WEIGHT_RANGE = { min: 1, max: 1000 } as const;
export const HISTORY_LIMIT = 20;
export const ROLL_COUNTS = [1, 3, 5, 10] as const;

export interface TableRow {
  id: string;
  text: string;
  weight: number;
}

export interface TableResult {
  roll: number;
  rowId: string | null;
  text: string;
  at: number;
}

export interface RandomTable {
  id: string;
  name: string;
  description: string;
  dice: string;
  rows: TableRow[];
  history: TableResult[];
  createdAt: number;
  updatedAt: number;
}

export interface TablesData {
  tables: RandomTable[];
}

export interface RowRange {
  min: number;
  max: number;
}

const DICE = /^(\d*)[dk](\d+)$/i;

export function diceLabel(dice: string, locale: string): string {
  return locale === 'pl' ? dice.replace(/(\d*)d(\d+)/gi, '$1k$2') : dice;
}

export function emptyTables(): TablesData {
  return { tables: [] };
}

export function parseDice(dice: string): { count: number; sides: number } | null {
  const match = DICE.exec(dice.trim());
  if (!match) return null;
  const count = Number(match[1] || 1);
  const sides = Number(match[2]);
  return count >= 1 && count <= 100 && sides >= 2 && sides <= 1000
    ? { count, sides }
    : null;
}

export function isDice(dice: string): boolean {
  return dice.trim() === '' || parseDice(dice) !== null;
}

export function totalWeight(rows: TableRow[]): number {
  return rows.reduce((sum, row) => sum + row.weight, 0);
}

export function tableDice(table: Pick<RandomTable, 'dice' | 'rows'>): string {
  const dice = parseDice(table.dice);
  if (dice) return `${dice.count === 1 ? '' : dice.count}d${dice.sides}`;
  return `d${Math.max(1, totalWeight(table.rows))}`;
}

export function tableRanges(table: Pick<RandomTable, 'dice' | 'rows'>): RowRange[] {
  let next = parseDice(table.dice)?.count ?? 1;
  return table.rows.map((row) => {
    const range = { min: next, max: next + row.weight - 1 };
    next += row.weight;
    return range;
  });
}

export function rangeLabel(range: RowRange): string {
  return range.min === range.max ? String(range.min) : `${range.min}-${range.max}`;
}

export function diceCoverage(table: Pick<RandomTable, 'dice' | 'rows'>): {
  min: number;
  max: number;
} | null {
  const dice = parseDice(table.dice);
  return dice ? { min: dice.count, max: dice.count * dice.sides } : null;
}

const LINE = /^\s*(\d+)(?:\s*[-\u2013]\s*(\d+))?\s*(?:[|.:)\t]|\s)\s*(.+)$/;

export function parseRows(text: string, makeId: () => string): TableRow[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, ROW_LIMIT)
    .map((line) => {
      const match = LINE.exec(line);
      if (!match) return { id: makeId(), text: line.slice(0, TEXT_LIMIT), weight: 1 };
      const number = (value: string) => (value === '00' ? 100 : Number(value));
      const min = number(match[1]!);
      const max = match[2] === undefined ? min : number(match[2]);
      const weight = Math.min(WEIGHT_RANGE.max, Math.max(1, max - min + 1));
      return { id: makeId(), text: match[3]!.trim().slice(0, TEXT_LIMIT), weight };
    });
}

export function rangesShifted(text: string, dice: string): boolean {
  let next = parseDice(dice)?.count ?? 1;
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .some((line, index) => {
      const match = LINE.exec(line);
      if (!match) {
        next += 1;
        return false;
      }
      const number = (value: string) => (value === '00' ? 100 : Number(value));
      const min = number(match[1]!);
      const max = match[2] === undefined ? min : number(match[2]);
      const shifted = (index > 0 && min !== next) || max < min;
      next = Math.max(min, max) + 1;
      return shifted;
    });
}

export function rowsText(table: Pick<RandomTable, 'dice' | 'rows'>): string {
  const ranges = tableRanges(table);
  return table.rows
    .map((row, index) => `${rangeLabel(ranges[index]!)} | ${row.text}`)
    .join('\n');
}

export function createTable(
  id: string,
  name: string,
  rows: TableRow[],
  now: number,
  dice = '',
): RandomTable {
  return {
    id,
    name,
    description: '',
    dice,
    rows,
    history: [],
    createdAt: now,
    updatedAt: now,
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit;
}

function isRow(value: unknown): value is TableRow {
  return (
    record(value) &&
    text(value.id, 100) &&
    text(value.text, TEXT_LIMIT) &&
    Number.isInteger(value.weight) &&
    (value.weight as number) >= WEIGHT_RANGE.min &&
    (value.weight as number) <= WEIGHT_RANGE.max
  );
}

function isResult(value: unknown): value is TableResult {
  return (
    record(value) &&
    Number.isInteger(value.roll) &&
    (value.rowId === null || text(value.rowId, 100)) &&
    text(value.text, TEXT_LIMIT * 10) &&
    Number.isFinite(value.at)
  );
}

export function isTable(value: unknown): value is RandomTable {
  return (
    record(value) &&
    text(value.id, 100) &&
    text(value.name, NAME_LIMIT) &&
    text(value.description, DESCRIPTION_LIMIT) &&
    typeof value.dice === 'string' &&
    isDice(value.dice) &&
    Array.isArray(value.rows) &&
    value.rows.length <= ROW_LIMIT &&
    value.rows.every(isRow) &&
    Array.isArray(value.history) &&
    value.history.length <= HISTORY_LIMIT &&
    value.history.every(isResult) &&
    Number.isFinite(value.createdAt) &&
    Number.isFinite(value.updatedAt)
  );
}

export function isTablesData(value: unknown): value is TablesData {
  if (
    !record(value) ||
    !Array.isArray(value.tables) ||
    value.tables.length > TABLE_LIMIT ||
    !value.tables.every(isTable)
  )
    return false;
  const ids = value.tables.map((table) => table.id);
  return new Set(ids).size === ids.length;
}

export function readTablesBackup(value: unknown): TablesData | null {
  if (!record(value) || value.version !== TABLES_VERSION) return null;
  return isTablesData(value.state) ? value.state : null;
}

export function isTablesBackup(
  value: unknown,
): value is { state: TablesData; version: number } {
  return readTablesBackup(value) !== null;
}

export function serializeTables(data: TablesData): string {
  return JSON.stringify({ state: data, version: TABLES_VERSION });
}

export function rowsFromRanges(
  rows: Array<{ range: string; text: string }>,
  percentile: boolean,
): Array<Omit<TableRow, 'id'>> {
  return rows.slice(0, ROW_LIMIT).map(({ range, text }) => {
    const match = /^(\d+)(?:\s*[-\u2013]\s*(\d+))?$/.exec(range.trim());
    const number = (value: string) =>
      percentile && Number(value) === 0 ? 100 : Number(value);
    const weight = match
      ? Math.min(
          WEIGHT_RANGE.max,
          Math.max(1, number(match[2] ?? match[1]!) - number(match[1]!) + 1),
        )
      : 1;
    return { text: text.slice(0, TEXT_LIMIT), weight };
  });
}
