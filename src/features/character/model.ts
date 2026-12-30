export type AbilityKey = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export const ABILITY_KEYS: AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export const ABILITY_NAMES: Record<AbilityKey, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};

export interface Skill {
  id: string;
  name: string;
  ability: AbilityKey;
}

export const SKILLS: Skill[] = [
  { id: 'acrobatics', name: 'Acrobatics', ability: 'dex' },
  { id: 'animal-handling', name: 'Animal Handling', ability: 'wis' },
  { id: 'arcana', name: 'Arcana', ability: 'int' },
  { id: 'athletics', name: 'Athletics', ability: 'str' },
  { id: 'deception', name: 'Deception', ability: 'cha' },
  { id: 'history', name: 'History', ability: 'int' },
  { id: 'insight', name: 'Insight', ability: 'wis' },
  { id: 'intimidation', name: 'Intimidation', ability: 'cha' },
  { id: 'investigation', name: 'Investigation', ability: 'int' },
  { id: 'medicine', name: 'Medicine', ability: 'wis' },
  { id: 'nature', name: 'Nature', ability: 'int' },
  { id: 'perception', name: 'Perception', ability: 'wis' },
  { id: 'performance', name: 'Performance', ability: 'cha' },
  { id: 'persuasion', name: 'Persuasion', ability: 'cha' },
  { id: 'religion', name: 'Religion', ability: 'int' },
  { id: 'sleight-of-hand', name: 'Sleight of Hand', ability: 'dex' },
  { id: 'stealth', name: 'Stealth', ability: 'dex' },
  { id: 'survival', name: 'Survival', ability: 'wis' },
];

export interface NamedItem {
  id: string;
  name: string;
  notes: string;
}

export type ArmorType = 'light' | 'medium' | 'heavy' | 'shield';

export function parseArmorType(type: string): ArmorType | undefined {
  const value = type.toLowerCase();
  if (value.includes('shield') || value.includes('tarcza')) return 'shield';
  if (/light armor|lekka zbroja|lekki pancerz/.test(value)) return 'light';
  if (/medium armor|średnia zbroja|średni pancerz/.test(value)) return 'medium';
  if (/heavy armor|ciężka zbroja|ciężki pancerz/.test(value)) return 'heavy';
  return undefined;
}

export interface Currency {
  cp: number;
  sp: number;
  ep: number;
  gp: number;
  pp: number;
}

export const CURRENCY_KEYS: Array<keyof Currency> = ['pp', 'gp', 'ep', 'sp', 'cp'];

export interface DeathSaves {
  successes: number;
  failures: number;
}

export const SYNCED_FIELDS = [
  'speed',
  'savingThrows',
  'armorProficiencies',
  'weaponProficiencies',
  'toolProficiencies',
] as const;

export type SyncedField = (typeof SYNCED_FIELDS)[number];

export const LEGACY_SYNC = 'legacy';

export const CHARGE_RESETS = ['dawn', 'long', 'short', 'none'] as const;

export type ChargeReset = (typeof CHARGE_RESETS)[number];

export interface ItemCharges {
  max: number;
  used: number;
  reset: ChargeReset;
  regain?: string;
}

export const BONUS_KEYS = [
  'ac',
  'attack',
  'damage',
  'save',
  'check',
  'proficiency',
  'spellAttack',
  'spellDc',
  'unarmed',
] as const;

export type BonusKey = (typeof BONUS_KEYS)[number];

export type ItemBonuses = Partial<Record<BonusKey, number>>;

export const BONUS_CONDITIONS = ['unarmored', 'noShield'] as const;

export type BonusCondition = (typeof BONUS_CONDITIONS)[number];

export interface AbilityBonus {
  ability: AbilityKey;
  value: number;
  set?: boolean;
}

export const WEAPON_ABILITIES = [
  'auto',
  'str',
  'dex',
  'con',
  'int',
  'wis',
  'cha',
] as const;

export type WeaponAbility = (typeof WEAPON_ABILITIES)[number];

export interface WeaponStats {
  damage: string;
  damageType: string;
  ability: WeaponAbility;
  ranged: boolean;
  finesse: boolean;
  proficient: boolean;
  range: string;
  properties: string;
  mastery: string;
  versatile?: string;
  codes?: string[];
  category?: 'simple' | 'martial';
}

export interface InventoryItem extends NamedItem {
  quantity: number;

  itemId?: string;
  baseItemId?: string;
  armorType?: ArmorType;
  baseAc?: number;
  equipped?: boolean;
  attunement?: boolean;
  attuned?: boolean;
  weight?: number;
  containerId?: string;
  container?: boolean;
  weightless?: boolean;
  consumable?: boolean;
  charges?: ItemCharges;
  bonuses?: ItemBonuses;
  bonusWhen?: BonusCondition;
  saveAbility?: AbilityKey;
  spellClasses?: string[];
  abilityBonuses?: AbilityBonus[];
  strength?: number;
  stealth?: boolean;
  rules?: number;
  weapon?: WeaponStats;
}

export type ItemPatch = { [K in keyof InventoryItem]?: InventoryItem[K] | undefined };

export function applyItemPatch(item: InventoryItem, patch: ItemPatch): InventoryItem {
  const next: Record<string, unknown> = { ...item, ...patch };
  for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
  return next as unknown as InventoryItem;
}

export const MAX_ATTUNED = 3;

export const CONDITION_IDS = [
  'blinded',
  'charmed',
  'deafened',
  'frightened',
  'grappled',
  'incapacitated',
  'invisible',
  'paralyzed',
  'petrified',
  'poisoned',
  'prone',
  'restrained',
  'stunned',
  'unconscious',
] as const;

export type ConditionId = (typeof CONDITION_IDS)[number];

const INCAPACITATING: readonly ConditionId[] = [
  'incapacitated',
  'paralyzed',
  'petrified',
  'stunned',
  'unconscious',
];

export const MAX_EXHAUSTION = 6;

export const EFFECT_TARGETS = [
  'ac',
  'attack',
  'damage',
  'save',
  'check',
  'initiative',
  'speed',
] as const;
export type EffectTarget = (typeof EFFECT_TARGETS)[number];
export const EFFECT_ROLLS = ['normal', 'advantage', 'disadvantage'] as const;
export type EffectRoll = (typeof EFFECT_ROLLS)[number];
export type EffectScope = AbilityKey | 'all';
export const EFFECT_LIMIT = 30;
export const EFFECT_MODIFIER_LIMIT = 10;
export const EFFECT_NAME_MAX = 120;
export const EFFECT_BONUS_MAX = 50;
export const EFFECT_DICE_PATTERN = /^-?\d{0,2}d(4|6|8|10|12|20|100)$/;

export interface EffectModifier {
  target: EffectTarget;
  scope: EffectScope;
  bonus: number;
  dice: string;
  roll: EffectRoll;
  unarmored?: boolean;
}

export interface ActiveEffect {
  id: string;
  name: string;
  active: boolean;
  concentration: boolean;
  modifiers: EffectModifier[];
}

export const RESOURCE_RESETS = ['short', 'oneShort', 'long', 'none'] as const;

export type ResourceReset = (typeof RESOURCE_RESETS)[number];

export interface Resource {
  id: string;
  name: string;
  max: number;
  used: number;
  reset: ResourceReset;
  key?: string;
}

