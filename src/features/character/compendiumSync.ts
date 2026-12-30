import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  BackgroundEntry,
  ClassEntry,
  ClassFeature,
  ClassSubclass,
  FeatEntry,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import type { Entry, EntryNode } from '@/data/compendium/entry';
import { getCategory } from '@/features/compendium/categories';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import type { Locale } from '@/i18n/locales';
import { useLocale } from '@/i18n/pathUtils';
import { entriesToPlainText, noteText } from '@/features/compendium/plainText';
import { sourceEdition, sourceRank } from '@/data/compendium/sources';
import { useHomebrewStore } from '@/features/homebrew/store';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { loadFumbleContent } from '@/features/homebrew/fumbleContent';
import { withOptionalChoices } from './optionalFeatures';
import { withCampaignContent, withCampaignSpells } from './campaignContent';
import {
  CASTER_ABILITIES,
  THIRD_CASTERS,
  classFeatureGrants,
  FEAT_ARMOR_CLASS,
  FEAT_EFFECTS,
  NATURAL_ARMOR,
  speciesGrants,
  SUBCLASS_FEATURE_GRANTS,
  subclassGains,
  type GainStep,
  type ProficiencyLabel,
  type Training,
} from './trainingRules';
import {
  ownShape,
  ABILITY_KEYS,
  SKILLS,
  abilityBonusItems,
  abilityModifier,
  characterModifier,
  classLevel,
  defenseTotal,
  hitDicePools,
  hitDiceText,
  withFeatureHp,
  type AbilityKey,
  type CastingSource,
  type Character,
  type FeatureGrants,
  type FeatureItem,
  type InventoryItem,
  type KnownSpell,
  type SpeedGrant,
  type ToolChoiceSource,
  type UnarmoredDefense,
} from './model';

const ABILITY_NAME_TO_KEY: Record<string, AbilityKey> = {
  strength: 'str',
  dexterity: 'dex',
  constitution: 'con',
  intelligence: 'int',
  wisdom: 'wis',
  charisma: 'cha',
};

const HIT_POINT_PATTERNS = [
  /hit points? maximum increases by (\d+),? and (?:it )?increases by (\d+)(?: again)? (?:whenever|every time) you gain (?:another \w+ level|a level)/i,
  /hit points? maximum increases by (\d+),? and each time you gain a level in the \w+ class,? your hit points? maximum increases by an additional (\d+)/i,
];

const FEAT_HIT_POINTS: Readonly<Record<string, (level: number) => number>> = {
  tough: (level) => level * 2,
  'tough-phb': (level) => level * 2,
  'boon-of-fortitude': () => 40,
};

export function hitPointBonus(
  text: string,
  featureLevel: number,
  level: number,
): number | null {
  for (const pattern of HIT_POINT_PATTERNS) {
    const match = pattern.exec(text);
    if (match)
      return Number(match[1]) + Number(match[2]) * Math.max(0, level - featureLevel);
  }
  return null;
}

interface LeveledFeature {
  name: string;
  level: number;
  entries: Entry[];
}

function namedEntries(entries: Entry[] | undefined): LeveledFeature[] {
  return (entries ?? []).flatMap((entry) => {
    const node = entry as EntryNode;
    return typeof entry !== 'string' && typeof node.name === 'string'
      ? [{ name: node.name, level: 1, entries: [entry] }]
      : [];
  });
}

interface Identifiable {
  id: string;
  name: string;
  hidden?: boolean;
}

function findByName<T extends { name: string; hidden?: boolean }>(
  items: T[],
  name: string,
): T | undefined {
  const term = name.trim().toLowerCase();
  const matches = items.filter((i) => i.name.toLowerCase() === term);
  return matches.find((i) => !i.hidden) ?? matches[0];
}

function resolveEntry<T extends Identifiable>(
  value: string,
  localized: T[],
  english: T[],
): T | undefined {
  const term = value.trim();
  if (!term) return undefined;

  const byId = localized.find((i) => i.id === term);
  if (byId) return byId;

  const legacy = findByName(localized, term) ?? findByName(english, term);
  return legacy ? (localized.find((i) => i.id === legacy.id) ?? legacy) : undefined;
}

export interface EntryPair<T> {
  localized: T | undefined;
  english: T | undefined;
  ready?: boolean;
  failed?: boolean;
  retry?: () => void;
}

export interface EntryLists<T> {
  localized: T[];
  english: T[];
  ready: boolean;
  failed?: boolean;
  retry?: () => void;
}

export function resolvePair<T extends Identifiable>(
  lists: EntryLists<T>,
  value: string,
): EntryPair<T> {
  const resolved = resolveEntry(value, lists.localized, lists.english);
  return {
    localized: resolved,
    english: resolved ? lists.english.find((i) => i.id === resolved.id) : undefined,
    ready: !value.trim() || lists.ready,
  };
}

