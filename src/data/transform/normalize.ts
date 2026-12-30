import type { Entry, EntryNode } from '../compendium/entry';
import type {
  ActionEntry,
  BackgroundEntry,
  BoonEntry,
  CharOptionEntry,
  ClassEntry,
  ClassFeature,
  ClassSubclass,
  ClassTable,
  ConditionEntry,
  ConditionKind,
  CultBoonEntry,
  DeckCard,
  DeckEntry,
  MasteryEntry,
  TableEntry,
  DeityEntry,
  FacilityBastion,
  FacilityEntry,
  FacilityOrder,
  FacilitySpace,
  FeatEntry,
  GalleryImage,
  HazardEntry,
  ItemEntry,
  JsonObject,
  LanguageEntry,
  MonsterEntry,
  ObjectEntry,
  OptionalFeatureEntry,
  RecipeEntry,
  RuleEntry,
  SenseEntry,
  SkillEntry,
  SpeciesEntry,
  SpellEntry,
  StatBlockSection,
  VehicleEntry,
  VehicleGroup,
} from '../compendium/types';
import { SPELL_SCHOOLS, proficiencyBonus, slugify, stripMarkup } from './util';
import type { Locale } from '../../i18n/locales';
import { interpolateVariantEntries, variantInherits } from '../compendium/itemVariants';
import { itemMechanics } from './itemMechanics';
import {
  type RawAbility,
  abilityHeading,
  featAbilityText,
  speciesAbilityText,
  withFeatAbility,
} from './abilityText';
import {
  type RawTrapDetails,
  type RawVehicleParts,
  cultEntries,
  formatDeityNames,
  formatDishTypes,
  formatAllergens,
  formatGear,
  formatHazardRating,
  recipeExtras,
  trapEntries,
  vehicleArmor,
  vehicleGroups,
  vehicleHitPoints,
} from './sourceDetails';
import { spellcastingSections, type RawSpellcasting } from './spellcasting';
import {
  crToProficiency,
  formatAbilityChoices,
  formatAbilityList,
  formatPrimaryAbility,
  formatStartingProficiencies,
  formatAlignment,
  formatAttunement,
  formatCastingTime,
  formatComponents,
  formatConditionList,
  formatCostGp,
  formatDamageTypes,
  formatDiet,
  formatDimensions,
  formatDomains,
  formatDuration,
  formatFacilityPrereq,
  formatFacilityType,
  formatFeatCategory,
  formatFeatRefs,
  formatHazardType,
  formatImmunities,
  formatInitiative,
  formatItemReferenceNames,
  formatItemReferences,
  formatItemProperties,
  formatItemType,
  formatKeyedBonuses,
  formatLanguageScript,
  formatLanguageType,
  formatLanguages,
  formatMonsterAc,
  formatMonsterCrDisplay,
  formatMonsterHp,
  formatMonsterType,
  formatObjectType,
  formatOptionalFeatureType,
  formatPace,
  formatPrerequisite,
  formatProfList,
  formatProficiencies,
  formatRange,
  formatRarity,
  formatRuleType,
  formatSenses,
  formatServes,
  formatSize,
  formatSpeed,
  formatStringList,
  formatValue,
  formatCargo,
  formatSpeciesSize,
  formatVehicleCapacity,
  formatVehicleType,
  formatWeaponDamage,
  formatWeaponRange,
  formatWeight,
  hasConcentration,
  type RawMonsterType,
} from './format';

export interface FluffData {
  entries: Entry[];
  images: GalleryImage[];
}

export interface LegendaryGroup {
  lairActions?: Entry[];
  regionalEffects?: Entry[];
  mythicEncounter?: Entry[];
}

const EMPTY_LEGENDARY = new Map<string, LegendaryGroup>();

const EMPTY_IMAGES = new Map<string, string>();
const EMPTY_FLUFF = new Map<string, FluffData>();

function imageField(
  map: Map<string, string>,
  name: string,
  source: string,
): { image?: string } {
  const path = map.get(`${name.toLowerCase()}|${source}`);
  return path ? { image: path } : {};
}

interface RawSection {
  name?: string;
  entries?: Entry[];
  headerEntries?: Entry[];
}

function toSections(sections: RawSection[] | undefined): StatBlockSection[] {
  if (!sections?.length) return [];
  return sections.map((s) => ({
    name: s.name ?? '',
    entries: s.entries ?? s.headerEntries ?? [],
  }));
}

function baseFields(raw: {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
}) {
  return {
    id: slugify(raw.name),
    name: raw.name,
    source: raw.source,
    ...(raw.page != null ? { page: raw.page } : {}),
    srd: Boolean(raw.srd52),
  };
}

export interface RawSpell {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  level: number;
  school: string;
  time?: Parameters<typeof formatCastingTime>[0];
  range?: Parameters<typeof formatRange>[0];
  components?: Parameters<typeof formatComponents>[0];
  duration?: Parameters<typeof formatDuration>[0];
  meta?: { ritual?: boolean };
  entries: Entry[];
  entriesHigherLevel?: Entry[];
}

export function normalizeSpell(raw: RawSpell, locale: Locale = 'en'): SpellEntry {
  return {
    ...baseFields(raw),
    level: raw.level,
    school: SPELL_SCHOOLS[raw.school] ?? raw.school,
    castingTime: formatCastingTime(raw.time, locale),
    range: formatRange(raw.range, locale),
    components: formatComponents(raw.components),
    duration: formatDuration(raw.duration, locale),
    concentration: hasConcentration(raw.duration),
    ritual: Boolean(raw.meta?.ritual),
    entries: raw.entries ?? [],
    ...(raw.entriesHigherLevel ? { entriesHigherLevel: raw.entriesHigherLevel } : {}),
  };
}

export interface RawCondition {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  entries: Entry[];
}

export function normalizeCondition(
  raw: RawCondition,
  kind: ConditionKind,
): ConditionEntry {
  return { ...baseFields(raw), kind, entries: raw.entries ?? [] };
}

export interface RawSpecies {
  sizeEntry?: { entries?: string[] };
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  size?: string[];
  speed?: Parameters<typeof formatSpeed>[0];
  creatureTypes?: string[];
  ability?: RawAbility[];
  entries?: Entry[];
}

function withSpeciesAbility(
  entries: Entry[],
  ability: RawAbility[] | undefined,
  locale: Locale,
): Entry[] {
  const text = speciesAbilityText(ability, locale);
  if (!text) return entries;
  return [{ type: 'entries', name: abilityHeading(locale), entries: [text] }, ...entries];
}

function extractSpeeds(speed: RawSpecies['speed']): {
  walkSpeed: number;
  flySpeed: number;
  swimSpeed: number;
  climbSpeed: number;
} {
  if (speed == null) return { walkSpeed: 30, flySpeed: 0, swimSpeed: 0, climbSpeed: 0 };
  if (typeof speed === 'number') {
    return { walkSpeed: speed, flySpeed: 0, swimSpeed: 0, climbSpeed: 0 };
  }
  const walkSpeed = typeof speed.walk === 'number' ? speed.walk : 30;

  const resolve = (value: unknown): number =>
    typeof value === 'number' ? value : value === true ? walkSpeed : 0;
  return {
    walkSpeed,
    flySpeed: resolve(speed.fly),
    swimSpeed: resolve(speed.swim),
    climbSpeed: resolve(speed.climb),
  };
}

export function normalizeSpecies(
  raw: RawSpecies,
  fluff: Map<string, string> = EMPTY_IMAGES,
  locale: Locale = 'en',
): SpeciesEntry {
  const sizeText = formatSpeciesSize(raw.sizeEntry?.entries?.join(' '), locale);
  return {
    ...baseFields(raw),
    ...imageField(fluff, raw.name, raw.source),
    size: formatSize(raw.size, locale),
    speed: formatSpeed(raw.speed, locale),
    ...extractSpeeds(raw.speed),
    creatureType: (raw.creatureTypes ?? ['Humanoid'])
      .map((t) => formatMonsterType(t, locale))
      .join(', '),
    ...(sizeText ? { sizeText } : {}),
    parentRace: '',
    entries: withSpeciesAbility(raw.entries ?? [], raw.ability, locale),
  };
}

