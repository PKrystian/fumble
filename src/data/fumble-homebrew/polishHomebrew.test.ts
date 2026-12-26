import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(process.cwd(), 'src/data/fumble-homebrew');

type Pair = { id: string; en: string; pl: string };

function collect(en: unknown, pl: unknown, id: string, out: Pair[]): void {
  if (typeof en === 'string' && typeof pl === 'string') out.push({ id, en, pl });
  else if (Array.isArray(en) && Array.isArray(pl) && en.length === pl.length)
    en.forEach((value, index) => collect(value, pl[index], id, out));
  else if (en && pl && typeof en === 'object' && typeof pl === 'object')
    for (const [key, value] of Object.entries(pl))
      if (key in en) collect((en as Record<string, unknown>)[key], value, id, out);
}

const pairs: Pair[] = [];
for (const file of readdirSync(join(ROOT, 'pl'))) {
  const { items } = JSON.parse(readFileSync(join(ROOT, file), 'utf8')) as {
    items: { id: string }[];
  };
  const overlay = JSON.parse(readFileSync(join(ROOT, 'pl', file), 'utf8')) as Record<
    string,
    unknown
  >;
  for (const entry of items) collect(entry, overlay[entry.id], entry.id, pairs);
}

const broken = (test: (pair: Pair) => boolean) =>
  pairs.filter(test).map(({ id, pl }) => `${id}: ${pl.slice(0, 120)}`);
const distances = (text: string) =>
  [...text.matchAll(/(\d+)(?:[- ](?:feet|foot|ft)|[- ]?stopow|[- ]st[oó]p)/g)]
    .map((match) => Number(match[1]))
    .sort((a, b) => a - b);

describe('Polish Fumble homebrew', () => {
  it('keeps distances in feet', () => {
    expect(pairs.length).toBeGreaterThan(5000);
    const metric = new Map([
      [90, 30],
      [15, 5],
      [10, 3],
    ]);
    expect(
      broken(({ en, pl }) => {
        const own = distances(pl);
        const original = distances(en);
        return (
          own.length === original.length &&
          own.some((value, index) => metric.get(original[index]!) === value)
        );
      }),
    ).toEqual([]);
  });

  it('keeps Disadvantage and closed markup', () => {
    expect(
      broken(
        ({ en, pl }) =>
          /disadvantage on/i.test(en) &&
          !/(?<!dis)advantage/i.test(en) &&
          !/utrudni|disadvantage/i.test(pl),
      ),
    ).toEqual([]);
    expect(broken(({ pl }) => /\{@i\}|\{@b\}/.test(pl))).toEqual([]);
  });
});
