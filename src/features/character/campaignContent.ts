import type {
  BackgroundEntry,
  ClassEntry,
  ClassSubclass,
  CompendiumEntryBase,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import type { Locale } from '@/i18n/locales';
import { fumbleHomebrewItems } from '@/features/homebrew/fumbleContent';
import { fumbleParentClassId, fumbleSubclass } from '@/features/homebrew/fumbleIndex';
import {
  homebrewSubclassesFor,
  homebrewToItem,
  type HomebrewEntry,
  type HomebrewImportedEntry,
  type HomebrewManualEntry,
} from '@/features/homebrew/store';

export type SheetCategoryId = 'classes' | 'species' | 'backgrounds';

type Visible = (id: string | undefined) => boolean;
type Item = CompendiumEntryBase & Record<string, unknown>;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

function isSubclassList(value: unknown): value is ClassSubclass[] {
  return Array.isArray(value) && typeof value[0] === 'object';
}

function asClass(item: Item): ClassEntry | undefined {
  if (typeof item.hitDie !== 'string') return undefined;
  return {
    ...item,
    hitDie: item.hitDie,
    primaryAbility: text(item.primaryAbility),
    savingThrows: text(item.savingThrows),
    proficiencies: text(item.proficiencies),
    armorProficiencies: text(item.armorProficiencies),
    weaponProficiencies: text(item.weaponProficiencies),
    toolProficiencies: text(item.toolProficiencies),
    subclassTitle: text(item.subclassTitle),
    table: item.table as ClassEntry['table'],
    features: item.features as ClassEntry['features'],
    subclasses: item.subclasses as ClassSubclass[],
  };
}

function asSpecies(item: Item): SpeciesEntry {
  const speed = (key: string, fallback: number) =>
    typeof item[key] === 'number' ? item[key] : fallback;
  return {
    ...item,
    size: text(item.size),
    speed: text(item.speed),
    walkSpeed: speed('walkSpeed', Number(/\d+/.exec(text(item.speed))?.[0] ?? 30)),
    flySpeed: speed('flySpeed', 0),
    swimSpeed: speed('swimSpeed', 0),
    climbSpeed: speed('climbSpeed', 0),
    creatureType: text(item.creatureType),
    parentRace: text(item.parentRace),
    entries: item.entries as SpeciesEntry['entries'],
  };
}

function asBackground(item: Item): BackgroundEntry {
  return {
    ...item,
    abilityScores: text(item.abilityScores),
    skills: text(item.skills),
    tools: text(item.tools),
    feat: text(item.feat),
    entries: item.entries as BackgroundEntry['entries'],
  };
}

function normalize(categoryId: SheetCategoryId, item: Item) {
  if (categoryId === 'classes') return asClass(item);
  return categoryId === 'species' ? asSpecies(item) : asBackground(item);
}

function subclassKey(subclass: ClassSubclass): string {
  return `${subclass.name}|${subclass.source}`;
}

function withSubclasses(
  cls: ClassEntry,
  locale: Locale,
  homebrew: HomebrewEntry[],
): ClassEntry {
  const fumble = fumbleHomebrewItems(locale);
  const english = fumbleHomebrewItems('en');
  const fromFumble = fumble.flatMap((item, index) => {
    if (fumbleParentClassId(item) !== cls.id) return [];
    const subclass = fumbleSubclass(item)!;
    return locale === 'en'
      ? [subclass]
      : [{ ...subclass, englishName: english[index]!.subclassName! }];
  });
  const seen = new Set(cls.subclasses.map(subclassKey));
  const additions = [...fromFumble, ...homebrewSubclassesFor(homebrew, cls)].filter(
    (subclass) => {
      const key = subclassKey(subclass);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    },
  );
  return additions.length
    ? { ...cls, subclasses: [...cls.subclasses, ...additions] }
    : cls;
}

export function withCampaignContent<T extends { id: string }>(
  official: T[],
  categoryId: SheetCategoryId,
  locale: Locale,
  visible: Visible,
  homebrew: HomebrewEntry[],
): T[] {
  const english = fumbleHomebrewItems('en');
  const fumble = fumbleHomebrewItems(locale)
    .map((item, index) =>
      locale !== 'en' && isSubclassList(item.subclasses)
        ? {
            ...item,
            subclasses: item.subclasses.map((sub, at) => ({
              ...sub,
              englishName: (english[index]!.subclasses as ClassSubclass[])[at]!.name,
            })),
          }
        : item,
    )
    .filter((item) => item.category === categoryId && !item.isSubclass)
    .map((item) => (visible(item.id) ? item : { ...item, hidden: true }));
  const own = homebrew
    .filter(
      (entry): entry is HomebrewManualEntry | HomebrewImportedEntry =>
        entry.kind !== 'subclass' && entry.category === categoryId,
    )
    .map((entry) => homebrewToItem(entry, locale, homebrew));
  const seen = new Set(official.map((item) => item.id));
  const extras = [...fumble, ...own].flatMap((item) => {
    if (seen.has(item.id)) return [];
    seen.add(item.id);
    const normalized = normalize(categoryId, item as Item);
    return normalized ? [normalized as unknown as T] : [];
  });
  const merged = [...official, ...extras];
  if (categoryId !== 'classes') return merged;
  return merged.map(
    (item) =>
      withSubclasses(item as unknown as ClassEntry, locale, homebrew) as unknown as T,
  );
}

export function withCampaignSpells(spells: SpellEntry[], locale: Locale): SpellEntry[] {
  const ids = new Set(spells.map((spell) => spell.id));
  const extras = fumbleHomebrewItems(locale).filter(
    (item) => item.category === 'spells' && !ids.has(item.id),
  );
  return [...spells, ...(extras as unknown as SpellEntry[])];
}
