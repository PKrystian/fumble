import { sourceEdition } from '@/data/compendium/sources';
import type {
  ClassEntry,
  FeatEntry,
  ItemEntry,
  OptionalFeatureEntry,
  SpellEntry,
} from '@/data/compendium/types';
import type {
  BuilderData,
  BuilderPrerequisite,
  BuilderSpecies,
  BuilderSpellGrant,
  EquipmentChoice,
  ToolChoice,
} from '@/data/transform/builder';
import { choiceKind, type ChoiceKind } from '@/features/character/levelUp';
import { ABILITY_KEYS, SKILLS, type AbilityKey } from '@/features/character/model';
import { onClassList } from './grants';
import type { Entry, EntryNode } from '@/data/compendium/entry';
import { slugify } from '@/data/transform/util';

export const SPELL_ABILITIES: readonly AbilityKey[] = ['int', 'wis', 'cha'];
export const SPELL_SOURCES = ['species', 'background', 'origin', 'extra'] as const;
export type SpellSource = (typeof SPELL_SOURCES)[number];

function englishName(entry: { name: string; englishName?: string }): string {
  return entry.englishName ?? entry.name;
}

export function speciesGrant(
  species: BuilderSpecies | undefined,
  lineage: string,
): BuilderSpellGrant | undefined {
  if (!species) return undefined;
  if (species.lineages.length)
    return species.lineages.find((item) => item.name === lineage);
  return species;
}

export function grantSpells(
  grant: BuilderSpellGrant | undefined,
  level: number,
): string[] {
  if (!grant) return [];
  return [
    ...grant.spells,
    ...Object.entries(grant.levelSpells ?? {})
      .filter(([at]) => Number(at) <= level)
      .flatMap(([, ids]) => ids),
  ];
}

export function grantAbilities(grant: BuilderSpellGrant | undefined): AbilityKey[] {
  return (grant?.ability ?? []) as AbilityKey[];
}

export function speciesSpellOptions(
  spells: readonly SpellEntry[],
  grant: BuilderSpellGrant | undefined,
): SpellEntry[] {
  const lists = grant?.spellChoice?.lists ?? [];
  return spells.filter(
    (spell) => spell.level === 0 && lists.some((list) => onClassList(spell, list)),
  );
}

export type ProficiencyKind = 'skill' | ToolChoice;

export interface FeatProficiencies {
  count: number;
  kinds: readonly ProficiencyKind[];
  skills?: readonly string[];
}

export const FEAT_PROFICIENCIES: Readonly<Record<string, FeatProficiencies>> = {
  skilled: {
    count: 3,
    kinds: ['skill', 'toolArtisan', 'instrumentMusical', 'setGaming'],
  },
  crafter: { count: 3, kinds: ['toolArtisan'] },
  musician: { count: 3, kinds: ['instrumentMusical'] },
  'harper-agent': { count: 1, kinds: ['instrumentMusical'] },
  'purple-dragon-rook': {
    count: 1,
    kinds: ['skill'],
    skills: ['insight', 'performance', 'persuasion'],
  },
};

export const FEAT_LANGUAGES: Readonly<Record<string, string>> = {
  'harper-agent': 'thieves-cant',
  'cult-of-the-dragon-initiate': 'draconic',
};

const CASTING_CHOICE = /Intelligence, Wisdom, or Charisma is your spellcasting ability/i;

export function featCastingChoice(feat: FeatEntry | undefined): boolean {
  return Boolean(feat && CASTING_CHOICE.test(JSON.stringify(feat.entries)));
}

export interface ProficiencyOption {
  id: string;
  kind: ProficiencyKind;
  name: string;
}

export function featProficiencyOptions(
  rule: FeatProficiencies,
  items: readonly ItemEntry[],
): ProficiencyOption[] {
  return rule.kinds.flatMap((kind): ProficiencyOption[] =>
    kind === 'skill'
      ? (rule.skills ?? SKILLS.map((skill) => skill.id)).map((id) => ({
          id,
          kind,
          name: id,
        }))
      : choiceItems(kind, items).map((item) => ({ id: item.id, kind, name: item.name })),
  );
}