export interface RawSubrace {
  name?: string;
  source: string;
  page?: number;
  srd52?: boolean;
  raceName: string;
  raceSource?: string;
  size?: string[];
  speed?: RawSpecies['speed'];
  creatureTypes?: string[];
  ability?: RawAbility[];
  overwrite?: { ability?: boolean };
  entries?: Entry[];
}

function mergeAbility(parent: RawAbility[] = [], own: RawAbility[] = []): RawAbility[] {
  const longer = parent.length > own.length ? parent : own;
  return longer.map((_, index) => ({ ...parent[index], ...own[index] }));
}

export function mergeUnnamedSubraces(
  races: readonly RawSpecies[],
  subraces: readonly RawSubrace[],
): RawSpecies[] {
  return races.map((race) => {
    const extra = subraces.find(
      (sub) => !sub.name && findParentRace(races, sub) === race && sub.ability,
    );
    return extra?.ability
      ? { ...race, ability: mergeAbility(race.ability, extra.ability) }
      : race;
  });
}

function replacedTrait(entry: Entry): string | undefined {
  const data = (entry as { data?: { overwrite?: unknown } }).data;
  return typeof data?.overwrite === 'string' ? data.overwrite : undefined;
}

function traitName(entry: Entry): string | undefined {
  return typeof entry === 'string' ? undefined : (entry as { name?: string }).name;
}

export function findParentRace<T extends { name: string; source: string }>(
  races: readonly T[],
  sub: Pick<RawSubrace, 'raceName' | 'raceSource' | 'source'>,
): T | undefined {
  const source = (sub.raceSource ?? sub.source).toLowerCase();
  return races.find(
    (race) =>
      race.name.toLowerCase() === sub.raceName.toLowerCase() &&
      race.source.toLowerCase() === source,
  );
}

export interface InheritedTrait {
  from: 'parent' | 'own';
  index: number;
}

export function inheritedTraits(
  parent: readonly Entry[],
  own: readonly Entry[],
): InheritedTrait[] {
  const used = new Set<number>();
  const inherited = parent.flatMap((entry, index): InheritedTrait[] => {
    const name = traitName(entry);
    const at = name
      ? own.findIndex((item) => replacedTrait(item) === name || traitName(item) === name)
      : -1;
    if (at < 0) return [{ from: 'parent', index }];
    if (used.has(at)) return [];
    used.add(at);
    return [{ from: 'own', index: at }];
  });
  return [
    ...inherited,
    ...own.flatMap((_, index): InheritedTrait[] =>
      used.has(index) ? [] : [{ from: 'own', index }],
    ),
  ];
}

export function normalizeSubrace(
  raw: RawSubrace,
  fluff: Map<string, string> = EMPTY_IMAGES,
  locale: Locale = 'en',
  parent?: RawSpecies,
): SpeciesEntry {
  const name = raw.name ? `${raw.raceName} (${raw.name})` : raw.raceName;
  const size = raw.size ?? parent?.size;
  const speed = raw.speed ?? parent?.speed;
  const types = raw.creatureTypes ?? parent?.creatureTypes;
  const own = raw.entries ?? [];
  const inherited = parent?.entries ?? [];
  return {
    ...baseFields({ ...raw, name }),
    ...imageField(fluff, name, raw.source),
    size: size ? formatSize(size, locale) : '',
    speed: speed == null ? '' : formatSpeed(speed, locale),
    ...extractSpeeds(speed),
    creatureType:
      parent || types
        ? (types ?? ['Humanoid'])
            .map((type) => formatMonsterType(type, locale))
            .join(', ')
        : '',
    parentRace: raw.raceName,
    entries: withSpeciesAbility(
      inheritedTraits(inherited, own).map(({ from, index }) =>
        from === 'own' ? own[index]! : inherited[index]!,
      ),
      raw.overwrite?.ability ? raw.ability : mergeAbility(parent?.ability, raw.ability),
      locale,
    ),
  };
}

export interface RawFeat {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  category?: string;
  prerequisite?: Array<Record<string, unknown>>;
  ability?: RawAbility[];
  entries?: Entry[];
}

export function normalizeFeat(
  raw: RawFeat,
  fluff: Map<string, string> = EMPTY_IMAGES,
  locale: Locale = 'en',
): FeatEntry {
  return {
    ...baseFields(raw),
    ...imageField(fluff, raw.name, raw.source),
    category: formatFeatCategory(raw.category, locale),
    prerequisite: formatPrerequisite(raw.prerequisite, locale),
    entries: withFeatAbility(
      raw.entries ?? [],
      featAbilityText(raw.ability, locale),
      locale,
    ),
  };
}

export interface RawBackground {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  prerequisite?: Array<Record<string, unknown>>;
  ability?: Array<Record<string, unknown>>;
  feats?: Array<Record<string, unknown>>;
  skillProficiencies?: Array<Record<string, unknown>>;
  toolProficiencies?: Array<Record<string, unknown>>;
  entries?: Entry[];
}

export function normalizeBackground(
  raw: RawBackground,
  fluff: Map<string, string> = EMPTY_IMAGES,
  locale: Locale = 'en',
): BackgroundEntry {
  const prerequisite = formatPrerequisite(raw.prerequisite, locale);
  return {
    ...baseFields(raw),
    ...imageField(fluff, raw.name, raw.source),
    ...(prerequisite ? { prerequisite } : {}),
    abilityScores: formatAbilityChoices(raw.ability, locale),
    skills: formatProficiencies(raw.skillProficiencies, locale),
    tools: formatProficiencies(raw.toolProficiencies, locale),
    feat: formatFeatRefs(raw.feats),
    entries: raw.entries ?? [],
  };
}

export interface RawRule {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  ruleType?: string;
  entries?: Entry[];
}

export function normalizeRule(raw: RawRule, locale: Locale = 'en'): RuleEntry {
  return {
    ...baseFields(raw),
    ruleType: formatRuleType(raw.ruleType, locale),
    entries: raw.entries ?? [],
  };
}

export interface RawItem {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  type?: string;
  rarity?: string;
  reqAttune?: boolean | string;
  weight?: number;
  value?: number;
  dmg1?: string;
  dmgType?: string;
  range?: string;
  property?: Array<string | { uid?: string }>;
  mastery?: Array<string | { uid?: string }>;
  ac?: number;
  weaponCategory?: 'simple' | 'martial';
  variant?: JsonObject;
  entries?: Entry[];
  [key: string]: unknown;
}

export function normalizeItem(
  raw: RawItem,
  fluff: Map<string, string> = EMPTY_IMAGES,
  locale: Locale = 'en',
): ItemEntry {
  return {
    ...baseFields(raw),
    ...imageField(fluff, raw.name, raw.source),
    type: formatItemType(raw.type, raw.rarity, locale),
    rarity: formatRarity(raw.rarity, locale),
    attunement: formatAttunement(raw.reqAttune, locale),
    weight: formatWeight(raw.weight, locale),
    value: formatValue(raw.value, locale),
    damage: formatWeaponDamage(raw.dmg1, raw.dmgType, locale),
    ac: raw.ac != null ? `${raw.ac}` : '',
    properties: formatItemProperties(raw.property, locale),
    range: formatWeaponRange(raw.range, locale),
    ...(raw.weaponCategory ? { weaponCategory: raw.weaponCategory } : {}),
    ...(raw.property?.length ? { propertyRefs: formatItemReferences(raw.property) } : {}),
    ...(raw.mastery?.length
      ? {
          mastery: formatItemReferenceNames(raw.mastery),
          masteryRefs: formatItemReferences(raw.mastery),
        }
      : {}),
    ...itemMechanics(raw),
    ...(raw.variant ? { variant: raw.variant } : {}),
    entries: [
      ...interpolateVariantEntries(raw.entries, variantInherits(raw.variant)),
      ...((raw.additionalEntries as Entry[] | undefined) ?? []),
    ],
  };
}

