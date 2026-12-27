import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DATA = join(process.cwd(), 'public/data');

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

interface Pair {
  where: string;
  key: string;
  en: string;
  pl: string;
}

const DAMAGE_NAMES = new Set([
  'Obuchowe',
  'Moc',
  'Piorun',
  'Nekrotyczne',
  'Kłute',
  'Trucizna',
  'Psychiczne',
  'Promieniste',
  'Sieczne',
  'Gromu',
]);
const DAMAGE_WORDS =
  /^(Bludgeoning|Force|Power|Lightning|Necrotic|Piercing|Poison|Psychic|Radiant|Slashing|Thunder)$/;

const MISTRANSLATIONS: [RegExp, RegExp][] = [
  [/^(?!.*\b(airship|part(y|ies) (guests|crash))).*\bplanes?\b/i, /\bsamolot/i],
  [/\bbonds?\b/i, /\bobligacj/i],
  [/Yawning Portal/, /ziewa\p{L}+ portal|portal\p{L}* ziewa/iu],
  [/\bLawful (Good|Neutral|Evil)\b/, /(?<!\p{L})legaln/iu],
  [/^(Races?|Traps?|Keys?|Chests?|Bonds?)$/, /^(Wyścig|Majdan|Klaw|Klatka|Oblig)/],
  [/^Rogue:?$/, /^Łotr:?$/],
  [/\bgiants?\b/i, /(?<![\p{L}|])gigan(ci|tów|tom|tami|tach|tem)(?!\p{L})/iu],
  [/^Perception$/, /^Postrzeganie$/],
  [/^Survival$/, /^Przetrwanie$/],
  [/^Stealth$/, /^(Ukrycie|Podstęp)$/],
  [/^Nature$/, /^Natura$/],
  [/^Abjuration$/, /^(Wyrzeczenie się|Abjuracja)$/],
  [/^Enchantment$/, /^(Zachwyt|Oczarowanie)$/],
  [/^Conjuration$/, /^(Zaklinanie|Przywoływanie)$/],
  [/^Evocation$/, /^(Przywoływanie|Ewokacja)$/],
  [/^Transmutation$/, /^Transmutacja$/],
  [/\bdrow\b/i, /(?<!\p{L})Dowy(?!\p{L})/u],
  [/hexblood/i, /(sześcio|heksa)krwi/i],
  [/Hexblade/, /Sześcioostrz/],
  [/Great Old One/, /Wielki(ego)? Star(y|ego)/],
];

function isRecord(value: Json | undefined): value is { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function indexById(chapters: Json[]): Map<string, Json> {
  const index = new Map<string, Json>();
  const visit = (chapter: number, node: Json): void => {
    if (Array.isArray(node)) node.forEach((child) => visit(chapter, child));
    else if (isRecord(node)) {
      const key = `${chapter}:${String(node.id)}`;
      if (typeof node.id === 'string' && !index.has(key)) index.set(key, node);
      Object.values(node).forEach((child) => visit(chapter, child));
    }
  };
  chapters.forEach((chapter, position) => visit(position, chapter));
  return index;
}

function collect(en: Json, pl: Json, key: string, where: string, out: Pair[]): void {
  if (typeof en === 'string' && typeof pl === 'string') out.push({ where, key, en, pl });
  else if (Array.isArray(en) && Array.isArray(pl)) {
    if (en.length !== pl.length) return;
    en.forEach((child, index) => collect(child, pl[index] ?? null, key, where, out));
  } else if (isRecord(en) && isRecord(pl)) {
    for (const [name, child] of Object.entries(pl)) {
      const original = en[name];
      if (original !== undefined) collect(original, child, name, where, out);
    }
  }
}

function pairsOf(kind: string, file: string): Pair[] {
  const read = (path: string) =>
    (JSON.parse(readFileSync(path, 'utf8')) as { data: Json }).data;
  const en = indexById(read(join(DATA, kind, file)) as Json[]);
  const pl = read(join(DATA, 'pl', kind, file)) as { [key: string]: Json };
  const pairs: Pair[] = [];
  for (const [id, entry] of Object.entries(pl)) {
    const original = en.get(id);
    if (original !== undefined) collect(original, entry, '', `${file} ${id}`, pairs);
  }
  return pairs;
}

const files = ['book', 'adventure'].flatMap((kind) =>
  readdirSync(join(DATA, 'pl', kind)).map((file) => [kind, file] as const),
);

describe('Polish books', () => {
  it('names headings after their own section and avoids known mistranslations', () => {
    const headings: string[] = [];
    const words: string[] = [];
    for (const [kind, file] of files) {
      for (const { where, key, en, pl } of pairsOf(kind, file)) {
        if (key === 'name' && DAMAGE_NAMES.has(pl) && !DAMAGE_WORDS.test(en)) {
          headings.push(`${where}: ${en} -> ${pl}`);
        }
        if (
          MISTRANSLATIONS.some(([source, wrong]) => source.test(en) && wrong.test(pl))
        ) {
          words.push(`${where}: ${en.slice(0, 60)} -> ${pl.slice(0, 60)}`);
        }
      }
    }
    expect(headings).toEqual([]);
    expect(words).toEqual([]);
  }, 120_000);
});