const FOCUS_ITEMS: Readonly<Partial<Record<EquipmentChoice, readonly string[]>>> = {
  focusSpellcastingArcane: ['crystal', 'orb', 'rod', 'staff', 'wand'],
  focusSpellcastingHoly: ['amulet', 'emblem', 'reliquary'],
  focusSpellcastingDruidic: ['sprig-of-mistletoe', 'wooden-staff', 'yew-wand'],
};

const TOOL_TYPES: Readonly<Partial<Record<EquipmentChoice, readonly string[]>>> = {
  toolArtisan: ["Artisan's Tools", 'Narzędzia rzemieślnicze'],
  instrumentMusical: ['Instrument'],
  setGaming: ['Gaming Set', 'Zestaw do gier'],
};

export const WEAPON_SOURCE = 'XPHB';
const PSYCHIC_BLADE = 'psychic-blade';

export function mundane(item: ItemEntry): boolean {
  return !item.rarity || item.rarity === 'none';
}

export function weaponCategory(item: ItemEntry): 'simple' | 'martial' | null {
  const category = item.weaponCategory ?? '';
  if (/simple|prost/i.test(category)) return 'simple';
  return /martial|woj/i.test(category) ? 'martial' : null;
}

export function isMelee(item: ItemEntry): boolean {
  return /melee|wr\u0119cz/i.test(item.type);
}

export function hasProperty(item: ItemEntry, ...codes: string[]): boolean {
  return (item.propertyRefs ?? []).some((ref) => codes.includes(ref.split('|')[0]!));
}

export function choiceItems(
  choice: EquipmentChoice,
  items: readonly ItemEntry[],
): ItemEntry[] {
  const current = items.filter(
    (item) => sourceEdition(item.source) === '2024' && mundane(item),
  );
  const focus = FOCUS_ITEMS[choice];
  if (focus) return current.filter((item) => focus.includes(item.id));
  const types = TOOL_TYPES[choice];
  if (types) return current.filter((item) => types.includes(item.type));
  const melee = choice.endsWith('Melee');
  const category = choice.startsWith('weaponSimple') ? 'simple' : 'martial';
  return current.filter(
    (item) =>
      item.source === WEAPON_SOURCE &&
      weaponCategory(item) === category &&
      (!melee || isMelee(item)),
  );
}

export function equipmentKey(source: 'class' | 'background', index: number): string {
  return `${source}:${index}`;
}

export interface ClassChoices {
  improvements: number[];
  masteries: number;
  styles: string[];
  expertise: number;
  expertiseFrom: string[] | null;
  invocations: number;
  metamagic: number;
  languages: number;
  skills: number;
  strike: StrikeFeature | null;
  arcana: number[];
}

export const STRIKE_FEATURES = ['Blessed Strikes', 'Elemental Fury'] as const;
export type StrikeFeature = (typeof STRIKE_FEATURES)[number];

const ARCANUM_LEVELS: Readonly<Record<number, number>> = { 11: 6, 13: 7, 15: 8, 17: 9 };

const IMPROVEMENTS: ReadonlySet<ChoiceKind | undefined> = new Set(['asi', 'epicBoon']);

const SCHOLAR_SKILLS = [
  'arcana',
  'history',
  'investigation',
  'medicine',
  'nature',
  'religion',
];
const STYLE_CATEGORIES: Readonly<Record<string, string>> = {
  Paladin: 'FS:P',
  Ranger: 'FS:R',
};

function tableValue(cls: ClassEntry, header: string, level: number): number | null {
  const index = cls.table.headers.indexOf(header);
  if (index < 0) return null;
  const value = Number.parseInt(cls.table.rows[level - 1]?.[index] ?? '', 10);
  return Number.isFinite(value) ? value : 0;
}