export interface RawMonster {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  size?: string[];
  type?: RawMonsterType;
  alignment?: unknown[];
  alignmentPrefix?: string;
  reactionNote?: string;
  ac?: Parameters<typeof formatMonsterAc>[0];
  initiative?: Parameters<typeof formatInitiative>[1];
  hp?: { average?: number; formula?: string; special?: string };
  speed?: Parameters<typeof formatSpeed>[0];
  str?: number;
  dex?: number;
  con?: number;
  int?: number;
  wis?: number;
  cha?: number;
  save?: Record<string, unknown>;
  skill?: Record<string, unknown>;
  vulnerable?: unknown[];
  resist?: unknown[];
  immune?: unknown[];
  conditionImmune?: unknown[];
  senses?: string[];
  passive?: number;
  languages?: string[];
  cr?: Parameters<typeof formatMonsterCrDisplay>[0];
  pbNote?: string;
  environment?: string[];
  treasure?: string[];
  gear?: Array<string | { item: string; quantity?: number }>;
  trait?: RawSection[];
  action?: RawSection[];
  bonus?: RawSection[];
  reaction?: RawSection[];
  legendary?: RawSection[];
  legendaryActions?: number;
  legendaryActionsLair?: number;
  legendaryGroup?: { name: string; source: string };
  mythic?: RawSection[];
  actionNote?: string;
  reactionHeader?: string[];
  legendaryHeader?: string[];
  mythicHeader?: string[];
  variant?: RawSection[];
  spellcasting?: RawSpellcasting[];
  hasToken?: boolean;
}

export function normalizeMonster(
  raw: RawMonster,
  fluff: Map<string, string> = EMPTY_IMAGES,
  legendaryGroups: Map<string, LegendaryGroup> = EMPTY_LEGENDARY,
  locale: Locale = 'en',
): MonsterEntry {
  const crStr = typeof raw.cr === 'string' ? raw.cr : (raw.cr?.cr ?? '-');
  const pb = crToProficiency(crStr);
  const fluffImage = fluff.get(`${raw.name.toLowerCase()}|${raw.source}`);
  const tokenImage = raw.hasToken
    ? `bestiary/tokens/${raw.source}/${raw.name}.webp`
    : undefined;
  const image = fluffImage ?? tokenImage;

  const legendarySections = toSections(raw.legendary);
  let legendaryIntro = (raw.legendaryHeader ?? []).join(' ');
  if (legendarySections.length && !legendaryIntro) {
    const uses = raw.legendaryActions ?? 3;
    const lair = raw.legendaryActionsLair;
    legendaryIntro =
      locale === 'pl'
        ? `Wykorzystania legendarnych akcji: ${uses}${
            lair != null ? ` (${lair} w legowisku)` : ''
          }. Bezpośrednio po turze innego stworzenia to stworzenie może wykorzystać jedno ` +
          'wykorzystanie, aby wykonać jedną z poniższych akcji; odzyskuje wszystkie ' +
          'wykorzystania na początku każdej swojej tury.'
        : `Legendary Action Uses: ${uses}${lair != null ? ` (${lair} in Lair)` : ''}. ` +
          "Immediately after another creature's turn, this creature can expend a use " +
          'to take one of the following actions; it regains all expended uses at the start ' +
          'of each of its turns.';
  }
  const group = raw.legendaryGroup
    ? legendaryGroups.get(
        `${raw.legendaryGroup.name.toLowerCase()}|${raw.legendaryGroup.source}`,
      )
    : undefined;

  const gear = formatGear(raw.gear);
  const swarmSize = typeof raw.type === 'object' ? raw.type.swarmSize : undefined;
  const reactionIntro = [...(raw.reactionHeader ?? []), raw.reactionNote]
    .filter(Boolean)
    .join(' ');
  const mythicIntro = (raw.mythicHeader ?? []).join(' ');

  return {
    ...baseFields(raw),
    ...(image ? { image } : {}),
    ...(tokenImage ? { token: tokenImage } : {}),
    size: formatSize(raw.size, locale),
    creatureType: formatMonsterType(raw.type, locale),
    ...(swarmSize ? { swarmSize: formatSize([swarmSize], locale) } : {}),
    alignment: formatAlignment(raw.alignment, locale),
    ...(raw.alignmentPrefix ? { typicalAlignment: true } : {}),
    ac: formatMonsterAc(raw.ac, locale),
    initiative: formatInitiative(raw.dex ?? 10, raw.initiative, pb),
    hp: formatMonsterHp(raw.hp),
    speed: formatSpeed(raw.speed, locale),
    str: raw.str ?? 10,
    dex: raw.dex ?? 10,
    con: raw.con ?? 10,
    int: raw.int ?? 10,
    wis: raw.wis ?? 10,
    cha: raw.cha ?? 10,
    saves: formatKeyedBonuses(raw.save, true, locale),
    skills: formatKeyedBonuses(raw.skill, false, locale),
    vulnerabilities: formatDamageTypes(
      raw.vulnerable as Parameters<typeof formatDamageTypes>[0],
      locale,
    ),
    resistances: formatDamageTypes(
      raw.resist as Parameters<typeof formatDamageTypes>[0],
      locale,
    ),
    immunities: formatDamageTypes(
      raw.immune as Parameters<typeof formatDamageTypes>[0],
      locale,
    ),
    conditionImmunities: formatConditionList(
      raw.conditionImmune as Parameters<typeof formatConditionList>[0],
      locale,
    ),
    senses: formatSenses(raw.senses, raw.passive, locale),
    languages: formatLanguages(raw.languages, locale),
    cr: crStr,
    crDisplay: formatMonsterCrDisplay(raw.cr, locale, raw.pbNote),
    habitat: formatStringList(raw.environment, locale, 'habitat'),
    treasure: formatStringList(raw.treasure, locale, 'treasure'),
    ...(gear ? { gear } : {}),
    traits: toSections(raw.trait),
    spellcasting: spellcastingSections(raw.spellcasting, locale),
    ...(raw.actionNote ? { actionIntro: raw.actionNote } : {}),
    actions: toSections(raw.action),
    bonusActions: toSections(raw.bonus),
    ...(reactionIntro ? { reactionIntro } : {}),
    reactions: toSections(raw.reaction),
    legendaryActions: legendarySections,
    legendaryIntro,
    ...(mythicIntro ? { mythicIntro } : {}),
    ...(raw.mythic?.length ? { mythicActions: toSections(raw.mythic) } : {}),
    ...(raw.variant?.length ? { variants: toSections(raw.variant) } : {}),
    lairActions: group?.lairActions ?? [],
    regionalEffects: group?.regionalEffects ?? [],
  };
}

export interface RawAction {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  time?: Parameters<typeof formatCastingTime>[0];
  fromVariant?: string;
  entries?: Entry[];
}

function variantNote(rule: string | undefined, locale: Locale): Entry[] {
  if (!rule) return [];
  const [name = '', source = 'DMG'] = rule.split('|');
  const link = `{@variantrule ${name}|${source}}`;
  return [
    locale === 'pl'
      ? `Ta akcja jest dodatkiem do gry z opcjonalnej zasady: ${link}.`
      : `This action is an optional addition to the game, from the optional rule: ${link}.`,
  ];
}

export function normalizeAction(raw: RawAction, locale: Locale = 'en'): ActionEntry {
  return {
    ...baseFields(raw),
    time: raw.time ? formatCastingTime(raw.time, locale) : '',
    entries: [...(raw.entries ?? []), ...variantNote(raw.fromVariant, locale)],
  };
}

