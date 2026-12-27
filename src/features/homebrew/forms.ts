import type { Entry } from '@/data/compendium/entry';
import type { CompendiumCategoryId, CompendiumEntryBase } from '@/data/compendium/types';
import { localizeCompendiumValue } from '@/data/compendium/localizeValue';
import {
  itemPropertyLabel,
  itemRarityLabel,
  itemTypeLabel,
  spellSchoolLabel,
} from '@/features/compendium/filterValues';
import { classFilterLabel } from '@/features/compendium/classNames';
import { SUPPORTED_LOCALES, type Locale } from '@/i18n/locales';
import { translate } from '@/i18n/useT';

export type Texts = Partial<Record<Locale, string>>;

export const SPELL_SCHOOLS = [
  'Abjuration',
  'Conjuration',
  'Divination',
  'Enchantment',
  'Evocation',
  'Illusion',
  'Necromancy',
  'Transmutation',
] as const;

export const CASTING_TIMES = [
  'action',
  'bonusAction',
  'reaction',
  'minute',
  'tenMinutes',
  'hour',
  'eightHours',
  'twelveHours',
  'day',
] as const;

export const DURATIONS = [
  'instantaneous',
  'round',
  'minute',
  'tenMinutes',
  'hour',
  'eightHours',
  'day',
  'sevenDays',
  'untilDispelled',
  'special',
] as const;

export const CONCENTRATION_DURATIONS = [
  'minute',
  'tenMinutes',
  'hour',
  'eightHours',
  'day',
] as const;

export const RANGE_KINDS = [
  'feet',
  'self',
  'touch',
  'sight',
  'unlimited',
  'special',
] as const;

export const SPELL_CLASSES = [
  'Artificer',
  'Bard',
  'Cleric',
  'Druid',
  'Paladin',
  'Ranger',
  'Sorcerer',
  'Warlock',
  'Wizard',
] as const;

export const ITEM_TYPES = [
  'Wondrous Item',
  'Melee Weapon',
  'Ranged Weapon',
  'Light Armor',
  'Medium Armor',
  'Heavy Armor',
  'Shield',
  'Ring',
  'Rod',
  'Wand',
  'Potion',
  'Scroll',
  'Ammunition',
  'Spellcasting Focus',
  'Adventuring Gear',
  'Tool',
  'Other',
] as const;

export const ITEM_RARITIES = [
  '',
  'Common',
  'Uncommon',
  'Rare',
  'Very Rare',
  'Legendary',
  'Artifact',
] as const;

export const DAMAGE_TYPES = [
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder',
] as const;

export const WEAPON_CATEGORIES = ['simple', 'martial'] as const;

export const WEAPON_PROPERTIES = [
  ['Ammunition', 'A'],
  ['Finesse', 'F'],
  ['Heavy', 'H'],
  ['Light', 'L'],
  ['Loading', 'LD'],
  ['Reach', 'R'],
  ['Thrown', 'T'],
  ['Two-Handed', '2H'],
  ['Versatile', 'V'],
] as const;

export const MASTERIES = [
  '',
  'Cleave',
  'Graze',
  'Nick',
  'Push',
  'Sap',
  'Slow',
  'Topple',
  'Vex',
] as const;

export const COINS = ['cp', 'sp', 'gp', 'pp'] as const;

export const CHARGE_RESETS = ['dawn', 'long', 'short', 'none'] as const;

export const SPECIES_SIZES = ['Medium', 'Small', 'Small or Medium'] as const;

export const CREATURE_TYPES = [
  'Humanoid',
  'Aberration',
  'Beast',
  'Celestial',
  'Construct',
  'Dragon',
  'Elemental',
  'Fey',
  'Fiend',
  'Giant',
  'Monstrosity',
  'Ooze',
  'Plant',
  'Undead',
] as const;

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

export const SKILL_IDS = [
  'acrobatics',
  'animal-handling',
  'arcana',
  'athletics',
  'deception',
  'history',
  'insight',
  'intimidation',
  'investigation',
  'medicine',
  'nature',
  'perception',
  'performance',
  'persuasion',
  'religion',
  'sleight-of-hand',
  'stealth',
  'survival',
] as const;

export const BACKGROUND_ABILITY_COUNT = 3;
export const BACKGROUND_SKILL_COUNT = 2;
export const BACKGROUND_OPTION_B_GOLD = 50;
export const MAX_TRAITS = 20;
export const MAX_SPEED = 200;
export const MAX_DARKVISION = 300;
export const MAX_SKILL_CHOICES = 3;
export const MAX_GOLD = 1000;
export const MAX_EQUIPMENT = 2000;

export const HIT_DICE = ['d6', 'd8', 'd10', 'd12'] as const;
export const ARMOR_TRAINING = ['light', 'medium', 'heavy', 'shields'] as const;
export const WEAPON_TRAINING = ['simple', 'martial'] as const;
export const CASTING_KINDS = ['none', 'full', 'half', 'pact'] as const;
export const CASTING_ABILITIES = ['int', 'wis', 'cha'] as const;
export const MAX_CLASS_FEATURES = 60;
export const MAX_CLASS_SKILLS = 4;
export const MAX_CANTRIPS = 5;
export const IMPROVEMENT_LEVELS = [4, 8, 12, 16] as const;
export const EPIC_BOON_LEVEL = 19;

