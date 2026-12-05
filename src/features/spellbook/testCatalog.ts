import { readFileSync } from 'node:fs';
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
