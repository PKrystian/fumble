import type { CompendiumCategoryId } from '@/data/compendium/types';
import { categoryTextFields } from './validateImported';

const DESCRIPTIONS = new Set([
  'entries',
  'entriesHigherLevel',
  'intro',
  'lore',
  'lairActions',
  'regionalEffects',
  'items',
  'tables',
  'blocks',
  'attackEntries',
  'hitEntries',
]);
const CELLS = new Set(['row', 'colLabels']);

const plain = (value: unknown) => (typeof value === 'number' ? String(value) : value);

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function described(value: unknown): unknown {
  if (!isObject(value)) return tidy(plain(value));
  const node = tidy(value) as Record<string, unknown>;
  if (node.type !== undefined) return node;
  const type = Array.isArray(node.rows) ? 'table' : 'entries';
  return Array.isArray(node.rows) || Array.isArray(node.entries)
    ? { type, ...node }
    : node;
}

function tidy(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(tidy);
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => {
      if (!Array.isArray(child)) return [key, tidy(child)];
      if (DESCRIPTIONS.has(key)) return [key, child.map(described)];
      if (CELLS.has(key)) return [key, child.map((cell) => tidy(plain(cell)))];
      if (key === 'rows')
        return [
          key,
          child.map((row) =>
            Array.isArray(row) ? row.map((cell) => tidy(plain(cell))) : tidy(row),
          ),
        ];
      return [key, tidy(child)];
    }),
  );
}

export function tidyImported<T>(category: CompendiumCategoryId, data: T): T {
  const fields = new Set(categoryTextFields[category] ?? []);
  return Object.fromEntries(
    Object.entries(tidy(data) as Record<string, unknown>).map(([key, value]) => [
      key,
      fields.has(key) ? plain(value) : value,
    ]),
  ) as T;
}