export const FULL_SLOTS: readonly number[][] = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

export const HALF_SLOTS: readonly number[][] = [
  [2],
  [2],
  [3],
  [3],
  [4, 2],
  [4, 2],
  [4, 3],
  [4, 3],
  [4, 3, 2],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2],
];

export const PACT_SLOTS: readonly (readonly [number, number])[] = [
  [1, 1],
  [2, 1],
  [2, 2],
  [2, 2],
  [2, 3],
  [2, 3],
  [2, 4],
  [2, 4],
  [2, 5],
  [2, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [4, 5],
  [4, 5],
  [4, 5],
  [4, 5],
];

export const PREPARED_SPELLS: Readonly<
  Record<'full' | 'half' | 'pact', readonly number[]>
> = {
  full: [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22],
  half: [2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15],
  pact: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15],
};

export const FEAT_CATEGORIES = [
  'Origin',
  'General',
  'Fighting Style',
  'Epic Boon',
] as const;

type Of<T extends readonly unknown[]> = T[number];

export type SpellSchool = Of<typeof SPELL_SCHOOLS>;
export type CastingTime = Of<typeof CASTING_TIMES>;
export type Duration = Of<typeof DURATIONS>;
export type RangeKind = Of<typeof RANGE_KINDS>;
export type ItemType = Of<typeof ITEM_TYPES>;
export type ItemRarity = Of<typeof ITEM_RARITIES>;
export type DamageType = Of<typeof DAMAGE_TYPES>;
export type WeaponCategory = Of<typeof WEAPON_CATEGORIES>;
export type WeaponProperty = (typeof WEAPON_PROPERTIES)[number][0];
export type Mastery = Of<typeof MASTERIES>;
export type Coin = Of<typeof COINS>;
export type FormChargeReset = Of<typeof CHARGE_RESETS>;
export type FeatCategory = Of<typeof FEAT_CATEGORIES>;
export type SpeciesSize = Of<typeof SPECIES_SIZES>;
export type CreatureType = Of<typeof CREATURE_TYPES>;
export type Ability = Of<typeof ABILITIES>;
export type SkillId = Of<typeof SKILL_IDS>;
export type HitDie = Of<typeof HIT_DICE>;
export type ArmorTraining = Of<typeof ARMOR_TRAINING>;
export type WeaponTraining = Of<typeof WEAPON_TRAINING>;
export type CastingKind = Of<typeof CASTING_KINDS>;
export type CastingAbility = Of<typeof CASTING_ABILITIES>;
export type SpellClass = Of<typeof SPELL_CLASSES>;

export interface SpellForm {
  kind: 'spell';
  name: Texts;
  level: number;
  school: SpellSchool;
  castingTime: CastingTime;
  castingNote: Texts;
  range: RangeKind;
  rangeFeet: number;
  verbal: boolean;
  somatic: boolean;
  material: boolean;
  materialText: Texts;
  duration: Duration;
  concentration: boolean;
  ritual: boolean;
  classes: string[];
  description: Texts;
  higherLevels: Texts;
}

export interface ItemForm {
  kind: 'item';
  name: Texts;
  type: ItemType;
  rarity: ItemRarity;
  attunement: boolean;
  attunedBy: Texts;
  weight: number | null;
  value: number | null;
  coin: Coin;
  damageDice: string;
  damageType: DamageType;
  weaponCategory: WeaponCategory;
  properties: WeaponProperty[];
  normalRange: number | null;
  longRange: number | null;
  mastery: Mastery;
  ac: number | null;
  bonusAc: number;
  bonusWeapon: number;
  bonusSave: number;
  charges: number;
  chargeReset: FormChargeReset;
  chargeRegain: string;
  description: Texts;
}

export interface FeatForm {
  kind: 'feat';
  name: Texts;
  category: FeatCategory;
  prerequisite: Texts;
  description: Texts;
}

export interface SpeciesTrait {
  name: Texts;
  description: Texts;
}

export interface SpeciesForm {
  kind: 'species';
  name: Texts;
  size: SpeciesSize;
  creatureType: CreatureType;
  walk: number;
  fly: number;
  swim: number;
  climb: number;
  darkvision: number;
  skillChoices: number;
  originFeat: boolean;
  traits: SpeciesTrait[];
  description: Texts;
}

export interface BackgroundForm {
  kind: 'background';
  name: Texts;
  abilities: Ability[];
  feat: string;
  featName: Texts;
  skills: SkillId[];
  tool: Texts;
  equipment: string;
  gold: number;
  description: Texts;
}

export interface ClassFeatureForm {
  level: number;
  name: Texts;
  description: Texts;
}

export interface ClassForm {
  kind: 'class';
  name: Texts;
  hitDie: HitDie;
  primaryAbilities: Ability[];
  savingThrows: Ability[];
  armor: ArmorTraining[];
  weapons: WeaponTraining[];
  otherWeapons: Texts;
  tools: Texts;
  skillCount: number;
  skillOptions: SkillId[];
  casting: CastingKind;
  castingAbility: CastingAbility;
  spellList: SpellClass;
  cantrips: number;
  subclassLevel: number;
  subclassTitle: Texts;
  standardFeats: boolean;
  features: ClassFeatureForm[];
  equipment: string;
  gold: number;
  goldB: number;
  description: Texts;
}