function useCompendiumLists<T extends Identifiable>(
  categoryId: 'classes' | 'species' | 'backgrounds',
): EntryLists<T> {
  const locale = useLocale();
  const [localized, setLocalized] = useState<T[]>([]);
  const [english, setEnglish] = useState<T[]>([]);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    const category = getCategory(categoryId);
    if (!category) return;
    let cancelled = false;
    const load = category.load;
    void Promise.all([
      loadLocalizedItems(categoryId, load, locale),
      locale === 'en' ? load() : loadLocalizedItems(categoryId, load, 'en'),
      loadFumbleContent(),
    ])
      .then(([localizedItems, englishItems]) => {
        if (cancelled) return;
        setLocalized(localizedItems as unknown as T[]);
        setEnglish(englishItems as unknown as T[]);
        setLoaded(locale);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [categoryId, locale, attempt]);

  const ready = loaded === locale;
  const homebrew = useHomebrewStore((state) => state.entries);
  const visible = useFumbleVisible();
  return useMemo(
    () => ({
      localized: withCampaignContent(localized, categoryId, locale, visible, homebrew),
      english: withCampaignContent(english, categoryId, 'en', visible, homebrew),
      ready,
      failed: failed && !ready,
      retry,
    }),
    [localized, english, ready, failed, retry, categoryId, locale, visible, homebrew],
  );
}

function useCompendiumEntry<T extends Identifiable>(
  categoryId: 'classes' | 'species' | 'backgrounds',
  value: string,
): EntryPair<T> {
  const lists = useCompendiumLists<T>(categoryId);
  return {
    ...resolvePair(lists, value),
    failed: Boolean(value.trim()) && Boolean(lists.failed),
    retry: lists.retry!,
  };
}

export function useClassLists(): EntryLists<ClassEntry> {
  return useCompendiumLists<ClassEntry>('classes');
}

export function useClassEntryPair(className: string): EntryPair<ClassEntry> {
  return useCompendiumEntry<ClassEntry>('classes', className);
}

export function useSpeciesEntryPair(species: string): EntryPair<SpeciesEntry> {
  return useCompendiumEntry<SpeciesEntry>('species', species);
}

export function useBackgroundEntryPair(background: string): EntryPair<BackgroundEntry> {
  return useCompendiumEntry<BackgroundEntry>('backgrounds', background);
}

export function useOriginFeat(background: BackgroundEntry | undefined): {
  feat: FeatEntry | undefined;
  ready: boolean;
} {
  const locale = useLocale();
  const [state, setState] = useState<{
    locale: string | null;
    feats: Map<string, FeatEntry>;
  }>({ locale: null, feats: new Map() });
  const id = backgroundFeatId(background?.feat);
  const wanted = id !== undefined;

  useEffect(() => {
    const category = getCategory('feats');
    if (!category || !wanted) return;
    let cancelled = false;
    void loadLocalizedItems('feats', category.load, locale)
      .then((items) => {
        if (cancelled) return;
        setState({
          locale,
          feats: new Map((items as FeatEntry[]).map((feat) => [feat.id, feat])),
        });
      })
      .catch(() => {
        if (!cancelled) setState({ locale, feats: new Map() });
      });
    return () => {
      cancelled = true;
    };
  }, [locale, wanted]);

  const ready = !wanted || state.locale === locale;
  return { feat: wanted && ready ? state.feats.get(id) : undefined, ready };
}

export function useClassEntry(className: string): ClassEntry | undefined {
  return useClassEntryPair(className).localized;
}

export type SpellIndex = Map<string, SpellEntry>;

export interface SpellIndexState {
  index: SpellIndex;
  ready: boolean;
}

export function useSpellIndex(): SpellIndexState {
  const locale = useLocale();
  const [state, setState] = useState<SpellIndexState & { locale: string | null }>({
    index: new Map(),
    ready: false,
    locale: null,
  });

  useEffect(() => {
    const category = getCategory('spells');
    if (!category) return;
    let cancelled = false;
    void Promise.all([
      loadLocalizedItems('spells', category.load, locale),
      loadFumbleContent(),
    ])
      .then(([items]) => {
        if (cancelled) return;
        setState({
          index: new Map(
            withCampaignSpells(items as SpellEntry[], locale).map((s) => [s.id, s]),
          ),
          ready: true,
          locale,
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [locale]);

  return { index: state.index, ready: state.ready && state.locale === locale };
}

export function findSubclassPair(
  pair: EntryPair<ClassEntry>,
  subclass: string,
): EntryPair<ClassSubclass> {
  const localized = findSubclass(pair.localized, subclass);
  if (!localized) return { localized: undefined, english: undefined };

  const localizedList = pair.localized!.subclasses;
  const englishList = pair.english?.subclasses ?? [];
  const key = subclassKey(localized);
  const english =
    englishList.find((s) => subclassKey(s) === key) ??
    (englishList.length === localizedList.length
      ? englishList[localizedList.indexOf(localized)]
      : englishList.find((s) => s.source === localized.source));

  return { localized, english };
}

export function subclassKey(subclass: {
  name: string;
  englishName?: string;
  source: string;
}): string {
  return `${subclass.englishName ?? subclass.name}|${subclass.source}`;
}

const RENAMED_SUBCLASSES: Readonly<Record<string, string>> = {
  'sze\u015bcioostrze|xge': 'the hexblade|xge',
  'wielki stary|phb': 'the great old one|phb',
  'patron wielki przedwieczny|xphb': 'great old one patron|xphb',
};

export function findSubclass(
  cls: ClassEntry | undefined,
  subclass: string,
): ClassSubclass | undefined {
  if (!cls || !subclass.trim()) return undefined;
  const typed = subclass.trim().toLowerCase();
  const term = RENAMED_SUBCLASSES[typed] ?? typed;
  const byName = (name: string) =>
    cls.subclasses.find(
      (s) => s.name.toLowerCase() === name || s.englishName?.toLowerCase() === name,
    );
  const bare = term.replace(/\s*\([^)]*\)$/, '');
  return (
    cls.subclasses.find((s) => `${s.name}|${s.source}`.toLowerCase() === term) ??
    cls.subclasses.find((s) => subclassKey(s).toLowerCase() === term) ??
    cls.subclasses.find((s) => s.id === subclass.trim()) ??
    byName(term) ??
    (bare && bare !== term ? byName(bare) : undefined)
  );
}

export function slugifySpell(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function spellSlugsIn(text: string): string[] {
  return [...text.matchAll(/\{@spell\s+([^}|]+)/gi)].map((m) => slugifySpell(m[1]!));
}

function parseTableLevel(cell: string): number | null {
  const match = /^\s*(\d+)/.exec(cell);
  return match ? Number(match[1]) : null;
}

function isClassLevelTable(node: EntryNode): boolean {
  const first = String((node.colLabels as string[])[0]);
  return /level/i.test(first) && !/spell/i.test(first);
}

function isSpellLevelTable(node: EntryNode): boolean {
  return /spell level/i.test(String((node.colLabels as string[])[0]));
}

function isSpellTable(node: EntryNode): boolean {
  if (node.type !== 'table' || !Array.isArray(node.rows)) return false;
  const labels = (node.colLabels ?? []) as string[];
  return labels.some((label) => /spell/i.test(label));
}

const PREPARED_SPELLS =
  /\bhave (?:the )?((?:\{@spell [^}]+\}(?:,? and |, )?)+) ?(?:spells? |cantrips? )?(?:always )?prepared/gi;

function spellTables(entry: Entry): EntryNode[] {
  if (typeof entry === 'string') return [];
  const node = entry as EntryNode;
  if (isSpellTable(node)) return [node];
  return Array.isArray(node.entries) ? node.entries.flatMap(spellTables) : [];
}

export function spellLands(
  features: ClassFeature[] | undefined,
  characterLevel: number,
): string[] {
  return (features ?? [])
    .filter((feature) => feature.level <= characterLevel)
    .flatMap((feature) => {
      const tables = feature.entries.flatMap(spellTables);
      return tables.length > 1 ? tables.map((table) => String(table.caption)) : [];
    });
}

export function collectGrantedSpellSlugs(
  features: ClassFeature[] | undefined,
  characterLevel: number,
  strict = false,
  land = '',
): string[] {
  const slugs: string[] = [];
  if (!features) return slugs;

  const visit = (entry: Entry): void => {
    if (typeof entry === 'string') {
      for (const m of entry.matchAll(/always have (?:the )?\{@spell\s+([^}|]+)/gi)) {
        slugs.push(slugifySpell(m[1]!));
      }
      for (const m of entry.matchAll(PREPARED_SPELLS)) slugs.push(...spellSlugsIn(m[1]!));
      return;
    }
    const node = entry as EntryNode;
    if (isSpellTable(node)) {
      if (lands.length && String(node.caption) !== land) return;
      if ((strict && !isClassLevelTable(node)) || isSpellLevelTable(node)) return;
      for (const row of node.rows as string[][]) {
        const rowLevel = parseTableLevel(row[0] ?? '');
        if (rowLevel !== null && rowLevel > characterLevel) continue;
        const cells = rowLevel === null ? row : row.slice(1);
        for (const cell of cells) slugs.push(...spellSlugsIn(String(cell)));
      }
      return;
    }
    if (Array.isArray(node.entries)) node.entries.forEach(visit);
  };

  let lands: string[] = [];
  for (const feature of features) {
    if (feature.level > characterLevel) continue;
    lands = spellLands([feature], characterLevel);
    feature.entries.forEach(visit);
  }
  return [...new Set(slugs.filter(Boolean))];
}

export function subclassSpellSlugs(
  subclass: ClassSubclass | undefined,
  level: number,
  strict = false,
  land = '',
): string[] {
  return [
    ...new Set([
      ...collectGrantedSpellSlugs(subclass?.features, level, strict, land),
      ...(subclass?.grantedSpells ?? []).flatMap((group) =>
        group.level <= level ? group.spells : [],
      ),
    ]),
  ];
}

export function classSpellSlugs(
  cls: ClassEntry | undefined,
  subclass: ClassSubclass | undefined,
  level: number,
): string[] {
  return [
    ...new Set([
      ...collectGrantedSpellSlugs(cls?.features, level),
      ...subclassSpellSlugs(subclass, level),
    ]),
  ];
}

function parseUnarmoredDefense(
  features: ClassFeature[] | undefined,
  characterLevel: number,
  local?: ClassFeature[],
): UnarmoredDefense | null {
  if (!features) return null;

  for (const [index, feature] of features.entries()) {
    if (feature.level > characterLevel) continue;
    const text = entriesToPlainText(feature.entries);
    const match =
      /Armor Class equals (\d+) plus your ([A-Za-z]+)(?: and your| and) ([A-Za-z]+) modifiers/i.exec(
        text,
      ) ??
      /Armor Class equals (\d+) plus your ([A-Za-z]+) modifier/i.exec(text) ??
      /(?:Armor Class|AC) equals (\d+) \+ your ([A-Za-z]+) modifier(?: \+ your ([A-Za-z]+) modifier)?/i.exec(
        text,
      );
    if (!match) continue;

    const abilities = [match[2], match[3]]
      .filter((n): n is string => Boolean(n))
      .map((n) => ABILITY_NAME_TO_KEY[n.toLowerCase()])
      .filter((k): k is AbilityKey => Boolean(k));
    if (abilities.length === 0) continue;

    return {
      base: Number(match[1]),
      abilities,
      allowShield: !/(?:or|not) wielding a shield/i.test(text),
      source: local?.[index]?.name ?? feature.name,
    };
  }
  return null;
}

function parseFixedSkillIds(skillList: string): string[] {
  if (skillList.toLowerCase().includes('choose')) return [];
  return skillList
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .map((name) => SKILLS.find((skill) => skill.name.toLowerCase() === name)?.id)
    .filter((id): id is string => Boolean(id));
}

export interface SyncedClass {
  level: number;
  cls: ClassEntry | undefined;
  subclass: ClassSubclass | undefined;
  english?: ClassEntry | undefined;
  englishSubclass?: ClassSubclass | undefined;
}

export type { ProficiencyLabel };

export interface SyncLabels {
  species: string;
  background: string;
}

const DEFAULT_LABELS: SyncLabels = { species: 'Species', background: 'Background' };

type Gains = Partial<Record<'armor' | 'weapons' | 'tools', ProficiencyLabel[]>>;

const GAINS_2024: Record<string, Gains> = {
  Artificer: { armor: ['light', 'medium', 'shields'], tools: ['tinkersTools'] },
  Barbarian: { armor: ['shields'], weapons: ['martial'] },
  Bard: { armor: ['light'] },
  Cleric: { armor: ['light', 'medium', 'shields'] },
  Druid: { armor: ['light', 'shields'] },
  Fighter: { armor: ['light', 'medium', 'shields'], weapons: ['martial'] },
  Paladin: { armor: ['light', 'medium', 'shields'], weapons: ['martial'] },
  Ranger: { armor: ['light', 'medium', 'shields'], weapons: ['martial'] },
  Rogue: { armor: ['light'], tools: ['thievesTools'] },
  Warlock: { armor: ['light'] },
};

const GAINS_2014: Record<string, Gains> = {
  Artificer: {
    armor: ['light', 'medium', 'shields'],
    tools: ['thievesTools', 'tinkersTools'],
  },
  Barbarian: { armor: ['shields'], weapons: ['simple', 'martial'] },
  Bard: { armor: ['light'] },
  Cleric: { armor: ['light', 'medium', 'shields'] },
  Druid: { armor: ['light', 'medium', 'shields'] },
  Fighter: { armor: ['light', 'medium', 'shields'], weapons: ['simple', 'martial'] },
  Monk: { weapons: ['simple', 'shortswords'] },
  Paladin: { armor: ['light', 'medium', 'shields'], weapons: ['simple', 'martial'] },
  Ranger: { armor: ['light', 'medium', 'shields'], weapons: ['simple', 'martial'] },
  Rogue: { armor: ['light'], tools: ['thievesTools'] },
  Warlock: { armor: ['light'], weapons: ['simple'] },
};

export function multiclassGains(cls: ClassEntry | undefined): Gains {
  if (!cls) return {};
  const name = cls.englishName ?? cls.name;
  return (sourceEdition(cls.source) === '2014' ? GAINS_2014 : GAINS_2024)[name] ?? {};
}

function plainName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/ (?:weapons?|armou?r)$/, '');
}

function listsName(parts: readonly string[], name: string): boolean {
  return parts
    .flatMap((part) => part.split(/[,;]/))
    .some((part) => plainName(part) === plainName(name));
}

function withNames(base: string, names: readonly string[]): string {
  const parts = base ? [base] : [];
  for (const name of names) if (!listsName(parts, name)) parts.push(name);
  return parts.join(', ');
}

function withGains(
  base: string,
  gained: readonly ProficiencyLabel[],
  labels: Record<ProficiencyLabel, string> | undefined,
): string {
  if (!labels) return base;
  const parts = base ? [base] : [];
  for (const key of gained) {
    const label = labels[key];
    if (!listsName(parts, label)) parts.push(label);
  }
  return parts.join(', ');
}

function reachedGains(
  subclass: ClassSubclass | undefined,
  english: ClassSubclass | undefined,
  level: number,
): GainStep[] {
  return subclassGains(english ?? subclass).filter((step) => (step.at ?? 1) <= level);
}

function speedAllowed(grant: SpeedGrant, inventory: readonly InventoryItem[]): boolean {
  const worn = inventory.flatMap((item) =>
    item.equipped && item.armorType ? [item.armorType] : [],
  );
  if (grant.when === 'unarmored') return worn.length === 0;
  return grant.when !== 'noHeavy' || !worn.includes('heavy');
}

function bestDefense(
  character: Character,
  options: readonly (UnarmoredDefense | null)[],
): UnarmoredDefense | null {
  return options.reduce(
    (best, option) =>
      option && (!best || defenseTotal(character, option) > defenseTotal(character, best))
        ? option
        : best,
    null,
  );
}

export interface HitPointInput {
  classes: readonly SyncedClass[];
  species?: SpeciesEntry | undefined;
  englishSpecies?: SpeciesEntry | undefined;
  level: number;
  feats: readonly { id: string; name: string }[];
}

export function featureHitPoints(input: HitPointInput): {
  bonus: number;
  sources: string[];
} {
  let bonus = 0;
  const sources: string[] = [];
  const add = (
    english: LeveledFeature[] | undefined,
    local: LeveledFeature[] | undefined,
    level: number,
  ) =>
    english?.forEach((feature, index) => {
      if (feature.level > level) return;
      const amount = hitPointBonus(
        entriesToPlainText(feature.entries),
        feature.level,
        level,
      );
      if (amount === null) return;
      bonus += amount;
      sources.push(local?.[index]?.name ?? feature.name);
    });
  for (const entry of input.classes) {
    add((entry.english ?? entry.cls)?.features, entry.cls?.features, entry.level);
    add(
      (entry.englishSubclass ?? entry.subclass)?.features,
      entry.subclass?.features,
      entry.level,
    );
  }
  add(
    namedEntries((input.englishSpecies ?? input.species)?.entries),
    namedEntries(input.species?.entries),
    input.level,
  );
  for (const feat of input.feats) {
    const amount = FEAT_HIT_POINTS[feat.id]?.(input.level);
    if (!amount) continue;
    bonus += amount;
    sources.push(feat.name);
  }
  return { bonus, sources };
}

function featureGrants(
  cls: ClassEntry | undefined,
  feature: ClassFeature | undefined,
  level: number,
): FeatureGrants | undefined {
  return cls && feature
    ? classFeatureGrants(feature.name, sourceEdition(cls.source), level)
    : undefined;
}

function castingSource(entry: SyncedClass): CastingSource | undefined {
  const base = entry.english ?? entry.cls;
  if (!base || !entry.cls) return undefined;
  const name = base.englishName ?? base.name;
  const sub = entry.englishSubclass ?? entry.subclass;
  const third = THIRD_CASTERS[name];
  if (third && (sub?.englishName ?? sub?.name) !== third) return undefined;
  const ability = CASTER_ABILITIES[name] ?? base.spellcastingAbility;
  return ability && ABILITY_KEYS.includes(ability)
    ? { name: entry.cls.name, ability, classId: name.toLowerCase() }
    : undefined;
}

function backgroundFeatId(feat: string | undefined): string | undefined {
  if (!feat || feat.includes(',') || feat.startsWith('any ')) return undefined;
  return slugifySpell(feat.replace(/\s*\([^)]*\)$/, ''));
}

const TOOL_CHOICE =
  /choose|of your choice|gaming set|musical instrument|artisan's tools|wybierz|do wyboru|wybran|zestaw do gier|instrumenty? muzyczn|rzemie/i;

function withoutToolChoice(tools: string): string {
  return tools
    .split(/,\s*/)
    .filter((part) => !TOOL_CHOICE.test(part))
    .join(', ');
}

function dieOf(cls: ClassEntry): number {
  return Number(/d(\d+)/i.exec(cls.hitDie)?.[1] ?? 0);
}

function withoutRepeats(names: string): string {
  const seen = new Set<string>();
  return names
    .split(', ')
    .filter((name) => {
      const key = name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(', ');
}

export function syncClassFeatures(
  sheet: Character,
  localClass: ClassEntry | undefined,
  localSubclass: ClassSubclass | undefined,
  species: SpeciesEntry | undefined,
  background: BackgroundEntry | undefined,
  rules: {
    cls?: ClassEntry | undefined;
    background?: BackgroundEntry | undefined;
    subclass?: ClassSubclass | undefined;
    species?: SpeciesEntry | undefined;
    spellIndex?: SpellIndex;
    multiclass?: SyncedClass[];
    proficiencyLabels?: Record<ProficiencyLabel, string>;
    labels?: SyncLabels;
    locale?: Locale;
    baseline?: boolean;
    originFeat?: FeatEntry | undefined;
  } = {},
): Partial<Character> {
  const character = ownShape(sheet);
  const primaryLevel = classLevel(character);
  const active = (entry: SyncedClass) =>
    withOptionalChoices(entry, character.optionalFeatures);
  const main = active({
    level: primaryLevel,
    cls: localClass,
    english: rules.cls,
    subclass: localSubclass,
    englishSubclass: rules.subclass,
  });
  const { cls, subclass } = main;
  const mechanics = { ...rules, cls: main.english, subclass: main.englishSubclass };
  const clsMechanics = mechanics.cls ?? cls;
  const extras = (mechanics.multiclass ?? []).filter((entry) => entry.cls).map(active);
  const backgroundMechanics = mechanics.background ?? background;
  const manualFeatures = character.features.filter((f) => !f.auto);
  const autoFeatures: FeatureItem[] = [];
  const autoId = () => `auto-feature-${autoFeatures.length}`;
  const labels = mechanics.labels ?? DEFAULT_LABELS;
  const plainText = (entries: Entry[]) => noteText(entries, mechanics.locale);
  const isPlaceholder = (feature: ClassFeature, source: string, english: string) =>
    / feature$/i.test(english) ||
    (/^(?:ability score improvement|epic boon)$/i.test(english) &&
      manualFeatures.some(
        (item) =>
          item.source === source &&
          (item.featId !== undefined || item.name === feature.name),
      ));

  const addClass = (
    entry: ClassEntry | undefined,
    sub: ClassSubclass | undefined,
    level: number,
    english: ClassEntry | undefined,
    englishSub: ClassSubclass | undefined,
  ) => {
    if (!entry) return;
    for (const group of [entry, sub])
      for (const [index, feature] of (group?.features ?? []).entries()) {
        if (feature.level > level) continue;
        const source = `${group!.name} ${feature.level}`;
        const own = group === entry;
        const mechanical = own ? english?.features[index] : undefined;
        if (/ Options$/.test(mechanical?.name ?? '')) continue;
        if (
          mechanical &&
          (isPlaceholder(feature, source, mechanical.name) ||
            (sub && mechanical.name === english!.subclassTitle))
        )
          continue;
        const grants = own
          ? featureGrants(english, mechanical, level)
          : SUBCLASS_FEATURE_GRANTS[
              `${(englishSub ?? sub!).features[index]?.name}|${sub!.source}`
            ];
        autoFeatures.push({
          id: autoId(),
          name: feature.name,
          source,
          notes: plainText(feature.entries),
          auto: true,
          ...(grants ? { grants } : {}),
        });
      }
  };
  addClass(cls, subclass, primaryLevel, clsMechanics, mechanics.subclass);
  for (const extra of extras)
    addClass(
      extra.cls,
      extra.subclass,
      extra.level,
      extra.english ?? extra.cls,
      extra.englishSubclass,
    );

  if (species) {
    const grants = speciesGrants(species.id);
    autoFeatures.push({
      id: autoId(),
      name: species.name,
      source: labels.species,
      notes: plainText(species.entries),
      auto: true,
      ...(grants ? { grants } : {}),
    });
  }

  const featId = backgroundFeatId(backgroundMechanics?.feat);
  const chosenFeat =
    !featId &&
    manualFeatures.some((item) => item.featId && item.source === background?.name);
  if (background?.feat && !chosenFeat) {
    autoFeatures.push({
      id: autoId(),
      name: background.feat,
      source: labels.background,
      notes: mechanics.originFeat ? plainText(mechanics.originFeat.entries) : '',
      auto: true,
      ...(featId ? { featId } : {}),
    });
  }

  const patch: Partial<Character> = {
    features: [...manualFeatures, ...autoFeatures],
  };
  const everything = patch.features!;
  const gains: GainStep[] = [
    ...reachedGains(subclass, mechanics.subclass, primaryLevel),
    ...extras.flatMap((extra) =>
      reachedGains(extra.subclass, extra.englishSubclass, extra.level),
    ),
  ];
  const featEffects = everything.flatMap((feature) =>
    feature.featId ? (FEAT_EFFECTS[feature.featId] ?? []) : [],
  );
  const training = (kind: keyof Training): ProficiencyLabel[] =>
    mechanics.baseline
      ? []
      : [...gains, ...featEffects].flatMap((entry) => entry[kind] ?? []);

  if (cls) {
    const own = dieOf(cls) || hitDicePools(character.hitDice)[0]?.size || 0;
    patch.hitDice = hitDiceText(
      [
        { count: primaryLevel, size: own },
        ...extras.map((extra) => ({ count: extra.level, size: dieOf(extra.cls!) })),
      ].filter((pool) => pool.size > 0),
    );
    const saves = clsMechanics!.savingThrows
      .split(',')
      .map((s) => ABILITY_NAME_TO_KEY[s.trim().toLowerCase()])
      .filter((k): k is AbilityKey => Boolean(k));
    if (saves.length > 0)
      patch.savingThrowProficiencies = mechanics.baseline
        ? saves
        : [
            ...new Set([
              ...saves,
              ...gains.flatMap((step) => step.saves ?? []),
              ...everything.flatMap((feature) => feature.grants?.saves ?? []),
            ]),
          ];

    const joined = extras.map((extra) => multiclassGains(extra.english ?? extra.cls));
    const granted = manualFeatures.flatMap((feature) =>
      feature.grants ? [feature.grants] : [],
    );
    patch.armorProficiencies = withGains(
      cls.armorProficiencies,
      [
        ...joined.flatMap((gain) => gain.armor ?? []),
        ...granted.flatMap((grant) => grant.armor ?? []),
        ...training('armor'),
      ],
      mechanics.proficiencyLabels,
    );
    patch.weaponProficiencies = withNames(
      withGains(
        cls.weaponProficiencies,
        [
          ...joined.flatMap((gain) => gain.weapons ?? []),
          ...granted.flatMap((grant) => grant.weapons ?? []),
          ...training('weapons'),
        ],
        mechanics.proficiencyLabels,
      ),
      granted.flatMap((grant) => grant.weaponNames ?? []),
    );
  }

  const grantedTools = manualFeatures.flatMap((feature) => feature.grants?.tools ?? []);
  const listedTools = (source: ToolChoiceSource, tools: string | undefined) =>
    tools && manualFeatures.some((feature) => feature.grants?.toolChoice === source)
      ? withoutToolChoice(tools)
      : tools;
  const toolProficiencies = withGains(
    withNames(
      [
        listedTools('class', cls?.toolProficiencies),
        listedTools('background', background?.tools),
      ]
        .filter(Boolean)
        .join(', '),
      grantedTools,
    ),
    [
      ...(cls
        ? extras.flatMap(
            (extra) => multiclassGains(extra.english ?? extra.cls).tools ?? [],
          )
        : []),
      ...training('tools'),
    ],
    mechanics.proficiencyLabels,
  );
  if (cls || background) patch.toolProficiencies = withoutRepeats(toolProficiencies);

  if (species) {
    const speeds = mechanics.baseline
      ? []
      : [
          ...everything.flatMap((feature) => feature.grants?.speed ?? []),
          ...featEffects.flatMap((effect) => effect.speed ?? []),
        ].filter((grant) => speedAllowed(grant, character.inventory));
    const walk =
      Math.max(
        species.walkSpeed,
        ...manualFeatures.map((feature) => feature.grants?.walkSpeed ?? 0),
      ) + speeds.reduce((sum, grant) => sum + (grant.bonus ?? 0), 0);
    const equal = (kind: 'climb' | 'swim') =>
      speeds.some((grant) => grant[kind]) ? walk : 0;
    patch.speed = {
      walk,
      fly: species.flySpeed,
      swim: Math.max(species.swimSpeed, equal('swim')),
      climb: Math.max(species.climbSpeed, equal('climb')),
    };
  }

  const fixedSkills = [
    ...parseFixedSkillIds(backgroundMechanics?.skills ?? ''),
    ...gains.flatMap((step) => step.skills ?? []),
  ];
  if (backgroundMechanics?.skills || fixedSkills.length)
    patch.skillProficiencies = [
      ...new Set([...character.skillProficiencies, ...fixedSkills]),
    ];

  const baseCon = abilityModifier(character.abilities.con);
  const known = [
    {
      cls,
      english: clsMechanics,
      subclass,
      englishSubclass: mechanics.subclass,
      level: primaryLevel,
    },
    ...extras,
  ];
  const casting = known.flatMap((entry) => castingSource(entry) ?? []);
  if (JSON.stringify(casting) !== JSON.stringify(character.casting ?? []))
    patch.casting = casting;
  const edition =
    clsMechanics && sourceRank(clsMechanics.source) > 0
      ? sourceEdition(clsMechanics.source)
      : undefined;
  if (edition && edition !== character.edition) patch.edition = edition;

  const natural = species && NATURAL_ARMOR[species.id];
  const classDefense =
    parseUnarmoredDefense(clsMechanics?.features, primaryLevel, cls?.features) ??
    parseUnarmoredDefense(
      (mechanics.subclass ?? subclass)?.features,
      primaryLevel,
      subclass?.features,
    ) ??
    extras.reduce<UnarmoredDefense | null>(
      (found, extra) =>
        found ??
        parseUnarmoredDefense(
          (extra.english ?? extra.cls)!.features,
          extra.level,
          extra.cls!.features,
        ),
      null,
    );
  patch.unarmoredDefense = bestDefense(character, [
    classDefense,
    natural ? { ...natural, source: species.name } : null,
    ...everything.map((feature) => {
      const defense = feature.featId ? FEAT_ARMOR_CLASS[feature.featId] : undefined;
      return defense ? { ...defense, source: feature.name } : null;
    }),
  ]);

  const raised = characterModifier(character, 'con') - baseCon;
  if (cls || species || raised || patch.features!.some((feature) => feature.featId)) {
    const { bonus, sources } = featureHitPoints({
      classes: known,
      species,
      englishSpecies: mechanics.species,
      level: character.level,
      feats: patch.features!.flatMap((feature) =>
        feature.featId ? [{ id: feature.featId, name: feature.name }] : [],
      ),
    });
    const hp = withFeatureHp(
      character.hp,
      bonus + raised * character.level,
      raised
        ? [...sources, ...abilityBonusItems(character, 'con').map((item) => item.name)]
        : sources,
    );
    if (
      hp.featureBonus !== character.hp.featureBonus ||
      (hp.featureSources ?? []).join('\n') !==
        (character.hp.featureSources ?? []).join('\n')
    )
      patch.hp = hp;
  }

  const spellIndex = mechanics.spellIndex;
  if (spellIndex && spellIndex.size > 0 && (cls || subclass)) {
    const granted = [
      ...collectGrantedSpellSlugs(clsMechanics?.features, primaryLevel).map(
        (slug) => [slug, (cls ?? clsMechanics)!.name] as const,
      ),
      ...subclassSpellSlugs(
        mechanics.subclass ?? subclass,
        primaryLevel,
        false,
        character.circleLand,
      ).map((slug) => [slug, (subclass ?? mechanics.subclass)!.name] as const),
      ...extras.flatMap((extra) => {
        const base = extra.english ?? extra.cls!;
        const sub = extra.englishSubclass ?? extra.subclass;
        return [
          ...collectGrantedSpellSlugs(base.features, extra.level).map(
            (slug) => [slug, extra.cls!.name] as const,
          ),
          ...subclassSpellSlugs(sub, extra.level, false, character.circleLand).map(
            (slug) => [slug, (extra.subclass ?? sub)!.name] as const,
          ),
        ];
      }),
    ];

    const manualSpells = character.spells.filter((s) => !s.auto);
    const manualIds = new Set(manualSpells.map((s) => s.name.toLowerCase()));
    const seen = new Set<string>();
    const autoSpells: KnownSpell[] = [];

    for (const [slug, source] of granted) {
      if (seen.has(slug)) continue;
      seen.add(slug);
      const spell = spellIndex.get(slug);
      if (!spell || manualIds.has(spell.name.toLowerCase())) continue;
      autoSpells.push({
        id: `auto-spell-${slug}`,
        name: spell.name,
        level: spell.level,
        prepared: true,
        auto: true,
        source,
        spellId: spell.id,
        concentration: spell.concentration,
      });
    }
    patch.spells = [...manualSpells, ...autoSpells];
  }

  return patch;
}
