import { useEffect, useRef } from 'react';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import type {
  BoonEntry,
  CharOptionEntry,
  ClassEntry,
  CompendiumEntryBase,
  FeatEntry,
  ItemEntry,
  MonsterEntry,
  OptionalFeatureEntry,
  SpeciesEntry,
} from '@/data/compendium/types';
import type { Entry } from '@/data/compendium/entry';
import { getCategory } from '@/features/compendium/categories';
import { entriesToPlainText } from '@/features/compendium/plainText';
import { STRIKE_FEATURES, strikeOptions } from '@/features/creator/choices';
import { ORDER_IDS, ORDER_NAMES } from '@/features/creator/grants';
import { LINEAGE_KEYS, lineageNotes, optionNotes } from '@/features/creator/lineages';
import { SUPPORTED_LOCALES, type Locale } from '@/i18n/locales';
import { useLocale } from '@/i18n/pathUtils';
import { loadDictionary, translate } from '@/i18n/translate';
import { itemRow } from './compendiumRows';
import {
  LEGACY_SYNC,
  type Character,
  type FeatureItem,
  type InventoryItem,
  type KnownSpell,
  type WeaponStats,
} from './model';

const CATEGORIES = [
  'items',
  'spells',
  'feats',
  'optionalfeatures',
  'languages',
  'classes',
  'species',
  'backgrounds',
  'boons',
  'charoptions',
  'bestiary',
] as const;
type CatalogCategory = (typeof CATEGORIES)[number];
const SHEET_CATEGORIES = CATEGORIES.filter((id) => id !== 'bestiary');

export interface LocaleCatalog {
  locale: Locale;
  entries: Record<CatalogCategory, Map<string, CompendiumEntryBase>>;
}

export async function loadLocaleCatalog(
  locale: Locale,
  wanted: readonly CatalogCategory[] = SHEET_CATEGORIES,
): Promise<LocaleCatalog> {
  const lists = await Promise.all(
    CATEGORIES.map((id) =>
      wanted.includes(id) ? loadLocalizedItems(id, getCategory(id)!.load, locale) : [],
    ),
  );
  await loadDictionary(locale);
  return {
    locale,
    entries: Object.fromEntries(
      CATEGORIES.map((id, index) => [
        id,
        new Map(lists[index]!.map((entry) => [entry.id, entry])),
      ]),
    ) as LocaleCatalog['entries'],
  };
}

const LABEL_KEYS = [
  'creator.choices.proficiencies',
  'creator.features.masteryFeature',
  'creator.features.asi',
  'creator.species.lineage',
  'creator.species.size',
  'creator.background.custom',
  'creator.orders.divine',
  'creator.orders.primal',
  'creator.spells.arcanumSource',
  'creator.sizes.S',
  'creator.sizes.M',
  ...ORDER_IDS.map((id) => `creator.orders.${id}`),
  ...Object.values(LINEAGE_KEYS).map((key) => `creator.lineages.${key}`),
];

type Translate = (text: string) => string;

function entryName(entry: Entry | undefined): string | undefined {
  return typeof entry === 'object' && 'name' in entry ? entry.name : undefined;
}