export function classChoices(cls: ClassEntry | undefined, level: number): ClassChoices {
  const none: ClassChoices = {
    improvements: [],
    masteries: 0,
    styles: [],
    expertise: 0,
    expertiseFrom: null,
    invocations: 0,
    metamagic: 0,
    languages: 0,
    skills: 0,
    strike: null,
    arcana: [],
  };
  if (!cls || (sourceEdition(cls.source) !== '2024' && !isOwnClass(cls))) return none;
  const features = cls.features.filter((feature) => feature.level <= level);
  const has = (name: string) => features.some((feature) => feature.name === name);
  const count = (name: string) =>
    features.filter((feature) => feature.name === name).length;
  const className = englishName(cls);
  const scholar = has('Scholar');
  const extraStyle = STYLE_CATEGORIES[className];
  return {
    improvements: features
      .filter((feature) => IMPROVEMENTS.has(choiceKind(feature.name)))
      .map((feature) => feature.level),
    masteries: has('Weapon Mastery')
      ? (tableValue(cls, 'Weapon Mastery', level) ?? 2)
      : 0,
    styles: has('Fighting Style')
      ? ['Fighting Style', ...(extraStyle ? [extraStyle] : [])]
      : [],
    expertise:
      count('Expertise') * 2 + (has('Deft Explorer') ? 1 : 0) + (scholar ? 1 : 0),
    expertiseFrom: scholar ? SCHOLAR_SKILLS : null,
    invocations: tableValue(cls, 'Invocations', level) ?? 0,
    metamagic: count('Metamagic') * 2,
    languages: has('Deft Explorer') ? 2 : 0,
    skills: has('Primal Knowledge') ? 1 : 0,
    strike: STRIKE_FEATURES.find((name) => has(name)) ?? null,
    arcana: features
      .filter((feature) => feature.name === 'Mystic Arcanum')
      .flatMap((feature) => ARCANUM_LEVELS[feature.level] ?? []),
  };
}

function isOwnClass(cls: ClassEntry): boolean {
  const { _fumble, _homebrew } = cls as ClassEntry & {
    _fumble?: boolean;
    _homebrew?: boolean;
  };
  return _fumble === true || _homebrew === true;
}

export interface FeatureOption {
  id: string;
  name: string;
  entries: Entry[];
}

function namedOptions(entries: Entry[]): Array<{ name: string; entries: Entry[] }> {
  return entries.flatMap((entry) => {
    if (typeof entry === 'string') return [];
    const node = entry as EntryNode;
    const nested = Array.isArray(node.entries) ? (node.entries as Entry[]) : [];
    return typeof node.name === 'string'
      ? [{ name: node.name, entries: nested }]
      : namedOptions(nested);
  });
}

export function strikeOptions(
  cls: ClassEntry | undefined,
  local: ClassEntry | undefined,
  feature: StrikeFeature | null,
): FeatureOption[] {
  const at = cls?.features.findIndex((item) => item.name === feature) ?? -1;
  if (at < 0) return [];
  const translated = namedOptions(local?.features[at]?.entries ?? []);
  return namedOptions(cls!.features[at]!.entries).map((option, index) => ({
    id: slugify(option.name),
    name: translated[index]?.name ?? option.name,
    entries: translated[index]?.entries ?? option.entries,
  }));
}

export function masteryWeapons(
  cls: ClassEntry,
  items: readonly ItemEntry[],
): Array<ItemEntry & { mastery: string }> {
  const className = englishName(cls);
  const foci = new Set(Object.values(FOCUS_ITEMS).flat());
  return items.filter(
    (item): item is ItemEntry & { mastery: string } =>
      item.source === WEAPON_SOURCE &&
      mundane(item) &&
      item.id !== PSYCHIC_BLADE &&
      !foci.has(item.id) &&
      Boolean(item.mastery) &&
      (className !== 'Barbarian' || isMelee(item)) &&
      (weaponCategory(item) === 'simple' ||
        (weaponCategory(item) === 'martial' &&
          (className !== 'Rogue' || hasProperty(item, 'F', 'L')))),
  );
}

export function optionList(
  options: readonly OptionalFeatureEntry[],
  type: string,
  level: number,
  data: Pick<BuilderData, 'options'>,
  chosen: readonly string[],
): OptionalFeatureEntry[] {
  return options.filter((option) => {
    if (option.featureType !== type || sourceEdition(option.source) !== '2024')
      return false;
    const rule = data.options?.[option.id];
    if (!rule) return chosen.includes(option.id);
    return (
      rule.level <= level && (rule.requires ?? []).every((id) => chosen.includes(id))
    );
  });
}

const REPEATABLE_OPTIONS: ReadonlySet<string> = new Set([
  'agonizing-blast',
  'eldritch-spear',
  'lessons-of-the-first-ones',
  'repelling-blast',
]);

export function optionId(pick: string): string {
  return pick.split('#')[0]!;
}

export interface OptionPick {
  id: string;
  name: string;
  entries: Entry[];
}

