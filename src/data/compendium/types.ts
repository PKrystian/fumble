import type { Entry } from './entry';

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export type JsonObject = { [key: string]: JsonValue };

export interface GalleryImage {
  path: string;
  title?: string;
  credit?: string;
}

export interface BookContentsEntry {
  name: string;
  headers?: Array<string | { header: string }>;
}

export interface BookIndexEntry {
  id: string;
  name: string;
  source: string;
  group: string;
  type: 'book' | 'adventure';
  author?: string;
  published?: string;
  storyline?: string;
  cover?: string;
  contents: BookContentsEntry[];
}

export interface CompendiumEntryBase {
  id: string;
  name: string;

  englishName?: string;
  source: string;
  page?: number;
  srd: boolean;

  image?: string;

  token?: string;

  lore?: Entry[];

  gallery?: GalleryImage[];

  hidden?: boolean;

  ua?: boolean;

  otherVersions?: Array<{ id: string; source: string }>;
  _filterData?: Record<string, unknown>;
  _chunk?: number;
  _present?: string[];
}

export interface SpellEntry extends CompendiumEntryBase {
  level: number;
  school: string;
  castingTime: string;
  range: string;
  components: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  classes?: string[];
  subclasses?: string[];
  _englishClasses?: string[];
  _englishSubclasses?: string[];
  entries: Entry[];
  entriesHigherLevel?: Entry[];
}

export type ConditionKind = 'condition' | 'disease' | 'status';

export interface ConditionEntry extends CompendiumEntryBase {
  kind: ConditionKind;
  entries: Entry[];
}

export interface SpeciesEntry extends CompendiumEntryBase {
  size: string;
  sizeText?: string;
  speed: string;

  walkSpeed: number;
  flySpeed: number;
  swimSpeed: number;
  climbSpeed: number;
  creatureType: string;

  parentRace: string;
  entries: Entry[];
}

export interface MasteryEntry extends CompendiumEntryBase {
  entries: Entry[];
}

export interface CharOptionEntry extends CompendiumEntryBase {
  optionType: string;
  prerequisite: string;
  entries: Entry[];
}

export interface TableEntry extends CompendiumEntryBase {
  caption: string;
  colLabels: string[];
  rows: Entry[][];
}

export interface DeckCard {
  name: string;
  entries: Entry[];
  image?: string;
  suit?: string;
  value?: string;
  replacement?: boolean;
  count?: number;
}

export interface DeckEntry extends CompendiumEntryBase {
  cardCount: number;
  cards?: DeckCard[];
  entries: Entry[];
}

export interface FeatEntry extends CompendiumEntryBase {
  category: string;
  prerequisite: string;
  entries: Entry[];
}

export interface BackgroundEntry extends CompendiumEntryBase {
  prerequisite?: string;
  abilityScores: string;
  skills: string;
  tools: string;
  feat: string;
  entries: Entry[];
}

export interface RuleEntry extends CompendiumEntryBase {
  ruleType: string;
  entries: Entry[];
}

export interface ItemEntry extends CompendiumEntryBase {
  type: string;
  rarity: string;
  attunement: string;
  weight: string;
  value: string;
  _englishValue?: string;
  damage: string;
  ac: string;
  properties: string;
  range: string;
  mount?: { speed: number; capacity: number };
  ship?: {
    ac?: number;
    hp?: number;
    threshold?: number;
    speed?: number;
    crew?: number;
    crewMax?: number;
    passengers?: number;
    cargo?: number;
  };
  shots?: number;

  weaponCategory?: string;
  propertyRefs?: string[];
  mastery?: string;
  masteryRefs?: string[];
  variant?: JsonObject;
  bonuses?: Partial<
    Record<
      | 'ac'
      | 'attack'
      | 'damage'
      | 'save'
      | 'check'
      | 'proficiency'
      | 'spellAttack'
      | 'spellDc'
      | 'unarmed',
      number
    >
  >;
  bonusWhen?: 'unarmored' | 'noShield';
  saveAbility?: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
  spellClasses?: string[];
  abilityBonuses?: Array<{
    ability: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
    value: number;
    set?: true;
  }>;
  strength?: number;
  stealth?: true;
  versatile?: string;
  container?: true;
  weightless?: true;
  charges?: { max: number; reset: 'dawn' | 'long' | 'short' | 'none'; regain?: string };
  entries: Entry[];
}

export interface ItemVariantBaseItem {
  name: string;
  source: string;
}

export interface SourceDataEntry extends CompendiumEntryBase {
  collection: string;
  data: JsonObject;
  entries: Entry[];
}

export interface ClassFeature {
  level: number;
  name: string;
  entries: Entry[];
  optional?: boolean;
  replaces?: string;
}

export interface ClassSubclass {
  id?: string;
  name: string;
  englishName?: string;
  source: string;
  image?: string;
  gallery?: GalleryImage[];
  features: ClassFeature[];
  lore?: Entry[];
  table?: ClassTable;
  grantedSpells?: Array<{ level: number; spells: string[] }>;
}

export interface ClassTable {
  headers: string[];
  rows: string[][];
}

export interface ClassEntry extends CompendiumEntryBase {
  intro?: Entry[];
  hitDie: string;
  primaryAbility: string;
  savingThrows: string;
  proficiencies: string;

  armorProficiencies: string;
  weaponProficiencies: string;
  toolProficiencies: string;
  subclassTitle: string;
  startingEquipment?: Entry[];
  multiclassRequirement?: string;
  multiclassProficiencies?: string;
  table: ClassTable;
  features: ClassFeature[];
  subclasses: ClassSubclass[];
  spellcastingAbility?: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
  spellListClass?: string;
}

export interface ActionEntry extends CompendiumEntryBase {
  time: string;
  entries: Entry[];
}

