import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '@/i18n/dictionaries/en';
import pl from '@/i18n/dictionaries/pl';
import { repairLocalizedMeasurements } from './localizeValue';

const GEN = join(process.cwd(), 'src/data/generated');
const DAMAGE_TYPES = [
  'Kwas',
  'Obuchowe',
  'Zimno',
  'Ogień',
  'Moc',
  'Piorun',
  'Nekrotyczne',
  'Kłute',
  'Trucizna',
  'Psychiczne',
  'Promieniste',
  'Sieczne',
  'Gromu',
];
const DAMAGE_FIELDS = new Set([
  'damage',
  'immune',
  'immunities',
  'resist',
  'resistances',
  'vulnerable',
  'vulnerabilities',
]);
const STRUCTURAL_TYPES = new Set([
  'adventure',
  'appendix',
  'attack',
  'cell',
  'chapter',
  'entries',
  'episode',
  'gallery',
  'hr',
  'image',
  'inline',
  'inset',
  'insetReadaloud',
  'internal',
  'item',
  'itemSpell',
  'itemSub',
  'level',
  'link',
  'list',
  'options',
  'part',
  'quote',
  'randomByLevel',
  'refFeat',
  'refOptionalfeature',
  'refSubclassFeature',
  'section',
  'statblock',
  'statblockInline',
  'table',
  'tableGroup',
]);
const LEGACY_DAMAGE_WORD =
  /\b(?:tłuczen\p{L}*|tłucz\p{L}*|kłuci\p{L}*|przekłuw\p{L}*|przeszywaj\p{L}*|przebijaj\p{L}*|cię[tci]\p{L}*|tnąc\p{L}*|sił\p{L}*|martwic\p{L}*|promienn(?!iste)\p{L}*|blask\p{L}*|promieniowani\p{L}*|grzmot\p{L}*|dźwięk\p{L}*|błyskawic\p{L}*|zatruć)\b/iu;

function flatten(obj: unknown, prefix = ''): string[] {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return [prefix];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    flatten(v, prefix ? `${prefix}.${k}` : k),
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function collectStructuralTypeMismatches(
  source: unknown,
  overlay: unknown,
  path: string,
  mismatches: string[],
): void {
  if (Array.isArray(source)) {
    if (!Array.isArray(overlay)) return;
    source.forEach((value, index) =>
      collectStructuralTypeMismatches(
        value,
        overlay[index],
        `${path}[${index}]`,
        mismatches,
      ),
    );
    return;
  }
  const sourceRecord = asRecord(source);
  const overlayRecord = asRecord(overlay);
  if (!sourceRecord || !overlayRecord) return;
  if (
    typeof sourceRecord.type === 'string' &&
    STRUCTURAL_TYPES.has(sourceRecord.type) &&
    overlayRecord.type !== undefined &&
    overlayRecord.type !== sourceRecord.type
  )
    mismatches.push(`${path}: ${sourceRecord.type} -> ${String(overlayRecord.type)}`);
  for (const [key, value] of Object.entries(sourceRecord))
    if (Array.isArray(value) || asRecord(value))
      collectStructuralTypeMismatches(
        value,
        overlayRecord[key],
        `${path}.${key}`,
        mismatches,
      );
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function collectLegacyDamageFields(value: unknown, key = '', path = ''): string[] {
  if (Array.isArray(value))
    return value.flatMap((item, index) =>
      collectLegacyDamageFields(item, key, `${path}[${index}]`),
    );
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([childKey, childValue]) =>
      collectLegacyDamageFields(
        childValue,
        childKey,
        path ? `${path}.${childKey}` : childKey,
      ),
    );
  if (
    typeof value === 'string' &&
    DAMAGE_FIELDS.has(key) &&
    LEGACY_DAMAGE_WORD.test(value)
  )
    return [`${path}: ${value}`];
  return [];
}

const LINKABLE: Record<string, string> = {
  spell: 'spells',
  condition: 'conditions',
  status: 'conditions',
  disease: 'conditions',
  feat: 'feats',
  background: 'backgrounds',
  race: 'species',
  item: 'items',
  class: 'classes',
  creature: 'bestiary',
  action: 'actions',
  optfeature: 'optionalfeatures',
  deity: 'deities',
  hazard: 'hazards',
  reward: 'boons',
  variantrule: 'rules',
  skill: 'skills',
  sense: 'senses',
  language: 'languages',
  object: 'objects',
  vehicle: 'vehicles',
  recipe: 'recipes',
  facility: 'facilities',
  cult: 'cultsboons',
  boon: 'cultsboons',
  itemMastery: 'masteries',
  charoption: 'charoptions',
  table: 'tables',
  deck: 'decks',
  card: 'decks',
};

function loadArray(cat: string): { id: string }[] {
  try {
    const raw: unknown = JSON.parse(readFileSync(join(GEN, `${cat}.json`), 'utf8'));
    if (Array.isArray(raw)) return raw as { id: string }[];
    return (Object.values(raw as object).find(Array.isArray) as { id: string }[]) ?? [];
  } catch {
    return [];
  }
}

const idsByCat: Record<string, Set<string>> = {};
for (const cat of new Set(Object.values(LINKABLE))) {
  idsByCat[cat] = new Set(loadArray(cat).map((x) => x.id));
}

const refRe = /\{@(\w+) ([^}|]*)(\|[^}]*)?\}/g;
function countBroken(text: string): number {
  let broken = 0;
  let m: RegExpExecArray | null;
  while ((m = refRe.exec(text))) {
    const cat = LINKABLE[m[1]!];
    if (!cat) continue;
    if (!idsByCat[cat]!.has(slugify(m[2]!))) broken++;
  }
  return broken;
}