export function optionPicks(
  pairs: readonly {
    id: string;
    en: OptionalFeatureEntry;
    local: OptionalFeatureEntry;
  }[],
  type: string,
  level: number,
  data: Pick<BuilderData, 'options'>,
  chosen: readonly string[],
  owned: readonly string[] = [],
): OptionPick[] {
  const allowed = new Set(
    optionList(
      pairs.map((pair) => pair.en),
      type,
      level,
      data,
      [...owned, ...chosen].map(optionId),
    ).map((entry) => entry.id),
  );
  return pairs.flatMap(({ id, local }) => {
    const repeatable = REPEATABLE_OPTIONS.has(id);
    let count = owned.filter((item) => item === id).length + 1;
    if (!allowed.has(id) || (count > 1 && !repeatable)) return [];
    const picks: OptionPick[] = [];
    for (;;) {
      const pick = count > 1 ? `${id}#${count}` : id;
      const name = count > 1 ? `${local.name} (${count})` : local.name;
      picks.push({ id: pick, name, entries: local.entries });
      if (!repeatable || !chosen.includes(pick)) return picks;
      count += 1;
    }
  });
}

export const ASI_FEAT = 'ability-score-improvement';

export interface Improvement {
  level: number;
  feat: string;
  abilities: AbilityKey[];
  max?: number;
}

export function improvementCap(level: number): number {
  return level >= 19 ? 30 : 20;
}

export function featAbilities(
  data: Pick<BuilderData, 'feats'>,
  featId: string,
): { ability: AbilityKey[]; max: number } | undefined {
  if (featId === ASI_FEAT) return { ability: [...ABILITY_KEYS], max: 20 };
  const rule = data.feats?.[featId];
  return rule ? { ability: rule.ability as AbilityKey[], max: rule.max } : undefined;
}

export function improvementCount(
  featId: string,
  data: Pick<BuilderData, 'feats'>,
): number {
  if (featId === ASI_FEAT) return 2;
  return featAbilities(data, featId) ? 1 : 0;
}

export type ArmorTraining = 'light' | 'medium' | 'heavy' | 'shield';

export interface PrerequisiteContext {
  level: number;
  scores: Partial<Record<AbilityKey, number | null>>;
  className: string;
  armor: ReadonlySet<string>;
  martialWeapons: boolean;
  feats: ReadonlySet<string>;
  featCategories: ReadonlySet<string>;
  spellcasting: boolean;
}

function meetsRule(rule: BuilderPrerequisite, context: PrerequisiteContext): boolean {
  const { scores } = context;
  return (
    !rule.other &&
    (rule.level ?? 0) <= context.level &&
    (!rule.className || rule.className === context.className) &&
    (!rule.ability ||
      rule.ability.some((option) =>
        Object.entries(option).every(
          ([key, minimum]) => (scores[key as AbilityKey] ?? 0) >= minimum,
        ),
      )) &&
    (rule.armor ?? []).every((kind) => context.armor.has(kind)) &&
    (!rule.weapons?.includes('martial') || context.martialWeapons) &&
    (!rule.feats || rule.feats.some((id) => context.feats.has(id))) &&
    (!rule.featCategories ||
      rule.featCategories.some((category) => context.featCategories.has(category))) &&
    (!rule.spellcasting || context.spellcasting)
  );
}

export function meetsPrerequisites(
  rules: readonly BuilderPrerequisite[] | undefined,
  context: PrerequisiteContext,
): boolean {
  return !rules?.length || rules.some((rule) => meetsRule(rule, context));
}

const FEAT_ARMOR: Readonly<Record<string, readonly ArmorTraining[]>> = {
  'lightly-armored': ['light', 'shield'],
  'moderately-armored': ['medium'],
  'heavily-armored': ['heavy'],
};

export function armorTraining(
  proficiencies: string,
  granted: readonly string[],
  feats: readonly string[],
): Set<string> {
  const known = new Set<string>(feats.flatMap((id) => FEAT_ARMOR[id] ?? []));
  for (const kind of ['light', 'medium', 'heavy', 'shield'])
    if (proficiencies.toLowerCase().includes(kind)) known.add(kind);
  for (const kind of granted) known.add(kind.replace(/s$/, ''));
  return known;
}

export function featCategory(level: number): 'General' | 'Epic Boon' {
  return level >= 19 ? 'Epic Boon' : 'General';
}
