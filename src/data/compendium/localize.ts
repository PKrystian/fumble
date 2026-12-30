import type { Entry } from './entry';
import { interpolateVariantEntries, variantInherits } from './itemVariants';
import type {
  ClassEntry,
  ClassSubclass,
  CompendiumEntryBase,
  JsonObject,
  SpellEntry,
  StatBlockSection,
} from './types';
import { localizeCompendiumValue, repairLocalizedMeasurements } from './localizeValue';
import type { Locale } from '../../i18n/locales';
import { repairSourceMetadata } from './sourceMetadata';

export type EntryOverlay = Record<string, unknown>;
export type CategoryOverlay = Record<string, EntryOverlay>;

const METADATA_FIELDS = new Set([
  'ac',
  'attackBonus',
  'capacity',
  'castingTime',
  'components',
  'cost',
  'cr',
  'crDisplay',
  'damage',
  'duration',
  'height',
  'hp',
  'initiative',
  'languages',
  'long',
  'normal',
  'pace',
  'range',
  'saves',
  'senses',
  'skills',
  'speed',
  'value',
  'weight',
  'width',
]);

function numericSignature(value: string): string {
  return [...value.matchAll(/\d[\d.,]*/gu)]
    .map(([token]) => token.replace(/[.,]/gu, ''))
    .join('|');
}

function hasIncorrectSpeedLabels(source: string, localized: string): boolean {
  if (!/\b(?:Climb|Fly|Swim|Burrow|hover)\b/iu.test(source)) return false;
  return (
    /\b(?:lataj|latać|przepłyń|przepłyn|przelecieć|wspinaj|wznieś|wznieść)\b/iu.test(
      localized,
    ) ||
    (/\bhover\b/iu.test(source) && !/\bzawis/iu.test(localized))
  );
}

function repairLocalizedMetadata<T extends CompendiumEntryBase>(
  entry: T,
  translation: EntryOverlay,
  localized: T,
  locale: Locale,
): T {
  if (locale !== 'pl') return localized;
  const sourceRecord = entry as unknown as Record<string, unknown>;
  const translationRecord = translation as Record<string, unknown>;
  const result = { ...localized } as unknown as Record<string, unknown>;

  for (const field of METADATA_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(translationRecord, field)) continue;
    const translatedValue = translationRecord[field];
    if (typeof translatedValue !== 'string') continue;
    const sourceValue = sourceRecord[field];
    if (typeof sourceValue !== 'string') {
      if (sourceValue === undefined) delete result[field];
      continue;
    }
    const invalidNumbers =
      numericSignature(sourceValue) !== numericSignature(translatedValue);
    const inventedValue = sourceValue === '' && translatedValue !== '';
    const invalidSpeed =
      field === 'speed' && hasIncorrectSpeedLabels(sourceValue, translatedValue);
    if (!invalidNumbers && !inventedValue && !invalidSpeed) continue;
    result[field] = localizeCompendiumValue(sourceValue, locale, field) ?? sourceValue;
  }

  return result as T;
}

function repairLocalizedText(source: unknown, localized: unknown): unknown {
  if (typeof source === 'string' && typeof localized === 'string')
    return repairLocalizedMeasurements(source, localized);
  if (Array.isArray(source) && Array.isArray(localized))
    return localized.map((value, index) =>
      index < source.length ? repairLocalizedText(source[index], value) : value,
    );
  if (isRecord(source) && isRecord(localized)) {
    const result = { ...localized };
    for (const [key, value] of Object.entries(source))
      if (Object.prototype.hasOwnProperty.call(result, key))
        result[key] = repairLocalizedText(value, result[key]);
    return result;
  }
  return localized;
}

