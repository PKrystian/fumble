import { toBookSources } from '../../src/data/transform/bookSources';
import {
  expandItemEntries,
  type ItemEntryTemplate,
} from '../../src/data/transform/itemEntries';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Entry } from '../../src/data/compendium/entry';
import type {
  ActionEntry,
  BackgroundEntry,
  BookContentsEntry,
  BookIndexEntry,
  BoonEntry,
  CharOptionEntry,
  ClassEntry,
  CompendiumFile,
  ConditionEntry,
  ConditionKind,
  CultBoonEntry,
  DeckEntry,
  DeityEntry,
  FacilityEntry,
  FeatEntry,
  HazardEntry,
  ItemEntry,
  JsonObject,
  JsonValue,
  LanguageEntry,
  MasteryEntry,
  MonsterEntry,
  ObjectEntry,
  OptionalFeatureEntry,
  RecipeEntry,
  TableEntry,
  RuleEntry,
  SenseEntry,
  SkillEntry,
  SpeciesEntry,
  SpellEntry,
  SourceDataEntry,
  VehicleEntry,
} from '../../src/data/compendium/types';
import {
  type FluffData,
  SOURCE_REPO,
  fluffFilesIn,
  keepEntry,
  loadAllFluffImages,
  loadFluff,
  loadFluffImages,
  loadLegendaryGroups,
  loadSourceNames,
  loadSourceRanks,
  readDataFile,
  readSourceCommit,
  resolveInputDir,
  setSourceRanks,
  slugify,
  sourceRank,
} from './shared';
import {
  interpolateVariantEntries,
  resolveVariantBaseItems,
  variantInherits,
} from '../../src/data/compendium/itemVariants';
import {
  type RawCharOption,
  type RawClassFile,
  type RawCard,
  type RawDeck,
  type RawFacility,
  type RawMastery,
  type RawMonster,
  type RawSpecies,
  type RawSubrace,
  type RawTable,
  normalizeCharOption,
  normalizeClasses,
  cardKey,
  normalizeDeckCards,
  normalizeMastery,
  normalizeMonster,
  normalizeSpecies,
  findParentRace,
  normalizeSubrace,
  normalizeTable,
  type RawAction,
  type RawBackground,
  type RawCondition,
  type RawCultBoon,
  type RawDeity,
  type RawFeat,
  type RawHazard,
  type RawItem,
  type RawLanguage,
  type RawObject,
  type RawOptionalFeature,
  type RawRecipe,
  type RawReward,
  type RawRule,
  type RawSense,
  type RawSkill,
  type RawSpell,
  type RawVehicle,
  mergeUnnamedSubraces,
  normalizeAction,
  normalizeBackground,
  normalizeBoon,
  normalizeCondition,
  normalizeCultBoon,
  normalizeDeity,
  normalizeFacility,
  normalizeFeat,
  normalizeHazard,
  normalizeItem,
  normalizeLanguage,
  normalizeObject,
  normalizeOptionalFeature,
  normalizeRecipe,
  normalizeRule,
  normalizeSense,
  normalizeSkill,
  normalizeSpell,
  normalizeVehicle,
} from '../../src/data/transform/normalize';
import { writeBuilder } from './builder';
import { classCopyKey, resolveCopies } from './copy';
import { reportUnreadFields, tracked } from './fieldAudit';
import { keepCommittedText } from './stable';

function attachFluff<
  T extends {
    name: string;
    source: string;
    image?: string;
    lore?: Entry[];
    gallery?: FluffData['images'];
  },
>(items: T[], fluff: Map<string, FluffData>): T[] {
  for (const item of items) {
    const fd = fluff.get(`${item.name.toLowerCase()}|${item.source}`);
    if (!fd) continue;
    if (fd.entries.length) item.lore = fd.entries;
    if (fd.images.length) {
      item.gallery = fd.images;

      item.image = fd.images[0]!.path;
    }
  }
  return items;
}

const OUTPUT_DIR = 'src/data/generated';

type Normalize<R, T> = (raw: R) => T;

function buildList<
  R extends { name: string; source: string },
  T extends { name: string },