function nameTable(from: LocaleCatalog, to: LocaleCatalog): Map<string, string> {
  const names = new Map<string, string>();
  const add = (old: string | undefined, next: string | undefined) => {
    if (old && next && !names.has(old)) names.set(old, next);
  };
  const addNested = (old: Entry[] | undefined, next: Entry[] | undefined) =>
    old?.forEach((entry, index) => {
      const local = next?.[index];
      add(entryName(entry), entryName(local));
      if (typeof entry === 'object' && typeof local === 'object')
        addNested(entry.entries, local.entries);
    });
  for (const key of LABEL_KEYS)
    add(translate(from.locale, key), translate(to.locale, key));
  for (const category of CATEGORIES)
    for (const [id, entry] of from.entries[category])
      add(entry.name, to.entries[category].get(id)?.name);
  for (const [id, entry] of from.entries.classes) {
    const old = entry as ClassEntry;
    const next = to.entries.classes.get(id) as ClassEntry | undefined;
    if (!next) continue;
    old.features?.forEach((feature, index) => {
      const local = next.features?.[index];
      add(feature.name, local?.name);
      addNested(feature.entries, local?.entries);
    });
    old.table?.headers.forEach((header, index) =>
      add(header, next.table?.headers[index]),
    );
    old.subclasses?.forEach((subclass, index) => {
      const other = next.subclasses?.[index];
      add(subclass.name, other?.name);
      subclass.features.forEach((feature, position) => {
        const local = other?.features[position];
        add(feature.name, local?.name);
        addNested(feature.entries, local?.entries);
      });
    });
  }
  for (const [id, entry] of from.entries.species) {
    const next = to.entries.species.get(id) as SpeciesEntry | undefined;
    addNested((entry as SpeciesEntry).entries, next?.entries);
  }
  return names;
}

function strikeNotes(from: LocaleCatalog, to: LocaleCatalog): Map<string, string> {
  const notes = new Map<string, string>();
  const english = from.locale === 'en' ? from : to;
  for (const [id, entry] of english.entries.classes)
    for (const feature of STRIKE_FEATURES) {
      const options = (catalog: LocaleCatalog) =>
        strikeOptions(
          entry as ClassEntry,
          catalog.entries.classes.get(id) as ClassEntry | undefined,
          feature,
        );
      const next = options(to);
      options(from).forEach((option, index) => {
        notes.set(option.name, next[index]!.name);
        for (const tables of [false, true])
          notes.set(
            entriesToPlainText(option.entries, from.locale, tables),
            entriesToPlainText(next[index]!.entries, to.locale, tables),
          );
      });
    }
  return notes;
}

function optionTexts(from: LocaleCatalog, to: LocaleCatalog): Map<string, string> {
  const texts = new Map<string, string>();
  const english = from.locale === 'en' ? from : to;
  const add = (read: (catalog: LocaleCatalog) => string) => {
    const old = read(from);
    const next = read(to);
    if (old && next) texts.set(old, next);
  };
  for (const [id, entry] of english.entries.classes)
    for (const name of Object.values(ORDER_NAMES))
      add((catalog) =>
        optionNotes(
          (entry as ClassEntry).features,
          (catalog.entries.classes.get(id) as ClassEntry | undefined)?.features,
          name,
          catalog.locale,
        ),
      );
  for (const [id, entry] of english.entries.species)
    for (const name of Object.keys(LINEAGE_KEYS))
      add((catalog) =>
        lineageNotes(
          (entry as SpeciesEntry).entries,
          (catalog.entries.species.get(id) as SpeciesEntry | undefined)?.entries,
          name,
          catalog.locale,
        ),
      );
  return texts;
}

function translator(names: ReadonlyMap<string, string>): Translate {
  const whole = (text: string): string | undefined => {
    const known = names.get(text);
    if (known !== undefined) return known;
    const leveled = /^(.+) (\d+)$/.exec(text);
    const base = leveled ? names.get(leveled[1]!) : undefined;
    return base === undefined ? undefined : `${base} ${leveled![2]}`;
  };
  const listed = (text: string, separator: string) =>
    text
      .split(separator)
      .map((part) => whole(part) ?? part)
      .join(separator);
  return (text) => {
    const known = whole(text);
    if (known !== undefined) return known;
    const labelled = /^([^:]+): (.+)$/.exec(text);
    if (labelled && names.has(labelled[1]!)) {
      const separator = labelled[2]!.includes(' / ') ? ' / ' : ', ';
      return `${names.get(labelled[1]!)}: ${listed(labelled[2]!, separator)}`;
    }
    return text.includes('\n') ? text : listed(text, ', ');
  };
}