function isSubclassRecord(value: unknown): value is ClassSubclass {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<ClassSubclass>;
  return typeof record.name === 'string' && typeof record.source === 'string';
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function localizeSubclasses(
  baseSubclasses: ClassSubclass[],
  localizedSubclasses: ClassSubclass[],
): ClassSubclass[] {
  const used = new Set<number>();
  return localizedSubclasses.map((subclass, index) => {
    const localizedEnglishName =
      typeof subclass.englishName === 'string' ? subclass.englishName : undefined;
    const exactIdentity = baseSubclasses.findIndex(
      (candidate, candidateIndex) =>
        !used.has(candidateIndex) &&
        localizedEnglishName !== undefined &&
        candidate.name === localizedEnglishName &&
        candidate.source === subclass.source,
    );
    const exact = baseSubclasses.findIndex(
      (candidate, candidateIndex) =>
        !used.has(candidateIndex) &&
        candidate.name === subclass.name &&
        candidate.source === subclass.source,
    );
    const sameSource = baseSubclasses.findIndex(
      (candidate, candidateIndex) =>
        !used.has(candidateIndex) && candidate.source === subclass.source,
    );
    const indexed =
      !used.has(index) && baseSubclasses[index]?.source === subclass.source ? index : -1;
    const candidateIndex =
      exactIdentity >= 0
        ? exactIdentity
        : exact >= 0
          ? exact
          : indexed >= 0
            ? indexed
            : sameSource >= 0
              ? sameSource
              : index;
    const baseSubclass = baseSubclasses[candidateIndex];
    if (!baseSubclass) return subclass;
    used.add(candidateIndex);
    return {
      ...baseSubclass,
      ...subclass,
      ...(subclass.name !== baseSubclass.name && !subclass.englishName
        ? { englishName: baseSubclass.name }
        : {}),
    };
  });
}

function mergeSubclassMedia<T extends CompendiumEntryBase>(
  entry: T,
  translation: EntryOverlay,
  merged: T,
): T {
  const baseSubclasses = (entry as Partial<ClassEntry>).subclasses;
  const localizedSubclasses = translation.subclasses;
  if (
    !Array.isArray(baseSubclasses) ||
    !Array.isArray(localizedSubclasses) ||
    !baseSubclasses.every(isSubclassRecord) ||
    !localizedSubclasses.every(isSubclassRecord)
  )
    return merged;

  const subclasses = localizeSubclasses(
    baseSubclasses as ClassSubclass[],
    localizedSubclasses as ClassSubclass[],
  );

  return { ...merged, subclasses } as T;
}

function mergeVariantData<T extends CompendiumEntryBase>(
  entry: T,
  translation: EntryOverlay,
  merged: T,
): T {
  const baseVariant = (entry as { variant?: unknown }).variant;
  const translatedVariant = translation.variant;
  if (!isRecord(baseVariant) || !isRecord(translatedVariant)) return merged;
  return { ...merged, variant: { ...baseVariant, ...translatedVariant } } as T;
}

function preserveSpellReferences<T extends CompendiumEntryBase>(
  entry: T,
  translation: EntryOverlay,
  merged: T,
): T {
  const baseSpell = entry as Partial<SpellEntry>;
  const translatedSpell = translation as Partial<SpellEntry>;
  const result = { ...merged } as T & Partial<SpellEntry>;
  if (isStringArray(baseSpell.classes) && isStringArray(translatedSpell.classes)) {
    result._englishClasses = baseSpell.classes;
  }
  if (isStringArray(baseSpell.subclasses) && isStringArray(translatedSpell.subclasses)) {
    result._englishSubclasses = baseSpell.subclasses;
  }
  return result;
}

const ENGLISH_COPIES = [
  ['habitat', '_englishHabitat'],
  ['saves', '_englishSaves'],
  ['value', '_englishValue'],
] as const;

function preserveEnglishFields<T extends CompendiumEntryBase>(entry: T, merged: T): T {
  const base = entry as unknown as Record<string, unknown>;
  const result = { ...merged } as unknown as Record<string, unknown>;
  for (const [field, copy] of ENGLISH_COPIES)
    if (
      typeof base[field] === 'string' &&
      typeof result[field] === 'string' &&
      result[field] !== base[field]
    )
      result[copy] = base[field];
  return result as unknown as T;
}

function withSpellPlaces(base: StatBlockSection[], translated: unknown): unknown {
  if (!Array.isArray(translated) || !base.some((section) => section.displayAs))
    return translated;
  return (translated as StatBlockSection[]).map((section, index) => {
    const place = base[index]?.displayAs;
    return place ? { ...section, displayAs: place } : section;
  });
}

export function localizeEntry<T extends CompendiumEntryBase>(
  entry: T,
  overlay: CategoryOverlay | undefined,
  locale: Locale = 'pl',
): T {
  entry = repairSourceMetadata(entry);
  const translation = overlay?.[entry.id];
  if (!translation) return entry;
  const merged = mergeSubclassMedia(entry, translation, {
    ...entry,
    ...translation,
  } as T);
  const localized = repairLocalizedText(
    entry,
    repairLocalizedMetadata(
      entry,
      translation,
      preserveEnglishFields(
        entry,
        preserveSpellReferences(
          entry,
          translation,
          mergeVariantData(entry, translation, merged),
        ),
      ),
      locale,
    ),
  ) as T;
  const translatedName = (translation as { name?: unknown }).name;
  if (typeof translatedName === 'string' && translatedName !== entry.name) {
    localized.englishName = entry.name;
  }
  const sourceFields = entry as unknown as Record<string, unknown>;
  const translatedFields = localized as unknown as Record<string, unknown>;
  for (const field of [
    'entries',
    'lore',
    'traits',
    'actions',
    'bonusActions',
    'legendaryActions',
    'lairActions',
    'regionalEffects',
    'spellcasting',
  ]) {
    const original = sourceFields[field];
    const translated = translatedFields[field];
    if (
      Array.isArray(original) &&
      original.length > 0 &&
      Array.isArray(translated) &&
      translated.length === 0
    )
      translatedFields[field] = original;
  }
  for (const field of ['size', 'creatureType']) {
    const value = sourceFields[field];
    if (!translatedFields[field] && typeof value === 'string' && value) {
      translatedFields[field] =
        localizeCompendiumValue(value, locale, field === 'size' ? 'objectSize' : field) ??
        value;
    }
  }
  if (Array.isArray(sourceFields.spellcasting))
    translatedFields.spellcasting = withSpellPlaces(
      sourceFields.spellcasting as StatBlockSection[],
      translatedFields.spellcasting,
    );
  localized.id = entry.id;
  localized.source = entry.source;
  if ('collection' in entry) {
    (localized as unknown as Record<string, unknown>).collection = entry.collection;
  }
  localized._filterData = Object.fromEntries(
    Object.entries(entry).filter(
      ([, value]) =>
        typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'boolean' ||
        isStringArray(value),
    ),
  );
  if (isRecord(sourceFields.data)) {
    localized._filterData.data = Object.fromEntries(
      Object.entries(sourceFields.data).filter(
        ([, value]) => typeof value === 'string' || typeof value === 'number',
      ),
    );
  }
  return localized;
}

export function localizeItems<T extends CompendiumEntryBase>(
  items: T[],
  overlay: CategoryOverlay | undefined,
  locale: Locale = 'pl',
): T[] {
  const resolved = items.map((original) => {
    const item = repairSourceMetadata(original);
    const species = item as T & {
      parentRace?: string;
      size?: string;
      speed?: string;
      creatureType?: string;
    };
    if (!species.parentRace) return item;
    const parent = items.find(
      (candidate) =>
        candidate !== item &&
        !('parentRace' in candidate && candidate.parentRace) &&
        candidate.name === species.parentRace &&
        candidate.source === item.source,
    );
    if (!parent) return item;
    const result = { ...item } as Record<string, unknown>;
    const base = parent as T & Record<string, unknown>;
    for (const key of ['size', 'creatureType'])
      if (!result[key] && base[key]) result[key] = base[key];
    if (!species.speed)
      for (const key of ['speed', 'walkSpeed', 'flySpeed', 'swimSpeed', 'climbSpeed']) {
        if (base[key] !== undefined) result[key] = base[key];
      }
    return result as T;
  });
  if (!overlay)
    return resolved.every((item, index) => item === items[index]) ? items : resolved;
  return resolved.map((item) => {
    const entry = localizeEntry(item, overlay, locale) as T & {
      entries?: Entry[];
      variant?: JsonObject;
    };
    if (entry === item || !entry.variant || !entry.entries) return entry;
    const variables = variantInherits(entry.variant);
    return { ...entry, entries: interpolateVariantEntries(entry.entries, variables) };
  });
}
