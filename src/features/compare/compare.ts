import { stripMarkup } from '../../data/transform/util';

export const COMPARE_CATEGORIES = [
  'spells',
  'classes',
  'feats',
  'species',
  'backgrounds',
] as const;
export type CompareCategory = (typeof COMPARE_CATEGORIES)[number];

export function isCompareCategory(value: string | undefined): value is CompareCategory {
  return (COMPARE_CATEGORIES as readonly string[]).includes(value ?? '');
}

export interface ComparableItem {
  id: string;
  name: string;
  source: string;
  srd?: boolean;
  hidden?: boolean;
  otherVersions?: ReadonlyArray<{ id: string; source: string }>;
  [key: string]: unknown;
}

export interface ComparePair<T extends ComparableItem = ComparableItem> {
  modern: T;
  legacy: T;
}

function legacyOf<T extends ComparableItem>(modern: T, byId: ReadonlyMap<string, T>) {
  if (modern.source !== 'XPHB' || !modern.srd || modern.hidden) return undefined;
  return modern.otherVersions
    ?.map((version) => byId.get(version.id))
    .find((item) => item?.source === 'PHB' && item.hidden);
}

export function comparePairs<T extends ComparableItem>(
  items: readonly T[],
): ComparePair<T>[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return items.flatMap((modern) => {
    const legacy = legacyOf(modern, byId);
    return legacy ? [{ modern, legacy }] : [];
  });
}

export function comparePairFor<T extends ComparableItem>(
  items: readonly T[],
  id: string,
): ComparePair<T> | null {
  return (
    comparePairs(items).find((pair) => pair.modern.id === id || pair.legacy.id === id) ??
    null
  );
}

export interface CompareFormat {
  yes: string;
  no: string;
  none: string;
  dice: (text: string) => string;
  spellLevel: (level: number) => string;
  featureLevel: (level: number) => string;
}

export interface CompareRow {
  field: string;
  label?: string;
  legacy: string;
  modern: string;
  changed: boolean;
}

function text(value: unknown, format: CompareFormat): string {
  if (typeof value === 'boolean') return value ? format.yes : format.no;
  if (Array.isArray(value)) return value.map((item) => text(item, format)).join(', ');
  if (value === null || value === undefined) return format.none;
  const plain = stripMarkup(String(value)).trim();
  return plain || format.none;
}

const FIELDS: Readonly<Record<CompareCategory, readonly string[]>> = {
  spells: [
    'level',
    'school',
    'castingTime',
    'range',
    'components',
    'duration',
    'concentration',
    'ritual',
    'classes',
  ],
  classes: [
    'hitDie',
    'primaryAbility',
    'savingThrows',
    'armorProficiencies',
    'weaponProficiencies',
    'toolProficiencies',
    'subclassTitle',
  ],
  feats: ['category', 'prerequisite'],
  species: ['size', 'speed', 'creatureType'],
  backgrounds: ['abilityScores', 'skills', 'tools', 'feat'],
};

function row(field: string, legacy: string, modern: string, label?: string): CompareRow {
  const parts = (value: string) => value.split(', ').sort().join(', ');
  return {
    field,
    ...(label ? { label } : {}),
    legacy,
    modern,
    changed: parts(legacy) !== parts(modern),
  };
}

interface Feature {
  level?: unknown;
  name?: unknown;
}

function featureNames(item: ComparableItem, level: number): string[] {
  const features = Array.isArray(item.features) ? (item.features as Feature[]) : [];
  return features
    .filter((feature) => feature.level === level && typeof feature.name === 'string')
    .map((feature) => stripMarkup(feature.name as string));
}

export function compareRows(
  category: CompareCategory,
  { legacy, modern }: ComparePair,
  format: CompareFormat,
): CompareRow[] {
  const fields = FIELDS[category].filter(
    (field) => field !== 'primaryAbility' || legacy[field],
  );
  const rows = fields.map((field) =>
    field === 'level'
      ? row(
          field,
          format.spellLevel(Number(legacy.level)),
          format.spellLevel(Number(modern.level)),
        )
      : field === 'hitDie'
        ? row(
            field,
            format.dice(text(legacy[field], format)),
            format.dice(text(modern[field], format)),
          )
        : row(field, text(legacy[field], format), text(modern[field], format)),
  );
  if (category === 'classes') {
    for (let level = 1; level <= 20; level += 1) {
      const before = featureNames(legacy, level);
      const after = featureNames(modern, level);
      if (before.length || after.length)
        rows.push(
          row(
            `level-${level}`,
            before.join(', ') || format.none,
            after.join(', ') || format.none,
            format.featureLevel(level),
          ),
        );
    }
  }
  return rows;
}

export function textChanged({ legacy, modern }: ComparePair): boolean {
  const body = (item: ComparableItem) =>
    JSON.stringify([item.entries ?? null, item.entriesHigherLevel ?? null]);
  return body(legacy) !== body(modern);
}

export function relatedPairs<T extends ComparableItem>(
  pairs: readonly ComparePair<T>[],
  current: ComparePair<T>,
  limit = 6,
): ComparePair<T>[] {
  const score = ({ modern }: ComparePair<T>) =>
    (modern.level !== undefined && modern.level === current.modern.level ? 2 : 0) +
    (modern.school !== undefined && modern.school === current.modern.school ? 1 : 0);
  return pairs
    .filter((pair) => pair.modern.id !== current.modern.id)
    .map((pair) => ({ pair, score: score(pair) }))
    .sort(
      (left, right) =>
        right.score - left.score ||
        left.pair.modern.name.localeCompare(right.pair.modern.name),
    )
    .slice(0, limit)
    .map(({ pair }) => pair);
}