function localizedVariant(
  item: InventoryItem,
  oldName: string,
  nextName: string,
  from: LocaleCatalog,
  to: LocaleCatalog,
) {
  const start = `${oldName} (`;
  const label = item.name.startsWith(start) ? item.name.slice(start.length, -1) : '';
  const id =
    item.baseItemId ??
    [...from.entries.items].find(
      ([, entry]) => entry.name === label && 'damage' in entry,
    )?.[0];
  const base = id === undefined ? undefined : from.entries.items.get(id);
  const twin = id === undefined ? undefined : to.entries.items.get(id);
  if (id === undefined || !base || !twin) return null;
  const row = (entry: CompendiumEntryBase, catalog: LocaleCatalog, name: string) => ({
    ...itemRow(entry as ItemEntry),
    name: `${name} (${entry.name})`,
    notes: itemRow(catalog.entries.items.get(item.itemId!) as ItemEntry).notes,
  });
  return { id, before: row(base, from, oldName), after: row(twin, to, nextName) };
}

export function relocalizeItem(
  item: InventoryItem,
  from: LocaleCatalog,
  to: LocaleCatalog,
): InventoryItem {
  const old = item.itemId ? from.entries.items.get(item.itemId) : undefined;
  const next = item.itemId ? to.entries.items.get(item.itemId) : undefined;
  if (!old || !next) return item;
  const variant = localizedVariant(item, old.name, next.name, from, to);
  const before = variant?.before ?? itemRow(old as ItemEntry);
  const after = variant?.after ?? itemRow(next as ItemEntry);
  const weapon = item.weapon && { ...item.weapon };
  if (weapon && before.weapon && after.weapon)
    for (const key of [
      'damageType',
      'range',
      'properties',
      'mastery',
    ] as const satisfies readonly (keyof WeaponStats)[])
      if (weapon[key] === before.weapon[key]) weapon[key] = after.weapon[key];
  return {
    ...item,
    ...(variant ? { baseItemId: variant.id } : {}),
    name: item.name === before.name ? after.name : item.name,
    notes: item.notes === before.notes ? after.notes : item.notes,
    ...(weapon ? { weapon } : {}),
  };
}

function relocalizeNotes(
  notes: string,
  old: { entries: Entry[] } | undefined,
  next: { entries: Entry[] } | undefined,
  from: Locale,
  to: Locale,
): string {
  if (!notes || !old || !next) return notes;
  for (const tables of [true, false]) {
    const before = entriesToPlainText(old.entries, from, tables);
    if (before && notes.startsWith(before))
      return entriesToPlainText(next.entries, to, tables) + notes.slice(before.length);
  }
  return notes;
}

export function relocalizeCharacter(
  character: Character,
  from: LocaleCatalog,
  to: LocaleCatalog,
): Partial<Character> {
  const text = translator(nameTable(from, to));
  const strikes = strikeNotes(from, to);
  const options = optionTexts(from, to);
  const pair = <T>(category: CatalogCategory, id: string | undefined) =>
    [
      id ? from.entries[category].get(id) : undefined,
      id ? to.entries[category].get(id) : undefined,
    ] as unknown as [T | undefined, T | undefined];
  const feature = (item: FeatureItem): FeatureItem => {
    if (item.auto) return item;
    const [old, next] = item.optionalFeatureId
      ? pair<OptionalFeatureEntry>('optionalfeatures', item.optionalFeatureId)
      : item.boonId
        ? pair<BoonEntry>('boons', item.boonId)
        : item.optionId
          ? pair<CharOptionEntry>('charoptions', item.optionId)
          : pair<FeatEntry>('feats', item.featId);
    const strike = strikes.get(item.name);
    const { grants } = item;
    return {
      ...item,
      name: strike ?? text(item.name),
      source: text(item.source),
      notes:
        strikes.get(item.notes) ??
        options.get(item.notes) ??
        (grants?.tools || grants?.weaponNames
          ? text(item.notes)
          : relocalizeNotes(item.notes, old, next, from.locale, to.locale)),
      ...(grants?.tools || grants?.weaponNames
        ? {
            grants: {
              ...grants,
              ...(grants.tools ? { tools: grants.tools.map(text) } : {}),
              ...(grants.weaponNames
                ? { weaponNames: grants.weaponNames.map(text) }
                : {}),
            },
          }
        : {}),
    };
  };
  const spell = (item: KnownSpell): KnownSpell => {
    if (item.auto || !item.spellId) return item;
    const [old, next] = pair<CompendiumEntryBase>('spells', item.spellId);
    return {
      ...item,
      name: old && next && item.name === old.name ? next.name : item.name,
      ...(item.source ? { source: text(item.source) } : {}),
    };
  };
  return {
    contentLocale: to.locale,
    ...(character.syncSignature === LEGACY_SYNC ? {} : { syncSignature: '' }),
    inventory: character.inventory.map((item) => relocalizeItem(item, from, to)),
    features: character.features.map(feature),
    spells: character.spells.map(spell),
    companions: character.companions.map((companion) => {
      const [old, next] = pair<CompendiumEntryBase>('bestiary', companion.monsterId);
      return old && next && companion.name === old.name
        ? {
            ...companion,
            name: next.name,
            speed:
              companion.speed === (old as MonsterEntry).speed
                ? (next as MonsterEntry).speed
                : companion.speed,
          }
        : companion;
    }),
    resources: character.resources.map((resource) =>
      resource.key ? { ...resource, name: text(resource.name) } : resource,
    ),
    languages: character.languages ? text(character.languages) : character.languages,
    concentration: character.concentration
      ? text(character.concentration)
      : character.concentration,
  };
}