export interface UnarmoredDefense {
  base: number;
  abilities: AbilityKey[];
  allowShield: boolean;
  source: string;
  overArmor?: boolean;
}

export const GRANT_ARMOR = ['light', 'medium', 'heavy', 'shields'] as const;
export const GRANT_WEAPONS = ['simple', 'martial'] as const;
export const MAX_GRANTED_CANTRIPS = 5;
export type GrantArmor = (typeof GRANT_ARMOR)[number];
export type GrantWeapon = (typeof GRANT_WEAPONS)[number];

export interface SkillAbilityGrant {
  ability: AbilityKey;
  skills: string[];
}

export const HALF_PROFICIENCY = ['skills', 'checks'] as const;
export type HalfProficiency = (typeof HALF_PROFICIENCY)[number];

export const TOOL_CHOICE_SOURCES = ['class', 'background'] as const;
export type ToolChoiceSource = (typeof TOOL_CHOICE_SOURCES)[number];

export const SPEED_CONDITIONS = ['noHeavy', 'unarmored'] as const;
export type SpeedCondition = (typeof SPEED_CONDITIONS)[number];

export interface SpeedGrant {
  bonus?: number;
  climb?: boolean;
  swim?: boolean;
  when?: SpeedCondition;
}

export interface InitiativeGrant {
  ability?: AbilityKey;
  proficiency?: boolean;
}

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
export type DamageType = (typeof DAMAGE_TYPES)[number];

export interface UnarmedGrant {
  die: number;
  dex?: boolean;
  monk?: Edition;
  damageType?: DamageType;
}

export const EDITIONS = ['2014', '2024'] as const;
export type Edition = (typeof EDITIONS)[number];

export interface CastingSource {
  name: string;
  ability: AbilityKey;
  classId: string;
}

export interface FeatureGrants {
  unarmed?: UnarmedGrant;
  resist?: DamageType[];
  sturdy?: boolean;
  powerful?: boolean;
  initiative?: InitiativeGrant;
  saves?: AbilityKey[];
  saveAbility?: AbilityKey;
  speed?: SpeedGrant;
  acBonus?: number;
  saveBonus?: number;
  cantrips?: number;
  skillAbility?: SkillAbilityGrant;
  armor?: GrantArmor[];
  weapons?: GrantWeapon[];
  weaponNames?: string[];
  tools?: string[];
  toolChoice?: ToolChoiceSource;
  masteries?: string[];
  walkSpeed?: number;
  halfProficiency?: HalfProficiency;
}

export interface FeatureItem extends NamedItem {
  source: string;

  auto?: boolean;
  grants?: FeatureGrants;
  featId?: string;
  boonId?: string;
  optionId?: string;
  optionalFeatureId?: string;
}

export const DOWNTIME_KINDS = ['item', 'magic', 'scroll', 'potion', 'other'] as const;
export type DowntimeKind = (typeof DOWNTIME_KINDS)[number];
export const MAX_DOWNTIME_DAYS = 10000;
export const MAX_DOWNTIME_COST = 10_000_000;

export interface DowntimeProject extends NamedItem {
  kind: DowntimeKind;
  days: number;
  done: number;
  cost: number;
  itemId?: string;
  added?: boolean;
}

export const COMPANION_KINDS = [
  'companion',
  'familiar',
  'mount',
  'summon',
  'form',
] as const;
export type CompanionKind = (typeof COMPANION_KINDS)[number];

export const FORM_ABILITIES = ['str', 'dex', 'con'] as const;
export type FormAbilities = Partial<Record<(typeof FORM_ABILITIES)[number], number>>;

export interface Companion {
  id: string;
  name: string;
  kind: CompanionKind;
  monsterId: string;
  ac: number | null;
  hpCurrent: number;
  hpMax: number;
  speed: string;
  initiativeBonus: number | null;
  notes: string;
  abilities?: FormAbilities;
}

export interface SpellSlotLevel {
  level: number;

  longRestMax: number;
  usedLongRest: number;

  shortRestMax: number;
  usedShortRest: number;
}

export interface KnownSpell {
  id: string;
  name: string;
  level: number;
  prepared: boolean;
  auto?: boolean;
  source?: string;
  spellId?: string;
  concentration?: boolean;
  bookSpell?: boolean;
  extra?: boolean;
  ability?: AbilityKey;
}

export interface Speeds {
  walk: number;
  swim: number;
  climb: number;
  fly: number;
}

export interface HitPoints {
  current: number;
  max: number;
  temp: number;
  maxBonus?: number;
  featureBonus?: number;
  featureSources?: string[];
}

export type CharacterRole = 'party' | 'dm';

export const ACCENTS = [
  'arcane',
  'emerald',
  'crimson',
  'violet',
  'amber',
  'teal',
] as const;
export type Accent = (typeof ACCENTS)[number];

export interface ClassLevel {
  id: string;
  className: string;
  subclass: string;
  level: number;
}

export interface Character {
  id: string;
  name: string;
  className: string;
  subclass: string;
  level: number;
  multiclass: ClassLevel[];
  species: string;
  background: string;

  portrait: string;
  accent?: Accent | undefined;
  backdrop?: string | undefined;

  role?: CharacterRole;
  folder: string;
  tags: string[];

  abilities: Record<AbilityKey, number>;
  savingThrowProficiencies: AbilityKey[];
  skillProficiencies: string[];
  skillExpertise: string[];
  proficiencyBonusOverride: number | null;

  ac: number;
  acOverride: number | null;
  unarmoredDefense: UnarmoredDefense | null;
  initiativeOverride: number | null;
  speed: Speeds;
  hp: HitPoints;
  hitDice: string;
  hitDiceUsed: number;
  deathSaves: DeathSaves;
  inspiration: boolean;
  xp: number;

  spellcastingAbility: AbilityKey | null;
  casting?: CastingSource[];
  edition?: Edition;
  spellSlots: SpellSlotLevel[];
  spells: KnownSpell[];
  spellbookId?: string | undefined;

  autoSyncFeatures: boolean;
  syncSignature: string;
  manualFields: SyncedField[];

  currency: Currency;
  actions: NamedItem[];
  inventory: InventoryItem[];
  features: FeatureItem[];

  weaponProficiencies: string;
  armorProficiencies: string;
  toolProficiencies: string;
  languages: string;
  defenses: string;
  conditions: string;
  conditionIds: ConditionId[];
  exhaustion: number;
  concentration: string;
  effects: ActiveEffect[];
  resources: Resource[];
  companions: Companion[];
  activeForm: string | null;
  downtime: DowntimeProject[];
  notes: string;
  contentLocale?: string;
  circleLand?: string;
  optionalFeatures?: Record<string, boolean>;
  ownNames?: Record<string, string> | undefined;

  createdAt: number;
  updatedAt: number;
}

export function uid(): string {
  return crypto.randomUUID();
}

