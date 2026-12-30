import type {
  ClassSubclass,
  CompendiumCategoryId,
  CompendiumEntryBase,
  SpellEntry,
} from '@/data/compendium/types';
import { classFilterLabel } from '@/features/compendium/classNames';
import type { Locale } from '@/i18n/locales';
import { SPELL_CLASSES } from './forms';
import {
  type RawClassFile,
  type RawSpell,
  normalizeAction,
  normalizeBackground,
  normalizeBoon,
  normalizeCharOption,
  normalizeClasses,
  normalizeCondition,
  normalizeCultBoon,
  normalizeDeck,
  normalizeDeity,
  normalizeFacility,
  normalizeFeat,
  normalizeHazard,
  normalizeItem,
  normalizeLanguage,
  normalizeMastery,
  normalizeMonster,
  normalizeObject,
  normalizeOptionalFeature,
  normalizeRecipe,
  normalizeRule,
  normalizeSense,
  normalizeSkill,
  normalizeSpecies,
  normalizeStandaloneSubclasses,
  normalizeSubrace,
  normalizeSpell,
  normalizeTable,
  normalizeVehicle,
} from '@/data/transform/normalize';

export interface ImportedEntry {
  category: CompendiumCategoryId;
  data: CompendiumEntryBase;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyNormalizer = (raw: any, locale: Locale) => CompendiumEntryBase;

function listedClasses(raw: unknown): string[] {
  const classes = child(raw, 'classes');
  return SPELL_CLASSES.filter((name) =>
    [child(classes, 'fromClassList'), child(classes, 'fromClassListVariant')].some(
      (list) =>
        Array.isArray(list) &&
        list.some((entry) => normalized(child(entry, 'name')) === normalized(name)),
    ),
  );
}

function child(value: unknown, key: string): unknown {
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)[key]
    : undefined;
}

const normalized = (name: unknown) => String(name ?? '').toLowerCase();

function importSpell(raw: RawSpell, locale: Locale): SpellEntry {
  const spell = normalizeSpell(raw, locale);
  const classes = listedClasses(raw);
  if (!classes.length) return spell;
  return {
    ...spell,
    classes: classes.map((name) => classFilterLabel(name, locale)),
    ...(locale === 'en' ? {} : { _englishClasses: classes }),
  };
}

const KEY_MAP: Record<
  string,
  { category: CompendiumCategoryId; normalize: AnyNormalizer }
> = {
  spell: { category: 'spells', normalize: importSpell },
  condition: {
    category: 'conditions',
    normalize: (r) => normalizeCondition(r, 'condition'),
  },
  disease: { category: 'conditions', normalize: (r) => normalizeCondition(r, 'disease') },
  status: { category: 'conditions', normalize: (r) => normalizeCondition(r, 'status') },
  race: {
    category: 'species',
    normalize: (r, locale) => normalizeSpecies(r, undefined, locale),
  },
  subrace: {
    category: 'species',
    normalize: (r, locale) => normalizeSubrace(r, undefined, locale),
  },
  feat: {
    category: 'feats',
    normalize: (r, locale) => normalizeFeat(r, undefined, locale),
  },
  background: {
    category: 'backgrounds',
    normalize: (r, locale) => normalizeBackground(r, undefined, locale),
  },
  variantrule: { category: 'rules', normalize: (r, locale) => normalizeRule(r, locale) },
  item: {
    category: 'items',
    normalize: (r, locale) => normalizeItem(r, undefined, locale),
  },
  baseitem: {
    category: 'items',
    normalize: (r, locale) => normalizeItem(r, undefined, locale),
  },
  monster: {
    category: 'bestiary',
    normalize: (r, locale) => normalizeMonster(r, undefined, undefined, locale),
  },
  action: { category: 'actions', normalize: (r, locale) => normalizeAction(r, locale) },
  optionalfeature: {
    category: 'optionalfeatures',
    normalize: (r, locale) => normalizeOptionalFeature(r, locale),
  },
  deity: { category: 'deities', normalize: (r, locale) => normalizeDeity(r, locale) },
  trap: {
    category: 'hazards',
    normalize: (r, locale) => normalizeHazard(r, 'Trap', locale),
  },
  hazard: {
    category: 'hazards',
    normalize: (r, locale) => normalizeHazard(r, 'Hazard', locale),
  },
  reward: { category: 'boons', normalize: (r, locale) => normalizeBoon(r, locale) },
  skill: { category: 'skills', normalize: (r, locale) => normalizeSkill(r, locale) },
  sense: { category: 'senses', normalize: (r) => normalizeSense(r) },
  language: {
    category: 'languages',
    normalize: (r, locale) => normalizeLanguage(r, locale),
  },
  cult: {
    category: 'cultsboons',
    normalize: (r, locale) => normalizeCultBoon(r, 'Cult', locale),
  },
  boon: {
    category: 'cultsboons',
    normalize: (r, locale) => normalizeCultBoon(r, 'Boon', locale),
  },
  facility: {
    category: 'facilities',
    normalize: (r, locale) => normalizeFacility(r, locale),
  },
  recipe: { category: 'recipes', normalize: (r, locale) => normalizeRecipe(r, locale) },
  object: { category: 'objects', normalize: (r, locale) => normalizeObject(r, locale) },
  vehicle: {
    category: 'vehicles',
    normalize: (r, locale) => normalizeVehicle(r, undefined, locale),
  },
  itemMastery: { category: 'masteries', normalize: (r) => normalizeMastery(r) },
  charoption: {
    category: 'charoptions',
    normalize: (r, locale) => normalizeCharOption(r, locale),
  },
  table: { category: 'tables', normalize: normalizeTable },
  deck: { category: 'decks', normalize: normalizeDeck },
};

