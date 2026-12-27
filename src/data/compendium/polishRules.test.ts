import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(process.cwd(), 'src/data/generated');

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
  if (file === 'bardify.json' || file === 'names.json') continue;
  let source: { items?: { id: string }[] };
  try {
    source = JSON.parse(readFileSync(join(ROOT, file), 'utf8'));
  } catch {
    continue;
  }
  const overlay = JSON.parse(readFileSync(join(ROOT, 'pl', file), 'utf8')) as Record<
    string,
    unknown
  >;
  for (const entry of source.items ?? [])
    if (entry.id && overlay[entry.id])
      collect(entry, overlay[entry.id], `${file}:${entry.id}`, pairs);
}

const plain = (text: string) =>
  text.replace(/\{@\w+ ([^{}|]*)(?:\|([^{}|]*))?(?:\|([^{}|]*))?[^{}]*\}/g, '$1 $3');
const broken = (test: (pair: Pair) => boolean) =>
  pairs.filter(test).map(({ id, pl }) => `${id}: ${pl.slice(0, 120)}`);

describe('rules in Polish texts', () => {
  it('reads the overlays', () => {
    expect(pairs.length).toBeGreaterThan(100000);
  });

  it('does not turn Disadvantage into Advantage', () => {
    expect(
      broken(
        ({ en, pl }) =>
          /\bdisadvantage on\b/.test(en) &&
          !/(?<!dis)\badvantage\b/i.test(en) &&
          /przewag/i.test(pl) &&
          !/utrudni/i.test(pl),
      ),
    ).toEqual([]);
  });

  it('does not turn Immunity into Resistance', () => {
    expect(
      broken(
        ({ en, pl }) =>
          /\bimmun(?:e|ity) to\b/i.test(en) &&
          /(?<!wodo)odporn/i.test(pl) &&
          !/niewrażliw|immunity/i.test(pl),
      ),
    ).toEqual([]);
  });

  it('keeps force and thunder damage', () => {
    expect(broken(({ pl }) => /wymu\S+ obraże/i.test(pl))).toEqual([]);
    expect(
      broken(
        ({ en, pl }) =>
          /\bthunder damage\b/.test(plain(en)) && !/grom|grzmot|dźwięk/i.test(plain(pl)),
      ),
    ).toEqual([]);
  });

  it('uses one name for every size', () => {
    expect(
      broken(
        ({ en, pl }) =>
          /\b(?:Tiny|Gargantuan)\b/.test(en) &&
          /\b(?:Znikom|Kolosaln|Gargantu)\p{L}+/u.test(pl),
      ),
    ).toEqual([]);
    expect(
      broken(
        ({ en, pl }) =>
          /\bHuge or smaller\b/.test(en) && !/wielk\p{L}+ lub mniejsz/iu.test(pl),
      ),
    ).toEqual([]);
  });

  it('has no words broken by earlier replacements', () => {
    expect(
      broken(({ pl }) =>
        /(?<!\p{L})(?:ładowuj|premia[uy]|komórkaow|nadprzyrodzenie|niezdefiniowan|undefined)/iu.test(
          pl,
        ),
      ),
    ).toEqual([]);
    expect(
      broken(({ pl }) => /powal\p{L}+ \{@condition prone[^|]*\}/iu.test(pl)),
    ).toEqual([]);
    expect(
      broken(({ en, pl }) => /\bWisdom\b/.test(en) && /roztropno/i.test(pl)),
    ).toEqual([]);
    expect(
      broken(({ en, pl }) => /\bspell slots?\b/i.test(en) && /komór/i.test(pl)),
    ).toEqual([]);
  });

  it('uses one term for every game concept', () => {
    const terms: [RegExp, RegExp][] = [
      [
        /\bcreatures?\b/i,
        /(?<!\p{L})stw(?:ór|or(?:a|owi|em|ze|y|ów|om|ami|ach))(?!\p{L})/iu,
      ],
      [/\bbonus action\b/i, /(?<!\p{L})dodatkow(?:ą|a|ej|e|ych) akcj/iu],
      [
        /\bability scores?\b/i,
        /(?<!\p{L})współczynnik(?!\p{L}* (?:jakości|lojalności|ten))/iu,
      ],
      [/\bspell slots?\b/i, /(?<!\p{L})pol(?:e|a|u|em) zaklę/iu],
      [/\bsorcery points?\b/i, /punkt\p{L}* (?:magii|zaklęć|czarodziejstwa)/iu],
      [/\bCommon\b/, /(?:rozumie\p{L}*|mówi\p{L}*|zna) (?:potoczn|zwyczajn|pospolit)/iu],
      [/\bimmunit/i, /immunitet/i],
      [
        /\bchallenge rating\b/i,
        /(?:ocen|poziom|próg|prog|wskaźnik|współczynnik)\p{L}* wyzwania/iu,
      ],
    ];
    const extra = /\b(?:additional|extra) (?:bonus )?action/i;
    for (const [english, polish] of terms)
      expect(
        broken(
          ({ en, pl }) => english.test(en) && !extra.test(en) && polish.test(plain(pl)),
        ),
      ).toEqual([]);
  });

  it('agrees the neuter noun for a creature with its words', () => {
    expect(
      broken(({ pl }) =>
        /(?<!\p{L})(?:każdy|jeden|ten|inny|wybrany|dowolny) stworzenie(?!\p{L})|stworzenie, który (?:nie|może|musi|kończy|wejdzie)|rzut obronne/iu.test(
          pl,
        ),
      ),
    ).toEqual([]);
  });

  it('has no spaces inside brackets around a roll', () => {
    expect(broken(({ pl }) => /\( \{@|\} \)/.test(pl))).toEqual([]);
  });

  it('shows the 2014 Cleric table with 2014 features', () => {
    const classes = JSON.parse(readFileSync(join(ROOT, 'pl/classes.json'), 'utf8'));
    const rows = classes['cleric-phb'].table.rows as string[][];
    expect(rows[2]![2]).toBe('-');
    expect(rows[6]![2]).toBe('-');
    expect(rows[18]![2]).toBe('Zwiększenie Wartości Cech');
  });

  it('keeps saving throws apart from ability checks', () => {
    const ability = '(?:Sił|Zręcznoś|Kondycj|Inteligencj|Mądroś|Charyzm)';
    const check = new RegExp(`(?:zdać|wykonać|zda|wykonuje) test ${ability}`);
    expect(
      broken(
        ({ en, pl }) =>
          /saving throw/i.test(plain(en)) &&
          !/\bchecks?\b/i.test(plain(en)) &&
          check.test(plain(pl)),
      ),
    ).toEqual([]);
  });

  it('declines the names of rules inside sentences', () => {
    const terms =
      'Advantage|Disadvantage|Speed|Bonus Action|Reaction|Initiative|Hit Points|Armor Class|Concentration';
    const nominative = new RegExp(
      `(?<![\\p{L}])(?:masz|mają|zyskujesz|swojej|do|jako|liczbę) \\{@(?:variantrule|status) (?:${terms})(?:\\|\\w+)?\\}`,
      'iu',
    );
    expect(broken(({ en, pl }) => en !== pl && nominative.test(pl))).toEqual([]);
  });

  it('names blindsight and skills like the original', () => {
    expect(
      broken(
        ({ en, pl }) =>
          /^(?:darkvision[^,]*, )?blindsight \d/i.test(en) && !/ślepowidzenie/i.test(pl),
      ),
    ).toEqual([]);
    const skills = (text: string) =>
      [...text.matchAll(/\{@skill ([^{}|]*)/g)].map((match) => match[1]).sort();
    expect(
      broken(({ id, en, pl }) => {
        const own = skills(pl);
        return !id.startsWith('skills') && own.join() !== skills(en).join();
      }),
    ).toEqual([]);
  });

  it('uses the coin names of the rules', () => {
    const coins: [RegExp, RegExp][] = [
      [/\b\d[\d,]* GP\b/, /\bzłotych\b|\bGP\b|\bzłotówk/i],
      [/\b\d[\d,]* SP\b/, /\bSP\b|srebrnik/i],
      [/\b\d[\d,]* CP\b/, /\bCP\b|miedziak/i],
    ];
    expect(
      broken(
        ({ en, pl }) =>
          en !== pl &&
          coins.some(
            ([source, wrong]) => source.test(plain(en)) && wrong.test(plain(pl)),
          ),
      ),
    ).toEqual([]);
  });

  it('has no leftovers of literal translations', () => {
    expect(
      broken(({ pl }) =>
        /\bkantrip|lekarz\p{L}* rodzinn|zdolnoś\p{L}* czarodziejsk|(?<!\p{L})Zamawiania(?!\p{L})| to \{@condition /iu.test(
          pl,
        ),
      ),
    ).toEqual([]);
    expect(
      broken(
        ({ en, pl }) =>
          /\bspellcaster/i.test(en) &&
          !/wizard/i.test(en) &&
          /(?<!\p{L})czarodziej/iu.test(plain(pl)),
      ),
    ).toEqual([]);
  });

  it('keeps every paragraph of monster and species descriptions', () => {
    const missing: string[] = [];
    for (const file of ['bestiary.json', 'species.json']) {
      const items = JSON.parse(readFileSync(join(ROOT, file), 'utf8')).items as Record<
        string,
        unknown
      >[];
      const overlay = JSON.parse(readFileSync(join(ROOT, 'pl', file), 'utf8')) as Record<
        string,
        Record<string, unknown> | undefined
      >;
      for (const item of items)
        for (const field of ['lore', 'gallery']) {
          const source = item[field];
          const target = overlay[item.id as string]?.[field];
          if (Array.isArray(source) && source.length)
            if (Array.isArray(target) ? target.length < source.length : field === 'lore')
              missing.push(`${file}:${String(item.id)}.${field}`);
        }
    }
    expect(missing).toEqual([]);
  });

  it('declines Exhaustion after the word level', () => {
    expect(
      broken(({ pl }) =>
        /poziom\p{L}* \{@(?:condition|status) exhaustion(?:\|\w*)?(?:\|Wyczerpanie)?\}/iu.test(
          pl,
        ),
      ),
    ).toEqual([]);
  });

  it('expands every item template', () => {
    for (const root of [ROOT, join(ROOT, 'pl')])
      expect(readFileSync(join(root, 'items.json'), 'utf8')).not.toContain('{#item');
  });

  it('declines companions in encounter tables', () => {
    const encounters = JSON.stringify(
      JSON.parse(readFileSync(join(ROOT, 'pl/encounters.json'), 'utf8')),
    );
    expect(
      encounters.match(
        / z (?:\{@dice [^}]+\}|\d+d?\d*) \{@creature [^|{}]*\|[^|{}]*\|[^{}]*(?:gobliny|bandyci|orki|koboldy|orogi)\}/g,
      ),
    ).toBeNull();
  });

  it('has no words copied from a machine translation of magic items', () => {
    expect(
      broken(
        ({ id, en, pl }) =>
          /\(zapisz \{@dc|(?:zużyte|wydane|poniesione) (?:opłaty|koszty)|(?<!\p{L})(?:animowan(?:y|a|e|ych)) (?!film)|wyb(?:ór|oru|orem) wojenn/iu.test(
            pl,
          ) ||
          (id.startsWith('items') &&
            /\bstaff\b/i.test(en) &&
            /\bcharges?\b/.test(en) &&
            /personel/i.test(pl)) ||
          (/\bclub\b/i.test(en) && /(?<!\p{L})wielkim? klub/iu.test(pl)),
      ),
    ).toEqual([]);
  });

  it('describes name tables instead of people', () => {
    const names = readFileSync(join(ROOT, 'pl/names.json'), 'utf8');
    expect(names).not.toMatch(/"option":\s*"[^"]*(?:samiec|kobieta|mężczyzna)/i);
  });

  it('writes item and monster names like the original', () => {
    const lower: string[] = [];
    for (const file of ['items.json', 'bestiary.json']) {
      const items = JSON.parse(readFileSync(join(ROOT, file), 'utf8')).items as {
        id: string;
        name: string;
      }[];
      const overlay = JSON.parse(readFileSync(join(ROOT, 'pl', file), 'utf8')) as Record<
        string,
        { name?: string } | undefined
      >;
      for (const { id, name } of items) {
        const words = name.replace(/\([^)]*\)/g, '').trim();
        const local = overlay[id]?.name?.replace(/\([^)]*\)/g, '').trim();
        if (/^\S+ [A-Z]\S*$/.test(words) && local && /^\S+ \p{Ll}{4,}$/u.test(local))
          lower.push(`${file}:${id}: ${local}`);
      }
    }
    expect(lower).toEqual([]);
  });

  it('keeps the proper names of characters', () => {
    const names = JSON.parse(readFileSync(join(ROOT, 'pl/bestiary.json'), 'utf8'));
    expect(names['lorry-wanwillow'].name).toBe('Lorry Wanwillow');
    expect(names['renaer-neverember'].name).toBe('Renaer Neverember');
    expect(names['walnut-dankgrass'].name).toBe('Walnut Dankgrass');
  });
});