export interface RawOptionalFeature {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  featureType?: string[];
  prerequisite?: Array<Record<string, unknown>>;
  entries?: Entry[];
}

export function normalizeOptionalFeature(
  raw: RawOptionalFeature,
  locale: Locale = 'en',
): OptionalFeatureEntry {
  return {
    ...baseFields(raw),
    featureType: formatOptionalFeatureType(raw.featureType, locale),
    prerequisite: formatPrerequisite(raw.prerequisite, locale),
    entries: raw.entries ?? [],
  };
}

export interface RawDeity {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  pantheon?: string;
  alignment?: unknown[];
  domains?: string[];
  symbol?: string;
  symbolImg?: { href?: { path?: string } };
  title?: string;
  category?: string;
  province?: string;
  altNames?: string[];
  worshipers?: string;
  plane?: string;
  entries?: Entry[];
}

export function normalizeDeity(raw: RawDeity, locale: Locale = 'en'): DeityEntry {
  const image = raw.symbolImg?.href?.path;
  const altNames = formatDeityNames(raw.altNames);
  return {
    ...baseFields(raw),
    ...(image ? { image } : {}),
    ...(raw.title ? { title: raw.title } : {}),
    ...(raw.category ? { category: raw.category } : {}),
    ...(raw.province ? { province: raw.province } : {}),
    ...(altNames ? { altNames } : {}),
    ...(raw.worshipers ? { worshipers: raw.worshipers } : {}),
    ...(raw.plane ? { plane: raw.plane } : {}),
    pantheon: raw.pantheon ?? '',
    alignment: formatAlignment(raw.alignment, locale),
    domains: formatDomains(raw.domains, locale),
    symbol: raw.symbol ?? '',
    entries: raw.entries ?? [],
  };
}

export interface RawHazard extends RawTrapDetails {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  trapHazType?: string;
  entries?: Entry[];
}

export function normalizeHazard(
  raw: RawHazard,
  fallback: string,
  locale: Locale = 'en',
): HazardEntry {
  const rating = formatHazardRating(raw.rating, locale);
  return {
    ...baseFields(raw),
    hazardType: formatHazardType(raw.trapHazType, fallback, locale),
    ...(rating ? { rating } : {}),
    entries: [...(raw.entries ?? []), ...trapEntries(raw, locale)],
  };
}

export interface RawReward {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  type?: string;
  rarity?: string;
  entries?: Entry[];
}

export function normalizeBoon(raw: RawReward, locale: Locale = 'en'): BoonEntry {
  return {
    ...baseFields(raw),
    boonType: raw.type ?? 'Boon',
    ...(raw.rarity ? { rarity: formatRarity(raw.rarity, locale) } : {}),
    entries: (raw.entries ?? []).map((entry) => inlineStatBlock(entry, locale)),
  };
}

function inlineStatBlock(entry: Entry, locale: Locale): Entry {
  if (typeof entry === 'string' || entry.type !== 'statblockInline') return entry;
  const data = entry.data as RawObject & { creatureType?: string };
  const { name, size, hp, ac, speed, immune, conditionImmunities } = normalizeObject(
    data,
    locale,
  );
  const pl = locale === 'pl';
  const rows = [
    [pl ? 'Rozmiar:' : 'Size:', size],
    [pl ? 'KP:' : 'AC:', ac],
    [pl ? 'PW:' : 'HP:', hp],
    [pl ? 'Szybkość:' : 'Speed:', speed],
    [pl ? 'Niewrażliwości:' : 'Immunities:', immune],
    [pl ? 'Niewrażliwości na stany:' : 'Condition Immunities:', conditionImmunities],
  ].filter((row): row is [string, string] => Boolean(row[1]));
  return {
    type: 'inset',
    name,
    entries: [
      {
        type: 'list',
        style: 'list-hang-notitle',
        items: rows.map(([label, value]) => ({
          type: 'item',
          name: label,
          entry: value,
        })),
      },
    ],
  };
}

export interface RawSkill {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  ability?: string;
  entries?: Entry[];
}

export function normalizeSkill(raw: RawSkill, locale: Locale = 'en'): SkillEntry {
  return {
    ...baseFields(raw),
    ability: formatAbilityList(raw.ability ? [raw.ability] : [], locale),
    entries: raw.entries ?? [],
  };
}

export interface RawSense {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  entries?: Entry[];
}

export function normalizeSense(raw: RawSense): SenseEntry {
  return { ...baseFields(raw), entries: raw.entries ?? [] };
}

export interface RawLanguage {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  type?: string;
  script?: string;
  typicalSpeakers?: string[];
  origin?: string;
  dialects?: string[];
  entries?: Entry[];
}

export function normalizeLanguage(
  raw: RawLanguage,
  locale: Locale = 'en',
): LanguageEntry {
  return {
    ...baseFields(raw),
    languageType: formatLanguageType(raw.type, locale),
    script: formatLanguageScript(raw.script, locale),
    typicalSpeakers: formatStringList(raw.typicalSpeakers, locale),
    ...(raw.origin ? { origin: raw.origin } : {}),
    ...(raw.dialects?.length ? { dialects: raw.dialects.join(', ') } : {}),
    entries: raw.entries ?? [],
  };
}

export interface RawCultBoon {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  type?: string;
  goal?: { entry?: string };
  cultists?: { entry?: string };
  signatureSpells?: { entry?: string };
  ability?: { entry?: string };
  entries?: Entry[];
}

export function normalizeCultBoon(
  raw: RawCultBoon,
  kind: string,
  locale: Locale = 'en',
): CultBoonEntry {
  return {
    ...baseFields(raw),
    kind,
    category: raw.type ?? kind,
    entries: [...cultEntries(raw, locale), ...(raw.entries ?? [])],
  };
}

export interface RawFacility {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  facilityType?: string;
  level?: number;
  prerequisite?: Array<Record<string, unknown>>;
  space?: string[];
  orders?: string[];
  hirelings?: Array<{ exact?: number; min?: number; space?: string }>;
  entries?: Entry[];
}

const FACILITY_SPACES: FacilitySpace[] = ['cramped', 'roomy', 'vast'];
const FACILITY_ORDERS: FacilityOrder[] = [
  'craft',
  'empower',
  'harvest',
  'recruit',
  'research',
  'trade',
];

export function facilityBastion(raw: RawFacility): FacilityBastion {
  const spaces = FACILITY_SPACES.filter((space) => raw.space?.includes(space));
  return {
    basic: raw.facilityType === 'basic',
    level: typeof raw.level === 'number' ? raw.level : 0,
    spaces: spaces.length ? spaces : ['roomy'],
    hirelings: (raw.hirelings ?? []).flatMap((item) => {
      const count = item.exact ?? item.min;
      if (typeof count !== 'number') return [];
      const space = FACILITY_SPACES.find((value) => value === item.space);
      return [
        {
          count,
          ...(item.exact === undefined ? { min: true } : {}),
          ...(space ? { space } : {}),
        },
      ];
    }),
    orders: FACILITY_ORDERS.filter((order) => raw.orders?.includes(order)),
  };
}

export function normalizeFacility(
  raw: RawFacility,
  locale: Locale = 'en',
): FacilityEntry {
  return {
    ...baseFields(raw),
    facilityType: formatFacilityType(raw.facilityType, locale),
    level: raw.level != null ? `${raw.level}` : '',
    prerequisite: formatFacilityPrereq(raw.prerequisite, locale),
    space: formatStringList(raw.space, locale, 'space'),
    orders: formatStringList(raw.orders, locale, 'orders'),
    entries: raw.entries ?? [],
    bastion: facilityBastion(raw),
  };
}