const CLASS_KEYS = new Set(['class', 'subclass', 'classFeature', 'subclassFeature']);

export const SUPPORTED_KEYS = Object.keys(KEY_MAP);

export function looks5etools(obj: unknown): boolean {
  if (!obj || typeof obj !== 'object') return false;
  const keys = Object.keys(obj as Record<string, unknown>);
  return (
    keys.includes('_meta') ||
    keys.some((k) => Object.hasOwn(KEY_MAP, k) || CLASS_KEYS.has(k))
  );
}

interface ParseResult {
  entries: ImportedEntry[];

  subclasses: Array<{ className: string; subclass: ClassSubclass }>;

  skipped: string[];
  unsupported: number;
  invalid: number;
  rejected: string[];
  copied: number;
}

export function parse5etoolsHomebrew(
  obj: Record<string, unknown>,
  locale: Locale = 'en',
): ParseResult {
  const entries: ImportedEntry[] = [];
  const subclasses: Array<{ className: string; subclass: ClassSubclass }> = [];
  const skipped: string[] = [];
  let unsupported = 0;
  let invalid = 0;
  let copied = 0;
  const rejected: string[] = [];
  const reject = (names: unknown[]) => {
    invalid += names.length;
    rejected.push(...names.filter((name): name is string => typeof name === 'string'));
  };

  const usable = (raw: unknown): boolean => {
    if (
      !raw ||
      typeof raw !== 'object' ||
      !('name' in raw) ||
      typeof raw.name !== 'string' ||
      !raw.name.trim()
    ) {
      invalid += 1;
      return false;
    }
    if ('_copy' in raw) {
      copied += 1;
      return false;
    }
    return true;
  };
  const classFile = { ...obj };
  for (const key of CLASS_KEYS) {
    if (obj[key] === undefined) continue;
    if (Array.isArray(obj[key])) classFile[key] = obj[key].filter(usable);
    else {
      delete classFile[key];
      invalid += 1;
    }
  }
  const classes = (classFile.class ?? []) as NonNullable<RawClassFile['class']>;
  const allSubclasses = (classFile.subclass ?? []) as NonNullable<
    RawClassFile['subclass']
  >;
  const parents = new Set(classes.map((entry) => entry.name.toLowerCase()));
  const standalone = allSubclasses.filter(
    (entry) =>
      typeof entry.className !== 'string' || !parents.has(entry.className.toLowerCase()),
  );

  if (classes.length) {
    try {
      for (const cls of normalizeClasses(
        classFile as RawClassFile,
        undefined,
        undefined,
        locale,
      )) {
        entries.push({ category: 'classes', data: cls });
      }
    } catch {
      skipped.push('class');
      reject(
        [...classes, ...allSubclasses.filter((entry) => !standalone.includes(entry))].map(
          (entry) => entry.name,
        ),
      );
    }
  }
  if (standalone.length) {
    try {
      subclasses.push(
        ...normalizeStandaloneSubclasses(
          { ...classFile, subclass: standalone } as RawClassFile,
          undefined,
          locale,
        ),
      );
      const kept = new Set(subclasses.map(({ subclass }) => subclass.name));
      const lost = standalone.length - subclasses.length;
      reject(
        standalone
          .map((entry) => entry.name)
          .sort((a, b) => Number(kept.has(a)) - Number(kept.has(b)))
          .slice(0, lost),
      );
    } catch {
      skipped.push('subclass');
      reject(standalone.map((entry) => entry.name));
    }
  }

  for (const [key, value] of Object.entries(obj)) {
    if (key === '_meta' || CLASS_KEYS.has(key)) continue;
    const mapping = Object.hasOwn(KEY_MAP, key) ? KEY_MAP[key] : undefined;
    if (!Array.isArray(value)) {
      if (mapping) invalid += 1;
      continue;
    }
    if (!mapping) {
      skipped.push(key);
      unsupported += value.length;
      continue;
    }
    for (const raw of value) {
      if (!usable(raw)) continue;
      try {
        entries.push({
          category: mapping.category,
          data: mapping.normalize(raw, locale),
        });
      } catch {
        reject([(raw as { name: string }).name]);
      }
    }
  }

  return { entries, subclasses, skipped, unsupported, invalid, copied, rejected };
}