export interface OptionalFeatureEntry extends CompendiumEntryBase {
  featureType: string;
  prerequisite: string;
  entries: Entry[];
}

export interface DeityEntry extends CompendiumEntryBase {
  pantheon: string;
  alignment: string;
  domains: string;
  symbol: string;
  title?: string;
  category?: string;
  province?: string;
  altNames?: string;
  worshipers?: string;
  plane?: string;
  entries: Entry[];
}

export interface HazardEntry extends CompendiumEntryBase {
  hazardType: string;
  rating?: string;
  entries: Entry[];
}

export interface BoonEntry extends CompendiumEntryBase {
  boonType: string;
  rarity?: string;
  entries: Entry[];
}

export interface SkillEntry extends CompendiumEntryBase {
  ability: string;
  entries: Entry[];
}

export interface SenseEntry extends CompendiumEntryBase {
  entries: Entry[];
}

export interface LanguageEntry extends CompendiumEntryBase {
  languageType: string;
  script: string;
  typicalSpeakers: string;
  origin?: string;
  dialects?: string;
  entries: Entry[];
}

export interface CultBoonEntry extends CompendiumEntryBase {
  kind: string;
  category: string;
  entries: Entry[];
}

export type FacilitySpace = 'cramped' | 'roomy' | 'vast';
export type FacilityOrder =
  'craft' | 'empower' | 'harvest' | 'recruit' | 'research' | 'trade';

export interface FacilityHirelings {
  count: number;
  min?: boolean;
  space?: FacilitySpace;
}

export interface FacilityBastion {
  basic: boolean;
  level: number;
  spaces: FacilitySpace[];
  hirelings: FacilityHirelings[];
  orders: FacilityOrder[];
}

export interface FacilityEntry extends CompendiumEntryBase {
  facilityType: string;
  level: string;
  prerequisite: string;
  space: string;
  orders: string;
  entries: Entry[];
  bastion?: FacilityBastion;
}

export interface RecipeEntry extends CompendiumEntryBase {
  recipeType: string;
  serves: string;
  makes?: string;
  diet: string;
  allergens?: string;
  dishTypes?: string;
  entries: Entry[];
}

export type SpellPlace = 'action' | 'bonus' | 'reaction' | 'legendary' | 'mythic';

export interface StatBlockSection {
  name: string;
  entries: Entry[];
  displayAs?: SpellPlace;
}

export interface ObjectEntry extends CompendiumEntryBase {
  size: string;
  objectType: string;
  ac: string;
  hp: string;
  speed?: string;
  str?: number;
  dex?: number;
  con?: number;
  int?: number;
  wis?: number;
  cha?: number;
  vulnerabilities?: string;
  resistances?: string;
  immune: string;
  conditionImmunities?: string;
  senses: string;
  entries?: Entry[];
  actions: StatBlockSection[];
}

export type VehicleGroupKind =
  'traits' | 'control' | 'movement' | 'stations' | 'actions' | 'reactions';

export interface VehicleGroup {
  kind: VehicleGroupKind;
  sections: StatBlockSection[];
}

export interface VehicleEntry extends CompendiumEntryBase {
  vehicleType: string;
  size: string;
  weight?: string;
  dimensions: string;
  terrain: string;
  capacity: string;
  pace: string;
  speed: string;
  cost: string;
  ac: string;
  hp: string;
  str?: number;
  dex?: number;
  con?: number;
  int?: number;
  wis?: number;
  cha?: number;
  immune: string;
  conditionImmunities?: string;
  entries: Entry[];
  weapons: StatBlockSection[];
  groups?: VehicleGroup[];
}

export interface MonsterEntry extends CompendiumEntryBase {
  size: string;
  creatureType: string;
  swarmSize?: string;
  alignment: string;
  ac: string;
  initiative: string;
  hp: string;
  speed: string;
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
  saves: string;
  skills: string;
  vulnerabilities: string;
  resistances: string;
  immunities: string;
  conditionImmunities: string;
  senses: string;
  languages: string;
  cr: string;

  crDisplay: string;
  habitat: string;
  _englishHabitat?: string;
  _englishSaves?: string;
  treasure: string;
  gear?: string;
  typicalAlignment?: boolean;
  traits: StatBlockSection[];
  spellcasting: StatBlockSection[];
  actionIntro?: string;
  actions: StatBlockSection[];
  bonusActions: StatBlockSection[];
  reactionIntro?: string;
  reactions: StatBlockSection[];
  legendaryActions: StatBlockSection[];

  legendaryIntro: string;
  mythicIntro?: string;
  mythicActions?: StatBlockSection[];
  variants?: StatBlockSection[];
  lairActions: Entry[];
  regionalEffects: Entry[];
}

export interface CompendiumFile<T> {
  meta: {
    category: string;
    count: number;
    sourceRepo: string;
    sourceCommit: string;
    generatedAt: string;
  };
  items: T[];
}

export type CompendiumCategoryId =
  | 'spells'
  | 'firearms'
  | 'conditions'
  | 'species'
  | 'feats'
  | 'backgrounds'
  | 'rules'
  | 'items'
  | 'classes'
  | 'bestiary'
  | 'actions'
  | 'optionalfeatures'
  | 'deities'
  | 'hazards'
  | 'boons'
  | 'skills'
  | 'senses'
  | 'languages'
  | 'cultsboons'
  | 'facilities'
  | 'recipes'
  | 'objects'
  | 'vehicles'
  | 'masteries'
  | 'charoptions'
  | 'tables'
  | 'decks'
  | 'psionics'
  | 'encounters'
  | 'loot'
  | 'life'
  | 'names'
  | 'monsterfeatures'
  | 'homecrafts';