export interface RawRecipe {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  type?: string;
  serves?: { exact?: number; min?: number; max?: number; note?: string };
  diet?: string | string[];
  makes?: string | number;
  allergenGroups?: string[];
  dishTypes?: string[];
  ingredients?: Array<string | ({ entry?: string } & Record<string, unknown>)>;
  equipment?: Array<string | ({ entry?: string } & Record<string, unknown>)>;
  instructions?: Entry[];
  noteCook?: Entry[];
  entries?: Entry[];
}

type RawIngredient = NonNullable<RawRecipe['ingredients']>[number];

function resolveIngredient(ing: RawIngredient): Entry {
  if (typeof ing === 'string') return ing;
  const text = ing.entry ?? '';
  return text.replace(/\{=(\w+)[^}]*\}/g, (_, key: string) => {
    const value = ing[key];
    return value == null ? '' : String(value);
  });
}

function ingredientEntries(list: RawIngredient[]): Entry[] {
  const out: Entry[] = [];
  let items: Entry[] = [];
  const close = () => {
    if (items.length) out.push({ type: 'list', items });
    items = [];
  };
  for (const ingredient of list) {
    if (typeof ingredient === 'object' && Array.isArray(ingredient.entries)) {
      close();
      out.push({
        type: 'entries',
        ...(typeof ingredient.name === 'string' ? { name: ingredient.name } : {}),
        entries: ingredientEntries(ingredient.entries as RawIngredient[]),
      });
    } else items.push(resolveIngredient(ingredient));
  }
  close();
  return out;
}

function recipeEntries(raw: RawRecipe, locale: Locale = 'en'): Entry[] {
  const out: Entry[] = [];
  if (raw.ingredients?.length) {
    out.push({
      type: 'entries',
      name: locale === 'pl' ? 'Składniki' : 'Ingredients',
      entries: ingredientEntries(raw.ingredients),
    });
  }
  const extras = recipeExtras(
    {
      equipment: (raw.equipment ?? []).map(resolveIngredient),
      notes: raw.noteCook ?? [],
    },
    locale,
  );
  out.push(...extras.equipment);
  if (raw.instructions?.length) {
    out.push({
      type: 'entries',
      name: locale === 'pl' ? 'Instrukcje' : 'Instructions',
      entries: [{ type: 'list', style: 'list-decimal', items: raw.instructions }],
    });
  }
  if (raw.entries?.length) out.push(...raw.entries);
  out.push(...extras.notes);
  return out;
}

export function normalizeRecipe(raw: RawRecipe, locale: Locale = 'en'): RecipeEntry {
  const allergens = formatAllergens(raw.allergenGroups, locale);
  const dishTypes = formatDishTypes(raw.dishTypes, locale);
  return {
    ...baseFields(raw),
    recipeType: raw.type ?? 'Recipe',
    serves: formatServes(raw.serves, locale),
    ...(raw.makes ? { makes: String(raw.makes) } : {}),
    diet: formatDiet(raw.diet, locale),
    ...(allergens ? { allergens } : {}),
    ...(dishTypes ? { dishTypes } : {}),
    entries: recipeEntries(raw, locale),
  };
}

export interface RawObject {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  size?: string[];
  objectType?: string;
  ac?: number | { ac?: number };
  hp?: number | { hp?: number; average?: number; formula?: string; special?: string };
  str?: number;
  dex?: number;
  con?: number;
  int?: number;
  wis?: number;
  cha?: number;
  speed?: Parameters<typeof formatSpeed>[0];
  vulnerable?: unknown[];
  resist?: unknown[];
  immune?: unknown[];
  conditionImmune?: unknown[];
  senses?: string[];
  passive?: number;
  entries?: Entry[];
  actionEntries?: RawSection[];
  hasToken?: boolean;
}

const ABILITY_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

function abilityScores(
  raw: Partial<Record<(typeof ABILITY_KEYS)[number], number>>,
): Partial<Record<(typeof ABILITY_KEYS)[number], number>> {
  return Object.fromEntries(
    ABILITY_KEYS.flatMap((key) => (raw[key] == null ? [] : [[key, raw[key]]])),
  );
}

function defenses(
  raw: { vulnerable?: unknown[]; resist?: unknown[]; conditionImmune?: unknown[] },
  locale: Locale,
) {
  const damage = (list: unknown[] | undefined) =>
    formatDamageTypes(list as Parameters<typeof formatDamageTypes>[0], locale);
  return Object.fromEntries(
    [
      ['vulnerabilities', damage(raw.vulnerable)],
      ['resistances', damage(raw.resist)],
      [
        'conditionImmunities',
        formatConditionList(
          raw.conditionImmune as Parameters<typeof formatConditionList>[0],
          locale,
        ),
      ],
    ].filter(([, value]) => value),
  ) as { vulnerabilities?: string; resistances?: string; conditionImmunities?: string };
}

export function normalizeObject(raw: RawObject, locale: Locale = 'en'): ObjectEntry {
  const ac =
    typeof raw.ac === 'number' ? `${raw.ac}` : raw.ac?.ac != null ? `${raw.ac.ac}` : '';
  const hp =
    typeof raw.hp === 'number'
      ? `${raw.hp}`
      : raw.hp != null
        ? formatMonsterHp(raw.hp)
        : '';
  const image = raw.hasToken
    ? `objects/tokens/${raw.source}/${raw.name}.webp`
    : undefined;
  return {
    ...baseFields(raw),
    ...(image ? { image, token: image } : {}),
    size: formatSize(raw.size, locale),
    objectType: formatObjectType(raw.objectType, locale),
    ac,
    hp,
    ...(raw.speed == null ? {} : { speed: formatSpeed(raw.speed, locale) }),
    ...abilityScores(raw),
    ...defenses(raw, locale),
    immune: formatImmunities(raw.immune, locale),
    senses: formatSenses(raw.senses, raw.passive, locale),
    ...(raw.entries?.length ? { entries: raw.entries } : {}),
    actions: toSections(raw.actionEntries),
  };
}

interface RawWeapon {
  name?: string;
  count?: number;
  crew?: number;
  ac?: number;
  hp?: number;
  entries?: Entry[];
  action?: RawSection[];
}

export interface RawVehicle extends RawVehicleParts {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  vehicleType?: string;
  size?: string | string[];
  dimensions?: string[];
  terrain?: string[];
  capCrew?: number;
  capCrewNote?: string;
  weight?: number;
  capPassenger?: number;
  capCargo?: number | string;
  pace?: number | Record<string, number>;
  speed?: number | Record<string, number | boolean>;
  cost?: number;
  ac?: number | { ac?: number };
  hp?:
    | number
    | {
        hp?: number;
        average?: number;
        formula?: string;
        special?: string;
        dt?: number;
        mt?: number;
      };
  hull?: { ac?: number; hp?: number; dt?: number };
  capCreature?: number;
  str?: number;
  dex?: number;
  con?: number;
  int?: number;
  wis?: number;
  cha?: number;
  immune?: unknown[];
  conditionImmune?: unknown[];
  entries?: Entry[];
  weapon?: RawWeapon[];
  hasToken?: boolean;
}

function weaponSection(weapon: RawWeapon, locale: Locale = 'en'): StatBlockSection {
  const label = weapon.count && weapon.count > 1 ? ` (x${weapon.count})` : '';
  const statBits: string[] = [];
  if (weapon.ac != null) statBits.push(`${locale === 'pl' ? 'KP' : 'AC'} ${weapon.ac}`);
  if (weapon.hp != null) statBits.push(`${locale === 'pl' ? 'PW' : 'HP'} ${weapon.hp}`);
  if (weapon.crew != null)
    statBits.push(`${locale === 'pl' ? 'Załoga' : 'Crew'} ${weapon.crew}`);
  const entries: Entry[] = [];
  if (statBits.length) entries.push(statBits.join(', '));
  if (weapon.entries?.length) entries.push(...weapon.entries);
  for (const action of weapon.action ?? []) {
    entries.push({
      type: 'entries',
      name: action.name ?? '',
      entries: action.entries ?? action.headerEntries ?? [],
    });
  }
  return {
    name: `${weapon.name ?? (locale === 'pl' ? 'Broń' : 'Weapon')}${label}`,
    entries,
  };
}