function hasLinkedRows(character: Character): boolean {
  return (
    character.inventory.some((item) => item.itemId) ||
    character.spells.some((item) => item.spellId && !item.auto) ||
    character.features.some(
      (item) => (item.featId || item.boonId || item.optionId) && !item.auto,
    ) ||
    character.companions.some((companion) => companion.monsterId)
  );
}

export function hasForeignContent(character: Character, locale: Locale): boolean {
  return (
    character.contentLocale !== locale &&
    (character.contentLocale !== undefined || hasLinkedRows(character))
  );
}

function loadBoth(from: Locale, to: Locale, characters: readonly Character[]) {
  const wanted = characters.some((character) =>
    character.companions.some((companion) => companion.monsterId),
  )
    ? CATEGORIES
    : SHEET_CATEGORIES;
  return Promise.all([loadLocaleCatalog(from, wanted), loadLocaleCatalog(to, wanted)]);
}

export function useRelocalizedParty(
  characters: readonly Character[],
  update: (id: string, patch: Partial<Character>) => void,
): void {
  const locale = useLocale();
  const latest = useRef(characters);
  useEffect(() => {
    latest.current = characters;
  });
  const stale = characters
    .filter((character) => hasForeignContent(character, locale))
    .map((character) => character.id)
    .join(' ');
  useEffect(() => {
    if (!stale) return;
    let active = true;
    const ids = new Set(stale.split(' '));
    const own = () => latest.current.filter((character) => ids.has(character.id));
    const previous = SUPPORTED_LOCALES.find(({ code }) => code !== locale)!.code;
    void loadBoth(previous, locale, own())
      .then(([from, to]) => {
        if (!active) return;
        for (const character of own())
          update(character.id, relocalizeCharacter(character, from, to));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [stale, locale, update]);
}

export function useRelocalizedContent(
  character: Character | undefined,
  update: (patch: Partial<Character>) => void,
): void {
  const locale = useLocale();
  const latest = useRef(character);
  useEffect(() => {
    latest.current = character;
  });
  const stale = character !== undefined && hasForeignContent(character, locale);
  const id = character?.id;
  useEffect(() => {
    if (!stale) return;
    let active = true;
    const previous = SUPPORTED_LOCALES.find(({ code }) => code !== locale)!.code;
    void loadBoth(previous, locale, latest.current ? [latest.current] : [])
      .then(([from, to]) => {
        if (active && latest.current?.id === id)
          update(relocalizeCharacter(latest.current!, from, to));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [stale, locale, id, update]);
}
