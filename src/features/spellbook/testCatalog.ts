import { readFileSync } from 'node:fs';
import { localizeItems, type CategoryOverlay } from '@/data/compendium/localize';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import { join } from 'node:path';

const cache = new Map<string, unknown[]>();

export function generatedItems(category: string): unknown[] {
  const cached = cache.get(category);
  if (cached) return cached;
  const items = (
    JSON.parse(
      readFileSync(join(process.cwd(), 'src/data/generated', `${category}.json`), 'utf8'),
    ) as { items: unknown[] }
  ).items;
  cache.set(category, items);
  return items;
}

export function polishItems(category: string): unknown[] {
  const cached = cache.get(`pl/${category}`);
  if (cached) return cached;
  const overlay = JSON.parse(
    readFileSync(
      join(process.cwd(), 'src/data/generated/pl', `${category}.json`),
      'utf8',
    ),
  ) as CategoryOverlay;
  const items = localizeItems(
    generatedItems(category) as CompendiumEntryBase[],
    overlay,
    'pl',
  );
  cache.set(`pl/${category}`, items);
  return items;
}