interface RawFeatureRef {
  classFeature?: string;
  subclassFeature?: string;
}

interface RawClassFeature {
  name: string;
  source: string;
  classSource?: string;
  level: number;
  subclassShortName?: string;
  isClassFeatureVariant?: boolean;
  entries?: Entry[];
}

interface RawTableGroup {
  title?: string;
  colLabels?: string[];
  rows?: Array<Array<string | number | Record<string, unknown>>>;
  rowsSpellProgression?: number[][];
}

interface RawClass {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  hd?: { faces: number };
  primaryAbility?: Array<Record<string, boolean>>;
  proficiency?: string[];
  startingProficiencies?: Parameters<typeof formatStartingProficiencies>[0];
  classFeatures?: Array<string | RawFeatureRef>;
  classTableGroups?: RawTableGroup[];
  subclassTitle?: string;
  startingEquipment?: { entries?: Entry[]; default?: string[]; goldAlternative?: string };
  multiclassing?: {
    requirements?: Record<string, unknown>;
    proficienciesGained?: Parameters<typeof formatStartingProficiencies>[0];
  };
}

interface RawSubclass {
  name: string;
  source: string;
  shortName?: string;
  className?: string;
  subclassFeatures?: Array<string | RawFeatureRef>;
  additionalSpells?: Array<Record<string, unknown>>;
  subclassTableGroups?: RawTableGroup[];
}

export interface RawClassFile {
  class?: RawClass[];
  subclass?: RawSubclass[];
  classFeature?: RawClassFeature[];
  subclassFeature?: RawClassFeature[];
}

const CLASS_TABLE_ROWS = 20;

function cellToString(
  cell: string | number | Record<string, unknown> | undefined,
): string {
  if (cell == null) return '-';
  if (typeof cell === 'number') return `${cell}`;
  if (typeof cell === 'string') return stripMarkup(cell) || '-';
  const obj = cell as {
    type?: string;
    entry?: string;
    value?: number;
    toRoll?: Array<{ number: number; faces: number }>;
  };
  if (typeof obj.entry === 'string') return stripMarkup(obj.entry);
  if (Array.isArray(obj.toRoll))
    return obj.toRoll.map((roll) => `${roll.number}d${roll.faces}`).join(' + ') || '-';
  if (typeof obj.value === 'number' && obj.type === 'bonusSpeed')
    return obj.value > 0 ? `+${obj.value} ft.` : '-';
  if (typeof obj.value === 'number' && obj.type === 'bonus') return `+${obj.value}`;
  if (typeof obj.value === 'number') return `${obj.value}`;
  return '-';
}

function slotCount(value: unknown): string {
  return typeof value === 'number' && value > 0 ? `${value}` : '-';
}

function tableGroupColumns(groups: RawTableGroup[]): ClassTable {
  const headers = groups.flatMap((group) => (group.colLabels ?? []).map(stripMarkup));
  const rows: string[][] = [];
  for (let level = 1; level <= CLASS_TABLE_ROWS; level += 1) {
    rows.push(
      groups.flatMap((group) => {
        const cells = (group.rowsSpellProgression ?? group.rows ?? [])[level - 1] ?? [];
        return (group.colLabels ?? []).map((_, col) =>
          group.rowsSpellProgression ? slotCount(cells[col]) : cellToString(cells[col]),
        );
      }),
    );
  }
  return { headers, rows };
}

function buildClassTable(
  raw: RawClass,
  features: ClassFeature[],
  locale: Locale = 'en',
): ClassTable {
  const base =
    locale === 'pl'
      ? ['Poziom', 'Premia biegłości', 'Cechy']
      : ['Level', 'Prof. Bonus', 'Features'];
  const columns = tableGroupColumns(raw.classTableGroups ?? []);
  return {
    headers: [...base, ...columns.headers],
    rows: columns.rows.map((cells, index) => {
      const level = index + 1;
      const featureNames = features
        .filter((f) => f.level === level)
        .map((f) => f.name)
        .join(', ');
      return [`${level}`, proficiencyBonus(level), featureNames || '-', ...cells];
    }),
  };
}

function parseFeatureRef(ref: string | RawFeatureRef): {
  name: string;
  level: number;
  source: string;
} {
  const raw =
    typeof ref === 'string' ? ref : (ref.classFeature ?? ref.subclassFeature ?? '');
  const parts = raw.split('|');
  const name = parts[0]!;
  const source = parts[2] ?? '';
  let level = 0;
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const n = Number(parts[i]);
    if (parts[i] !== '' && Number.isInteger(n)) {
      level = n;
      break;
    }
  }
  return { name, level, source };
}

function indexFeatures(
  features: RawClassFeature[],
  bySubclass = false,
): Map<string, RawClassFeature> {
  const index = new Map<string, RawClassFeature>();
  for (const feature of features) {
    const src = (feature.classSource ?? feature.source ?? '').toLowerCase();
    const nm = feature.name.toLowerCase();
    const sc = (feature.subclassShortName ?? '').toLowerCase();
    const strict = bySubclass
      ? `${src}|${nm}|${sc}|${feature.level}`
      : `${src}|${nm}|${feature.level}`;
    const loose = bySubclass
      ? `*|${nm}|${sc}|${feature.level}`
      : `*|${nm}|${feature.level}`;
    index.set(strict, feature);
    if (!index.has(loose)) index.set(loose, feature);
  }
  return index;
}

function lookupClassFeature(
  index: Map<string, RawClassFeature>,
  ref: string,
): RawClassFeature | undefined {
  const { name, level, source } = parseFeatureRef(ref);
  const nm = name.toLowerCase();
  return (
    index.get(`${source.toLowerCase()}|${nm}|${level}`) ?? index.get(`*|${nm}|${level}`)
  );
}

function lookupSubFeature(
  index: Map<string, RawClassFeature>,
  ref: string,
): RawClassFeature | undefined {
  const { name, level, source } = parseFeatureRef(ref);
  const shortName = (ref.split('|')[3] ?? '').toLowerCase();
  const nm = name.toLowerCase();
  return (
    index.get(`${source.toLowerCase()}|${nm}|${shortName}|${level}`) ??
    index.get(`*|${nm}|${shortName}|${level}`)
  );
}

function expandFeatureRefs(
  entries: Entry[] | undefined,
  classIndex: Map<string, RawClassFeature>,
  subIndex: Map<string, RawClassFeature>,
  depth = 0,
): Entry[] {
  if (!entries || depth > 4) return entries ?? [];
  const out: Entry[] = [];
  for (const entry of entries) {
    if (typeof entry === 'string' || !entry) {
      out.push(entry);
      continue;
    }
    const node = entry as EntryNode & { classFeature?: string; subclassFeature?: string };
    if (node.type === 'refClassFeature' && typeof node.classFeature === 'string') {
      const found = lookupClassFeature(classIndex, node.classFeature);
      if (found) {
        out.push({
          type: 'entries',
          name: found.name,
          entries: expandFeatureRefs(found.entries, classIndex, subIndex, depth + 1),
        });
      }
      continue;
    }
    if (node.type === 'refSubclassFeature' && typeof node.subclassFeature === 'string') {
      const found = lookupSubFeature(subIndex, node.subclassFeature);
      if (found) {
        out.push({
          type: 'entries',
          name: found.name,
          entries: expandFeatureRefs(found.entries, classIndex, subIndex, depth + 1),
        });
      }
      continue;
    }
    const expand = (list: Entry[]) =>
      expandFeatureRefs(list, classIndex, subIndex, depth + 1);
    out.push({
      ...node,
      ...(Array.isArray(node.entries) ? { entries: expand(node.entries) } : {}),
      ...(node.type === 'list' && Array.isArray(node.items)
        ? {
            items: node.items.flatMap((item) =>
              /^ref/.test((item as EntryNode | null)?.type ?? '')
                ? expand([item]).map((found) => ({
                    ...(found as EntryNode),
                    type: 'item',
                  }))
                : expand([item]),
            ),
          }
        : {}),
    });
  }
  return out;
}

