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

  it('declines names in links after a preposition or a verb', () => {
    const files = {
      item: 'items',
      spell: 'spells',
      creature: 'bestiary',
      variantrule: 'rules',
    } as const;
    const names = new Map<string, Set<string>>();
    for (const [tag, file] of Object.entries(files)) {
      const items = JSON.parse(readFileSync(join(ROOT, `${file}.json`), 'utf8'))
        .items as { id: string; name: string }[];
      const overlay = JSON.parse(
        readFileSync(join(ROOT, 'pl', `${file}.json`), 'utf8'),
      ) as Record<string, { name?: string } | undefined>;
      for (const { id, name } of items) {
        const key = `${tag}:${name.toLowerCase()}`;
        const local = overlay[id]?.name;
        if (local) names.set(key, (names.get(key) ?? new Set()).add(local));
      }
    }
    const governed =
      /(?<!\p{L})(?:od|do|w|bez|dla|przez|trzymając|nosi|nosisz|nosząc|dzierży|rzucić|rzuca|rzucasz|używając|jedną|swoją) \{@(item|spell|creature|variantrule) ([^{}|]*)\|[^{}|]*\|([^{}|]*)\}/giu;
    expect(
      broken(
        ({ id, pl }) =>
          !id.startsWith('books') &&
          [...pl.matchAll(governed)].some(
            ([, tag, name, shown]) =>
              /^\p{Lu}\p{Ll}+a(?: |$)/u.test(shown!) &&
              !/^(?:Narzędzia|Drzewa|Prawa|Ciała)/.test(shown!) &&
              names.get(`${tag}:${name!.toLowerCase()}`)?.has(shown!),
          ),
      ),
    ).toEqual([]);
  });

  it('agrees the Proficiency Bonus and cantrips with their words', () => {
    expect(
      broken(({ pl }) =>
        /(?<!\p{L})(?:twój|swój|jego) (?:\{@variantrule Proficiency\|XPHB\|)?premia bieg|premia biegłości\}? jest podwajany|(?:jedno|dowolnym|innym|to|kolejne) sztuczk(?:a|ą|ę)(?!\p{L})/iu.test(
          pl,
        ),
      ),
    ).toEqual([]);
  });

  it('writes the core rules with the terms of the game', () => {
    const terms: [RegExp, RegExp][] = [
      [/\bshort rest|\bspeeds?\b/i, /(?<!\p{L})prędkoś/iu],
      [/\bgrappler\b/i, /chwytak/iu],
      [/\btable leg\b/i, /noga tabeli/iu],
      [/\bthrown\b/i, /właściwoś\p{L}+ (?:\{@itemProperty T\|XPHB\|)?rzucan/iu],
      [/\branged (?:spell |weapon )?attack/i, /(?<!\p{L})zasięgow/iu],
      [/\balignment\b/i, /(?:swoje|twoje) nastawieni/iu],
      [/\bslots?\)/i, /gniazd/iu],
      [/\bscimitar/i, /scimitar/iu],
      [/\bhalfling/i, /(?<!\p{L})halfling/iu],
      [/\btiefling/i, /(?<!\p{L})tiefling/iu],
      [/\bbeholder/i, /(?<!\p{L})beholder/iu],
      [/\bmind flayer|\billithid/i, /(?<!\p{L})iluzyt/iu],
      [/\baboleth/i, /(?<!\p{L})(?:oblich|aboleth|aboletys)/iu],
      [/\bdemiplan/i, /(?<!\p{L})demiplan/iu],
      [/\bflumph/i, /(?<!\p{L})flumph/iu],
    ];
    const visible = (text: string) =>
      text.replace(/\{@\w+ ([^{}|]*)(?:\|([^{}|]*))?(?:\|([^{}|]*))?[^{}]*\}/g, '$3');
    for (const [english, polish] of terms)
      expect(
        broken(
          ({ id, en, pl }) =>
            !id.startsWith('books') &&
            en !== pl &&
            english.test(plain(en)) &&
            polish.test(visible(pl)),
        ),
        String(polish),
      ).toEqual([]);
  });

  it('has no numbers with a stray leading zero', () => {
    expect(
      broken(
        ({ en, pl }) =>
          /(?<![\d.,:/-]|\d )0\d/.test(pl) && !/(?<![\d.,:/-]|\d )0\d/.test(en),
      ),
    ).toEqual([]);
  });

  it('does not call the Challenge Rating hit points or a save DC', () => {
    expect(
      broken(
        ({ en, pl }) =>
          /\bCR \d|\bchallenge rating of\b/i.test(plain(en)) &&
          !/\bhit points?\b|\bHP\b/i.test(plain(en)) &&
          /(?<!\p{L})PW \d/u.test(plain(pl)),
      ),
    ).toEqual([]);
  });

  it('has no words from a literal or partial translation', () => {
    expect(
      pairs
        .filter(
          ({ en, pl }) =>
            en !== pl &&
            !/\.webp$/.test(pl) &&
            (/(?<!\p{L})(?:eldryck|utołowa|weszłeś|zauracz|formidabil|sweepingow|flourishami|enchanter(?:zy|ów)|liszard|jacuzzi|dodaćblo|ośinc)|Potworów Potworów|przy tabeli (?:gry|operacyjn)|Sugerowane zajęcia|5etools Uwaga/iu.test(
              pl,
            ) ||
              /\|(?:minor|major) (?:beneficial|detrimental)\}/.test(pl)),
        )
        .map(({ id, pl }) => `${id}: ${pl.slice(0, 120)}`),
    ).toEqual([]);
  });

  it('names the attacks of a Multiattack like the actions', () => {
    type Action = { name?: string; entries?: unknown };
    const text = (value: unknown): string =>
      typeof value === 'string'
        ? plain(value)
        : value && typeof value === 'object'
          ? Object.values(value).map(text).join(' ')
          : '';
    const bare = (name = '') => name.replace(/\s*[({].*/, '').trim();
    const homebrew = join(process.cwd(), 'src/data/fumble-homebrew');
    const different: string[] = [];
    for (const root of [ROOT, homebrew]) {
      const items = JSON.parse(readFileSync(join(root, 'bestiary.json'), 'utf8'))
        .items as { id: string; actions?: Action[] }[];
      const overlay = JSON.parse(
        readFileSync(join(root, 'pl/bestiary.json'), 'utf8'),
      ) as Record<string, { actions?: Action[] } | undefined>;
      for (const { id, actions = [] } of items) {
        const local = overlay[id]?.actions ?? [];
        if (local.length !== actions.length) continue;
        actions.forEach((action, index) => {
          if (!action.name?.startsWith('Multiattack')) return;
          const english = text(action.entries);
          const polish = text(local[index]!.entries).toLowerCase();
          actions.forEach((other, position) => {
            const name = bare(other.name);
            const shown = bare(local[position]!.name).toLowerCase();
            if (position === index || !/^[A-Z][\w' -]{4,}$/.test(name) || !shown) return;
            if (!new RegExp(`\\b${name}\\b`).test(english)) return;
            const stems = shown
              .split(/[^\p{L}]+/u)
              .filter((word) => word.length > 5)
              .map((word) => word.slice(0, 4));
            if (stems.some((stem) => !polish.includes(stem)))
              different.push(`${id}: ${shown}: ${polish.slice(0, 120)}`);
          });
        });
      }
    }
    expect(different).toEqual([]);
  });

  it('uses one Polish name for monsters, classes and materials', () => {
    const names =
      /(?<![\p{L}/])(?:ilithid|iluzyc|iluzoń|oblih|wrock|oblex|simulakr|fylakter|mithril|tarrasque|tarrask|grimlock|maryd|eladryn|wyvern|myconid|vegepygm|artificer)\p{L}*/iu;
    const visible = (text: string) =>
      text.replace(/\{@\w+ ([^{}|]*)(?:\|([^{}|]*))?(?:\|([^{}|]*))?[^{}]*\}/g, '$3');
    expect(
      broken(
        ({ id, en, pl }) =>
          !id.startsWith('books') &&
          en !== pl &&
          !/\.webp$|\|/.test(visible(pl)) &&
          names.test(visible(pl.replace(/\{@filter ([^{}|]*)[^{}]*\}/g, '$1'))),
      ),
    ).toEqual([]);
  });

  it('agrees conditions with the words around them', () => {
    expect(
      broken(({ pl }) =>
        /(?:lub|albo|i) zostać \{@condition [^{}|]*\|[^{}|]*\|\p{L}+[yi]\}|\{@condition [^{}|]*\|[^{}|]*\|\p{L}+[yi]\} (?:stworzenie|istota)(?!\p{L})|(?:stworzeniem|celem) jest \{@condition/iu.test(
          pl,
        ),
      ),
    ).toEqual([]);
  });

  it('declines areas of effect after their size', () => {
    expect(
      broken(({ pl }) =>
        /\d+-stopow(?:ym|ej) (?:\{@variantrule [^{}|]*\|[^{}|]*\|)?(?:Stożek|Linia|Sześcian|Kula|Walec|Emanacja)(?!\p{L})/iu.test(
          pl,
        ),
      ),
    ).toEqual([]);
  });

  it('declines the basic terms of the class texts', () => {
    expect(
      broken(
        ({ id, pl }) =>
          !id.startsWith('books') &&
          /(?<!\p{L})(?:używać|używasz|użyć|używając) [^.]{0,80}jako ognisko magiczne|(?<!\p{L})(?:w|z) Rozdział(?!\p{L})|znasz dwa sztuczki|krótkiego lub (?:\{[^{}]*\|)?długi odpoczynek|nie zakończysz (?:\{[^{}]*\|)?krótki /iu.test(
            pl,
          ),
      ),
    ).toEqual([]);
    expect(
      broken(({ pl }) =>
        /(?<!\p{L})(?:ST|MG)\.\p{Lu}|(?<!\p{L})ST (?:\{@dc|ST \d)/u.test(pl),
      ),
    ).toEqual([]);
    expect(
      broken(
        ({ id, en, pl }) =>
          !id.startsWith('books') &&
          /\bfeat\b/.test(plain(en)) &&
          !/talent/i.test(en) &&
          /(?<!\p{L})talent(?!\p{L})/iu.test(plain(pl)),
      ),
    ).toEqual([]);
  });

  it('lets the target take the damage of its own saving throw', () => {
    expect(
      broken(({ pl }) =>
        /(?<!\p{L})(?:musi|muszą|musisz) (?:\p{L}+ )?(?:wykonać|zdać) rzut obronny (?:[^.!?]|\.(?=\S))*?, zadając/iu.test(
          pl,
        ),
      ),
    ).toEqual([]);
  });

  it('ends an effect only on a success', () => {
    expect(
      broken(
        ({ en, pl }) =>
          /ending the effect on (?:itself|\w+self) on a success/i.test(en) &&
          !/sukces|udan|powodz|pomyśln|zda /iu.test(pl),
      ),
    ).toEqual([]);
  });

  it('names weapon masteries as their rules do', () => {
    const read = (file: string) =>
      JSON.parse(readFileSync(join(ROOT, 'pl', file), 'utf8')) as Record<
        string,
        { name?: string; mastery?: string }
      >;
    const names = new Set(Object.values(read('masteries.json')).map(({ name }) => name));
    const unknown = Object.entries(read('items.json')).flatMap(([id, { mastery }]) =>
      (mastery ?? '')
        .split(', ')
        .filter((name) => name && !names.has(name))
        .map((name) => `${id}: ${name}`),
    );
    expect(unknown).toEqual([]);
  });

  it('measures square areas by their side', () => {
    const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;
    expect(
      broken(
        ({ en, pl }) =>
          /\d(?:-foot| feet)[- ]square/.test(en) &&
          count(pl, /st[oó]py? kwadratow/g) > count(en, /square f(?:ee|oo)t/g),
      ),
    ).toEqual([]);
  });

  it('uses the terms of the rules for saves, conditions, planes, and initiative', () => {
    expect(
      broken(
        ({ id, pl }) =>
          !id.startsWith('books') &&
          /nie wykona rzutu obronnego|poziom\p{L}* istnienia|(?<!\p{L})posiada\p{L}* stan(?:y|u)?(?!\p{L})|liczb\p{L}* inicjatywy|nie może reagować|(?<!\p{L})(?:rozumie|zna|znasz) Otchłań?|(?<!\p{L})CT(?!\p{L})/iu.test(
            pl,
          ),
      ),
    ).toEqual([]);
  });

  it('uses one name for obscured areas, shifters, hexbloods, and Druidic', () => {
    expect(
      broken(
        ({ id, pl }) =>
          !id.startsWith('books') &&
          /(?<!\p{L})(?:silnie|mocno|lekko) przesłonięt|(?<!\p{L})druidzk\p{L}+|(?<![\p{L}@/|-])(?:shifter|hexblood)(?:a|ów|zy|em|owie)?(?![\p{L}|.-])/iu.test(
            pl,
          ),
      ),
    ).toEqual([]);
  });

  it('declines book titles and Difficulty Class', () => {
    expect(
      broken(({ pl }) =>
        /(?<!\p{L})[wz] \{@(?:book|i|italic) (?:Podręcznik|Przewodnik|Monster Manual|Player's|Dungeon Master's|Volo's)(?!\p{L})|(?<!\p{L})(?:swojej|twojej|własnej) Stop(?:nia|niu) Trudności/iu.test(
          pl,
        ),
      ),
    ).toEqual([]);
  });
});
