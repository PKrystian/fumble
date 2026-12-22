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
  if (value.includes('light armor') || value.includes('lekka zbroja')) return 'light';
  if (
    value.includes('medium armor') ||
    value.includes('średnia zbroja') ||
    value.includes('średni pancerz')
  ) {
    return 'medium';
  }
  if (value.includes('heavy armor') || value.includes('ciężka zbroja')) return 'heavy';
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

export const BONUS_KEYS = ['ac', 'attack', 'damage', 'save'] as const;

export type BonusKey = (typeof BONUS_KEYS)[number];

export type ItemBonuses = Partial<Record<BonusKey, number>>;

export const WEAPON_ABILITIES = ['auto', 'str', 'dex'] as const;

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
}

export interface InventoryItem extends NamedItem {
  quantity: number;

  itemId?: string;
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
}

export interface ActiveEffect {
  id: string;
  name: string;
  active: boolean;
  concentration: boolean;
  modifiers: EffectModifier[];
}

export const RESOURCE_RESETS = ['short', 'long', 'none'] as const;

export type ResourceReset = (typeof RESOURCE_RESETS)[number];

export interface Resource {
  id: string;
  name: string;
  max: number;
  used: number;
  reset: ResourceReset;
}

export interface UnarmoredDefense {
  base: number;
  abilities: AbilityKey[];
  allowShield: boolean;
  source: string;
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

export interface FeatureGrants {
  cantrips?: number;
  skillAbility?: SkillAbilityGrant;
  armor?: GrantArmor[];
  weapons?: GrantWeapon[];
  weaponNames?: string[];
  tools?: string[];
}

export interface FeatureItem extends NamedItem {
  source: string;