function optionalFields(
  feature: RawClassFeature,
): Pick<ClassFeature, 'optional' | 'replaces'> {
  if (!feature.isClassFeatureVariant) return {};
  const [note] = feature.entries ?? [];
  const replaces =
    typeof note === 'string' ? /replaces the (.+?) feature/.exec(note)?.[1] : undefined;
  return { optional: true, ...(replaces ? { replaces } : {}) };
}

function resolveFeatures(
  refs: Array<string | RawFeatureRef>,
  index: Map<string, RawClassFeature>,
  classIndex: Map<string, RawClassFeature>,
  subIndex: Map<string, RawClassFeature>,
  defaultSource: string,
  subclassShortName?: string,
): ClassFeature[] {
  const out: ClassFeature[] = [];
  for (const ref of refs) {
    const { name, level, source } = parseFeatureRef(ref);
    const src = (source || defaultSource).toLowerCase();
    const nm = name.toLowerCase();
    const sc = (subclassShortName ?? '').toLowerCase();
    const strict = subclassShortName
      ? `${src}|${nm}|${sc}|${level}`
      : `${src}|${nm}|${level}`;
    const loose = subclassShortName ? `*|${nm}|${sc}|${level}` : `*|${nm}|${level}`;
    const found = index.get(strict) ?? index.get(loose);
    if (found) {
      out.push({
        level,
        name: found.name,
        entries: expandFeatureRefs(found.entries, classIndex, subIndex),
        ...optionalFields(found),
      });
    }
  }
  return out;
}

function startingEquipment(raw: RawClass): Entry[] | undefined {
  const equipment = raw.startingEquipment;
  if (equipment?.entries?.length) return equipment.entries;
  if (!equipment?.default?.length) return undefined;
  return [
    { type: 'list', items: equipment.default },
    ...(equipment.goldAlternative ? [`${equipment.goldAlternative} GP`] : []),
  ];
}

const MULTICLASS_SCORE = 13;

export function multiclassRequirementText(
  raw: Pick<RawClass, 'multiclassing' | 'primaryAbility'>,
  locale: Locale = 'en',
): string {
  const listed = raw.multiclassing?.requirements;
  const either = Array.isArray(listed?.or)
    ? (listed.or as Record<string, unknown>[])
    : [];
  const options = either.length
    ? either.flatMap((entry) => Object.keys(entry).map((key) => [key]))
    : listed
      ? [Object.keys(listed)]
      : (raw.primaryAbility ?? []).map((entry) => Object.keys(entry));
  return options
    .map((keys) =>
      keys
        .map((key) => `${formatAbilityList([key], locale)} ${MULTICLASS_SCORE}`)
        .join(locale === 'pl' ? ' i ' : ' and '),
    )
    .join(locale === 'pl' ? ' lub ' : ' or ');
}

function multiclassFields(raw: RawClass, locale: Locale): Partial<ClassEntry> {
  if (!raw.multiclassing) return {};
  const proficiencies = formatStartingProficiencies(
    raw.multiclassing.proficienciesGained,
    locale,
  );
  return {
    multiclassRequirement: multiclassRequirementText(raw, locale),
    ...(proficiencies ? { multiclassProficiencies: proficiencies } : {}),
  };
}

type KeepFn = (x: { source: string; _copy?: unknown }) => boolean;

