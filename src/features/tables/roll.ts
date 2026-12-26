import { parseDice, tableRanges, TEXT_LIMIT, type RandomTable } from './model';

export type Rng = () => number;

export const NESTING_LIMIT = 5;
const INLINE = /\[\[([^\]]{1,120})\]\]/g;
const INLINE_DICE = /^(\d*)[dk](\d+|%)\s*(?:([+-])\s*(\d+))?$/i;

function die(sides: number, rng: Rng): number {
  return Math.floor(rng() * sides) + 1;
}

export function rollDice(count: number, sides: number, rng: Rng): number {
  let total = 0;
  for (let index = 0; index < count; index++) total += die(sides, rng);
  return total;
}

function inlineDice(expression: string, rng: Rng): number | null {
  const match = INLINE_DICE.exec(expression.trim());
  if (!match) return null;
  const count = Number(match[1] || 1);
  const sides = match[2] === '%' ? 100 : Number(match[2]);
  if (count < 1 || count > 100 || sides < 2 || sides > 1000) return null;
  const modifier = Number(match[4] ?? 0) * (match[3] === '-' ? -1 : 1);
  return rollDice(count, sides, rng) + modifier;
}

export function findTable(tables: RandomTable[], name: string): RandomTable | undefined {
  const key = name.trim().toLocaleLowerCase();
  return tables.find((table) => table.name.trim().toLocaleLowerCase() === key);
}

function references(table: RandomTable): string[] {
  return table.rows.flatMap((row) =>
    [...row.text.matchAll(INLINE)].map((match) => match[1]!.trim()),
  );
}

export function brokenReferences(table: RandomTable, tables: RandomTable[]): string[] {
  return [
    ...new Set(
      references(table).filter((reference) =>
        reference.startsWith('@')
          ? !findTable(tables, reference.slice(1))
          : inlineDice(reference, Math.random) === null,
      ),
    ),
  ];
}

export function linkedTables(table: RandomTable, tables: RandomTable[]): RandomTable[] {
  const found: RandomTable[] = [];
  const queue = [table];
  while (queue.length) {
    for (const reference of references(queue.shift()!)) {
      const next = reference.startsWith('@')
        ? findTable(tables, reference.slice(1))
        : undefined;
      if (!next || next.id === table.id || found.includes(next)) continue;
      found.push(next);
      queue.push(next);
    }
  }
  return found;
}

export function resolveText(
  value: string,
  tables: RandomTable[],
  rng: Rng,
  depth = 0,
): string {
  return value.replace(INLINE, (whole, inner: string) => {
    const reference = inner.trim();
    if (reference.startsWith('@')) {
      const table = findTable(tables, reference.slice(1));
      if (!table || depth >= NESTING_LIMIT) return whole;
      return rollTable(table, tables, rng, depth + 1).text;
    }
    const total = inlineDice(reference, rng);
    return total === null ? whole : String(total);
  });
}

export function rollTable(
  table: RandomTable,
  tables: RandomTable[],
  rng: Rng = Math.random,
  depth = 0,
): { roll: number; rowId: string | null; text: string } {
  const dice = parseDice(table.dice);
  const ranges = tableRanges(table);
  const total = ranges.length ? ranges[ranges.length - 1]!.max : 0;
  const roll = dice ? rollDice(dice.count, dice.sides, rng) : total ? die(total, rng) : 0;
  const index = ranges.findIndex((range) => roll >= range.min && roll <= range.max);
  const row = table.rows[index];
  if (!row) return { roll, rowId: null, text: '' };
  return {
    roll,
    rowId: row.id,
    text: resolveText(row.text, tables, rng, depth).slice(0, TEXT_LIMIT * 10),
  };
}