export type HomebrewForm =
  SpellForm | ItemForm | FeatForm | SpeciesForm | BackgroundForm | ClassForm;
export type HomebrewFormKind = HomebrewForm['kind'];

export const FORM_KINDS: readonly HomebrewFormKind[] = [
  'spell',
  'item',
  'feat',
  'species',
  'background',
  'class',
];

export const FORM_CATEGORY: Record<HomebrewFormKind, CompendiumCategoryId> = {
  spell: 'spells',
  item: 'items',
  feat: 'feats',
  species: 'species',
  background: 'backgrounds',
  class: 'classes',
};

export const MAX_FORM_TEXT = 50_000;
export const MAX_FORM_NAME = 500;
export const MAX_BONUS = 10;
export const MAX_CHARGES = 100;
export const MAX_NUMBER = 1_000_000;

export const DAMAGE_DICE = /^\d{0,2}d\d{1,3}$/;
export const CHARGE_REGAIN = /^\d{0,2}d\d{1,3}(?:[+-]\d{1,3})?$|^\d{1,3}$/;

export function blankForm(kind: HomebrewFormKind): HomebrewForm {
  if (kind === 'spell')
    return {
      kind,
      name: {},
      level: 1,
      school: 'Evocation',
      castingTime: 'action',
      castingNote: {},
      range: 'feet',
      rangeFeet: 60,
      verbal: true,
      somatic: true,
      material: false,
      materialText: {},
      duration: 'instantaneous',
      concentration: false,
      ritual: false,
      classes: [],
      description: {},
      higherLevels: {},
    };
  if (kind === 'item')
    return {
      kind,
      name: {},
      type: 'Wondrous Item',
      rarity: 'Uncommon',
      attunement: false,
      attunedBy: {},
      weight: null,
      value: null,
      coin: 'gp',
      damageDice: '1d8',
      damageType: 'slashing',
      weaponCategory: 'martial',
      properties: [],
      normalRange: null,
      longRange: null,
      mastery: '',
      ac: null,
      bonusAc: 0,
      bonusWeapon: 0,
      bonusSave: 0,
      charges: 0,
      chargeReset: 'dawn',
      chargeRegain: '',
      description: {},
    };
  if (kind === 'feat')
    return { kind, name: {}, category: 'Origin', prerequisite: {}, description: {} };
  if (kind === 'species')
    return {
      kind,
      name: {},
      size: 'Medium',
      creatureType: 'Humanoid',
      walk: 30,
      fly: 0,
      swim: 0,
      climb: 0,
      darkvision: 0,
      skillChoices: 0,
      originFeat: false,
      traits: [],
      description: {},
    };
  if (kind === 'class')
    return {
      kind,
      name: {},
      hitDie: 'd8',
      primaryAbilities: [],
      savingThrows: [],
      armor: [],
      weapons: ['simple'],
      otherWeapons: {},
      tools: {},
      skillCount: 2,
      skillOptions: [],
      casting: 'none',
      castingAbility: 'int',
      spellList: 'Wizard',
      cantrips: 0,
      subclassLevel: 3,
      subclassTitle: {},
      standardFeats: true,
      features: [],
      equipment: '',
      gold: 0,
      goldB: 50,
      description: {},
    };
  return {
    kind,
    name: {},
    abilities: [],
    feat: '',
    featName: {},
    skills: [],
    tool: {},
    equipment: '',
    gold: 0,
    description: {},
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function oneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value);
}

function texts(value: unknown, limit: number): Texts | null {
  if (!record(value)) return null;
  const result: Texts = {};
  for (const [locale, text] of Object.entries(value)) {
    if (!SUPPORTED_LOCALES.some(({ code }) => code === locale)) return null;
    if (typeof text !== 'string' || text.length > limit) return null;
    result[locale as Locale] = text;
  }
  return result;
}

