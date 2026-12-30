import type { Entry, EntryNode } from '@/data/compendium/entry';
import type { SpellEntry } from '@/data/compendium/types';
import type { Paper } from './printLayout';

export const CARD_LIMIT = 200;
export const FONT_MAX = 2.9;
export const FONT_MIN = 2.1;
const FONT_SINGLE_MIN = 1.7;
export const FONT_STEP = 0.2;

export interface CardPart {
  from: number;
  to?: number;
  size: number;
  done?: boolean;
}

export interface CardBlock {
  entry: Entry;
  higher: boolean;
  table?: Entry;
}

export function parseCardIds(value: string | null): string[] {
  const ids = (value ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  return [...new Set(ids)].slice(0, CARD_LIMIT);
}

export function splitList(entry: Entry): Entry[] {
  if (typeof entry !== 'string' && entry.type === 'list' && entry.items)
    return entry.items.map((item) => ({ ...entry, items: [item] }));
  return [entry];
}

const isLong = (entry: Entry) =>
  typeof entry !== 'string' && Boolean(entry.type === 'table' ? entry.rows : entry.items);

function splitEntry(entry: Entry): Array<Omit<CardBlock, 'higher'>> {
  if (typeof entry !== 'string' && entry.type === 'entries') {
    const [first, ...rest] = entry.entries ?? [];
    if (typeof first === 'string' && rest.some(isLong))
      return [{ entry: { ...entry, entries: [first] } }, ...rest.flatMap(splitEntry)];
  }
  if (typeof entry !== 'string' && entry.type === 'table' && entry.rows) {
    const rest = { ...entry };
    delete rest.caption;
    return entry.rows.map((row, index) => ({
      entry: { ...(index ? rest : entry), rows: [row] },
      table: entry,
    }));
  }
  return splitList(entry).map((part) => ({ entry: part }));
}

export function joinTables(blocks: readonly CardBlock[]): CardBlock[] {
  const joined: CardBlock[] = [];
  for (const block of blocks) {
    const last = joined.at(-1);
    if (block.table && last?.table === block.table) {
      const before = last.entry as EntryNode;
      const { rows } = block.entry as EntryNode;
      joined[joined.length - 1] = {
        ...last,
        entry: { ...before, rows: [...before.rows!, ...rows!] },
      };
    } else joined.push(block);
  }
  return joined;
}

export function spellBlocks(spell: SpellEntry): CardBlock[] {
  return [
    ...spell.entries.flatMap(splitEntry).map((block) => ({ ...block, higher: false })),
    ...(spell.entriesHigherLevel ?? []).map((entry) => ({ entry, higher: true })),
  ];
}

export function activePart(parts: CardPart[]): number {
  return parts.findIndex((part) => !part.done);
}

const wholeCard = (part: CardPart, index: number) =>
  index === 0 && part.from === 0 && part.to === undefined;

export function smallestFont(part: CardPart, index: number, total: number): number {
  return !wholeCard(part, index) && (part.to ?? total) - part.from === 1
    ? FONT_SINGLE_MIN
    : FONT_MIN;
}

export function nextParts(
  parts: CardPart[],
  overflow: boolean,
  fitting: number,
  total: number,
): CardPart[] | null {
  const index = activePart(parts);
  if (index === -1) return null;
  const part = parts[index]!;
  const replace = (...next: CardPart[]) => [
    ...parts.slice(0, index),
    ...next,
    ...parts.slice(index + 1),
  ];
  if (!overflow) return replace({ ...part, done: true });
  if (part.size - FONT_STEP >= smallestFont(part, index, total) - 0.001)
    return replace({ ...part, size: Math.round((part.size - FONT_STEP) * 10) / 10 });
  if (wholeCard(part, index) && fitting === 0)
    return replace({ from: 0, to: 0, size: FONT_MAX }, { from: 0, size: FONT_MAX });
  const end = part.to ?? total;
  const split = part.from + Math.max(1, fitting);
  if (split >= end) return replace({ ...part, done: true });
  const rest: CardPart = { from: split, size: FONT_MAX };
  if (part.to !== undefined) rest.to = part.to;
  return replace({ from: part.from, to: split, size: FONT_MAX }, rest);
}

function bottomIn(body: HTMLElement, element: HTMLElement): number {
  let top = 0;
  for (
    let node: Element | null = element;
    node instanceof HTMLElement && node !== body;
    node = node.offsetParent
  )
    top += node.offsetTop;
  return top + element.offsetHeight;
}

export function measure(body: HTMLElement): { overflow: boolean; fitting: number } {
  const limit = body.clientHeight + 1;
  const units = ([...body.children] as HTMLElement[]).flatMap((child) =>
    child.hasAttribute('data-card-table')
      ? [...child.querySelectorAll<HTMLElement>('tbody > tr')]
      : [child],
  );
  const fitting = units.findIndex((unit) => bottomIn(body, unit) > limit);
  return {
    overflow: body.scrollHeight > limit,
    fitting: fitting === -1 ? units.length : fitting,
  };
}

export function sortSpells(spells: SpellEntry[], collator: Intl.Collator): SpellEntry[] {
  return [...spells].sort(
    (a, b) => a.level - b.level || collator.compare(a.name, b.name),
  );
}

export function cardGridCss(paper: Paper): string {
  const margin = paper === 'a4' ? '15mm 10mm' : '6mm 10mm';
  return `@page { size: ${paper === 'a4' ? 'A4' : 'letter'}; margin: ${margin}; }`;
}
