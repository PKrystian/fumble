import { useEffect, useMemo, useState } from 'react';
import type {
  BackgroundEntry,
  ClassEntry,
  ClassFeature,
  ClassSubclass,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import type { Entry, EntryNode } from '@/data/compendium/entry';
import { getCategory } from '@/features/compendium/categories';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import { useLocale } from '@/i18n/pathUtils';
import { stripMarkup } from '@/data/transform/util';
import { sourceEdition } from '@/data/compendium/sources';
import { useHomebrewStore } from '@/features/homebrew/store';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { withCampaignContent, withCampaignSpells } from './campaignContent';
import {
  SKILLS,
  classLevel,
  hitDiceText,
  withFeatureHp,
  type AbilityKey,
  type Character,
  type FeatureItem,
  type KnownSpell,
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

export function entriesToPlainText(entries: Entry[]): string {
  const lines: string[] = [];
  const visit = (entry: Entry): void => {
    if (typeof entry === 'string') {
      lines.push(stripMarkup(entry));
      return;
    }
    const node = entry as EntryNode;
    if (typeof node.name === 'string') lines.push(stripMarkup(node.name));
    if (Array.isArray(node.entries)) node.entries.forEach(visit);
    if (node.entry !== undefined) visit(node.entry);
    if (Array.isArray(node.items)) node.items.forEach(visit);
  };
  entries.forEach(visit);
  return lines.filter(Boolean).join('\n\n');
}

const HIT_POINT_PATTERNS = [
  /hit points? maximum increases by (\d+),? and (?:it )?increases by (\d+)(?: again)? (?:whenever|every time) you gain (?:another \w+ level|a level)/i,
  /hit points? maximum increases by (\d+),? and each time you gain a level in the \w+ class,? your hit points? maximum increases by an additional (\d+)/i,
];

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
}

export interface EntryLists<T> {
  localized: T[];
  english: T[];
  ready: boolean;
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

  useEffect(() => {
    const category = getCategory(categoryId);
    if (!category) return;
    let cancelled = false;
    const load = category.load;
    void Promise.all([
      loadLocalizedItems(categoryId, load, locale),
      locale === 'en' ? load() : loadLocalizedItems(categoryId, load, 'en'),
    ])
      .then(([localizedItems, englishItems]) => {
        if (cancelled) return;
        setLocalized(localizedItems as unknown as T[]);
        setEnglish(englishItems as unknown as T[]);
        setLoaded(locale);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [categoryId, locale]);

  const ready = loaded === locale;
  const homebrew = useHomebrewStore((state) => state.entries);
  const visible = useFumbleVisible();
  return useMemo(
    () => ({
      localized: withCampaignContent(localized, categoryId, locale, visible, homebrew),
      english: withCampaignContent(english, categoryId, 'en', visible, homebrew),
      ready,
    }),
    [localized, english, ready, categoryId, locale, visible, homebrew],
  );
}

function useCompendiumEntry<T extends Identifiable>(
  categoryId: 'classes' | 'species' | 'backgrounds',
  value: string,
): EntryPair<T> {
  return resolvePair(useCompendiumLists<T>(categoryId), value);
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
    void loadLocalizedItems('spells', category.load, locale)
      .then((items) => {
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
  const index = localizedList.indexOf(localized);
  const english =
    englishList.length === localizedList.length && index >= 0
      ? englishList[index]
      : englishList.find((s) => s.source === localized.source);

  return { localized, english };
}

export function subclassKey(subclass: { name: string; source: string }): string {
  return `${subclass.name}|${subclass.source}`;
}

export function findSubclass(
  cls: ClassEntry | undefined,
  subclass: string,
): ClassSubclass | undefined {
  if (!cls || !subclass.trim()) return undefined;
  const term = subclass.trim().toLowerCase();
  const english = (s: ClassSubclass) =>
    s.englishName ? { name: s.englishName, source: s.source } : null;
  const byName = (name: string) =>
    cls.subclasses.find(
      (s) => s.name.toLowerCase() === name || s.englishName?.toLowerCase() === name,
    );
  const bare = term.replace(/\s*\([^)]*\)$/, '');
  return (
    cls.subclasses.find((s) => subclassKey(s).toLowerCase() === term) ??
    cls.subclasses.find((s) => {
      const key = english(s);
      return key !== null && subclassKey(key).toLowerCase() === term;
    }) ??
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

export function collectGrantedSpellSlugs(
  features: ClassFeature[] | undefined,
  characterLevel: number,
  strict = false,
): string[] {
  const slugs: string[] = [];
  if (!features) return slugs;

  const visit = (entry: Entry): void => {
    if (typeof entry === 'string') {
      for (const m of entry.matchAll(/always have (?:the )?\{@spell\s+([^}|]+)/gi)) {
        slugs.push(slugifySpell(m[1]!));
      }
      return;
    }
    const node = entry as EntryNode;
    if (isSpellTable(node)) {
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

  const countTables = (entry: Entry): number => {
    if (typeof entry === 'string') return 0;
    const node = entry as EntryNode;
    if (isSpellTable(node)) return 1;
    return Array.isArray(node.entries)
      ? node.entries.reduce((sum: number, child) => sum + countTables(child), 0)
      : 0;
  };

  for (const feature of features) {
    if (feature.level > characterLevel) continue;
    if (strict && feature.entries.reduce((sum, e) => sum + countTables(e), 0) > 1)
      continue;
    feature.entries.forEach(visit);
  }
  return [...new Set(slugs.filter(Boolean))];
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
      ) ?? /Armor Class equals (\d+) plus your ([A-Za-z]+) modifier/i.exec(text);
    if (!match) continue;

    const abilities = [match[2], match[3]]
      .filter((n): n is string => Boolean(n))
      .map((n) => ABILITY_NAME_TO_KEY[n.toLowerCase()])
      .filter((k): k is AbilityKey => Boolean(k));
    if (abilities.length === 0) continue;

    return {
      base: Number(match[1]),
      abilities,
      allowShield: /Shield and still gain this benefit/i.test(text),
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

export type ProficiencyLabel =
  | 'light'
  | 'medium'
  | 'heavy'
  | 'shields'
  | 'simple'
  | 'martial'
  | 'shortswords'
  | 'thievesTools'
  | 'tinkersTools';

type Gains = Partial<Record<'armor' | 'weapons' | 'tools', ProficiencyLabel[]>>;

const GAINS_2024: Record<string, Gains> = {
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

function withNames(base: string, names: readonly string[]): string {
  const parts = base ? [base] : [];
  for (const name of names)
    if (!parts.join(', ').toLowerCase().includes(name.toLowerCase())) parts.push(name);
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
    if (!parts.join(', ').toLowerCase().includes(label.toLowerCase())) parts.push(label);
  }
  return parts.join(', ');
}

function dieOf(cls: ClassEntry): number {
  return Number(/d(\d+)/i.exec(cls.hitDie)?.[1] ?? 0);
}

export function syncClassFeatures(
  character: Character,
  cls: ClassEntry | undefined,
  subclass: ClassSubclass | undefined,
  species: SpeciesEntry | undefined,
  background: BackgroundEntry | undefined,
  mechanics: {
    cls?: ClassEntry | undefined;
    background?: BackgroundEntry | undefined;
    subclass?: ClassSubclass | undefined;
    species?: SpeciesEntry | undefined;
    spellIndex?: SpellIndex;
    multiclass?: SyncedClass[];
    proficiencyLabels?: Record<ProficiencyLabel, string>;
  } = {},
): Partial<Character> {
  const clsMechanics = mechanics.cls ?? cls;
  const primaryLevel = classLevel(character);
  const extras = (mechanics.multiclass ?? []).filter((entry) => entry.cls);
  const backgroundMechanics = mechanics.background ?? background;
  const manualFeatures = character.features.filter((f) => !f.auto);
  const autoFeatures: FeatureItem[] = [];
  const autoId = () => `auto-feature-${autoFeatures.length}`;

  const addClass = (
    entry: ClassEntry | undefined,
    sub: ClassSubclass | undefined,
    level: number,
  ) => {
    if (!entry) return;
    for (const group of [entry, sub])
      for (const feature of group?.features ?? []) {
        if (feature.level > level) continue;
        autoFeatures.push({
          id: autoId(),
          name: feature.name,
          source: `${group!.name} ${feature.level}`,
          notes: entriesToPlainText(feature.entries),
          auto: true,
        });
      }
  };
  addClass(cls, subclass, primaryLevel);
  for (const extra of extras) addClass(extra.cls, extra.subclass, extra.level);

  if (species) {
    autoFeatures.push({
      id: autoId(),
      name: species.name,
      source: 'Species',
      notes: entriesToPlainText(species.entries),
      auto: true,
    });
  }

  if (background?.feat) {
    autoFeatures.push({
      id: autoId(),
      name: background.feat,
      source: 'Background',
      notes: entriesToPlainText(background.entries),
      auto: true,
    });
  }

  const patch: Partial<Character> = {
    features: [...manualFeatures, ...autoFeatures],
  };

  if (cls) {
    patch.hitDice = extras.length
      ? hitDiceText([
          { count: primaryLevel, size: dieOf(cls) },
          ...extras.map((extra) => ({ count: extra.level, size: dieOf(extra.cls!) })),
        ])
      : `${character.level}${cls.hitDie}`;
    const saves = clsMechanics!.savingThrows
      .split(',')
      .map((s) => ABILITY_NAME_TO_KEY[s.trim().toLowerCase()])
      .filter((k): k is AbilityKey => Boolean(k));
    if (saves.length > 0) patch.savingThrowProficiencies = saves;

    const gains = extras.map((extra) => multiclassGains(extra.english ?? extra.cls));
    const granted = manualFeatures.flatMap((feature) =>
      feature.grants ? [feature.grants] : [],
    );
    patch.armorProficiencies = withGains(
      cls.armorProficiencies,
      [
        ...gains.flatMap((gain) => gain.armor ?? []),
        ...granted.flatMap((grant) => grant.armor ?? []),
      ],
      mechanics.proficiencyLabels,
    );
    patch.weaponProficiencies = withNames(
      withGains(
        cls.weaponProficiencies,
        [
          ...gains.flatMap((gain) => gain.weapons ?? []),
          ...granted.flatMap((grant) => grant.weapons ?? []),
        ],
        mechanics.proficiencyLabels,
      ),
      granted.flatMap((grant) => grant.weaponNames ?? []),
    );
  }

  const grantedTools = manualFeatures.flatMap((feature) => feature.grants?.tools ?? []);
  const toolProficiencies = withGains(
    withNames(
      [cls?.toolProficiencies, background?.tools].filter(Boolean).join(', '),
      grantedTools,
    ),
    cls
      ? extras.flatMap((extra) => multiclassGains(extra.english ?? extra.cls).tools ?? [])
      : [],
    mechanics.proficiencyLabels,
  );
  if (cls || background) patch.toolProficiencies = toolProficiencies;

  if (species) {
    patch.speed = {
      walk: species.walkSpeed,
      fly: species.flySpeed,
      swim: species.swimSpeed,
      climb: species.climbSpeed,
    };
  }

  if (backgroundMechanics?.skills) {
    const backgroundSkillIds = parseFixedSkillIds(backgroundMechanics.skills);
    const merged = new Set([...character.skillProficiencies, ...backgroundSkillIds]);
    patch.skillProficiencies = [...merged];
  }

  patch.unarmoredDefense =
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

  if (cls || species) {
    let hpBonus = 0;
    const hpSources: string[] = [];
    const addHitPoints = (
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
        hpBonus += amount;
        hpSources.push(local?.[index]?.name ?? feature.name);
      });
    addHitPoints(clsMechanics?.features, cls?.features, primaryLevel);
    addHitPoints(
      (mechanics.subclass ?? subclass)?.features,
      subclass?.features,
      primaryLevel,
    );
    for (const extra of extras) {
      addHitPoints(
        (extra.english ?? extra.cls)!.features,
        extra.cls!.features,
        extra.level,
      );
      addHitPoints(
        (extra.englishSubclass ?? extra.subclass)?.features,
        extra.subclass?.features,
        extra.level,
      );
    }
    addHitPoints(
      namedEntries((mechanics.species ?? species)?.entries),
      namedEntries(species?.entries),
      character.level,
    );
    const hp = withFeatureHp(character.hp, hpBonus, hpSources);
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
        (slug) => [slug, clsMechanics!.name] as const,
      ),
      ...collectGrantedSpellSlugs(
        (mechanics.subclass ?? subclass)?.features,
        primaryLevel,
      ).map((slug) => [slug, (subclass ?? mechanics.subclass)!.name] as const),
      ...extras.flatMap((extra) => {
        const base = extra.english ?? extra.cls!;
        const sub = extra.englishSubclass ?? extra.subclass;
        return [
          ...collectGrantedSpellSlugs(base.features, extra.level).map(
            (slug) => [slug, extra.cls!.name] as const,
          ),
          ...collectGrantedSpellSlugs(sub?.features, extra.level).map(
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
