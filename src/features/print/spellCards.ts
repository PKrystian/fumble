import type { Entry } from '@/data/compendium/entry';
import type { SpellEntry } from '@/data/compendium/types';
import type { Paper } from './printLayout';

export const CARD_LIMIT = 200;
export const FONT_MAX = 2.9;
export const FONT_MIN = 2.1;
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
}

export function parseCardIds(value: string | null): string[] {
  const ids = (value ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  return [...new Set(ids)].slice(0, CARD_LIMIT);
}

export function splitEntry(entry: Entry): Entry[] {
  if (typeof entry !== 'string' && entry.type === 'list' && entry.items)
    return entry.items.map((item) => ({ ...entry, items: [item] }));
  return [entry];
}

export function spellBlocks(spell: SpellEntry): CardBlock[] {
  return [
    ...spell.entries.flatMap(splitEntry).map((entry) => ({ entry, higher: false })),
    ...(spell.entriesHigherLevel ?? []).map((entry) => ({ entry, higher: true })),
  ];
}

export function activePart(parts: CardPart[]): number {
  return parts.findIndex((part) => !part.done);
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
  if (part.size - FONT_STEP >= FONT_MIN - 0.001)
    return replace({ ...part, size: Math.round((part.size - FONT_STEP) * 10) / 10 });
  const end = part.to ?? total;
  const split = part.from + Math.max(1, fitting);
  if (split >= end) return replace({ ...part, done: true });
  const rest: CardPart = { from: split, size: FONT_MAX };
  if (part.to !== undefined) rest.to = part.to;
  return replace({ from: part.from, to: split, size: FONT_MAX }, rest);
}

export function measure(body: HTMLElement): { overflow: boolean; fitting: number } {
  const limit = body.clientHeight + 1;
  const children = [...body.children] as HTMLElement[];
  const fitting = children.findIndex(
    (child) => child.offsetTop + child.offsetHeight > limit,
  );
  return {
    overflow: body.scrollHeight > limit,
    fitting: fitting === -1 ? children.length : fitting,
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