function namedSpells(value: unknown): string[] {
  if (typeof value === 'string') return [slugify(value.replace(/[#|].*$/, ''))];
  if (Array.isArray(value)) return value.flatMap(namedSpells);
  if (typeof value !== 'object' || value === null) return [];
  if ('choose' in value || 'all' in value) return [];
  return Object.values(value).flatMap(namedSpells);
}

export function grantedSpells(
  blocks: RawSubclass['additionalSpells'],
): Array<{ level: number; spells: string[] }> {
  if (blocks?.length !== 1) return [];
  const levels = new Map<number, Set<string>>();
  for (const kind of ['known', 'innate', 'prepared']) {
    const group = blocks[0]![kind];
    if (typeof group !== 'object' || group === null) continue;
    for (const [key, value] of Object.entries(group)) {
      const level = key === '_' ? 1 : Number(key);
      const spells = namedSpells(value);
      if (!Number.isInteger(level) || !spells.length) continue;
      levels.set(level, new Set([...(levels.get(level) ?? []), ...spells]));
    }
  }
  return [...levels]
    .sort(([a], [b]) => a - b)
    .map(([level, spells]) => ({ level, spells: [...spells] }));
}

function buildSubclasses(
  subclassData: RawSubclass[],
  featureIndex: Map<string, RawClassFeature>,
  subFeatureIndex: Map<string, RawClassFeature>,
  className: string,
  keep: KeepFn,
  fluff: Map<string, FluffData>,
): ClassSubclass[] {
  const byKey = new Map<string, RawSubclass>();
  for (const sub of subclassData) {
    if (!keep(sub) || (sub.className && sub.className !== className)) continue;
    const key = `${sub.name}|${sub.source}`;
    if (!byKey.has(key)) byKey.set(key, sub);
  }
  return [...byKey.values()]
    .map<ClassSubclass>((sub) => {
      const media = fluff.get(`${sub.name.toLowerCase()}|${sub.source}`);
      const spells = grantedSpells(sub.additionalSpells);
      return {
        name: sub.name,
        source: sub.source,
        ...(media?.images[0] ? { image: media.images[0].path } : {}),
        ...(media?.images.length ? { gallery: media.images } : {}),
        features: resolveFeatures(
          sub.subclassFeatures ?? [],
          subFeatureIndex,
          featureIndex,
          subFeatureIndex,
          sub.source,
          sub.shortName,
        ),
        ...(sub.subclassTableGroups?.length
          ? { table: tableGroupColumns(sub.subclassTableGroups) }
          : {}),
        ...(spells.length ? { grantedSpells: spells } : {}),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source));
}

function itemNames<T>(list: T[] | undefined): T[] | undefined {
  return list?.map((entry) =>
    typeof entry === 'string'
      ? (entry.replace(/\{@item ([^|}]+)[^}]*\}/g, '$1') as T)
      : entry,
  );
}

export function normalizeClasses(
  data: RawClassFile,
  fluff: Map<string, string> = EMPTY_IMAGES,
  keep: KeepFn = () => true,
  locale: Locale = 'en',
  subclassFluff: Map<string, FluffData> = EMPTY_FLUFF,
): ClassEntry[] {
  const featureIndex = indexFeatures(data.classFeature ?? []);
  const subFeatureIndex = indexFeatures(data.subclassFeature ?? [], true);
  const classes: ClassEntry[] = [];

  for (const raw of data.class ?? []) {
    if (!keep(raw)) continue;
    const features = resolveFeatures(
      raw.classFeatures ?? [],
      featureIndex,
      featureIndex,
      subFeatureIndex,
      raw.source,
    );

    const subclasses = buildSubclasses(
      data.subclass ?? [],
      featureIndex,
      subFeatureIndex,
      raw.name,
      keep,
      subclassFluff,
    );

    const equipment = startingEquipment(raw);
    classes.push({
      ...baseFields(raw),
      ...imageField(fluff, raw.name, raw.source),
      hitDie: raw.hd ? `d${raw.hd.faces}` : '-',
      primaryAbility: formatPrimaryAbility(raw.primaryAbility, locale),
      savingThrows: formatAbilityList(raw.proficiency, locale),
      proficiencies: formatStartingProficiencies(raw.startingProficiencies, locale),

      armorProficiencies: formatProfList(raw.startingProficiencies?.armor, locale),
      weaponProficiencies: formatProfList(
        itemNames(raw.startingProficiencies?.weapons),
        locale,
      ),
      toolProficiencies: formatProfList(raw.startingProficiencies?.tools, locale),
      subclassTitle: raw.subclassTitle ?? (locale === 'pl' ? 'Podklasa' : 'Subclass'),
      ...(equipment ? { startingEquipment: equipment } : {}),
      ...multiclassFields(raw, locale),
      table: buildClassTable(raw, features, locale),
      features,
      subclasses,
    });
  }
  return classes.sort((a, b) => a.name.localeCompare(b.name));
}

export function normalizeStandaloneSubclasses(
  data: RawClassFile,
  keep: KeepFn = () => true,
  _locale: Locale = 'en',
  subclassFluff: Map<string, FluffData> = EMPTY_FLUFF,
): Array<{ className: string; subclass: ClassSubclass }> {
  const featureIndex = indexFeatures(data.classFeature ?? []);
  const subFeatureIndex = indexFeatures(data.subclassFeature ?? [], true);

  const byClassName = new Map<string, RawSubclass[]>();
  for (const sub of data.subclass ?? []) {
    if (!sub.className) continue;
    const list = byClassName.get(sub.className) ?? [];
    list.push(sub);
    byClassName.set(sub.className, list);
  }

  const result: Array<{ className: string; subclass: ClassSubclass }> = [];
  for (const [className, subclassData] of byClassName) {
    for (const subclass of buildSubclasses(
      subclassData,
      featureIndex,
      subFeatureIndex,
      className,
      keep,
      subclassFluff,
    )) {
      result.push({ className, subclass });
    }
  }
  return result;
}

export interface RawMastery {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  entries?: Entry[];
}

export function normalizeMastery(raw: RawMastery): MasteryEntry {
  return { ...baseFields(raw), entries: raw.entries ?? [] };
}

const CHAR_OPTION_TYPES: Record<string, string> = {
  RF: 'Race Feature',
  'RF:B': 'Background Race Feature',
  CS: 'Character Secret',
  OF: 'Optional Feature',
  SG: 'Supernatural Gift',
  DG: 'Divine Gift',
  DB: 'Dark Bargain',
};

const PL_CHAR_OPTION_TYPES: Record<string, string> = {
  RF: 'Cecha rasy',
  'RF:B': 'Cecha rasy z tła',
  CS: 'Sekret postaci',
  OF: 'Opcjonalna cecha',
  SG: 'Nadnaturalny dar',
  DG: 'Boski dar',
  DB: 'Mroczny pakt',
};

export interface RawCharOption {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  optionType?: string[];
  prerequisite?: Array<Record<string, unknown>>;
  entries?: Entry[];
}

export function normalizeCharOption(
  raw: RawCharOption,
  locale: Locale = 'en',
): CharOptionEntry {
  return {
    ...baseFields(raw),
    optionType:
      (raw.optionType ?? [])
        .map((t) =>
          locale === 'pl'
            ? (PL_CHAR_OPTION_TYPES[t] ?? CHAR_OPTION_TYPES[t] ?? t)
            : (CHAR_OPTION_TYPES[t] ?? t),
        )
        .join(', ') || (locale === 'pl' ? 'Opcja postaci' : 'Character Option'),
    prerequisite: formatPrerequisite(raw.prerequisite, locale),
    entries: raw.entries ?? [],
  };
}

export interface RawTable {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  caption?: string;
  colLabels?: string[];
  rows?: Entry[][];
}

export function normalizeTable(raw: RawTable): TableEntry {
  return {
    ...baseFields(raw),
    caption: raw.caption ?? raw.name,
    colLabels: raw.colLabels ?? [],
    rows: raw.rows ?? [],
  };
}

export interface RawDeck {
  name: string;
  source: string;
  page?: number;
  srd52?: boolean;
  cards?: Array<string | { uid?: string; count?: number; replacement?: boolean }>;
  entries?: Entry[];
}

export interface RawCard {
  name: string;
  source: string;
  set: string;
  face?: { href?: { path?: string } };
  entries?: Entry[];
  suit?: string;
  value?: number;
  valueName?: string;
}

export function cardKey(name: string, set: string, source: string): string {
  return `${name}|${set}|${source}`.toLowerCase();
}

export function normalizeDeck(raw: RawDeck): DeckEntry {
  return normalizeDeckCards(raw, new Map());
}

export function normalizeDeckCards(
  raw: RawDeck,
  cards: ReadonlyMap<string, RawCard>,
): DeckEntry {
  const refs = (raw.cards ?? []).map((ref) =>
    typeof ref === 'string' ? { uid: ref } : ref,
  );
  const cardCount = refs.reduce((sum, c) => sum + (c.count ?? 1), 0);
  const deckCards: DeckCard[] = refs.flatMap((ref) => {
    const [name = '', set = raw.name, source = raw.source] = (ref.uid ?? '').split('|');
    const card = cards.get(cardKey(name, set, source));
    if (!card) return [];
    const image = card.face?.href?.path;
    const value =
      card.valueName ?? (card.value === undefined ? undefined : String(card.value));
    return [
      {
        name: card.name,
        entries: card.entries ?? [],
        ...(image ? { image } : {}),
        ...(card.suit ? { suit: card.suit } : {}),
        ...(value ? { value } : {}),
        ...(ref.replacement ? { replacement: true } : {}),
        ...(ref.count && ref.count > 1 ? { count: ref.count } : {}),
      },
    ];
  });
  return {
    ...baseFields(raw),
    cardCount,
    ...(deckCards.length ? { cards: deckCards } : {}),
    entries: raw.entries ?? [],
  };
}

export function normalizeVehicle(
  raw: RawVehicle,
  fluff: Map<string, string> = EMPTY_IMAGES,
  locale: Locale = 'en',
): VehicleEntry {
  const size = Array.isArray(raw.size) ? raw.size : raw.size ? [raw.size] : undefined;
  const fluffImage = fluff.get(`${raw.name.toLowerCase()}|${raw.source}`);
  const token = raw.hasToken
    ? `vehicles/tokens/${raw.source}/${raw.name}.webp`
    : undefined;
  const image = fluffImage ?? token;
  const groups: VehicleGroup[] = vehicleGroups(raw, locale);
  const { conditionImmunities } = defenses(raw, locale);
  return {
    ...baseFields(raw),
    ...(image ? { image } : {}),
    ...(token ? { token } : {}),
    vehicleType: formatVehicleType(raw.vehicleType, locale),
    size: size ? formatSize(size, locale) : '',
    ...(raw.weight ? { weight: formatCargo(raw.weight, true, locale) } : {}),
    dimensions: formatDimensions(raw.dimensions),
    terrain: formatStringList(raw.terrain, locale, 'terrain'),
    capacity: formatVehicleCapacity(
      raw.capCrew,
      raw.capPassenger,
      raw.capCargo,
      locale,
      raw.vehicleType === 'INFWAR',
      raw.capCreature,
      raw.capCrewNote,
    ),
    pace: formatPace(raw.pace, locale),
    speed: formatSpeed(raw.speed, locale),
    cost: formatCostGp(raw.cost, locale),
    ac: vehicleArmor(raw, locale),
    hp: vehicleHitPoints(raw, locale),
    ...abilityScores(raw),
    immune: formatImmunities(raw.immune, locale),
    ...(conditionImmunities ? { conditionImmunities } : {}),
    entries: raw.entries ?? [],
    weapons: (raw.weapon ?? []).map((weapon) => weaponSection(weapon, locale)),
    ...(groups.length ? { groups } : {}),
  };
}
