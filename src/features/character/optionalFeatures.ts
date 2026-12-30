import type { ClassEntry, ClassFeature } from '@/data/compendium/types';
import {
  findSubclassPair,
  resolvePair,
  type EntryLists,
  type SyncedClass,
} from './compendiumSync';
import { classLevel, type Character } from './model';

export type OptionalChoices = Readonly<Record<string, boolean>>;

export interface OptionalOption {
  key: string;
  name: string;
  level: number;
  replaces?: string;
  on: boolean;
}

const IMPROVEMENT = / improvements?$/i;
const rootOf = (name: string) => name.replace(IMPROVEMENT, '').toLowerCase();

const groupsOf = (entry: SyncedClass) => [
  { local: entry.cls?.features, english: (entry.english ?? entry.cls)?.features },
  {
    local: entry.subclass?.features,
    english: (entry.englishSubclass ?? entry.subclass)?.features,
  },
];

const keyOf = (entry: SyncedClass, name: string) =>
  `${(entry.english ?? entry.cls)?.id ?? ''}/${name}`;

export function optionalOptions(
  entry: SyncedClass,
  choices: OptionalChoices = {},
): OptionalOption[] {
  return groupsOf(entry).flatMap(({ local = [], english = [] }) =>
    english.flatMap((feature, index) => {
      if (!feature.optional || feature.level > entry.level) return [];
      if (IMPROVEMENT.test(feature.name)) return [];
      const key = keyOf(entry, feature.name);
      const replaced = english.findIndex((item) => item.name === feature.replaces);
      return [
        {
          key,
          name: local[index]?.name ?? feature.name,
          level: feature.level,
          ...(feature.replaces
            ? { replaces: local[replaced]?.name ?? feature.replaces }
            : {}),
          on: choices[key] ?? !feature.replaces,
        },
      ];
    }),
  );
}

function isActive(
  feature: ClassFeature,
  features: readonly ClassFeature[],
  enabled: (feature: ClassFeature) => boolean,
): boolean {
  if (feature.optional) {
    const root = features.find(
      (item) => item.optional && item.name.toLowerCase() === rootOf(feature.name),
    );
    return enabled(root ?? feature);
  }
  const replaced = new Set(
    features.flatMap((item) =>
      item.optional && item.replaces && item.level <= feature.level && enabled(item)
        ? [item.replaces.toLowerCase()]
        : [],
    ),
  );
  return !rootOf(feature.name)
    .split(' and ')
    .every((name) => replaced.has(name));
}

export function withOptionalChoices(
  entry: SyncedClass,
  choices: OptionalChoices = {},
): SyncedClass {
  const enabled = (feature: ClassFeature) =>
    choices[keyOf(entry, feature.name)] ?? !feature.replaces;
  const pick = <T extends { features: ClassFeature[] }>(
    source: T | undefined,
    english: ClassFeature[] | undefined,
  ): T | undefined =>
    source &&
    english?.some((feature) => feature.optional) &&
    source.features.length === english.length
      ? {
          ...source,
          features: source.features.filter((_, index) =>
            isActive(english[index]!, english, enabled),
          ),
        }
      : source;
  const english = (entry.english ?? entry.cls)?.features;
  const own = (entry.englishSubclass ?? entry.subclass)?.features;
  return {
    ...entry,
    cls: pick(entry.cls, english),
    english: pick(entry.english, english),
    subclass: pick(entry.subclass, own),
    englishSubclass: pick(entry.englishSubclass, own),
  };
}

export function optionalRows(
  character: Character,
  lists: EntryLists<ClassEntry>,
): OptionalOption[] {
  const { className, subclass, multiclass } = character;
  const rows = [
    { className, subclass, level: classLevel(character) },
    ...multiclass,
  ].flatMap((row) => {
    const pair = resolvePair(lists, row.className);
    const sub = findSubclassPair(pair, row.subclass);
    return optionalOptions(
      {
        level: row.level,
        cls: pair.localized,
        english: pair.english,
        subclass: sub.localized,
        englishSubclass: sub.english,
      },
      character.optionalFeatures,
    );
  });
  return [...new Map(rows.map((row) => [row.key, row])).values()];
}