function collectControlCharacters(value: unknown, path: string, result: string[]): void {
  if (typeof value === 'string') {
    if (
      [...value].some((character) => {
        const code = character.charCodeAt(0);
        return code < 32 && code !== 9 && code !== 10 && code !== 13;
      })
    )
      result.push(path);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) =>
      collectControlCharacters(entry, `${path}[${index}]`, result),
    );
    return;
  }
  if (value && typeof value === 'object')
    Object.entries(value).forEach(([key, entry]) =>
      collectControlCharacters(entry, `${path}.${key}`, result),
    );
}

function collectTableTargets(value: unknown, path: string, result: string[]): void {
  if (typeof value === 'string') {
    for (const match of value.matchAll(/\{@table ([^|}]+)/g))
      if (/[ąćęłńóśźż]/i.test(match[1]!)) result.push(`${path}: ${match[1]}`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) =>
      collectTableTargets(entry, `${path}[${index}]`, result),
    );
    return;
  }
  if (value && typeof value === 'object')
    Object.entries(value).forEach(([key, entry]) =>
      collectTableTargets(entry, `${path}.${key}`, result),
    );
}

const MECHANICAL_FIELDS = [
  'ac',
  'damage',
  'crDisplay',
  'hp',
  'languages',
  'saves',
  'senses',
  'skills',
  'speed',
  'tools',
  'value',
  'weight',
] as const;

function numericSignature(value: string): string {
  return [...value.matchAll(/\d(?:[\d.,]|[\s\u00a0\u202f](?=\d{3}(?!\d)))*/gu)]
    .map(([token]) => token.replace(/[.,\s\u00a0\u202f]/gu, ''))
    .join('|');
}

function collectMeasurementRepairs(
  source: unknown,
  localized: unknown,
  path: string,
  errors: string[],
): void {
  if (typeof source === 'string' && typeof localized === 'string') {
    if (repairLocalizedMeasurements(source, localized) !== localized) errors.push(path);
    return;
  }
  if (Array.isArray(source) && Array.isArray(localized)) {
    source.forEach((value, index) =>
      collectMeasurementRepairs(
        value,
        localized[index],
        path + '[' + index + ']',
        errors,
      ),
    );
    return;
  }
  const sourceRecord = asRecord(source);
  const localizedRecord = asRecord(localized);
  if (!sourceRecord || !localizedRecord) return;
  for (const [key, value] of Object.entries(sourceRecord))
    if (Object.prototype.hasOwnProperty.call(localizedRecord, key))
      collectMeasurementRepairs(value, localizedRecord[key], path + '.' + key, errors);
}

const LORE_FIELDS = new Set(['lore', 'gallery']);
const ROLL_TAG =
  /\{@(damage|dice|dc|hit|scaledamage|scaledice|recharge|chance|d20)\s+([^}|]*)/g;