  auto?: boolean;
  grants?: FeatureGrants;
  featId?: string;
  boonId?: string;
  optionId?: string;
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

export function combineRolls(a: EffectRoll, b: EffectRoll): EffectRoll {
  if (a === 'normal') return b;
  if (b === 'normal' || a === b) return a;
  return 'normal';
}

export function walkingSpeed(character: Character): number {
  return Math.max(0, character.speed.walk + effectBonus(character, 'speed'));
}

export function abilityCheckBonus(character: Character, ability: AbilityKey): number {
  return (
    abilityModifier(character.abilities[ability]) +
    effectBonus(character, 'check', ability)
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

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function formatModifier(mod: number): string {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export function proficiencyBonus(character: Character): number {
  return character.proficiencyBonusOverride ?? Math.ceil(character.level / 4) + 1;
}

export function isActiveItem(item: InventoryItem): boolean {
  return Boolean(item.equipped) && (!item.attunement || Boolean(item.attuned));
}

export function itemBonus(character: Character, key: BonusKey): number {
  return character.inventory
    .filter(isActiveItem)
    .reduce((sum, item) => sum + (item.bonuses?.[key] ?? 0), 0);
}

export function savingThrowBonus(character: Character, ability: AbilityKey): number {
  const base = abilityModifier(character.abilities[ability]);
  const proficient = character.savingThrowProficiencies.includes(ability);
  return (
    base +
    (proficient ? proficiencyBonus(character) : 0) +
    itemBonus(character, 'save') +
    effectBonus(character, 'save', ability)
  );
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
    return sum + Math.max(1, abilityModifier(character.abilities[grant.ability]));
  }, 0);
}

export function skillBonus(character: Character, skill: Skill): number {
  const base =
    abilityCheckBonus(character, skill.ability) + skillGrantBonus(character, skill.id);
  const pb = proficiencyBonus(character);
  if (character.skillExpertise.includes(skill.id)) return base + pb * 2;
  if (character.skillProficiencies.includes(skill.id)) return base + pb;
  return base;
}

export function passiveScore(character: Character, skillId: string): number {
  const skill = SKILLS.find((s) => s.id === skillId);
  if (!skill) return 10;
  return 10 + skillBonus(character, skill);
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

export function armorClassBreakdown(
  character: Character,
  labels: ArmorClassLabels = DEFAULT_AC_LABELS,
): ArmorClassBreakdown {
  const effects = activeEffects(character).flatMap((effect) => {
    const bonus = effect.modifiers
      .filter((modifier) => modifier.target === 'ac')
      .reduce((sum, modifier) => sum + modifier.bonus, 0);
    return bonus ? [{ name: effect.name, bonus }] : [];
  });
  const effectTotal = effects.reduce((sum, effect) => sum + effect.bonus, 0);
  const effectParts = effects.map(
    (effect) => `${effect.name} ${formatModifier(effect.bonus)}`,
  );
  if (character.acOverride !== null) {
    return {
      total: character.acOverride + effectTotal,
      parts: ['manual', ...effectParts],
      manual: true,
    };
  }

  const dex = abilityModifier(character.abilities.dex);
  const equipped = character.inventory.filter((i) => i.equipped && i.armorType);
  const armor = equipped.find((i) => i.armorType && i.armorType !== 'shield');
  const shield = equipped.find((i) => i.armorType === 'shield');

  const parts: string[] = [];
  let total: number;

  if (armor?.armorType && armor.armorType !== 'shield') {
    const base = armor.baseAc ?? 10;
    const cap = DEX_CAP[armor.armorType];
    const dexBonus = cap === null ? dex : Math.min(dex, cap);
    total = base + dexBonus;
    parts.push(`${armor.name} ${base}`);
    if (dexBonus !== 0)
      parts.push(`${labels.abilityAbbr('dex')} ${formatModifier(dexBonus)}`);
  } else if (character.unarmoredDefense) {
    const { base, abilities } = character.unarmoredDefense;
    total = base;
    parts.push(`${character.unarmoredDefense.source} ${base}`);
    for (const key of abilities) {
      const mod = abilityModifier(character.abilities[key]);
      total += mod;
      parts.push(`${labels.abilityAbbr(key)} ${formatModifier(mod)}`);
    }
  } else {
    total = 10 + dex;
    parts.push(`${labels.base} 10`);
    if (dex !== 0) parts.push(`${labels.abilityAbbr('dex')} ${formatModifier(dex)}`);
  }

  const shieldAllowed =
    armor || !character.unarmoredDefense || character.unarmoredDefense.allowShield;
  if (shield && shieldAllowed) {
    const bonus = shield.baseAc ?? 2;
    total += bonus;
    parts.push(`${shield.name} ${formatModifier(bonus)}`);
  }

  for (const item of character.inventory) {
    const bonus = item.bonuses?.ac;
    if (!bonus || !isActiveItem(item)) continue;
    if (item.armorType === 'shield' && !(shield === item && shieldAllowed)) continue;
    if (item.armorType && item.armorType !== 'shield' && item !== armor) continue;
    total += bonus;
    parts.push(`${item.name} ${formatModifier(bonus)}`);
  }

  return { total: total + effectTotal, parts: [...parts, ...effectParts], manual: false };
}

export function armorClass(character: Character): number {
  return armorClassBreakdown(character).total;
}

export function initiativeBonus(character: Character): number {
  return (
    (character.initiativeOverride ?? abilityModifier(character.abilities.dex)) +
    effectBonus(character, 'initiative')
  );
}

export function spellSaveDc(character: Character): number | null {
  if (!character.spellcastingAbility) return null;
  return (
    8 +
    proficiencyBonus(character) +
    abilityModifier(character.abilities[character.spellcastingAbility])
  );
}

export function spellAttackBonus(character: Character): number | null {
  if (!character.spellcastingAbility) return null;
  return (
    proficiencyBonus(character) +
    abilityModifier(character.abilities[character.spellcastingAbility]) +
    effectBonus(character, 'attack', character.spellcastingAbility)
  );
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
  resource: { min: 1, max: 99 },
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
  const hp = applyDamage(character.hp, amount);
  return hp.current === 0 && character.concentration ? { hp, concentration: '' } : { hp };
}

export function concentrationDc(damage: number): number {
  return Math.min(30, Math.max(10, Math.floor(damage / 2)));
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
  ability: 'str' | 'dex';
  toHit: number;
  damage: string;
  critical: string;
}

function withModifier(dice: string, modifier: number): string {
  return modifier === 0 ? dice : `${dice}${formatModifier(modifier)}`;
}

export function weaponAttack(
  character: Character,
  weapon: WeaponStats,
  bonuses: ItemBonuses = {},
): WeaponAttack {
  const str = abilityModifier(character.abilities.str);
  const dex = abilityModifier(character.abilities.dex);
  const ability: 'str' | 'dex' =
    weapon.ability !== 'auto'
      ? weapon.ability
      : weapon.ranged || (weapon.finesse && dex > str)
        ? 'dex'
        : 'str';
  const modifier = ability === 'str' ? str : dex;
  const dice =
    (weapon.damage.trim().replace(/\s+/g, '') || '1') +
    effectDice(character, 'damage', ability);
  const damageBonus =
    modifier + (bonuses.damage ?? 0) + effectBonus(character, 'damage', ability);
  return {
    ability,
    toHit:
      modifier +
      (weapon.proficient ? proficiencyBonus(character) : 0) +
      (bonuses.attack ?? 0) +
      effectBonus(character, 'attack', ability),
    damage: withModifier(dice, damageBonus),
    critical: withModifier(
      dice.replace(
        /(\d*)d(\d+)/gi,
        (_, count: string, sides: string) => `${(Number(count) || 1) * 2}d${sides}`,
      ),
      damageBonus,
    ),
  };
}

export function unarmedStrike(character: Character): WeaponAttack {
  const modifier = abilityModifier(character.abilities.str);
  const flat = String(
    Math.max(0, 1 + modifier + effectBonus(character, 'damage', 'str')),
  );
  const dice = effectDice(character, 'damage', 'str');
  return {
    ability: 'str',
    toHit:
      modifier + proficiencyBonus(character) + effectBonus(character, 'attack', 'str'),
    damage: `${flat}${dice}`,
    critical: `${flat}${dice.replace(
      /(\d*)d(\d+)/gi,
      (_, count: string, sides: string) => `${(Number(count) || 1) * 2}d${sides}`,
    )}`,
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
  return character.abilities.str * 15;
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

export function deathSaveResult(roll: number): DeathSaveResult {
  if (roll >= 20) return 'critical';
  if (roll <= 1) return 'fumble';
  return roll >= 10 ? 'success' : 'failure';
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
    resources: recoverResources(character.resources, ['short']),
    inventory: rechargeItems(character.inventory, ['short']).inventory,
  };
}

export function longRestHitDice(character: Character): number {
  return character.hitDiceUsed;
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
    resources: recoverResources(character.resources, ['short', 'long']),
    inventory: rechargeItems(character.inventory, ['short', 'long']).inventory,
    exhaustion: Math.max(0, character.exhaustion - 1),
  };
}
