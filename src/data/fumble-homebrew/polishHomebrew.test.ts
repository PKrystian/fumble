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

  it('translates the components of every spell', () => {
    const { items } = JSON.parse(readFileSync(join(ROOT, 'spells.json'), 'utf8')) as {
      items: { id: string; components: string; classes: string[] }[];
    };
    const overlay = JSON.parse(
      readFileSync(join(ROOT, 'pl/spells.json'), 'utf8'),
    ) as Record<string, { components?: string; classes?: string[] }>;
    const letters = (text = '') => text.replace(/ \(.*/, '');
    for (const { id, components, classes } of items) {
      expect(overlay[id]?.classes, id).toHaveLength(classes.length);
      expect(overlay[id]?.classes?.join(), id).not.toMatch(/Witch|Wizard|Warlock/);
      const local = overlay[id]?.components;
      expect(letters(local), id).toBe(letters(components).replace('V', 'W'));
      expect(local?.includes('('), id).toBe(components.includes('('));
      if (components.includes('(')) expect(local, id).not.toContain(components.slice(-20));
    }
  });

  it('uses the terms of the rules', () => {
    expect(
      broken(({ pl }) =>
        /Multiatak|oszczędzani\p{L}* (?:energii|mocy)|nieudanego zapisu|osiągnięcia zasięgu|dosięgnięcia \d|[Cc]elem jest (?:w ten sposób )?\{@condition|podopiecznych\./u.test(
          pl,
        ),
      ),
    ).toEqual([]);
    expect(
      broken(
        ({ en, pl }) =>
          /\bspeed\b/i.test(en) &&
          !/Horseshoes/.test(en) &&
          /(?<!\p{L})prędkoś/iu.test(pl),
      ),
    ).toEqual([]);
    expect(
      broken(
        ({ id, en, pl }) =>
          /\bstrain\b/i.test(en) &&
          !/mutated strain/i.test(en) &&
          !id.startsWith('apothecary') &&
          /(?<!\p{L})(?:szczep|odkształc|napięci)/iu.test(pl),
      ),
    ).toEqual([]);
  });
});