export function createCharacter(name = 'New Character'): Character {
  const now = Date.now();
  return {
    id: uid(),
    name,
    className: '',
    subclass: '',
    level: 1,
    multiclass: [],
    species: '',
    background: '',
    portrait: '',
    role: 'party',
    folder: '',
    tags: [],
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    savingThrowProficiencies: [],
    skillProficiencies: [],
    skillExpertise: [],
    proficiencyBonusOverride: null,
    ac: 10,
    acOverride: null,
    unarmoredDefense: null,
    initiativeOverride: null,
    speed: { walk: 30, swim: 0, climb: 0, fly: 0 },
    hp: { current: 0, max: 0, temp: 0 },
    hitDice: '',
    hitDiceUsed: 0,
    deathSaves: { successes: 0, failures: 0 },
    inspiration: false,
    xp: 0,
    spellcastingAbility: null,
    spellSlots: [],
    spells: [],
    autoSyncFeatures: true,
    syncSignature: '',
    manualFields: [],
    currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    actions: [],
    inventory: [],
    features: [],
    weaponProficiencies: '',
    armorProficiencies: '',
    toolProficiencies: '',
    languages: '',
    defenses: '',
    conditions: '',
    conditionIds: [],
    exhaustion: 0,
    concentration: '',
    effects: [],
    resources: [],
    companions: [],
    activeForm: null,
    downtime: [],
    notes: '',
    createdAt: now,
    updatedAt: now,
  };
}

export function activeEffects(character: Character): ActiveEffect[] {
  const concentration = character.concentration.trim();
  return character.effects.filter(
    (effect) =>
      effect.active && (!effect.concentration || effect.name.trim() === concentration),
  );
}

function effectModifiers(
  character: Character,
  target: EffectTarget,
  ability?: AbilityKey,
): EffectModifier[] {
  return activeEffects(character).flatMap((effect) =>
    effect.modifiers.filter(
      (modifier) =>
        modifier.target === target &&
        (modifier.scope === 'all' || modifier.scope === ability),
    ),
  );
}

export function effectBonus(
  character: Character,
  target: EffectTarget,
  ability?: AbilityKey,
): number {
  return effectModifiers(character, target, ability).reduce(
    (sum, modifier) => sum + modifier.bonus,
    0,
  );
}

export function effectDice(
  character: Character,
  target: EffectTarget,
  ability?: AbilityKey,
): string {
  return effectModifiers(character, target, ability)
    .filter((modifier) => modifier.dice)
    .map((modifier) =>
      modifier.dice.startsWith('-') ? modifier.dice : `+${modifier.dice}`,
    )
    .join('');
}

export function effectRoll(
  character: Character,
  target: EffectTarget,
  ability?: AbilityKey,
): EffectRoll {
  const rolls = new Set(effectModifiers(character, target, ability).map((m) => m.roll));
  const advantage = rolls.has('advantage');
  const disadvantage = rolls.has('disadvantage');
  if (advantage === disadvantage) return 'normal';
  return advantage ? 'advantage' : 'disadvantage';
}

export function mergeRolls(...rolls: EffectRoll[]): EffectRoll {
  const good = rolls.includes('advantage');
  return good === rolls.includes('disadvantage')
    ? 'normal'
    : good
      ? 'advantage'
      : 'disadvantage';
}

export function combineRolls(a: EffectRoll, b: EffectRoll): EffectRoll {
  if (a === 'normal') return b;
  if (b === 'normal' || a === b) return a;
  return 'normal';
}

function plainCheckBonus(character: Character, ability: AbilityKey): number {
  return (
    characterModifier(character, ability) +
    itemBonus(character, 'check') +
    effectBonus(character, 'check', ability)
  );
}

function halfProficiencyBonus(
  character: Character,
  kinds: readonly HalfProficiency[],
): number {
  return character.features.some((feature) => {
    const kind = feature.grants?.halfProficiency;
    return kind !== undefined && kinds.includes(kind);
  })
    ? Math.floor(proficiencyBonus(character) / 2)
    : 0;
}

export function abilityCheckBonus(character: Character, ability: AbilityKey): number {
  return (
    plainCheckBonus(character, ability) + halfProficiencyBonus(character, ['checks'])
  );
}

export const XP_THRESHOLDS = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000,
  140000, 165000, 195000, 225000, 265000, 305000, 355000,
] as const;

export const XP_MAX = 99_999_999;

export function xpForLevel(level: number): number {
  return XP_THRESHOLDS[Math.min(20, Math.max(1, Math.floor(level))) - 1]!;
}

export function levelForXp(xp: number): number {
  return XP_THRESHOLDS.filter((threshold) => xp >= threshold).length || 1;
}

export interface XpProgress {
  xp: number;
  floor: number;
  next: number | null;
  ready: boolean;
  reachedLevel: number;
}

export function xpProgress(character: Pick<Character, 'xp' | 'level'>): XpProgress {
  const next = character.level >= 20 ? null : xpForLevel(character.level + 1);
  const reachedLevel = levelForXp(character.xp);
  return {
    xp: character.xp,
    floor: xpForLevel(character.level),
    next,
    ready: next !== null && character.xp >= next,
    reachedLevel,
  };
}

export function clampXp(value: number): number {
  return Math.min(XP_MAX, Math.max(0, Math.round(value)));
}

export function isDmCharacter(character: Character): boolean {
  return character.role === 'dm';
}

export const ITEM_ABILITY_MAX = 20;

export function activeForm(character: Character): Companion | undefined {
  return character.activeForm === null
    ? undefined
    : character.companions.find(
        (companion) => companion.id === character.activeForm && companion.kind === 'form',
      );
}

export function ownShape(character: Character): Character {
  return character.activeForm === null ? character : { ...character, activeForm: null };
}

const DRUID = /^dru/i;
const MOON = /moon|ksi\u0119\u017cyc/i;

function druidLevels(character: Character): { level: number; moon: boolean } | null {
  const druid = [
    {
      className: character.className,
      subclass: character.subclass,
      level: classLevel(character),
    },
    ...character.multiclass,
  ].find((entry) => DRUID.test(entry.className));
  return druid ? { level: druid.level, moon: MOON.test(druid.subclass) } : null;
}

function formArmorClass(character: Character, form: Companion): number | null {
  if (form.ac === null) return null;
  return character.edition !== '2014' && druidLevels(character)?.moon
    ? Math.max(form.ac, 13 + characterModifier(character, 'wis'))
    : form.ac;
}

const WILD_SHAPE = 'wild-shape';

export function wildShapeUses(character: Character): Resource | undefined {
  return druidLevels(character)
    ? character.resources.find((resource) => resource.key === WILD_SHAPE)
    : undefined;
}

export function takeForm(
  character: Character,
  form: Companion,
  source: 'wildShape' | 'other' = 'wildShape',
): Partial<Character> {
  const wild = source === 'wildShape' ? wildShapeUses(character) : undefined;
  const spent = wild
    ? {
        resources: character.resources.map((resource) =>
          resource === wild
            ? { ...resource, used: Math.min(resource.max, resource.used + 1) }
            : resource,
        ),
      }
    : {};
  if (character.edition === '2014')
    return {
      activeForm: form.id,
      companions: character.companions.map((companion) =>
        companion.id === form.id
          ? { ...companion, hpCurrent: companion.hpMax }
          : companion,
      ),
      ...spent,
    };
  const druid = source === 'wildShape' ? druidLevels(character) : null;
  const temp = druid ? druid.level * (druid.moon ? 3 : 1) : form.hpMax;
  return {
    activeForm: form.id,
    hp: { ...character.hp, temp: Math.max(character.hp.temp, temp) },
    ...spent,
  };
}

export function abilityBonusItems(character: Character, ability: AbilityKey) {
  return character.inventory.flatMap((item) =>
    isActiveItem(item)
      ? (item.abilityBonuses ?? [])
          .filter((bonus) => bonus.ability === ability)
          .map((bonus) => ({ name: item.name, ...bonus }))
      : [],
  );
}