function integer(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

function optionalNumber(value: unknown): value is number | null {
  return (
    value === null ||
    (typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= MAX_NUMBER)
  );
}

function bool(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

function normalizeSpell(value: Record<string, unknown>): SpellForm | null {
  const name = texts(value.name, MAX_FORM_NAME);
  const castingNote = texts(value.castingNote, MAX_FORM_NAME);
  const materialText = texts(value.materialText, MAX_FORM_NAME);
  const description = texts(value.description, MAX_FORM_TEXT);
  const higherLevels = texts(value.higherLevels, MAX_FORM_TEXT);
  if (
    !name ||
    !castingNote ||
    !materialText ||
    !description ||
    !higherLevels ||
    !integer(value.level, 0, 9) ||
    !oneOf(SPELL_SCHOOLS, value.school) ||
    !oneOf(CASTING_TIMES, value.castingTime) ||
    !oneOf(RANGE_KINDS, value.range) ||
    !integer(value.rangeFeet, 0, MAX_NUMBER) ||
    !bool(value.verbal) ||
    !bool(value.somatic) ||
    !bool(value.material) ||
    !oneOf(DURATIONS, value.duration) ||
    !bool(value.concentration) ||
    !bool(value.ritual) ||
    !Array.isArray(value.classes) ||
    !value.classes.every((cls) => oneOf(SPELL_CLASSES, cls))
  )
    return null;
  if (value.concentration && !oneOf(CONCENTRATION_DURATIONS, value.duration)) return null;
  return {
    kind: 'spell',
    name,
    level: value.level,
    school: value.school,
    castingTime: value.castingTime,
    castingNote,
    range: value.range,
    rangeFeet: value.rangeFeet,
    verbal: value.verbal,
    somatic: value.somatic,
    material: value.material,
    materialText,
    duration: value.duration,
    concentration: value.concentration,
    ritual: value.ritual,
    classes: [...new Set(value.classes as string[])],
    description,
    higherLevels,
  };
}

function normalizeItem(value: Record<string, unknown>): ItemForm | null {
  const name = texts(value.name, MAX_FORM_NAME);
  const attunedBy = texts(value.attunedBy, MAX_FORM_NAME);
  const description = texts(value.description, MAX_FORM_TEXT);
  if (
    !name ||
    !attunedBy ||
    !description ||
    !oneOf(ITEM_TYPES, value.type) ||
    !oneOf(ITEM_RARITIES, value.rarity) ||
    !bool(value.attunement) ||
    !optionalNumber(value.weight) ||
    !optionalNumber(value.value) ||
    !oneOf(COINS, value.coin) ||
    typeof value.damageDice !== 'string' ||
    (value.damageDice !== '' && !DAMAGE_DICE.test(value.damageDice)) ||
    !oneOf(DAMAGE_TYPES, value.damageType) ||
    !oneOf(WEAPON_CATEGORIES, value.weaponCategory) ||
    !Array.isArray(value.properties) ||
    !value.properties.every((property) =>
      WEAPON_PROPERTIES.some(([label]) => label === property),
    ) ||
    !optionalNumber(value.normalRange) ||
    !optionalNumber(value.longRange) ||
    !oneOf(MASTERIES, value.mastery) ||
    !(value.ac === null || integer(value.ac, 0, 30)) ||
    !integer(value.bonusAc, 0, MAX_BONUS) ||
    !integer(value.bonusWeapon, 0, MAX_BONUS) ||
    !integer(value.bonusSave, 0, MAX_BONUS) ||
    !integer(value.charges, 0, MAX_CHARGES) ||
    !oneOf(CHARGE_RESETS, value.chargeReset) ||
    typeof value.chargeRegain !== 'string' ||
    (value.chargeRegain !== '' && !CHARGE_REGAIN.test(value.chargeRegain))
  )
    return null;
  return {
    kind: 'item',
    name,
    type: value.type,
    rarity: value.rarity,
    attunement: value.attunement,
    attunedBy,
    weight: value.weight,
    value: value.value,
    coin: value.coin,
    damageDice: value.damageDice,
    damageType: value.damageType,
    weaponCategory: value.weaponCategory,
    properties: [...new Set(value.properties as WeaponProperty[])],
    normalRange: value.normalRange,
    longRange: value.longRange,
    mastery: value.mastery,
    ac: value.ac,
    bonusAc: value.bonusAc,
    bonusWeapon: value.bonusWeapon,
    bonusSave: value.bonusSave,
    charges: value.charges,
    chargeReset: value.chargeReset,
    chargeRegain: value.chargeRegain,
    description,
  };
}

function normalizeFeat(value: Record<string, unknown>): FeatForm | null {
  const name = texts(value.name, MAX_FORM_NAME);
  const prerequisite = texts(value.prerequisite, MAX_FORM_NAME);
  const description = texts(value.description, MAX_FORM_TEXT);
  if (!name || !prerequisite || !description || !oneOf(FEAT_CATEGORIES, value.category))
    return null;
  return { kind: 'feat', name, category: value.category, prerequisite, description };
}

function normalizeTrait(value: unknown): SpeciesTrait | null {
  if (!record(value)) return null;
  const name = texts(value.name, MAX_FORM_NAME);
  const description = texts(value.description, MAX_FORM_TEXT);
  return name && description ? { name, description } : null;
}

function normalizeSpecies(value: Record<string, unknown>): SpeciesForm | null {
  const name = texts(value.name, MAX_FORM_NAME);
  const description = texts(value.description, MAX_FORM_TEXT);
  const traits = Array.isArray(value.traits) ? value.traits.map(normalizeTrait) : null;
  if (
    !name ||
    !description ||
    !traits ||
    traits.length > MAX_TRAITS ||
    traits.some((trait) => !trait) ||
    !oneOf(SPECIES_SIZES, value.size) ||
    !oneOf(CREATURE_TYPES, value.creatureType) ||
    !integer(value.walk, 0, MAX_SPEED) ||
    !integer(value.fly, 0, MAX_SPEED) ||
    !integer(value.swim, 0, MAX_SPEED) ||
    !integer(value.climb, 0, MAX_SPEED) ||
    !integer(value.darkvision, 0, MAX_DARKVISION) ||
    !integer(value.skillChoices, 0, MAX_SKILL_CHOICES) ||
    !bool(value.originFeat)
  )
    return null;
  return {
    kind: 'species',
    name,
    size: value.size,
    creatureType: value.creatureType,
    walk: value.walk,
    fly: value.fly,
    swim: value.swim,
    climb: value.climb,
    darkvision: value.darkvision,
    skillChoices: value.skillChoices,
    originFeat: value.originFeat,
    traits: traits as SpeciesTrait[],
    description,
  };
}

function uniqueOf<T extends string>(
  list: readonly T[],
  value: unknown,
  count: number,
): T[] | null {
  if (!Array.isArray(value) || !value.every((item) => oneOf(list, item))) return null;
  const unique = [...new Set(value as T[])];
  return unique.length === count ? unique : null;
}

function normalizeBackground(value: Record<string, unknown>): BackgroundForm | null {
  const name = texts(value.name, MAX_FORM_NAME);
  const featName = texts(value.featName, MAX_FORM_NAME);
  const tool = texts(value.tool, MAX_FORM_NAME);
  const description = texts(value.description, MAX_FORM_TEXT);
  const abilities = uniqueOf(ABILITIES, value.abilities, BACKGROUND_ABILITY_COUNT);
  const skills = uniqueOf(SKILL_IDS, value.skills, BACKGROUND_SKILL_COUNT);
  if (
    !name ||
    !featName ||
    !tool ||
    !description ||
    !abilities ||
    !skills ||
    typeof value.feat !== 'string' ||
    !value.feat ||
    value.feat.length > MAX_FORM_NAME ||
    typeof value.equipment !== 'string' ||
    value.equipment.length > MAX_EQUIPMENT ||
    !integer(value.gold, 0, MAX_GOLD)
  )
    return null;
  return {
    kind: 'background',
    name,
    abilities,
    feat: value.feat,
    featName,
    skills,
    tool,
    equipment: value.equipment,
    gold: value.gold,
    description,
  };
}

function normalizeClassFeature(value: unknown): ClassFeatureForm | null {
  if (!record(value) || !integer(value.level, 1, 20)) return null;
  const name = texts(value.name, MAX_FORM_NAME);
  const description = texts(value.description, MAX_FORM_TEXT);
  return name && description ? { level: value.level, name, description } : null;
}

function subset<T extends string>(
  list: readonly T[],
  value: unknown,
  min: number,
  max: number,
): T[] | null {
  if (!Array.isArray(value) || !value.every((item) => oneOf(list, item))) return null;
  const unique = [...new Set(value as T[])];
  return unique.length >= min && unique.length <= max ? unique : null;
}

function normalizeClass(value: Record<string, unknown>): ClassForm | null {
  const name = texts(value.name, MAX_FORM_NAME);
  const otherWeapons = texts(value.otherWeapons, MAX_FORM_NAME);
  const tools = texts(value.tools, MAX_FORM_NAME);
  const subclassTitle = texts(value.subclassTitle, MAX_FORM_NAME);
  const description = texts(value.description, MAX_FORM_TEXT);
  const primaryAbilities = subset(ABILITIES, value.primaryAbilities, 1, 2);
  const savingThrows = uniqueOf(ABILITIES, value.savingThrows, 2);
  const armor = subset(ARMOR_TRAINING, value.armor, 0, ARMOR_TRAINING.length);
  const weapons = subset(WEAPON_TRAINING, value.weapons, 0, WEAPON_TRAINING.length);
  const skillOptions = subset(SKILL_IDS, value.skillOptions, 0, SKILL_IDS.length);
  const features = Array.isArray(value.features)
    ? value.features.map(normalizeClassFeature)
    : null;
  if (
    !name ||
    !otherWeapons ||
    !tools ||
    !subclassTitle ||
    !description ||
    !primaryAbilities ||
    !savingThrows ||
    !armor ||
    !weapons ||
    !skillOptions ||
    !features ||
    features.length > MAX_CLASS_FEATURES ||
    features.some((feature) => !feature) ||
    !oneOf(HIT_DICE, value.hitDie) ||
    !integer(value.skillCount, 0, MAX_CLASS_SKILLS) ||
    (skillOptions.length > 0 && skillOptions.length < value.skillCount) ||
    !oneOf(CASTING_KINDS, value.casting) ||
    !oneOf(CASTING_ABILITIES, value.castingAbility) ||
    !oneOf(SPELL_CLASSES, value.spellList) ||
    !integer(value.cantrips, 0, MAX_CANTRIPS) ||
    !integer(value.subclassLevel, 1, 3) ||
    !bool(value.standardFeats) ||
    typeof value.equipment !== 'string' ||
    value.equipment.length > MAX_EQUIPMENT ||
    !integer(value.gold, 0, MAX_GOLD) ||
    !integer(value.goldB, 0, MAX_GOLD)
  )
    return null;
  return {
    kind: 'class',
    name,
    hitDie: value.hitDie,
    primaryAbilities,
    savingThrows,
    armor: ARMOR_TRAINING.filter((item) => armor.includes(item)),
    weapons: WEAPON_TRAINING.filter((item) => weapons.includes(item)),
    otherWeapons,
    tools,
    skillCount: value.skillCount,
    skillOptions: SKILL_IDS.filter((skill) => skillOptions.includes(skill)),
    casting: value.casting,
    castingAbility: value.castingAbility,
    spellList: value.spellList,
    cantrips: value.cantrips,
    subclassLevel: value.subclassLevel,
    subclassTitle,
    standardFeats: value.standardFeats,
    features: (features as ClassFeatureForm[]).sort((a, b) => a.level - b.level),
    equipment: value.equipment,
    gold: value.gold,
    goldB: value.goldB,
    description,
  };
}

export function normalizeForm(value: unknown): HomebrewForm | null {
  if (!record(value)) return null;
  if (value.kind === 'spell') return normalizeSpell(value);
  if (value.kind === 'item') return normalizeItem(value);
  if (value.kind === 'feat') return normalizeFeat(value);
  if (value.kind === 'species') return normalizeSpecies(value);
  if (value.kind === 'background') return normalizeBackground(value);
  if (value.kind === 'class') return normalizeClass(value);
  return null;
}

export function formText(values: Texts, locale: Locale, base: Locale): string {
  return values[locale]?.trim() || values[base]?.trim() || '';
}

export function formName(form: HomebrewForm, base: Locale): string {
  return formText(form.name, base, base);
}

export function isWeapon(type: ItemType): boolean {
  return type === 'Melee Weapon' || type === 'Ranged Weapon';
}

export function isArmor(type: ItemType): boolean {
  return type === 'Light Armor' || type === 'Medium Armor' || type === 'Heavy Armor';
}

export function hasArmorClass(type: ItemType): boolean {
  return isArmor(type) || type === 'Shield';
}

function paragraphs(text: string): Entry[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

type FormData = CompendiumEntryBase & Record<string, unknown>;

const key = (locale: Locale, path: string, vars?: Record<string, string | number>) =>
  translate(locale, `homebrew.form.data.${path}`, vars);

function spellComponents(form: SpellForm, locale: Locale, base: Locale): string {
  const parts: string[] = [];
  if (form.verbal) parts.push(key(locale, 'verbal'));
  if (form.somatic) parts.push(key(locale, 'somatic'));
  if (form.material) {
    const material = formText(form.materialText, locale, base);
    parts.push(
      material ? key(locale, 'materialWith', { material }) : key(locale, 'material'),
    );
  }
  return parts.join(', ');
}

function spellRange(form: SpellForm, locale: Locale): string {
  return form.range === 'feet'
    ? key(locale, 'feet', { count: form.rangeFeet })
    : key(locale, `ranges.${form.range}`);
}

function spellDuration(form: SpellForm, locale: Locale): string {
  return form.concentration
    ? key(locale, `concentration.${form.duration}`)
    : key(locale, `durations.${form.duration}`);
}

function spellData(form: SpellForm, locale: Locale, base: Locale): FormData {
  const castingNote = formText(form.castingNote, locale, base);
  const castingTime = key(locale, `castingTimes.${form.castingTime}`);
  const higher = paragraphs(formText(form.higherLevels, locale, base));
  return {
    id: '',
    name: formText(form.name, locale, base),
    source: '',
    srd: false,
    level: form.level,
    school: locale === 'en' ? form.school : spellSchoolLabel(form.school, locale),
    castingTime: castingNote ? `${castingTime}, ${castingNote}` : castingTime,
    range: spellRange(form, locale),
    components: spellComponents(form, locale, base),
    duration: spellDuration(form, locale),
    concentration: form.concentration,
    ritual: form.ritual,
    classes:
      locale === 'en'
        ? form.classes
        : form.classes.map((cls) => classFilterLabel(cls, locale)),
    ...(locale === 'en' ? {} : { _englishClasses: form.classes }),
    entries: paragraphs(formText(form.description, locale, base)),
    ...(higher.length
      ? {
          entriesHigherLevel: [
            {
              type: 'entries',
              name: key(locale, form.level === 0 ? 'cantripUpgrade' : 'higherLevel'),
              entries: higher,
            },
          ],
        }
      : {}),
  };
}

function poundsKey(weight: number): string {
  if (!Number.isInteger(weight)) return 'weightFraction';
  if (weight === 1) return 'weightOne';
  const tens = weight % 100;
  const ones = weight % 10;
  return ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? 'weightFew' : 'weightMany';
}

export function itemBonuses(
  form: ItemForm,
): Partial<Record<'ac' | 'attack' | 'damage' | 'save', number>> {
  return {
    ...(form.bonusAc ? { ac: form.bonusAc } : {}),
    ...(form.bonusWeapon ? { attack: form.bonusWeapon, damage: form.bonusWeapon } : {}),
    ...(form.bonusSave ? { save: form.bonusSave } : {}),
  };
}

function itemData(form: ItemForm, locale: Locale, base: Locale): FormData {
  const weapon = isWeapon(form.type);
  const attunedBy = formText(form.attunedBy, locale, base);
  const properties = weapon ? form.properties : [];
  const ranged =
    weapon && form.normalRange !== null
      ? key(locale, 'weaponRange', {
          normal: form.normalRange,
          long: form.longRange ?? form.normalRange,
        })
      : '';
  const damage = weapon && form.damageDice ? `${form.damageDice} ${form.damageType}` : '';
  const bonuses = itemBonuses(form);
  return {
    id: '',
    name: formText(form.name, locale, base),
    source: '',
    srd: false,
    type: locale === 'en' ? form.type : itemTypeLabel(form.type, locale),
    rarity:
      locale === 'en' || !form.rarity
        ? form.rarity
        : itemRarityLabel(form.rarity, locale),
    attunement: form.attunement
      ? attunedBy
        ? key(locale, 'attunementBy', { who: attunedBy })
        : key(locale, 'attunement')
      : '',
    weight:
      form.weight === null || form.weight === 0
        ? ''
        : key(locale, poundsKey(form.weight), { count: form.weight }),
    value:
      form.value === null || form.value === 0
        ? ''
        : `${form.value} ${key(locale, `coins.${form.coin}`)}`,
    damage:
      locale === 'en' || !damage
        ? damage
        : localizeCompendiumValue(damage, locale, 'damage')!,
    ac: hasArmorClass(form.type) && form.ac !== null ? String(form.ac) : '',
    properties: properties
      .map((property) =>
        locale === 'en' ? property : itemPropertyLabel(property, locale),
      )
      .join(', '),
    range: ranged,
    ...(weapon
      ? {
          weaponCategory: key(locale, `weaponCategories.${form.weaponCategory}`),
          ...(properties.length
            ? {
                propertyRefs: properties.map(
                  (property) =>
                    `${WEAPON_PROPERTIES.find(([label]) => label === property)![1]}|XPHB`,
                ),
              }
            : {}),
          ...(form.mastery
            ? { mastery: form.mastery, masteryRefs: [`${form.mastery}|XPHB`] }
            : {}),
        }
      : {}),
    ...(Object.keys(bonuses).length ? { bonuses } : {}),
    ...(form.charges
      ? {
          charges: {
            max: form.charges,
            reset: form.chargeReset,
            ...(form.chargeRegain ? { regain: form.chargeRegain } : {}),
          },
        }
      : {}),
    entries: paragraphs(formText(form.description, locale, base)),
  };
}

function featData(form: FeatForm, locale: Locale, base: Locale): FormData {
  return {
    id: '',
    name: formText(form.name, locale, base),
    source: '',
    srd: false,
    category:
      locale === 'en'
        ? form.category
        : localizeCompendiumValue(form.category, locale, 'featCategory')!,
    prerequisite: formText(form.prerequisite, locale, base),
    entries: paragraphs(formText(form.description, locale, base)),
  };
}

function speciesSpeed(form: SpeciesForm): string {
  return [
    `${form.walk} ft.`,
    ...(['fly', 'swim', 'climb'] as const)
      .filter((mode) => form[mode])
      .map((mode) => `${mode} ${form[mode]} ft.`),
  ].join(', ');
}

function speciesData(form: SpeciesForm, locale: Locale, base: Locale): FormData {
  const english = locale === 'en';
  const localize = (value: string, field: string) =>
    english ? value : localizeCompendiumValue(value, locale, field)!;
  const traits = form.traits
    .map((trait) => ({
      name: formText(trait.name, locale, base),
      entries: paragraphs(formText(trait.description, locale, base)),
    }))
    .filter((trait) => trait.name || trait.entries.length);
  return {
    id: '',
    name: formText(form.name, locale, base),
    source: '',
    srd: false,
    size: localize(form.size, 'size'),
    speed: localize(speciesSpeed(form), 'speed'),
    walkSpeed: form.walk,
    flySpeed: form.fly,
    swimSpeed: form.swim,
    climbSpeed: form.climb,
    creatureType: localize(form.creatureType, 'creatureType'),
    parentRace: '',
    entries: [
      ...paragraphs(formText(form.description, locale, base)),
      ...(form.darkvision
        ? [
            {
              type: 'entries',
              name: key(locale, 'darkvision'),
              entries: [key(locale, 'darkvisionText', { count: form.darkvision })],
            },
          ]
        : []),
      ...traits.map((trait) => ({ type: 'entries', ...trait })),
    ],
  };
}

function backgroundData(form: BackgroundForm, locale: Locale, base: Locale): FormData {
  const abilities = form.abilities
    .map((ability) => translate(locale, `character.sheet.abilities.${ability}`))
    .join(', ');
  const skills = form.skills
    .map((skill) => translate(locale, `character.sheet.skillNames.${skill}`))
    .join(', ');
  const items = form.equipment
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join(', ');
  const equipment = {
    type: 'list',
    style: 'list-hang-notitle',
    items: [
      {
        type: 'item',
        name: key(locale, 'equipmentLabel'),
        entry: key(
          locale,
          items && form.gold
            ? 'equipmentBoth'
            : items
              ? 'equipmentItems'
              : 'equipmentGold',
          { items, gold: form.gold, other: BACKGROUND_OPTION_B_GOLD },
        ),
      },
    ],
  };
  return {
    id: '',
    name: formText(form.name, locale, base),
    source: '',
    srd: false,
    abilityScores: abilities,
    skills,
    tools: formText(form.tool, locale, base),
    feat: formText(form.featName, locale, base),
    entries: [
      ...paragraphs(formText(form.description, locale, base)),
      ...(items || form.gold ? [equipment] : []),
    ],
  };
}

export function classCantrips(form: ClassForm, level: number): number {
  if (form.casting === 'none' || !form.cantrips) return 0;
  return form.cantrips + (level >= 4 ? 1 : 0) + (level >= 10 ? 1 : 0);
}

function classSlots(form: ClassForm, level: number): number[] {
  if (form.casting === 'full') return [...FULL_SLOTS[level - 1]!];
  if (form.casting === 'half') return [...HALF_SLOTS[level - 1]!];
  return [];
}

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];

function classTable(
  form: ClassForm,
  locale: Locale,
  featureNames: (level: number) => string[],
) {
  const header = (name: string) => key(locale, `table.${name}`);
  const slotCount = form.casting === 'full' ? 9 : form.casting === 'half' ? 5 : 0;
  const hasCantrips = form.casting !== 'none' && form.cantrips > 0;
  const casting = form.casting !== 'none';
  const headers = [
    header('level'),
    header('proficiency'),
    header('features'),
    ...(hasCantrips ? [header('cantrips')] : []),
    ...(casting ? [header('prepared')] : []),
    ...ORDINALS.slice(0, slotCount).map((_, index) => header(`slot${index + 1}`)),
    ...(form.casting === 'pact' ? [header('slots'), header('slotLevel')] : []),
  ];
  const rows = Array.from({ length: 20 }, (_, index) => {
    const level = index + 1;
    const slots = classSlots(form, level);
    const pact = PACT_SLOTS[index]!;
    return [
      String(level),
      `+${2 + Math.floor(index / 4)}`,
      featureNames(level).join(', ') || '-',
      ...(hasCantrips ? [String(classCantrips(form, level))] : []),
      ...(casting
        ? [String(PREPARED_SPELLS[form.casting as 'full' | 'half' | 'pact'][index])]
        : []),
      ...Array.from({ length: slotCount }, (_, slot) =>
        slots[slot] ? String(slots[slot]) : '-',
      ),
      ...(form.casting === 'pact' ? [String(pact[0]), String(pact[1])] : []),
    ];
  });
  return { headers, rows };
}

function abilityList(abilities: readonly Ability[], locale: Locale, joiner: string) {
  return abilities
    .map((ability) => translate(locale, `character.sheet.abilities.${ability}`))
    .join(joiner);
}

function classData(form: ClassForm, locale: Locale, base: Locale): FormData {
  const name = formText(form.name, locale, base);
  const title =
    formText(form.subclassTitle, locale, base) || key(locale, 'subclassTitle', { name });
  const feature = (level: number, label: string, text: string) => ({
    level,
    name: label,
    entries: [text],
  });
  const features = [
    ...form.features.map((item) => ({
      level: item.level,
      name: formText(item.name, locale, base),
      entries: paragraphs(formText(item.description, locale, base)),
    })),
    feature(form.subclassLevel, title, key(locale, 'subclassText', { title, name })),
    ...(form.standardFeats
      ? [
          ...IMPROVEMENT_LEVELS.map((level) =>
            feature(level, key(locale, 'improvement'), key(locale, 'improvementText')),
          ),
          feature(EPIC_BOON_LEVEL, key(locale, 'epicBoon'), key(locale, 'epicBoonText')),
        ]
      : []),
  ]
    .filter((item) => item.name)
    .sort((a, b) => a.level - b.level);
  const armor = form.armor.map((item) => key(locale, `armor.${item}`)).join(', ');
  const weapons = [
    ...form.weapons.map((item) => key(locale, `weapons.${item}`)),
    formText(form.otherWeapons, locale, base),
  ]
    .filter(Boolean)
    .join(', ');
  const tools = formText(form.tools, locale, base);
  const skills = form.skillOptions
    .map((skill) => translate(locale, `character.sheet.skillNames.${skill}`))
    .join(', ');
  const intro = paragraphs(formText(form.description, locale, base));
  return {
    id: '',
    name,
    source: '',
    srd: false,
    ...(intro.length ? { intro } : {}),
    hitDie: form.hitDie,
    primaryAbility: abilityList(form.primaryAbilities, locale, key(locale, 'or')),
    savingThrows: abilityList(form.savingThrows, locale, ', '),
    proficiencies: [
      armor && key(locale, 'profArmor', { value: armor }),
      weapons && key(locale, 'profWeapons', { value: weapons }),
      tools && key(locale, 'profTools', { value: tools }),
      form.skillCount
        ? skills
          ? key(locale, 'profSkills', { count: form.skillCount, value: skills })
          : key(locale, 'profSkillsAny', { count: form.skillCount })
        : '',
    ]
      .filter(Boolean)
      .join(' - '),
    armorProficiencies: armor,
    weaponProficiencies: weapons,
    toolProficiencies: tools,
    subclassTitle: title,
    table: classTable(form, locale, (level) =>
      features.filter((item) => item.level === level).map((item) => item.name),
    ),
    features,
    subclasses: [],
    ...(form.casting === 'none'
      ? {}
      : { spellcastingAbility: form.castingAbility, spellListClass: form.spellList }),
  };
}

export function formData(form: HomebrewForm, locale: Locale, base: Locale): FormData {
  if (form.kind === 'spell') return spellData(form, locale, base);
  if (form.kind === 'item') return itemData(form, locale, base);
  if (form.kind === 'species') return speciesData(form, locale, base);
  if (form.kind === 'background') return backgroundData(form, locale, base);
  if (form.kind === 'class') return classData(form, locale, base);
  return featData(form, locale, base);
}

export function hasFormTexts(form: unknown, locale: Locale): boolean {
  if (Array.isArray(form)) return form.some((item) => hasFormTexts(item, locale));
  if (form === null || typeof form !== 'object') return false;
  const own = (form as Record<string, unknown>)[locale];
  if (typeof own === 'string' && own.trim()) return true;
  return Object.values(form).some((item) => hasFormTexts(item, locale));
}

export function formEntryParts(form: HomebrewForm, base: Locale, id: string) {
  const data = { ...formData(form, base, base), id };
  return {
    category: FORM_CATEGORY[form.kind],
    name: data.name,
    data,
    translations: Object.fromEntries(
      SUPPORTED_LOCALES.filter(({ code }) => code !== base).map(({ code }) => [
        code,
        { ...formData(form, code, base), id },
      ]),
    ) as Partial<Record<Locale, FormData>>,
  };
}
