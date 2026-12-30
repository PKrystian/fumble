import { subclassChoices } from '@/features/character/subclassChoices';
import type { ContentMode } from '@/features/ui/contentModeStore';
import type { ClassEntry, ClassFeature } from '@/data/compendium/types';
import {
  findBookSubclass,
  isMulticlassOption,
  subclassValue,
} from '@/features/spellbook/casting';
import type { SpellbookCatalog } from '@/features/spellbook/catalog';
import type { SpellbookEdition } from '@/features/spellbook/model';
import { classLevels, type Plan } from './model';

const HIDDEN_COLUMNS = new Set([
  'Level',
  'Prof. Bonus',
  'Proficiency Bonus',
  'Features',
  '1st',
  '2nd',
  '3rd',
  '4th',
  '5th',
  '6th',
  '7th',
  '8th',
  '9th',
  'Spell Slots',
  'Slot Level',
]);

export function planClasses(
  catalog: SpellbookCatalog,
  edition: SpellbookEdition,
  collator: Intl.Collator,
): ClassEntry[] {
  return catalog.classes
    .filter((cls) => isMulticlassOption(cls, edition))
    .map((cls) => catalog.localizedClasses.find((item) => item.id === cls.id) ?? cls)
    .sort((a, b) => collator.compare(a.name, b.name));
}

export interface LevelFeature {
  key: string;
  feature: ClassFeature;
  subclass: boolean;
}

export function levelFeatures(
  catalog: SpellbookCatalog,
  classId: string,
  classLevel: number,
  subclass: string,
): LevelFeature[] {
  const english = catalog.classes.find((item) => item.id === classId);
  const localized =
    catalog.localizedClasses.find((item) => item.id === classId) ?? english;
  if (!english || !localized) return [];
  const own = english.features.flatMap((feature, index) =>
    feature.level === classLevel
      ? [
          {
            key: `c${index}`,
            feature: localized.features[index] ?? feature,
            subclass: false,
          },
        ]
      : [],
  );
  const sub = findBookSubclass(english, subclass, localized);
  const position = sub ? english.subclasses.indexOf(sub) : -1;
  const localizedSub =
    position >= 0 ? (localized.subclasses[position] ?? sub) : undefined;
  const extra = sub
    ? sub.features.flatMap((feature, index) =>
        feature.level === classLevel
          ? [
              {
                key: `s${index}`,
                feature: localizedSub!.features[index] ?? feature,
                subclass: true,
              },
            ]
          : [],
      )
    : [];
  return [...own, ...extra];
}

export function tableExtras(
  catalog: SpellbookCatalog,
  classId: string,
  classLevel: number,
): Array<{ label: string; value: string }> {
  const english = catalog.classes.find((item) => item.id === classId);
  const localized =
    catalog.localizedClasses.find((item) => item.id === classId) ?? english;
  if (!english || !localized) return [];
  const row = localized.table.rows[classLevel - 1] ?? [];
  return english.table.headers.flatMap((header, index) =>
    HIDDEN_COLUMNS.has(header) || !row[index] || row[index] === '-'
      ? []
      : [{ label: localized.table.headers[index] ?? header, value: row[index]! }],
  );
}

export function subclassOptions(
  catalog: SpellbookCatalog,
  classId: string,
  mode: ContentMode = 'all',
  selected = '',
): Array<{ value: string; name: string }> {
  const english = catalog.classes.find((item) => item.id === classId);
  const translated = catalog.localizedClasses.find((item) => item.id === classId);
  const localized =
    translated?.subclasses.length === english?.subclasses.length ? translated : english;
  const at =
    english?.subclasses.findIndex((sub) => subclassValue(sub) === selected) ?? -1;
  return subclassChoices(localized, english, {
    mode,
    selected: localized?.subclasses[at],
  }).map((item) => ({ value: subclassValue(item.english), name: item.label }));
}

export function className(catalog: SpellbookCatalog, classId: string): string {
  return (
    catalog.localizedClasses.find((item) => item.id === classId)?.name ??
    catalog.classes.find((item) => item.id === classId)?.name ??
    classId
  );
}

export function planSummary(plan: Plan, catalog: SpellbookCatalog | null): string {
  return [...classLevels(plan.levels)]
    .map(([id, level]) => `${catalog ? className(catalog, id) : id} ${level}`)
    .join(' / ');
}