const FEET_EN = /(\d[\d,]*)(?:\s*|-)(?:feet|foot|ft\.?)(?![a-z])/g;
const FEET_PL = /(\d+)(?:\s*|-)(?:stóp|stopy|stopę|stopow\p{L}*|st\.|ft\.?)(?!\p{L})/gu;
const METRES_FOR_FEET = new Map([
  [10, 3],
  [15, 5],
  [90, 30],
  [100, 30],
  [150, 50],
]);

function rollTags(value: unknown): Map<string, number> {
  const counts = new Map<string, number>();
  for (const [, tag, roll] of JSON.stringify(value ?? null).matchAll(ROLL_TAG)) {
    const key = `${tag} ${roll!.replace(/\s/g, '')}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function numbers(text: string, pattern: RegExp): number[] {
  return [...text.matchAll(pattern)].map((match) => Number(match[1]!.replace(/,/g, '')));
}

function metresInsteadOfFeet(source: string, localized: string): boolean {
  const feet = numbers(source, FEET_EN);
  const shown = numbers(localized, FEET_PL);
  const count = (list: number[], value: number) =>
    list.filter((item) => item === value).length;
  return [...METRES_FOR_FEET].some(
    ([value, metres]) =>
      count(feet, value) > count(shown, value) &&
      count(shown, metres) > count(feet, metres),
  );
}

function comparePairs(
  source: unknown,
  localized: unknown,
  path: string,
  visit: (source: unknown, localized: unknown, path: string) => void,
): void {
  visit(source, localized, path);
  if (Array.isArray(source) && Array.isArray(localized)) {
    if (source.length !== localized.length) return;
    source.forEach((value, index) =>
      comparePairs(value, localized[index], `${path}[${index}]`, visit),
    );
    return;
  }
  const sourceRecord = asRecord(source);
  const localizedRecord = asRecord(localized);
  if (!sourceRecord || !localizedRecord) return;
  for (const [key, value] of Object.entries(sourceRecord))
    if (!LORE_FIELDS.has(key) && Object.hasOwn(localizedRecord, key))
      comparePairs(value, localizedRecord[key], `${path}.${key}`, visit);
}

function overlayPairs(): Array<[string, unknown, unknown]> {
  return readdirSync(GEN)
    .filter((name) => name.endsWith('.json'))
    .flatMap((file) => {
      const source = JSON.parse(readFileSync(join(GEN, file), 'utf8')) as {
        items?: Array<{ id: string }>;
      };
      if (!source.items) return [];
      const overlay = JSON.parse(readFileSync(join(GEN, 'pl', file), 'utf8')) as Record<
        string,
        unknown
      >;
      return source.items.map((item): [string, unknown, unknown] => [
        `${file}:${item.id}`,
        item,
        overlay[item.id],
      ]);
    });
}

describe('pl translation health', () => {
  it('has no gaps, lost rolls, or metres written as feet', () => {
    const gaps: string[] = [];
    const rolls: string[] = [];
    const distances: string[] = [];
    for (const [id, source, localized] of overlayPairs()) {
      comparePairs(source, localized, id, (original, translated, path) => {
        if (original !== null && translated === null) gaps.push(path);
        if (Array.isArray(original) && original.length && Array.isArray(translated)) {
          if (!translated.length) gaps.push(path);
        }
        if (
          typeof original === 'string' &&
          typeof translated === 'string' &&
          metresInsteadOfFeet(original, translated)
        )
          distances.push(path);
      });
      const sourceRecord = asRecord(source)!;
      const localizedRecord = asRecord(localized) ?? {};
      for (const [field, value] of Object.entries(sourceRecord)) {
        if (LORE_FIELDS.has(field) || !Object.hasOwn(localizedRecord, field)) continue;
        const shown = rollTags(localizedRecord[field]);
        for (const [roll, count] of rollTags(value))
          if ((shown.get(roll) ?? 0) < count) rolls.push(`${id}.${field}: ${roll}`);
      }
    }
    expect({ gaps, rolls, distances }).toEqual({ gaps: [], rolls: [], distances: [] });
  });

  it('keeps distances in feet in books and adventures', () => {
    const data = join(process.cwd(), 'public/data');
    const wrong: string[] = [];
    const nodes = (value: unknown, found: Map<string, unknown>) => {
      if (Array.isArray(value)) value.forEach((item) => nodes(item, found));
      const record = asRecord(value);
      if (!record) return;
      if (typeof record.id === 'string') found.set(record.id, record);
      Object.values(record).forEach((item) => nodes(item, found));
    };
    for (const file of ['book/rhw.json', 'adventure/skt.json', 'adventure/lmop.json']) {
      const source = JSON.parse(readFileSync(join(data, file), 'utf8')) as {
        data: unknown[];
      };
      const overlay = JSON.parse(readFileSync(join(data, 'pl', file), 'utf8')) as {
        data: Record<string, unknown>;
      };
      const chapters = source.data.map((chapter) => {
        const found = new Map<string, unknown>();
        nodes(chapter, found);
        return found;
      });
      for (const [key, localized] of Object.entries(overlay.data)) {
        const [chapter, id] = key.split(':') as [string, string];
        comparePairs(
          chapters[Number(chapter)]!.get(id),
          localized,
          `${file} ${key}`,
          (original, translated, path) => {
            if (
              typeof original === 'string' &&
              typeof translated === 'string' &&
              metresInsteadOfFeet(original, translated)
            )
              wrong.push(path);
          },
        );
      }
    }
    expect(wrong).toEqual([]);
  });

  it('leaves character names as they are in the source', () => {
    const rows = (value: unknown) =>
      (
        value as { data: { tables: Array<{ table: Array<{ result: string }> }> } }
      ).data.tables.flatMap((table) =>
        table.table.map((row) => row.result.replace(/ \([^)]*\)$/, '')),
      );
    for (const [id, source, localized] of overlayPairs().filter(([path]) =>
      path.startsWith('names.json:'),
    ))
      expect(rows(localized), id).toEqual(rows(source));
  });

  it('en and pl dictionaries have identical keys', () => {
    const enKeys = new Set(flatten(en));
    const plKeys = new Set(flatten(pl));
    const missing = [...enKeys].filter((k) => !plKeys.has(k));
    const extra = [...plKeys].filter((k) => !enKeys.has(k));
    expect({ missing, extra }).toEqual({ missing: [], extra: [] });
  });

  it('provides a Polish overlay for every generated compendium entry', () => {
    const missing: string[] = [];
    for (const file of readdirSync(GEN).filter((name) => name.endsWith('.json'))) {
      const source = JSON.parse(readFileSync(join(GEN, file), 'utf8')) as {
        items?: Array<{ id: string }>;
      };
      if (!source.items) continue;
      const overlay = JSON.parse(readFileSync(join(GEN, 'pl', file), 'utf8')) as Record<
        string,
        unknown
      >;
      for (const item of source.items)
        if (!Object.prototype.hasOwnProperty.call(overlay, item.id))
          missing.push(`${file}:${item.id}`);
    }
    expect(missing).toEqual([]);
  });

  it('keeps structural markup types in English for the renderer', () => {
    const mismatches: string[] = [];
    for (const file of readdirSync(GEN).filter((name) => name.endsWith('.json'))) {
      const source = JSON.parse(readFileSync(join(GEN, file), 'utf8')) as {
        items?: Array<{ id: string }>;
      };
      if (!source.items) continue;
      const overlay = JSON.parse(readFileSync(join(GEN, 'pl', file), 'utf8')) as Record<
        string,
        unknown
      >;
      for (const item of source.items)
        collectStructuralTypeMismatches(
          item,
          overlay[item.id],
          `${file}:${item.id}`,
          mismatches,
        );
    }
    expect(mismatches).toEqual([]);
  });

  it('pl overlays contain no leftover translation placeholders', () => {
    for (const file of readdirSync(join(GEN, 'pl')).filter((name) =>
      name.endsWith('.json'),
    ))
      expect(readFileSync(join(GEN, 'pl', file), 'utf8'), file).not.toMatch(
        /FUMB(?:LE)?TAG\d/,
      );
  });

  it('pl overlays introduce no mass of broken reference links', () => {
    let enBroken = 0;
    for (const f of readdirSync(GEN).filter((f) => f.endsWith('.json'))) {
      enBroken += countBroken(readFileSync(join(GEN, f), 'utf8'));
    }
    let plBroken = 0;
    for (const f of readdirSync(join(GEN, 'pl')).filter((f) => f.endsWith('.json'))) {
      plBroken += countBroken(readFileSync(join(GEN, 'pl', f), 'utf8'));
    }
    expect(plBroken).toBeLessThanOrEqual(enBroken + 25);
  });

  it('bestiary and species use canonical creature-type and size vocabulary', () => {
    const TYPES = new Set([
      'Aberracja',
      'Bestia',
      'Czart',
      'Fej',
      'Humanoid',
      'Hurda',
      'Konstrukt',
      'Maź',
      'Monstrum',
      'Niebianin',
      'Nieumarły',
      'Olbrzym',
      'Opiekun',
      'Roślina',
      'Smok',
      'Strażnik ognia',
      'Zjawa',
      'Żywiołak',
      'Żywiołak totemu',
    ]);
    const SIZES = new Set([
      'Malutki',
      'Mały',
      'Średni',
      'Duży',
      'Wielki',
      'Gigantyczny',
      'Zmienny',
      'lub',
    ]);
    const badTypes: string[] = [];
    const badSizes: string[] = [];
    for (const cat of ['bestiary', 'species']) {
      const overlay = JSON.parse(
        readFileSync(join(GEN, 'pl', `${cat}.json`), 'utf8'),
      ) as Record<string, { creatureType?: string; size?: string }>;
      for (const entry of Object.values(overlay)) {
        if (entry.creatureType) {
          const base = entry.creatureType.replace(/\s*\(.*\)$/, '').trim();
          if (!base.split(' lub ').every((part) => TYPES.has(part)))
            badTypes.push(entry.creatureType);
        }
        if (entry.size) {
          for (const word of entry.size.split(' '))
            if (!SIZES.has(word)) badSizes.push(entry.size);
        }
      }
    }
    expect({
      badTypes: [...new Set(badTypes)],
      badSizes: [...new Set(badSizes)],
    }).toEqual({
      badTypes: [],
      badSizes: [],
    });
  });

  it('uses canonical damage-type names in tables and structured data', () => {
    const tables = JSON.parse(readFileSync(join(GEN, 'pl', 'tables.json'), 'utf8')) as {
      'damage-types': { rows: string[][] };
    };
    const rules = JSON.parse(readFileSync(join(GEN, 'pl', 'rules.json'), 'utf8')) as {
      'damage-types': {
        entries: Array<string | { type?: string; rows?: string[][] }>;
      };
    };
    const ruleTable = rules['damage-types'].entries.find(
      (entry): entry is { type: string; rows: string[][] } =>
        typeof entry === 'object' && entry.type === 'table' && Array.isArray(entry.rows),
    );
    expect(tables['damage-types'].rows.map(([name]) => name)).toEqual(DAMAGE_TYPES);
    expect(ruleTable?.rows.map(([name]) => name)).toEqual(DAMAGE_TYPES);
    expect(tables['damage-types'].rows[4]?.[1]).toContain('obrażenia od mocy');

    const bad: string[] = [];
    for (const file of readdirSync(join(GEN, 'pl')).filter((name) =>
      name.endsWith('.json'),
    )) {
      bad.push(
        ...collectLegacyDamageFields(
          JSON.parse(readFileSync(join(GEN, 'pl', file), 'utf8')),
          '',
          file,
        ),
      );
    }
    expect(bad).toEqual([]);
  });

  it('does not ship known mistranslated vehicle and object values', () => {
    const vehicles = JSON.parse(
      readFileSync(join(GEN, 'pl', 'vehicles.json'), 'utf8'),
    ) as Record<string, { vehicleType?: string }>;
    const objects = JSON.parse(
      readFileSync(join(GEN, 'pl', 'objects.json'), 'utf8'),
    ) as Record<string, { size?: string }>;
    expect(
      Object.values(vehicles).some((entry) => entry.vehicleType === 'Zaklęcie zaklęć'),
    ).toBe(false);
    expect(Object.values(objects).some((entry) => entry.size === 'Mały lub Mały')).toBe(
      false,
    );
  });

  it('preserves mechanical metadata in Polish overlays', () => {
    const errors: string[] = [];
    for (const category of ['bestiary', 'items', 'species', 'vehicles', 'backgrounds']) {
      const source = JSON.parse(readFileSync(join(GEN, `${category}.json`), 'utf8')) as {
        items: Array<Record<string, unknown>>;
      };
      const overlay = JSON.parse(
        readFileSync(join(GEN, 'pl', `${category}.json`), 'utf8'),
      ) as Record<string, Record<string, unknown>>;
      const sourceById = new Map(source.items.map((item) => [String(item.id), item]));
      for (const [id, localized] of Object.entries(overlay)) {
        const original = sourceById.get(id);
        if (!original) continue;
        for (const field of MECHANICAL_FIELDS) {
          const translated = localized[field];
          if (typeof translated !== 'string') continue;
          const value = original[field];
          if (typeof value !== 'string') {
            if (value === undefined) errors.push(`${category}:${id}:${field}`);
            continue;
          }
          if (
            (value === '' && translated !== '') ||
            numericSignature(value) !== numericSignature(translated) ||
            (field === 'speed' &&
              /\b(?:lataj|latać|przepłyń|przepłyn|przelecieć|wspinaj|wznieś|wznieść)\b/iu.test(
                translated,
              ))
          )
            errors.push(`${category}:${id}:${field}`);
        }
        for (const field of ['skills', 'tools'])
          if (/\bsource\s*=\s*phb\b/iu.test(String(localized[field] ?? '')))
            errors.push(`${category}:${id}:${field}`);
      }
    }
    expect(errors).toEqual([]);
  });

  it('keeps translated measurements aligned with English source values', () => {
    const errors: string[] = [];
    for (const file of readdirSync(GEN).filter((name) => name.endsWith('.json'))) {
      const source = JSON.parse(readFileSync(join(GEN, file), 'utf8')) as {
        items?: Array<Record<string, unknown>>;
      };
      if (!source.items) continue;
      const overlay = JSON.parse(readFileSync(join(GEN, 'pl', file), 'utf8')) as Record<
        string,
        unknown
      >;
      for (const item of source.items) {
        const id = String(item.id);
        collectMeasurementRepairs(item, overlay[id], file + ':' + id, errors);
      }
    }
    expect(errors).toEqual([]);
  });

  it('keeps sorcerer subclass overlays aligned with base identities and structure', () => {
    type Feature = { entries?: unknown[] };
    const base = JSON.parse(readFileSync(join(GEN, 'classes.json'), 'utf8')) as {
      items: Array<{
        name: string;
        source: string;
        subclasses: Array<{ name: string; source: string; features?: Feature[] }>;
      }>;
    };
    const overlay = JSON.parse(
      readFileSync(join(GEN, 'pl', 'classes.json'), 'utf8'),
    ) as Record<
      string,
      { subclasses: Array<{ englishName?: string; features?: Feature[] }> }
    >;
    const mismatches: string[] = [];
    for (const [root, source] of [
      ['sorcerer', 'XPHB'],
      ['sorcerer-phb', 'PHB'],
    ] as const) {
      const baseClass = base.items.find(
        (item) => item.name === 'Sorcerer' && item.source === source,
      );
      const localizedClass = overlay[root];
      if (!baseClass || !localizedClass) {
        mismatches.push(root);
        continue;
      }
      baseClass.subclasses.forEach((subclass, index) => {
        const localized = localizedClass.subclasses[index];
        if (!localized) {
          mismatches.push(`${root}[${index}] missing`);
          return;
        }
        if (
          localized.englishName !== undefined &&
          localized.englishName !== subclass.name
        )
          mismatches.push(`${root}[${index}] identity`);
        const expected = (subclass.features ?? []).map(
          (feature) => feature.entries?.length ?? null,
        );
        const actual = (localized.features ?? []).map(
          (feature) => feature.entries?.length ?? null,
        );
        if (
          expected.length !== actual.length ||
          expected.some((length, featureIndex) => length !== actual[featureIndex])
        )
          mismatches.push(`${root}[${index}] features`);
      });
    }
    const controls: string[] = [];
    const tableTargets: string[] = [];
    collectControlCharacters(overlay, 'classes', controls);
    collectTableTargets(overlay.sorcerer, 'sorcerer', tableTargets);
    collectTableTargets(overlay['sorcerer-phb'], 'sorcerer-phb', tableTargets);
    expect({ mismatches, controls, tableTargets }).toEqual({
      mismatches: [],
      controls: [],
      tableTargets: [],
    });
  });
});