export function abilityScore(character: Character, ability: AbilityKey): number {
  const shaped = activeForm(character)?.abilities?.[ability as keyof FormAbilities];
  if (shaped !== undefined) return shaped;
  const base = character.abilities[ability];
  const bonuses = abilityBonusItems(character, ability);
  if (!bonuses.length) return base;
  const added = bonuses.reduce((sum, item) => sum + (item.set ? 0 : item.value), 0);
  return Math.max(
    base,
    Math.min(Math.max(base, ITEM_ABILITY_MAX), base + added),
    ...bonuses.map((item) => (item.set ? item.value : 0)),
  );
}

export function characterModifier(character: Character, ability: AbilityKey): number {
  return abilityModifier(abilityScore(character, ability));
}

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function formatModifier(mod: number): string {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export function proficiencyBonus(character: Character): number {
  return (
    character.proficiencyBonusOverride ??
    Math.ceil(character.level / 4) + 1 + itemBonus(character, 'proficiency')
  );
}

export function isActiveItem(item: InventoryItem): boolean {
  return Boolean(item.equipped) && (!item.attunement || Boolean(item.attuned));
}

export function itemBonus(
  character: Character,
  key: BonusKey,
  allowed: (item: InventoryItem) => boolean = () => true,
): number {
  return character.inventory.reduce(
    (sum, item) =>
      isActiveItem(item) && allowed(item) ? sum + (item.bonuses?.[key] ?? 0) : sum,
    0,
  );
}

export function savingThrowBonus(character: Character, ability: AbilityKey): number {
  const base = characterModifier(character, ability);
  const proficient = character.savingThrowProficiencies.includes(ability);
  return (
    base +
    (proficient ? proficiencyBonus(character) : 0) +
    itemBonus(
      character,
      'save',
      (item) => !item.saveAbility || item.saveAbility === ability,
    ) +
    saveAuraBonus(character) +
    featureSaveBonus(character) +
    effectBonus(character, 'save', ability)
  );
}

function featureSaveBonus(character: Character): number {
  return character.features.reduce(
    (sum, feature) => sum + (feature.grants?.saveBonus ?? 0),
    0,
  );
}

function saveAuraBonus(character: Character): number {
  return character.features.reduce((best, feature) => {
    const key = feature.grants?.saveAbility;
    return key ? Math.max(best, 1, characterModifier(character, key)) : best;
  }, 0);
}

export function grantedCantrips(features: readonly FeatureItem[]): number {
  return Math.min(
    MAX_GRANTED_CANTRIPS,
    features.reduce((sum, feature) => sum + (feature.grants?.cantrips ?? 0), 0),
  );
}

export function skillGrantBonus(character: Character, skillId: string): number {
  return character.features.reduce((sum, feature) => {
    const grant = feature.grants?.skillAbility;
    if (!grant?.skills.includes(skillId)) return sum;
    return sum + Math.max(1, characterModifier(character, grant.ability));
  }, 0);
}

export function skillBonus(character: Character, skill: Skill): number {
  const base =
    plainCheckBonus(character, skill.ability) + skillGrantBonus(character, skill.id);
  const pb = proficiencyBonus(character);
  if (character.skillExpertise.includes(skill.id)) return base + pb * 2;
  if (character.skillProficiencies.includes(skill.id)) return base + pb;
  return base + halfProficiencyBonus(character, HALF_PROFICIENCY);
}

const OBSERVANT_SKILLS: readonly string[] = ['perception', 'investigation'];

export function passiveScore(character: Character, skillId: string): number {
  const skill = SKILLS.find((s) => s.id === skillId);
  if (!skill) return 10;
  const observant =
    OBSERVANT_SKILLS.includes(skillId) && ownedFeature(character, 'observant') ? 5 : 0;
  return 10 + skillBonus(character, skill) + observant;
}

export function defenseTotal(character: Character, defense: UnarmoredDefense): number {
  return defense.abilities.reduce(
    (sum, key) => sum + characterModifier(character, key),
    defense.base,
  );
}

const FEATURE_IDS = {
  archery: ['archery'],
  dueling: ['dueling'],
  greatWeaponMaster: ['great-weapon-master'],
  observant: ['observant-phb'],
  thrownWeapons: ['thrown-weapon-fighting'],
  defense: ['defense'],
  mediumMaster: ['medium-armor-master', 'medium-armor-master-phb'],
  dualWielder: ['dual-wielder-phb'],
  tavernBrawler: ['tavern-brawler', 'tavern-brawler-phb'],
  unarmedFighting: ['unarmed-fighting'],
} as const;

function ownedFeature(
  character: Character,
  key: keyof typeof FEATURE_IDS,
): FeatureItem | undefined {
  const ids: readonly string[] = FEATURE_IDS[key];
  return character.features.find(
    (feature) =>
      ids.includes(feature.featId ?? '') || ids.includes(feature.optionalFeatureId ?? ''),
  );
}

export function hasMediumStealth(character: Character): boolean {
  return character.features.some(
    (feature) => feature.featId === 'medium-armor-master-phb',
  );
}

export function wornArmor(character: Character): InventoryItem | undefined {
  return character.inventory.reduce<InventoryItem | undefined>(
    (best, item) =>
      item.equipped &&
      item.armorType &&
      item.armorType !== 'shield' &&
      (!best || (item.baseAc ?? 10) > (best.baseAc ?? 10))
        ? item
        : best,
    undefined,
  );
}

function heldShield(character: Character): InventoryItem | undefined {
  return character.inventory.find((item) => item.equipped && item.armorType === 'shield');
}

const weaponCode = (weapon: WeaponStats, code: string) =>
  weapon.codes?.includes(code) ?? false;

function pairedWeapons(character: Character): boolean {
  const held = character.inventory.reduce(
    (sum, item) =>
      item.equipped &&
      item.weapon &&
      !item.weapon.ranged &&
      !weaponCode(item.weapon, '2H')
        ? sum + item.quantity
        : sum,
    0,
  );
  return held >= 2 && !heldShield(character);
}

const DEX_CAP: Record<ArmorType, number | null> = {
  light: null,
  medium: 2,
  heavy: 0,
  shield: null,
};

export interface ArmorClassBreakdown {
  total: number;
  parts: string[];
  manual: boolean;
}

export interface ArmorClassLabels {
  base: string;
  abilityAbbr: (key: AbilityKey) => string;
}

const DEFAULT_AC_LABELS: ArmorClassLabels = {
  base: 'Base',
  abilityAbbr: (key) => ABILITY_NAMES[key].slice(0, 3),
};

function bonusPart(name: string, bonus: number): string {
  return `${name}: ${formatModifier(bonus)}`;
}

export function armorClassBreakdown(
  character: Character,
  labels: ArmorClassLabels = DEFAULT_AC_LABELS,
): ArmorClassBreakdown {
  const effects = activeEffects(character).flatMap((effect) => {
    const bonus = effect.modifiers
      .filter(
        (modifier) =>
          modifier.target === 'ac' && !(modifier.unarmored && wornArmor(character)),
      )
      .reduce((sum, modifier) => sum + modifier.bonus, 0);
    return bonus ? [{ name: effect.name, bonus }] : [];
  });
  const effectTotal = effects.reduce((sum, effect) => sum + effect.bonus, 0);
  const effectParts = effects.map((effect) => bonusPart(effect.name, effect.bonus));
  if (character.acOverride !== null) {
    return {
      total: character.acOverride + effectTotal,
      parts: ['manual', ...effectParts],
      manual: true,
    };
  }

  const form = activeForm(character);
  const formAc = form ? formArmorClass(character, form) : null;
  if (form && formAc !== null)
    return {
      total: formAc + effectTotal,
      parts: [`${form.name}: ${formAc}`, ...effectParts],
      manual: false,
    };

  const dex = characterModifier(character, 'dex');
  const armor = wornArmor(character);
  const shield = heldShield(character);

  const parts: string[] = [];
  let total: number;
  const defense = character.unarmoredDefense;
  const dexCap = (type: ArmorType) =>
    type === 'medium' && ownedFeature(character, 'mediumMaster') ? 3 : DEX_CAP[type];
  const armorDex = (type: ArmorType) => {
    const cap = dexCap(type);
    return cap === null ? dex : cap === 0 ? 0 : Math.min(dex, cap);
  };
  const wornArmorClass = () => (armor!.baseAc ?? 10) + armorDex(armor!.armorType!);
  const ownBonus = (item: InventoryItem) =>
    isActiveItem(item) ? (item.bonuses?.ac ?? 0) : 0;
  const wearing =
    armor && !(defense?.overArmor && defenseTotal(character, defense) > wornArmorClass())
      ? armor
      : undefined;

  if (wearing?.armorType && wearing.armorType !== 'shield') {
    const base = (wearing.baseAc ?? 10) + ownBonus(wearing);
    const dexBonus = armorDex(wearing.armorType);
    total = base + dexBonus;
    parts.push(`${wearing.name}: ${base}`);
    if (dexBonus !== 0) parts.push(bonusPart(labels.abilityAbbr('dex'), dexBonus));
  } else if (defense) {
    const { base, abilities } = defense;
    total = base;
    parts.push(`${defense.source}: ${base}`);
    for (const key of abilities) {
      const mod = characterModifier(character, key);
      total += mod;
      parts.push(bonusPart(labels.abilityAbbr(key), mod));
    }
  } else {
    total = 10 + dex;
    parts.push(`${labels.base}: 10`);
    if (dex !== 0) parts.push(bonusPart(labels.abilityAbbr('dex'), dex));
  }

  const shieldAllowed = wearing || !defense || defense.allowShield;
  if (shield && shieldAllowed) {
    const bonus = (shield.baseAc ?? 2) + ownBonus(shield);
    total += bonus;
    parts.push(bonusPart(shield.name, bonus));
  }

  for (const item of character.inventory) {
    const bonus = ownBonus(item);
    if (!bonus || item.armorType) continue;
    if (item.bonusWhen && (shield || (item.bonusWhen === 'unarmored' && armor))) continue;
    total += bonus;
    parts.push(bonusPart(item.name, bonus));
  }
  for (const feature of character.features) {
    const bonus = feature.grants?.acBonus;
    if (!bonus) continue;
    total += bonus;
    parts.push(bonusPart(feature.name, bonus));
  }
  for (const feature of [
    wearing ? ownedFeature(character, 'defense') : undefined,
    pairedWeapons(character) ? ownedFeature(character, 'dualWielder') : undefined,
  ]) {
    if (!feature) continue;
    total += 1;
    parts.push(bonusPart(feature.name, 1));
  }

  return { total: total + effectTotal, parts: [...parts, ...effectParts], manual: false };
}

export function armorClass(character: Character): number {
  return armorClassBreakdown(character).total;
}

const FLAT_INITIATIVE_FEATS: Readonly<Record<string, number>> = { 'alert-phb': 5 };

function featInitiativeBonus(character: Character): number {
  const ids = new Set(character.features.map((feature) => feature.featId));
  const flat = Object.entries(FLAT_INITIATIVE_FEATS).reduce(
    (sum, [id, bonus]) => sum + (ids.has(id) ? bonus : 0),
    0,
  );
  return flat + (ids.has('alert') ? proficiencyBonus(character) : 0);
}

function grantedInitiative(character: Character): number {
  return character.features.reduce((sum, { grants }) => {
    const grant = grants?.initiative;
    if (!grant) return sum;
    return (
      sum +
      (grant.ability ? characterModifier(character, grant.ability) : 0) +
      (grant.proficiency ? proficiencyBonus(character) : 0)
    );
  }, 0);
}

export function initiativeBonus(character: Character): number {
  const own =
    characterModifier(character, 'dex') +
    featInitiativeBonus(character) +
    grantedInitiative(character) +
    halfProficiencyBonus(character, ['checks']);
  return (character.initiativeOverride ?? own) + effectBonus(character, 'initiative');
}

export function knownMasteries(character: Character): ReadonlySet<string> | null {
  const lists = character.features.flatMap((feature) =>
    feature.grants?.masteries ? [feature.grants.masteries] : [],
  );
  return lists.length ? new Set(lists.flat()) : null;
}

const CLASSES_WITHOUT_MASTERY = new Set([
  'artificer',
  'bard',
  'cleric',
  'druid',
  'monk',
  'mystic',
  'sorcerer',
  'warlock',
  'wizard',
]);

export function hasMastery(character: Character, item: InventoryItem): boolean {
  const known = knownMasteries(character);
  if (known) return !item.itemId || known.has(item.itemId);
  return (
    character.features.some((feature) => feature.featId === 'weapon-master') ||
    [character, ...character.multiclass].some(
      ({ className }) =>
        !className.startsWith('hb-') &&
        !CLASSES_WITHOUT_MASTERY.has(
          className
            .trim()
            .toLowerCase()
            .replace(/-(?:phb|tce)$/, ''),
        ),
    )
  );
}

export interface CastingStats {
  name: string;
  ability: AbilityKey;
  dc: number;
  attack: number;
}

function castingStats(
  character: Character,
  ability: AbilityKey,
  name = '',
  classId = '',
): CastingStats {
  const base = proficiencyBonus(character) + characterModifier(character, ability);
  const allowed = (item: InventoryItem) =>
    !classId || !item.spellClasses || item.spellClasses.includes(classId);
  return {
    name,
    ability,
    dc: 8 + base + itemBonus(character, 'spellDc', allowed),
    attack:
      base +
      itemBonus(character, 'spellAttack', allowed) +
      effectBonus(character, 'attack', ability),
  };
}

export function castingSources(character: Character): CastingStats[] {
  const ability = character.spellcastingAbility;
  if (!ability) return [];
  const sources = character.casting ?? [];
  if (sources.length < 2 || !sources.some((source) => source.ability === ability))
    return [castingStats(character, ability)];
  return sources.map((source) =>
    castingStats(character, source.ability, source.name, source.classId),
  );
}

export function spellDcText(character: Character): string | null {
  const values = [...new Set(castingSources(character).map((source) => source.dc))];
  return values.length ? values.join(' / ') : null;
}

export function spellStats(character: Character, ability: AbilityKey): CastingStats {
  return castingStats(character, ability);
}

function mainCasting(character: Character): CastingStats | undefined {
  const sources = castingSources(character);
  return (
    sources.find((source) => source.ability === character.spellcastingAbility) ??
    sources[0]
  );
}

export function spellSaveDc(character: Character): number | null {
  return mainCasting(character)?.dc ?? null;
}

export function spellAttackBonus(character: Character): number | null {
  return mainCasting(character)?.attack ?? null;
}

export interface GrantedResistance {
  type: DamageType;
  source: string;
}

export function grantedResistances(character: Character): GrantedResistance[] {
  const found = new Map<DamageType, string>();
  for (const feature of character.features)
    for (const type of feature.grants?.resist ?? [])
      if (!found.has(type)) found.set(type, feature.name);
  return [...found].map(([type, source]) => ({ type, source }));
}

export const MAX_SPELL_LEVEL = 9;

export function getSpellSlot(character: Character, level: number): SpellSlotLevel {
  return (
    character.spellSlots.find((s) => s.level === level) ?? {
      level,
      longRestMax: 0,
      usedLongRest: 0,
      shortRestMax: 0,
      usedShortRest: 0,
    }
  );
}

export interface SlotPool {
  level: number;
  kind: 'long' | 'short';
  max: number;
  used: number;
  pact: boolean;
}

export function slotPools(character: Pick<Character, 'spellSlots'>): SlotPool[] {
  const slots = character.spellSlots.filter(
    (slot) => slot.level >= 1 && slot.level <= MAX_SPELL_LEVEL,
  );
  const mixed =
    slots.some((slot) => slot.longRestMax > 0) &&
    slots.some((slot) => slot.shortRestMax > 0);
  const pool = (kind: SlotPool['kind']) =>
    slots
      .map((slot) => ({
        level: slot.level,
        kind,
        max: kind === 'long' ? slot.longRestMax : slot.shortRestMax,
        used: kind === 'long' ? slot.usedLongRest : slot.usedShortRest,
        pact: mixed && kind === 'short',
      }))
      .filter((item) => item.max > 0)
      .sort((a, b) => a.level - b.level);
  return [...pool('long'), ...pool('short')];
}

export function setSpellSlot(
  slots: SpellSlotLevel[],
  level: number,
  patch: Partial<SpellSlotLevel>,
): SpellSlotLevel[] {
  const existing = slots.find((s) => s.level === level);
  const base: SpellSlotLevel = existing ?? {
    level,
    longRestMax: 0,
    usedLongRest: 0,
    shortRestMax: 0,
    usedShortRest: 0,
  };
  const next = { ...base, ...patch };
  return existing
    ? slots.map((s) => (s.level === level ? next : s))
    : [...slots, next].sort((a, b) => a.level - b.level);
}

export const LIMITS = {
  level: { min: 1, max: 20 },
  ability: { min: 1, max: 30 },
  hp: { min: 0, max: 9999 },
  speed: { min: 0, max: 999 },
  ac: { min: 0, max: 99 },
  quantity: { min: 0, max: 99999 },
  currency: { min: 0, max: 9999999 },
  spellLevel: { min: 0, max: 9 },
  slots: { min: 0, max: 20 },
  resource: { min: 1, max: 999 },
} as const;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

const NO_DEATH_SAVES: DeathSaves = { successes: 0, failures: 0 };

export function applyDamage(hp: HitPoints, amount: number): HitPoints {
  const value = Math.max(0, Math.floor(amount));
  const fromTemp = Math.min(hp.temp, value);
  const remaining = value - fromTemp;
  return {
    ...hp,
    temp: hp.temp - fromTemp,
    current: Math.max(0, hp.current - remaining),
  };
}

export function effectiveMaxHp(hp: HitPoints): number {
  return hp.max + (hp.maxBonus ?? 0) + (hp.featureBonus ?? 0);
}

export function withFeatureHp(
  hp: HitPoints,
  amount: number,
  sources: string[],
): HitPoints {
  const value = Math.max(0, Math.floor(amount));
  const rest = { ...hp };
  delete rest.featureBonus;
  delete rest.featureSources;
  const featureBonus = hp.featureBonus;
  const next: HitPoints =
    value > 0 ? { ...rest, featureBonus: value, featureSources: sources } : rest;
  const gained = Math.max(0, value - (featureBonus ?? 0));
  return {
    ...next,
    current: Math.max(0, Math.min(hp.current + gained, effectiveMaxHp(next))),
  };
}

export function setMaxHpBonus(hp: HitPoints, bonus: number): HitPoints {
  const value = Math.max(0, Math.floor(bonus));
  const { maxBonus, ...rest } = hp;
  const gained = Math.max(0, value - (maxBonus ?? 0));
  const next: HitPoints = value > 0 ? { ...rest, maxBonus: value } : rest;
  return { ...next, current: Math.min(hp.current + gained, effectiveMaxHp(next)) };
}

export function applyHealing(hp: HitPoints, amount: number): HitPoints {
  const value = Math.max(0, Math.floor(amount));
  return {
    ...hp,
    current: Math.max(hp.current, Math.min(effectiveMaxHp(hp), hp.current + value)),
  };
}

export function damageCharacter(
  character: Character,
  amount: number,
): Partial<Character> {
  const form = character.edition === '2014' ? activeForm(character) : undefined;
  if (form && form.hpCurrent > 0) {
    const value = Math.max(0, Math.floor(amount));
    const absorbed = applyDamage({ ...character.hp, current: form.hpCurrent }, value);
    const left = value - (character.hp.temp - absorbed.temp) - form.hpCurrent;
    const hurt = {
      hp: { ...character.hp, temp: absorbed.temp },
      companions: character.companions.map((companion) =>
        companion.id === form.id
          ? { ...companion, hpCurrent: absorbed.current }
          : companion,
      ),
      ...(absorbed.current === 0 ? { activeForm: null } : {}),
    };
    return left > 0
      ? { ...hurt, ...damageCharacter({ ...character, ...hurt }, left) }
      : hurt;
  }
  const before = character.hp;
  const hp = applyDamage(before, amount);
  const suffered = Math.max(0, Math.floor(amount)) - (before.temp - hp.temp);
  const excess = suffered - before.current;
  const deathSaves =
    hp.current > 0 || suffered <= 0
      ? undefined
      : excess >= effectiveMaxHp(before)
        ? { successes: 0, failures: 3 }
        : before.current <= 0
          ? {
              successes:
                character.deathSaves.successes >= 3 ? 0 : character.deathSaves.successes,
              failures: Math.min(3, character.deathSaves.failures + 1),
            }
          : undefined;
  return {
    hp,
    ...(deathSaves ? { deathSaves } : {}),
    ...(hp.current === 0 && character.concentration ? { concentration: '' } : {}),
    ...(hp.current === 0 && activeForm(character) ? { activeForm: null } : {}),
  };
}

export function deathSaveBonus(character: Character): number {
  return (
    itemBonus(character, 'save', (item) => !item.saveAbility) +
    featureSaveBonus(character) +
    effectBonus(character, 'save')
  );
}

export function concentrationDc(damage: number, edition?: Edition): number {
  const dc = Math.max(10, Math.floor(damage / 2));
  return edition === '2014' ? dc : Math.min(30, dc);
}

export function isIncapacitated(ids: readonly ConditionId[]): boolean {
  return ids.some((id) => INCAPACITATING.includes(id));
}

export function setConditions(
  character: Character,
  conditionIds: ConditionId[],
): Partial<Character> {
  const ordered = CONDITION_IDS.filter((id) => conditionIds.includes(id));
  return isIncapacitated(ordered) && character.concentration
    ? { conditionIds: ordered, concentration: '' }
    : { conditionIds: ordered };
}

export function attunedCount(character: Character): number {
  return character.inventory.filter((item) => item.attuned).length;
}

export function concentrationSpells(character: Character): string[] {
  return [
    ...new Set(
      character.spells
        .filter((spell) => spell.concentration && spell.name.trim())
        .map((spell) => spell.name.trim()),
    ),
  ].sort((a, b) => a.localeCompare(b));
}

export interface WeaponAttack {
  ability: AbilityKey;
  toHit: number;
  damage: string;
  critical: string;
  versatile?: { damage: string; critical: string };
  thrown?: { damage: string; critical: string };
  sources?: string[];
  damageType?: DamageType;
}

const THROWN_DAMAGE = 2;

function withModifier(dice: string, modifier: number): string {
  return modifier === 0 ? dice : `${dice}${formatModifier(modifier)}`;
}

function criticalDice(dice: string): string {
  return dice.replace(
    /(\d*)d(\d+)/gi,
    (_, count: string, sides: string) => `${(Number(count) || 1) * 2}d${sides}`,
  );
}

function martialArts(character: Character): UnarmedGrant | undefined {
  if (wornArmor(character) || heldShield(character)) return undefined;
  return character.features.find((feature) => feature.grants?.unarmed?.monk)?.grants
    ?.unarmed;
}

function isMonkWeapon(weapon: WeaponStats, edition: Edition): boolean {
  if (weapon.ranged || !weapon.category) return false;
  if (edition === '2024') return weapon.category === 'simple' || weaponCode(weapon, 'L');
  return (
    weapon.category === 'simple' && !weaponCode(weapon, 'H') && !weaponCode(weapon, '2H')
  );
}

function dieAverage(dice: string): number {
  return hitDicePools(dice).reduce(
    (sum, pool) => sum + (pool.count * (pool.size + 1)) / 2,
    0,
  );
}

export function weaponAttack(
  character: Character,
  weapon: WeaponStats,
  bonuses: ItemBonuses = {},
): WeaponAttack {
  const str = characterModifier(character, 'str');
  const dex = characterModifier(character, 'dex');
  const monk = martialArts(character);
  const monkWeapon = monk?.monk && isMonkWeapon(weapon, monk.monk) ? monk : undefined;
  const ability: AbilityKey =
    weapon.ability !== 'auto'
      ? weapon.ability
      : weapon.finesse || monkWeapon
        ? dex > str || (weapon.ranged && dex === str)
          ? 'dex'
          : 'str'
        : weapon.ranged
          ? 'dex'
          : 'str';
  const modifier = characterModifier(character, ability);
  const base = weapon.damage.trim().replace(/\s+/g, '') || '1';
  const own = (dice: string) =>
    monkWeapon && dieAverage(dice) < (monkWeapon.die + 1) / 2
      ? `1d${monkWeapon.die}`
      : dice;
  const extra = effectDice(character, 'damage', ability);
  const archery = weapon.ranged ? ownedFeature(character, 'archery') : undefined;
  const dueling =
    !weapon.ranged && !weaponCode(weapon, '2H') && !pairedWeapons(character)
      ? ownedFeature(character, 'dueling')
      : undefined;
  const heavy = weaponCode(weapon, 'H')
    ? ownedFeature(character, 'greatWeaponMaster')
    : undefined;
  const thrower = weaponCode(weapon, 'T')
    ? ownedFeature(character, 'thrownWeapons')
    : undefined;
  const flat =
    modifier +
    (bonuses.damage ?? 0) +
    effectBonus(character, 'damage', ability) +
    (heavy ? proficiencyBonus(character) : 0) +
    (thrower && weapon.ranged ? THROWN_DAMAGE : 0);
  const held = flat + (dueling ? 2 : 0);
  const rolled = (dice: string, bonus: number) => ({
    damage: withModifier(dice + extra, bonus),
    critical: withModifier(criticalDice(dice + extra), bonus),
  });
  const sources = [archery, dueling, heavy, weapon.ranged ? thrower : undefined].flatMap(
    (feature) => (feature ? [feature.name] : []),
  );
  return {
    ability,
    toHit:
      modifier +
      (weapon.proficient ? proficiencyBonus(character) : 0) +
      (bonuses.attack ?? 0) +
      (archery ? 2 : 0) +
      effectBonus(character, 'attack', ability),
    ...rolled(own(base), held),
    ...(weapon.versatile ? { versatile: rolled(own(weapon.versatile), flat) } : {}),
    ...(thrower && !weapon.ranged
      ? { thrown: rolled(own(base), held + THROWN_DAMAGE) }
      : {}),
    ...(sources.length ? { sources } : {}),
  };
}

export function unarmedStrike(character: Character): WeaponAttack {
  const monk = martialArts(character);
  const natural = character.features.find(
    (feature) => feature.grants?.unarmed && !feature.grants.unarmed.monk,
  )?.grants?.unarmed;
  const freeHands =
    !heldShield(character) &&
    !character.inventory.some((item) => item.equipped && item.weapon);
  const die = Math.max(
    monk?.die ?? 0,
    natural?.die ?? 0,
    ownedFeature(character, 'tavernBrawler') ? 4 : 0,
    ownedFeature(character, 'unarmedFighting') ? (freeHands ? 8 : 6) : 0,
  );
  const str = characterModifier(character, 'str');
  const dex = characterModifier(character, 'dex');
  const ability = monk && dex > str ? 'dex' : 'str';
  const modifier = ability === 'dex' ? dex : str;
  const magic = itemBonus(character, 'unarmed');
  const bonus = modifier + magic + effectBonus(character, 'damage', ability);
  const extra = effectDice(character, 'damage', ability);
  const flat = String(Math.max(0, 1 + bonus));
  return {
    ability,
    toHit:
      modifier +
      proficiencyBonus(character) +
      magic +
      effectBonus(character, 'attack', ability),
    damage: die ? withModifier(`1d${die}${extra}`, bonus) : `${flat}${extra}`,
    critical: die
      ? withModifier(criticalDice(`1d${die}${extra}`), bonus)
      : `${flat}${criticalDice(extra)}`,
    ...(natural?.damageType ? { damageType: natural.damageType } : {}),
  };
}

function containerChain(
  items: Map<string, InventoryItem>,
  item: InventoryItem,
): InventoryItem[] {
  const chain: InventoryItem[] = [];
  let current = item.containerId ? items.get(item.containerId) : undefined;
  while (current && !chain.includes(current) && current !== item) {
    chain.push(current);
    current = current.containerId ? items.get(current.containerId) : undefined;
  }
  return chain;
}

export function parentContainer(
  character: Character,
  item: InventoryItem,
): InventoryItem | undefined {
  const parent = item.containerId
    ? character.inventory.find(
        (entry) => entry.id === item.containerId && entry.container,
      )
    : undefined;
  if (!parent || parent === item) return undefined;
  const items = new Map(character.inventory.map((entry) => [entry.id, entry]));
  return containerChain(items, parent).includes(item) ? undefined : parent;
}

export const COINS_PER_POUND = 50;

export function coinWeight(character: Character): number {
  return (
    Object.values(character.currency).reduce((sum, count) => sum + count, 0) /
    COINS_PER_POUND
  );
}

export function carriedWeight(character: Character): number {
  const items = new Map(character.inventory.map((item) => [item.id, item]));
  const itemsWeight = character.inventory.reduce((sum, item) => {
    if (!item.weight) return sum;
    const hidden = containerChain(items, item).some(
      (parent) => parent.container && parent.weightless,
    );
    return hidden ? sum : sum + item.weight * item.quantity;
  }, 0);
  return Math.round((itemsWeight + coinWeight(character)) * 100) / 100;
}

export function carryingCapacity(character: Character): number {
  const powerful = character.features.some((feature) => feature.grants?.powerful);
  return abilityScore(character, 'str') * 15 * (powerful ? 2 : 1);
}

export interface Recharged {
  name: string;
  regained: number;
}

export function rechargeItems(
  inventory: InventoryItem[],
  kinds: ChargeReset[],
  roll?: (expression: string) => number | null,
): { inventory: InventoryItem[]; recharged: Recharged[] } {
  const recharged: Recharged[] = [];
  const next = inventory.map((item) => {
    const charges = item.charges;
    if (!charges || charges.used === 0 || !kinds.includes(charges.reset)) return item;
    const amount = charges.regain && roll ? roll(charges.regain) : null;
    const used = amount === null ? 0 : Math.max(0, charges.used - Math.max(0, amount));
    recharged.push({ name: item.name, regained: charges.used - used });
    return { ...item, charges: { ...charges, used } };
  });
  return { inventory: next, recharged };
}

function recoverResources(resources: Resource[], kinds: ResourceReset[]): Resource[] {
  return resources.map((resource) =>
    kinds.includes(resource.reset) ? { ...resource, used: 0 } : resource,
  );
}

export function healCharacter(character: Character, amount: number): Partial<Character> {
  const hp = applyHealing(character.hp, amount);
  return hp.current > 0 ? { hp, deathSaves: NO_DEATH_SAVES } : { hp };
}

export type DeathSaveResult = 'success' | 'failure' | 'critical' | 'fumble';

export function deathSaveResult(roll: number, total = roll): DeathSaveResult {
  if (roll >= 20) return 'critical';
  if (roll <= 1) return 'fumble';
  return total >= 10 ? 'success' : 'failure';
}

export function applyDeathSave(
  character: Character,
  result: DeathSaveResult,
): Partial<Character> {
  if (result === 'critical') {
    return { hp: { ...character.hp, current: 1 }, deathSaves: NO_DEATH_SAVES };
  }
  const { successes, failures } = character.deathSaves;
  if (result === 'success') {
    return { deathSaves: { failures, successes: Math.min(3, successes + 1) } };
  }
  return {
    deathSaves: {
      successes,
      failures: Math.min(3, failures + (result === 'fumble' ? 2 : 1)),
    },
  };
}

export function multiclassLevels(character: Pick<Character, 'multiclass'>): number {
  return character.multiclass.reduce((sum, entry) => sum + entry.level, 0);
}

export function classLevel(character: Pick<Character, 'level' | 'multiclass'>): number {
  return Math.max(1, character.level - multiclassLevels(character));
}

export interface HitDiePool {
  count: number;
  size: number;
}

export function hitDicePools(hitDice: string): HitDiePool[] {
  return [...hitDice.matchAll(/(\d*)\s*d\s*(\d+)/gi)].flatMap((match) => {
    const size = Number(match[2]);
    return size > 0 ? [{ count: Number(match[1]) || 1, size }] : [];
  });
}

export function hitDiceText(pools: readonly HitDiePool[]): string {
  const merged = new Map<number, number>();
  for (const pool of pools)
    merged.set(pool.size, (merged.get(pool.size) ?? 0) + pool.count);
  return [...merged].map(([size, count]) => `${count}d${size}`).join(' + ');
}

export function hitDieSize(character: Character): number | null {
  const sizes = hitDicePools(character.hitDice).map((pool) => pool.size);
  return sizes.length ? Math.max(...sizes) : null;
}

export function hitDiceRemaining(character: Character): number {
  return Math.max(0, character.level - character.hitDiceUsed);
}

export function spendHitDie(character: Character, rolled: number): Partial<Character> {
  return {
    ...healCharacter(character, Math.max(0, rolled)),
    hitDiceUsed: Math.min(character.level, character.hitDiceUsed + 1),
  };
}

export function shortRest(character: Character): Partial<Character> {
  return {
    spellSlots: character.spellSlots.map((slot) => ({ ...slot, usedShortRest: 0 })),
    resources: recoverResources(character.resources, ['short']).map((resource) =>
      resource.reset === 'oneShort'
        ? { ...resource, used: Math.max(0, resource.used - 1) }
        : resource,
    ),
    inventory: rechargeItems(character.inventory, ['short']).inventory,
  };
}

export function longRestHitDice(character: Character): number {
  return character.edition === '2014'
    ? Math.min(character.hitDiceUsed, Math.max(1, Math.floor(character.level / 2)))
    : character.hitDiceUsed;
}

export function averageHitPoints(character: Character): number | null {
  const pools = hitDicePools(character.hitDice);
  if (!pools.length) return null;
  const con = abilityModifier(character.abilities.con);
  const dice = pools.flatMap((pool) =>
    Array.from({ length: pool.count }, () => pool.size),
  );
  while (dice.length < character.level) dice.push(dice[dice.length - 1]!);
  return dice
    .slice(0, character.level)
    .reduce(
      (total, die, index) => total + Math.max(1, (index === 0 ? die : die / 2 + 1) + con),
      0,
    );
}

export function classHitDice(
  character: Pick<Character, 'className' | 'level' | 'multiclass' | 'hitDice'>,
  dieOf: (className: string) => number,
): string {
  const own = dieOf(character.className) || hitDicePools(character.hitDice)[0]?.size || 0;
  return hitDiceText(
    [
      { count: classLevel(character), size: own },
      ...character.multiclass.map((entry) => ({
        count: entry.level,
        size: dieOf(entry.className),
      })),
    ].filter((pool) => pool.size > 0),
  );
}

export function recalculatedHp(before: Character, after: Character): HitPoints {
  const { hp } = before;
  const target = averageHitPoints(after);
  if (target === null) return hp;
  const reset = hp.max === 0 || (after.level === 1 && before.level > 1);
  const max = reset
    ? target
    : Math.max(1, hp.max + target - (averageHitPoints(before) ?? target));
  const next = { ...hp, max };
  return {
    ...next,
    current: Math.min(hp.current + Math.max(0, max - hp.max), effectiveMaxHp(next)),
  };
}

export function abilitiesPatch(
  character: Character,
  abilities: Character['abilities'],
): Partial<Character> {
  return { abilities, hp: recalculatedHp(character, { ...character, abilities }) };
}

export function longRest(character: Character): Partial<Character> {
  return {
    hp: { ...character.hp, current: effectiveMaxHp(character.hp), temp: 0 },
    deathSaves: NO_DEATH_SAVES,
    hitDiceUsed: character.hitDiceUsed - longRestHitDice(character),
    spellSlots: character.spellSlots.map((slot) => ({
      ...slot,
      usedShortRest: 0,
      usedLongRest: 0,
    })),
    resources: recoverResources(character.resources, ['short', 'oneShort', 'long']),
    inventory: rechargeItems(character.inventory, ['short', 'long']).inventory,
    exhaustion: Math.max(0, character.exhaustion - 1),
  };
}