>(inputDir: string, file: string, parts: Record<string, Normalize<R, T>>): T[] {
  const data = readDataFile<Record<string, R[] | undefined>>(inputDir, file);
  return Object.entries(parts)
    .flatMap(([key, normalize]) =>
      resolveCopies(data[key] ?? [])
        .filter((raw) => keepEntry(raw))
        .map((raw) => normalize(tracked(key, raw))),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}

interface SpellLookupEntry {
  class?: Record<string, Record<string, unknown>>;
  classVariant?: Record<string, Record<string, unknown>>;
  subclass?: Record<
    string,
    Record<string, Record<string, Record<string, { name?: string }>>>
  >;
}

type SpellSourceLookup = Record<string, Record<string, SpellLookupEntry>>;

function spellClasses(entry: SpellLookupEntry | undefined): string[] {
  const values = new Set<string>();
  for (const group of [entry?.class, entry?.classVariant]) {
    for (const classes of Object.values(group ?? {})) {
      for (const className of Object.keys(classes)) values.add(className);
    }
  }
  return [...values].sort((a, b) => a.localeCompare(b));
}

function spellSubclasses(entry: SpellLookupEntry | undefined): string[] {
  const values = new Set<string>();
  for (const classes of Object.values(entry?.subclass ?? {})) {
    for (const [className, sources] of Object.entries(classes)) {
      for (const subclasses of Object.values(sources)) {
        for (const [shortName, meta] of Object.entries(subclasses)) {
          values.add(`${className}: ${meta.name ?? shortName}`);
        }
      }
    }
  }
  return [...values].sort((a, b) => a.localeCompare(b));
}

function transformSpell(raw: RawSpell, lookup?: SpellLookupEntry): SpellEntry {
  const classes = spellClasses(lookup);
  const subclasses = spellSubclasses(lookup);
  return {
    ...normalizeSpell(tracked('spell', raw)),
    ...(classes.length ? { classes } : {}),
    ...(subclasses.length ? { subclasses } : {}),
  };
}

function buildSpells(inputDir: string): SpellEntry[] {
  const spellsDir = join(inputDir, 'data', 'spells');
  const files = readdirSync(spellsDir).filter(
    (f) => f.startsWith('spells-') && f.endsWith('.json'),
  );
  const lookup = readDataFile<SpellSourceLookup>(
    inputDir,
    'generated/gendata-spell-source-lookup.json',
  );
  const spells: SpellEntry[] = [];
  for (const file of files) {
    const data = readDataFile<{ spell?: RawSpell[] }>(inputDir, join('spells', file));
    for (const raw of resolveCopies(data.spell ?? [])) {
      if (!keepEntry(raw)) continue;
      const spellLookup = lookup[raw.source.toLowerCase()]?.[raw.name.toLowerCase()];
      spells.push(transformSpell(raw, spellLookup));
    }
  }
  return spells.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}

function buildConditions(inputDir: string): ConditionEntry[] {
  const kinds: ConditionKind[] = ['condition', 'disease', 'status'];
  return buildList(
    inputDir,
    'conditionsdiseases.json',
    Object.fromEntries(
      kinds.map((kind) => [kind, (raw: RawCondition) => normalizeCondition(raw, kind)]),
    ),
  );
}

function buildSpecies(inputDir: string): SpeciesEntry[] {
  const data = readDataFile<{ race?: RawSpecies[]; subrace?: RawSubrace[] }>(
    inputDir,
    'races.json',
  );
  const fluff = loadFluffImages(inputDir, 'fluff-races.json', 'raceFluff');
  const rawSubraces = resolveCopies(data.subrace ?? []);
  const rawRaces = resolveCopies(data.race ?? []);
  const races = mergeUnnamedSubraces(rawRaces, rawSubraces)
    .filter((raw) => keepEntry(raw))
    .map((raw) => normalizeSpecies(tracked('race', raw), fluff));
  const subraces = rawSubraces
    .filter((raw) => raw.name && keepEntry(raw))
    .map((raw) =>
      normalizeSubrace(
        tracked('subrace', raw),
        fluff,
        'en',
        findParentRace(rawRaces, raw),
      ),
    );
  return [...races, ...subraces].sort((a, b) => a.name.localeCompare(b.name));
}

function buildFeats(inputDir: string): FeatEntry[] {
  const fluff = loadFluffImages(inputDir, 'fluff-feats.json', 'featFluff');
  return buildList(inputDir, 'feats.json', {
    feat: (raw: RawFeat) => normalizeFeat(raw, fluff),
  });
}

function buildBackgrounds(inputDir: string): BackgroundEntry[] {
  const fluff = loadFluffImages(inputDir, 'fluff-backgrounds.json', 'backgroundFluff');
  return buildList(inputDir, 'backgrounds.json', {
    background: (raw: RawBackground) => normalizeBackground(raw, fluff),
  });
}

function buildRules(inputDir: string): RuleEntry[] {
  const data = readDataFile<{ variantrule?: RawRule[] }>(inputDir, 'variantrules.json');
  const generated = readDataFile<{ variantrule?: RawRule[] }>(
    inputDir,
    'generated/gendata-variantrules.json',
  );
  return resolveCopies([...(data.variantrule ?? []), ...(generated.variantrule ?? [])])
    .filter((raw) => keepEntry(raw))
    .map((raw) => normalizeRule(tracked('variantrule', raw)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

interface RawMagicVariant {
  name: string;
  type?: string;
  inherits: RawItem;
  [key: string]: unknown;
}

function variantTemplate(raw: RawMagicVariant): Entry[] | undefined {
  const inherited = raw.inherits.entries;
  const text = JSON.stringify(inherited ?? []);
  if (text.includes('{=baseName') && Array.isArray(raw.entries))
    return raw.entries as Entry[];
  return JSON.parse(
    text.replaceAll('{=dmgType} damage', "damage of the weapon's type"),
  ) as Entry[];
}

interface RawItemProperty {
  abbreviation: string;
  source: string;
  page?: number;
  srd52?: boolean;
  entries?: Entry[];
  _copy?: unknown;
}

interface ItemPropertyEntry {
  id: string;
  name: string;
  source: string;
  page?: number;
  srd: boolean;
  abbreviation: string;
  entries: Entry[];
}

function buildMagicVariantItems(
  inputDir: string,
  fluff: Map<string, string>,
  baseItems: RawItem[],
  templates: ItemEntryTemplate[],
): ItemEntry[] {
  const data = readDataFile<{ magicvariant?: RawMagicVariant[] }>(
    inputDir,
    'magicvariants.json',
  );
  return resolveCopies(data.magicvariant ?? [])
    .slice()
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name) ||
        sourceRank(b.inherits.source) - sourceRank(a.inherits.source),
    )
    .map((raw) => {
      const inherits = variantInherits(raw.inherits as unknown as JsonObject);
      const inherited = variantTemplate(raw);
      const entries = interpolateVariantEntries(
        expandItemEntries(
          inherited,
          raw.inherits as unknown as Record<string, unknown>,
          templates,
        ),
        inherits,
      );
      const item: RawItem = {
        ...raw.inherits,
        name: raw.name,
        ...(raw.type ? { type: raw.type } : {}),
        entries,
      };
      const variant = {
        ...(raw as unknown as JsonObject),
        inherits: { ...raw.inherits, entries },
        baseItems: resolveVariantBaseItems(
          raw.requires,
          raw.excludes,
          baseItems as Array<RawItem & Record<string, unknown>>,
        ),
      } as unknown as JsonObject;
      return {
        ...normalizeItem(item, fluff),
        variant,
      };
    });
}

interface RawSourceRecord {
  name?: string;
  source?: string;
  page?: number;
  srd52?: boolean;
  _copy?: unknown;
  entries?: Entry[];
  [key: string]: unknown;
}

function isRawSourceRecord(value: unknown): value is RawSourceRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function sourceDataEntry(
  collection: string,
  name: string,
  source: string,
  data: JsonObject,
  entries: Entry[] = [],
): SourceDataEntry {
  return {
    id: slugify(`${collection}-${name}-${source}`),
    name,
    source,
    ...(typeof data.page === 'number' ? { page: data.page } : {}),
    srd: Boolean(data.srd52),
    collection,
    data,
    entries,
  };
}

function buildSourceDataCategory(
  inputDir: string,
  file: string,
  category: string,
  collections: string[],
): SourceDataEntry[] {
  const data = readDataFile<Record<string, unknown[]>>(inputDir, file);
  const items: SourceDataEntry[] = [];
  for (const collection of collections) {
    const records = data[collection] ?? [];
    if (
      collection === 'lifeTrinket' &&
      records.every((record) => typeof record === 'string')
    ) {
      const source = 'PHB';
      const table = records.map((result, index) => ({
        min: index + 1,
        max: index + 1,
        result: result as JsonValue,
      }));
      items.push(
        sourceDataEntry(collection, 'Life Trinkets', source, {
          name: 'Life Trinkets',
          source,
          diceExpression: 'd100',
          table,
        }),
      );
      continue;
    }
    if (
      collection === 'dragonMundaneItems' &&
      records.every((record) => isRawSourceRecord(record))
    ) {
      const source = 'DMG';
      items.push(
        sourceDataEntry(collection, 'Dragon Mundane Items', source, {
          name: 'Dragon Mundane Items',
          source,
          diceExpression: 'd100',
          table: records as JsonValue[],
        }),
      );
      continue;
    }
    for (const [index, value] of resolveCopies(
      records.filter(isRawSourceRecord),
    ).entries()) {
      if (!isRawSourceRecord(value)) continue;
      const name =
        typeof value.name === 'string' ? value.name : `${category} ${index + 1}`;
      const source =
        typeof value.source === 'string'
          ? value.source
          : collection === 'monsterfeatures'
            ? 'DMG'
            : category;
      const raw = value as unknown as JsonObject;
      items.push(sourceDataEntry(collection, name, source, raw, value.entries ?? []));
    }
  }
  return items;
}

function buildItems(inputDir: string): ItemEntry[] {
  const base = resolveCopies(
    readDataFile<{ baseitem?: RawItem[] }>(inputDir, 'items-base.json').baseitem ?? [],
  );
  const magic = resolveCopies(
    readDataFile<{ item?: RawItem[] }>(inputDir, 'items.json').item ?? [],
  );
  const fluff = loadFluffImages(inputDir, 'fluff-items.json', 'itemFluff');
  const templates =
    readDataFile<{ itemEntry?: ItemEntryTemplate[] }>(inputDir, 'items-base.json')
      .itemEntry ?? [];
  const usableBase = base.filter((raw) => keepEntry(raw));
  const standardItems = [...usableBase, ...magic]
    .filter((raw) => keepEntry(raw))
    .map((raw) =>
      normalizeItem(
        tracked('item', {
          ...raw,
          entries: expandItemEntries(
            raw.entries,
            raw as unknown as Record<string, unknown>,
            templates,
          ),
        }),
        fluff,
      ),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  return [
    ...standardItems,
    ...buildMagicVariantItems(inputDir, fluff, usableBase, templates),
  ];
}

function buildItemProperties(inputDir: string): ItemPropertyEntry[] {
  const data = readDataFile<{ itemProperty?: RawItemProperty[] }>(
    inputDir,
    'items-base.json',
  );
  return resolveCopies(data.itemProperty ?? [])
    .filter((raw) => keepEntry(raw))
    .map((raw) => {
      const first = raw.entries?.[0];
      const name =
        typeof first === 'object' && first !== null && typeof first.name === 'string'
          ? first.name
          : raw.abbreviation;
      return {
        id: slugify(`${name}-${raw.abbreviation}-${raw.source}`),
        name,
        source: raw.source,
        ...(raw.page != null ? { page: raw.page } : {}),
        srd: Boolean(raw.srd52),
        abbreviation: raw.abbreviation,
        entries: raw.entries ?? [],
      };
    });
}

function buildClasses(inputDir: string): ClassEntry[] {
  const classDir = join(inputDir, 'data', 'class');
  const files = readdirSync(classDir).filter(
    (f) => f.startsWith('class-') && f.endsWith('.json'),
  );
  const classes: ClassEntry[] = [];
  const subclassFluff = loadFluff(
    inputDir,
    fluffFilesIn(inputDir, 'class', 'fluff-class-'),
    'subclassFluff',
  );
  for (const file of files) {
    const data = readDataFile<RawClassFile>(inputDir, join('class', file));
    const resolvedData: RawClassFile = {
      ...data,
      ...(data.class ? { class: resolveCopies(data.class, classCopyKey) } : {}),
      ...(data.subclass ? { subclass: resolveCopies(data.subclass, classCopyKey) } : {}),
      ...(data.classFeature
        ? { classFeature: resolveCopies(data.classFeature, classCopyKey) }
        : {}),
      ...(data.subclassFeature
        ? { subclassFeature: resolveCopies(data.subclassFeature, classCopyKey) }
        : {}),
    };
    const fluff = loadFluffImages(inputDir, join('class', `fluff-${file}`), 'classFluff');
    classes.push(
      ...normalizeClasses(resolvedData, fluff, keepEntry, 'en', subclassFluff),
    );
  }

  const resolvedFluff = loadFluff(
    inputDir,
    fluffFilesIn(inputDir, 'class', 'fluff-class-'),
    'classFluff',
  );
  attachFluff(classes, resolvedFluff);
  return classes.sort((a, b) => a.name.localeCompare(b.name));
}

function buildMonsters(inputDir: string): MonsterEntry[] {
  const bestiaryDir = join(inputDir, 'data', 'bestiary');
  const files = readdirSync(bestiaryDir).filter(
    (f) => f.startsWith('bestiary-') && f.endsWith('.json'),
  );
  const fluffImages = loadAllFluffImages(
    inputDir,
    'bestiary',
    'fluff-bestiary-',
    'monsterFluff',
  );
  const legendary = loadLegendaryGroups(inputDir);
  const rawMonsters: RawMonster[] = [];
  for (const file of files) {
    const data = readDataFile<{ monster?: RawMonster[] }>(
      inputDir,
      join('bestiary', file),
    );
    rawMonsters.push(...(data.monster ?? []));
  }
  const monsters: MonsterEntry[] = [];
  for (const raw of resolveCopies(rawMonsters)) {
    if (keepEntry(raw))
      monsters.push(normalizeMonster(tracked('monster', raw), fluffImages, legendary));
  }
  const fluff = loadFluff(
    inputDir,
    fluffFilesIn(inputDir, 'bestiary', 'fluff-bestiary-'),
    'monsterFluff',
  );
  attachFluff(monsters, fluff);
  return monsters.sort((a, b) => a.name.localeCompare(b.name));
}

function buildActions(inputDir: string): ActionEntry[] {
  return buildList(inputDir, 'actions.json', {
    action: (raw: RawAction) => normalizeAction(raw),
  });
}

function buildOptionalFeatures(inputDir: string): OptionalFeatureEntry[] {
  return buildList(inputDir, 'optionalfeatures.json', {
    optionalfeature: (raw: RawOptionalFeature) => normalizeOptionalFeature(raw),
  });
}

function buildDeities(inputDir: string): DeityEntry[] {
  return buildList(inputDir, 'deities.json', {
    deity: (raw: RawDeity) => normalizeDeity(raw),
  });
}

function buildHazards(inputDir: string): HazardEntry[] {
  return buildList(inputDir, 'trapshazards.json', {
    trap: (raw: RawHazard) => normalizeHazard(raw, 'Trap'),
    hazard: (raw: RawHazard) => normalizeHazard(raw, 'Hazard'),
  });
}

function buildBoons(inputDir: string): BoonEntry[] {
  return buildList(inputDir, 'rewards.json', {
    reward: (raw: RawReward) => normalizeBoon(raw),
  });
}

function buildSkills(inputDir: string): SkillEntry[] {
  return buildList(inputDir, 'skills.json', {
    skill: (raw: RawSkill) => normalizeSkill(raw),
  });
}

function buildSenses(inputDir: string): SenseEntry[] {
  return buildList(inputDir, 'senses.json', {
    sense: (raw: RawSense) => normalizeSense(raw),
  });
}

function buildLanguages(inputDir: string): LanguageEntry[] {
  return buildList(inputDir, 'languages.json', {
    language: (raw: RawLanguage) => normalizeLanguage(raw),
  });
}

function buildCultsBoons(inputDir: string): CultBoonEntry[] {
  return buildList(inputDir, 'cultsboons.json', {
    cult: (raw: RawCultBoon) => normalizeCultBoon(raw, 'Cult'),
    boon: (raw: RawCultBoon) => normalizeCultBoon(raw, 'Boon'),
  });
}

function buildFacilities(inputDir: string): FacilityEntry[] {
  return buildList(inputDir, 'bastions.json', {
    facility: (raw: RawFacility) => normalizeFacility(raw),
  });
}

function buildRecipes(inputDir: string): RecipeEntry[] {
  return buildList(inputDir, 'recipes.json', {
    recipe: (raw: RawRecipe) => normalizeRecipe(raw),
  });
}

function buildObjects(inputDir: string): ObjectEntry[] {
  return buildList(inputDir, 'objects.json', {
    object: (raw: RawObject) => normalizeObject(raw),
  });
}

function buildVehicles(inputDir: string): VehicleEntry[] {
  const fluff = loadFluffImages(inputDir, 'fluff-vehicles.json', 'vehicleFluff');
  return buildList(inputDir, 'vehicles.json', {
    vehicle: (raw: RawVehicle) => normalizeVehicle(raw, fluff),
  });
}

function buildMasteries(inputDir: string): MasteryEntry[] {
  const data = readDataFile<{ itemMastery?: RawMastery[] }>(inputDir, 'items-base.json');
  return resolveCopies(data.itemMastery ?? [])
    .filter((raw) => keepEntry(raw))
    .map((raw) => normalizeMastery(tracked('itemMastery', raw)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function buildCharOptions(inputDir: string): CharOptionEntry[] {
  const data = readDataFile<{ charoption?: RawCharOption[] }>(
    inputDir,
    'charcreationoptions.json',
  );
  return resolveCopies(data.charoption ?? [])
    .filter((raw) => keepEntry(raw))
    .map((raw) => normalizeCharOption(tracked('charoption', raw)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function buildTables(inputDir: string): TableEntry[] {
  const data = readDataFile<{ table?: RawTable[] }>(inputDir, 'tables.json');
  return resolveCopies(data.table ?? [])
    .filter((raw) => keepEntry(raw))
    .map((raw) => normalizeTable(tracked('table', raw)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const MISSING_DECK_CARDS: Record<string, string[]> = {
  'Deck of Many Things|XDMG': [
    'Throne|Deck of Many Things|XDMG',
    'Void|Deck of Many Things|XDMG',
  ],
};

function withMissingCards(raw: RawDeck): RawDeck {
  const known = new Set(
    (raw.cards ?? []).map((card) => (typeof card === 'string' ? card : card.uid)),
  );
  const missing = (MISSING_DECK_CARDS[`${raw.name}|${raw.source}`] ?? []).filter(
    (uid) => !known.has(uid),
  );
  return missing.length ? { ...raw, cards: [...(raw.cards ?? []), ...missing] } : raw;
}

function buildDecks(inputDir: string): DeckEntry[] {
  const data = readDataFile<{ deck?: RawDeck[]; card?: RawCard[] }>(
    inputDir,
    'decks.json',
  );
  const cards = new Map(
    (data.card ?? []).map((card) => [cardKey(card.name, card.set, card.source), card]),
  );
  return resolveCopies(data.deck ?? [])
    .filter((raw) => keepEntry(raw))
    .map((raw) => normalizeDeckCards(withMissingCards(raw), cards))
    .sort((a, b) => a.name.localeCompare(b.name));
}

interface LifeTableRow {
  min: number;
  max: number;
  text: string[];
}

interface LifeTable {
  caption: string;
  dice: string;
  rows: LifeTableRow[];
}

const LIFE_CLASSES = new Set([
  'Barbarian',
  'Bard',
  'Cleric',
  'Druid',
  'Fighter',
  'Monk',
  'Paladin',
  'Ranger',
  'Rogue',
  'Sorcerer',
  'Warlock',
  'Wizard',
]);

function lifeSection(node: unknown): Entry | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = lifeSection(child);
      if (found) return found;
    }
    return undefined;
  }
  if (!node || typeof node !== 'object') return undefined;
  const entry = node as { name?: unknown; entries?: unknown };
  if (typeof entry.name === 'string' && entry.name.toLowerCase() === 'this is your life')
    return node as Entry;
  return lifeSection(entry.entries);
}

function lifeTables(node: unknown, out: Array<Record<string, unknown>>): void {
  if (Array.isArray(node)) {
    for (const child of node) lifeTables(child, out);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const entry = node as Record<string, unknown>;
  if (entry.type === 'table') out.push(entry);
  for (const value of Object.values(entry)) lifeTables(value, out);
}

function buildLifegen(inputDir: string): Record<string, LifeTable> {
  const book = readDataFile<{ data?: unknown }>(inputDir, 'book/book-xge.json');
  const tables: Array<Record<string, unknown>> = [];
  lifeTables(lifeSection(book.data), tables);
  const result: Record<string, LifeTable> = {};
  for (const table of tables) {
    const caption = String(table.caption ?? '');
    const labels = (table.colLabels as string[] | undefined) ?? [];
    const firstLabel = labels[1] ?? '';
    const prefix = firstLabel.startsWith('I became')
      ? LIFE_CLASSES.has(caption)
        ? 'class-'
        : 'background-'
      : '';
    result[`${prefix}${slugify(caption)}`] = {
      caption,
      dice: /\d*d\d+/.exec(labels[0] ?? '')?.[0] ?? '',
      rows: ((table.rows as string[][] | undefined) ?? []).map((row) => {
        const [range = '', ...text] = row;
        const [min = '0', max = min] = range.split(/[-\u2013]/);
        const number = (value: string) => (value === '00' ? 100 : Number(value));
        return { min: number(min), max: number(max), text };
      }),
    };
  }
  return result;
}

function writeLifegen(tables: Record<string, LifeTable>, sourceCommit: string): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(
    join(OUTPUT_DIR, 'lifegen.json'),
    JSON.stringify({
      meta: {
        category: 'lifegen',
        count: Object.keys(tables).length,
        sourceRepo: SOURCE_REPO,
        sourceCommit,
        generatedAt: new Date().toISOString(),
      },
      tables,
    }),
  );
}

interface BastionSection {
  id: string;
  name: string;
  entries: Entry[];
}

interface BastionEvent extends BastionSection {
  key: string;
  min: number;
  max: number;
}

const BASTION_ORDERS = [
  'craft',
  'empower',
  'harvest',
  'maintain',
  'recruit',
  'research',
  'trade',
] as const;

function bastionNode(value: unknown, name: string): Record<string, unknown> | null {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = bastionNode(item, name);
      if (found) return found;
    }
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  const node = value as Record<string, unknown>;
  if (node.name === name) return node;
  return bastionNode(node.entries, name) ?? bastionNode(node.items, name);
}

function bastionEntries(value: unknown): Entry[] {
  return ((value as Entry[] | undefined) ?? []).filter(
    (entry) =>
      !(
        entry &&
        typeof entry === 'object' &&
        ['image', 'inset'].includes(String((entry as { type?: unknown }).type))
      ),
  );
}

function bastionSection(chapter: unknown, name: string): BastionSection {
  const node = bastionNode(chapter, name);
  if (!node) throw new Error(`Missing bastion section: ${name}`);
  return { id: String(node.id), name, entries: bastionEntries(node.entries) };
}

function buildBastionRules(inputDir: string) {
  const book = readDataFile<{ data?: Array<{ name?: string }> }>(
    inputDir,
    'book/book-xdmg.json',
  );
  const chapter = (book.data ?? []).find((item) => item.name === 'Chapter 8: Bastions');
  const table = bastionNode(chapter, 'Bastion Events')?.entries as unknown[] | undefined;
  const rows =
    (
      table?.find((entry) => (entry as { type?: unknown } | null)?.type === 'table') as
        { rows?: string[][] } | undefined
    )?.rows ?? [];
  const events: BastionEvent[] = rows.map(([range = '', label = '']) => {
    const name = /\{@book ([^|}]+)/.exec(label)?.[1] ?? label;
    const [min = '0', max = min] = range.split(/[-\u2013]/);
    const number = (value: string) => (value === '00' ? 100 : Number(value));
    return {
      key: slugify(name),
      min: number(min),
      max: number(max),
      ...bastionSection(chapter, name),
    };
  });
  const orders = Object.fromEntries(
    BASTION_ORDERS.map((order) => [
      order,
      bastionSection(chapter, order[0]!.toUpperCase() + order.slice(1)),
    ]),
  );
  return { events, orders };
}

function writeBastionRules(
  rules: ReturnType<typeof buildBastionRules>,
  sourceCommit: string,
): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(
    join(OUTPUT_DIR, 'bastion.json'),
    JSON.stringify({
      meta: {
        category: 'bastion',
        count: rules.events.length,
        sourceRepo: SOURCE_REPO,
        sourceCommit,
        generatedAt: new Date().toISOString(),
      },
      ...rules,
    }),
  );
}

function dedupeIds<T extends { id: string; source: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  for (const item of items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      continue;
    }
    let candidate = `${item.id}-${slugify(item.source)}`;
    let n = 2;
    while (seen.has(candidate)) candidate = `${item.id}-${slugify(item.source)}-${n++}`;
    item.id = candidate;
    seen.add(candidate);
  }
  return items;
}

const CORE_BOOKS = new Set(['XPHB', 'XDMG', 'XMM']);

function finalize<
  T extends {
    id: string;
    name: string;
    source: string;
    entries?: unknown[];
    hidden?: boolean;
    otherVersions?: Array<{ id: string; source: string }>;
  },
>(items: T[], dropEmpty: boolean): T[] {
  const list = dropEmpty
    ? items.filter((i) => !Array.isArray(i.entries) || i.entries.length > 0)
    : items.slice();

  list.sort(
    (a, b) => a.name.localeCompare(b.name) || sourceRank(b.source) - sourceRank(a.source),
  );
  dedupeIds(list);

  const groups = new Map<string, T[]>();
  for (const item of list) {
    const key = item.name.toLowerCase();
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort(
      (a, b) =>
        Number(CORE_BOOKS.has(b.source)) - Number(CORE_BOOKS.has(a.source)) ||
        sourceRank(b.source) - sourceRank(a.source),
    );
    group.forEach((item, index) => {
      if (index > 0) item.hidden = true;
      item.otherVersions = group
        .filter((other) => other.id !== item.id)
        .map((other) => ({ id: other.id, source: other.source }));
    });
  }

  return list.sort(
    (a, b) => a.name.localeCompare(b.name) || sourceRank(b.source) - sourceRank(a.source),
  );
}

function writeCategory<
  T extends { id: string; name: string; source: string; entries?: unknown[] },
>(category: string, items: T[], sourceCommit: string, dropEmpty = false): void {
  const finalItems = keepCommittedText(
    category,
    dedupeIds(finalize(items, dropEmpty)),
    committedItems(category),
  );
  const file: CompendiumFile<T> = {
    meta: {
      category,
      count: finalItems.length,
      sourceRepo: SOURCE_REPO,
      sourceCommit,
      generatedAt: new Date().toISOString(),
    },
    items: finalItems,
  };
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(join(OUTPUT_DIR, `${category}.json`), JSON.stringify(file));
  console.log(`  ${category}: ${finalItems.length} entries`);
}

function committedItems(category: string): Array<{ id: string }> {
  const path = join(OUTPUT_DIR, `${category}.json`);
  if (!existsSync(path)) return [];
  return (JSON.parse(readFileSync(path, 'utf8')) as CompendiumFile<{ id: string }>).items;
}

interface RawBookMeta {
  id: string;
  name: string;
  source: string;
  group?: string;
  author?: string;
  published?: string;
  storyline?: string;
  cover?: { path?: string; href?: { path?: string } };
  contents?: BookContentsEntry[];
}

const BOOKS_OUTPUT_DIR = 'public/data';
const MISPLACED_AREA = /\{@book ([^|}]+)\|SCC\|14\|/g;

function buildBooks(inputDir: string): void {
  const index: BookIndexEntry[] = [];

  const processDoc = (
    meta: RawBookMeta,
    type: 'book' | 'adventure',
    subDir: string,
    filePrefix: string,
  ): void => {
    const idLower = meta.id.toLowerCase();
    let data: { data?: unknown[] };
    try {
      data = readDataFile(inputDir, join(subDir, `${filePrefix}-${idLower}.json`));
    } catch {
      return;
    }
    mkdirSync(join(BOOKS_OUTPUT_DIR, subDir), { recursive: true });
    writeFileSync(
      join(BOOKS_OUTPUT_DIR, subDir, `${idLower}.json`),
      JSON.stringify({ data: data.data ?? [] }).replace(
        MISPLACED_AREA,
        '{@adventure area $1|SCC-ARiR|0|',
      ),
    );
    const cover = meta.cover?.href?.path ?? meta.cover?.path;
    index.push({
      id: idLower,
      name: meta.name,
      source: meta.source,
      group: meta.group ?? '',
      type,
      ...(meta.author ? { author: meta.author } : {}),
      ...(meta.published ? { published: meta.published } : {}),
      ...(meta.storyline ? { storyline: meta.storyline } : {}),
      ...(cover ? { cover } : {}),
      contents: meta.contents ?? [],
    });
  };

  const books = readDataFile<{ book?: RawBookMeta[] }>(inputDir, 'books.json').book ?? [];
  for (const b of books) processDoc(b, 'book', 'book', 'book');
  const advs =
    readDataFile<{ adventure?: RawBookMeta[] }>(inputDir, 'adventures.json').adventure ??
    [];
  for (const a of advs) processDoc(a, 'adventure', 'adventure', 'adventure');

  index.sort((a, b) => a.name.localeCompare(b.name));
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(join(OUTPUT_DIR, 'books.json'), JSON.stringify(index));
  writeFileSync(
    join(OUTPUT_DIR, 'book-sources.json'),
    JSON.stringify(toBookSources(index)),
  );
  console.log(
    `  books: ${index.filter((i) => i.type === 'book').length}, ` +
      `adventures: ${index.filter((i) => i.type === 'adventure').length}`,
  );
}

function main(): void {
  const args = process.argv.slice(2);
  const inputDir = resolveInputDir(args);
  const categoryIndex = args.indexOf('--category');
  const category = categoryIndex === -1 ? undefined : args[categoryIndex + 1];
  const sourceCommitIndex = args.indexOf('--source-commit');
  const sourceCommit =
    sourceCommitIndex === -1
      ? readSourceCommit(inputDir)
      : (args[sourceCommitIndex + 1] ?? 'unknown');
  setSourceRanks(loadSourceRanks(inputDir));
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(
    join(OUTPUT_DIR, 'sources.json'),
    JSON.stringify(loadSourceNames(inputDir)),
  );
  console.log(`Building compendium data from ${inputDir} @ ${sourceCommit}`);

  const fluff = (file: string, key: string) => loadFluff(inputDir, [file], key);
  const sourceBuilders: Record<string, () => SourceDataEntry[]> = {
    psionics: () =>
      buildSourceDataCategory(inputDir, 'psionics.json', 'psionics', ['psionic']),
    encounters: () =>
      buildSourceDataCategory(inputDir, 'encounters.json', 'encounters', ['encounter']),
    loot: () =>
      buildSourceDataCategory(inputDir, 'loot.json', 'loot', [
        'individual',
        'hoard',
        'dragon',
        'gems',
        'artObjects',
        'magicItems',
        'dragonMundaneItems',
      ]),
    life: () =>
      buildSourceDataCategory(inputDir, 'life.json', 'life', [
        'lifeClass',
        'lifeBackground',
        'lifeTrinket',
      ]),
    names: () => buildSourceDataCategory(inputDir, 'names.json', 'names', ['name']),
    monsterfeatures: () =>
      buildSourceDataCategory(inputDir, 'monsterfeatures.json', 'monsterfeatures', [
        'monsterfeatures',
      ]),
    homecrafts: () =>
      buildSourceDataCategory(inputDir, 'homecrafts.json', 'homecrafts', [
        'crochetPattern',
      ]),
  };

  if (category === 'spells') {
    writeCategory('spells', buildSpells(inputDir), sourceCommit);
    return;
  }
  if (category === 'items') {
    writeCategory(
      'items',
      attachFluff(buildItems(inputDir), fluff('fluff-items.json', 'itemFluff')),
      sourceCommit,
    );
    writeCategory('item-properties', buildItemProperties(inputDir), sourceCommit);
    return;
  }
  if (category === 'decks') {
    writeCategory('decks', buildDecks(inputDir), sourceCommit, true);
    return;
  }
  if (category === 'lifegen') {
    writeLifegen(buildLifegen(inputDir), sourceCommit);
    return;
  }
  if (category === 'bastion') {
    writeBastionRules(buildBastionRules(inputDir), sourceCommit);
    return;
  }
  if (category === 'classes') {
    writeCategory('classes', buildClasses(inputDir), sourceCommit);
    return;
  }
  const sourceBuilder = category ? sourceBuilders[category] : undefined;
  if (sourceBuilder) {
    writeCategory(category!, sourceBuilder(), sourceCommit);
    return;
  }

  writeCategory('spells', buildSpells(inputDir), sourceCommit);
  writeCategory('conditions', buildConditions(inputDir), sourceCommit, true);
  writeCategory(
    'species',
    attachFluff(buildSpecies(inputDir), fluff('fluff-races.json', 'raceFluff')),
    sourceCommit,
    true,
  );
  writeCategory(
    'feats',
    attachFluff(buildFeats(inputDir), fluff('fluff-feats.json', 'featFluff')),
    sourceCommit,
    true,
  );
  writeCategory(
    'backgrounds',
    attachFluff(
      buildBackgrounds(inputDir),
      fluff('fluff-backgrounds.json', 'backgroundFluff'),
    ),
    sourceCommit,
    true,
  );
  writeCategory('rules', buildRules(inputDir), sourceCommit, true);
  writeCategory(
    'items',
    attachFluff(buildItems(inputDir), fluff('fluff-items.json', 'itemFluff')),
    sourceCommit,
  );
  writeCategory('item-properties', buildItemProperties(inputDir), sourceCommit);
  writeCategory('classes', buildClasses(inputDir), sourceCommit);
  writeCategory('bestiary', buildMonsters(inputDir), sourceCommit);
  writeCategory('actions', buildActions(inputDir), sourceCommit, true);
  writeCategory(
    'optionalfeatures',
    attachFluff(
      buildOptionalFeatures(inputDir),
      fluff('fluff-optionalfeatures.json', 'optionalfeatureFluff'),
    ),
    sourceCommit,
    true,
  );
  writeCategory('deities', buildDeities(inputDir), sourceCommit);
  writeCategory('hazards', buildHazards(inputDir), sourceCommit, true);
  writeCategory('boons', buildBoons(inputDir), sourceCommit, true);
  writeCategory('skills', buildSkills(inputDir), sourceCommit, true);
  writeCategory('senses', buildSenses(inputDir), sourceCommit, true);
  writeCategory('languages', buildLanguages(inputDir), sourceCommit);
  writeCategory('cultsboons', buildCultsBoons(inputDir), sourceCommit, true);
  writeCategory('facilities', buildFacilities(inputDir), sourceCommit, true);
  writeCategory('recipes', buildRecipes(inputDir), sourceCommit);
  writeCategory(
    'objects',
    attachFluff(buildObjects(inputDir), fluff('fluff-objects.json', 'objectFluff')),
    sourceCommit,
  );
  writeCategory(
    'vehicles',
    attachFluff(buildVehicles(inputDir), fluff('fluff-vehicles.json', 'vehicleFluff')),
    sourceCommit,
  );
  writeCategory('masteries', buildMasteries(inputDir), sourceCommit, true);
  writeCategory('charoptions', buildCharOptions(inputDir), sourceCommit, true);
  writeCategory('tables', buildTables(inputDir), sourceCommit);
  writeCategory('decks', buildDecks(inputDir), sourceCommit, true);
  writeLifegen(buildLifegen(inputDir), sourceCommit);
  writeBastionRules(buildBastionRules(inputDir), sourceCommit);
  for (const [categoryId, build] of Object.entries(sourceBuilders)) {
    writeCategory(categoryId, build(), sourceCommit);
  }
  writeBuilder(inputDir, sourceCommit);
  buildBooks(inputDir);
  reportUnreadFields();

  console.log('Done.');
}

main();
