import {
  ABILITY_KEYS,
  ACCENTS,
  BONUS_CONDITIONS,
  BONUS_KEYS,
  COMPANION_KINDS,
  CHARGE_RESETS,
  DAMAGE_TYPES,
  DOWNTIME_KINDS,
  EDITIONS,
  CONDITION_IDS,
  EFFECT_BONUS_MAX,
  EFFECT_DICE_PATTERN,
  EFFECT_LIMIT,
  EFFECT_MODIFIER_LIMIT,
  EFFECT_NAME_MAX,
  EFFECT_ROLLS,
  EFFECT_TARGETS,
  FORM_ABILITIES,
  GRANT_ARMOR,
  GRANT_WEAPONS,
  HALF_PROFICIENCY,
  MAX_GRANTED_CANTRIPS,
  WEAPON_ABILITIES,
  LEGACY_SYNC,
  RESOURCE_RESETS,
  SPEED_CONDITIONS,
  SYNCED_FIELDS,
  TOOL_CHOICE_SOURCES,
  createCharacter,
  xpForLevel,
  uid,
  type Character,
} from './model';
import { isFolder, isTagList } from './organize';

export const CHARACTERS_KEY = 'fumble-characters';
export const CHARACTER_VERSION = 3;
export const CHARACTER_FILE_APP = 'fumble-characters';
export const MAX_CHARACTER_FILE_BYTES = 200 * 1024 * 1024;

export interface CharacterCollection {
  characters: Record<string, Character>;
  order: string[];
}

type Check = (value: unknown) => boolean;

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const text: Check = (value) => typeof value === 'string';
const number: Check = (value) => typeof value === 'number' && Number.isFinite(value);
const boolean: Check = (value) => typeof value === 'boolean';
const optional =
  (check: Check): Check =>
  (value) =>
    value === undefined || check(value);
const nullable =
  (check: Check): Check =>
  (value) =>
    value === null || check(value);
const list =
  (check: Check): Check =>
  (value) =>
    Array.isArray(value) && value.every(check);
const oneOf =
  (...values: string[]): Check =>
  (value) =>
    typeof value === 'string' && values.includes(value);
const shape =
  (fields: Record<string, Check>): Check =>
  (value) =>
    isObject(value) && Object.entries(fields).every(([key, check]) => check(value[key]));

const ability = oneOf(...ABILITY_KEYS);
const named = { id: text, name: text, notes: text };
const damageType = oneOf(...DAMAGE_TYPES);
const edition = oneOf(...EDITIONS);
const featureGrants: Check = shape({
  unarmed: optional(
    shape({
      die: number,
      dex: optional(boolean),
      monk: optional(edition),
      damageType: optional(damageType),
    }),
  ),
  resist: optional(list(damageType)),
  sturdy: optional(boolean),
  powerful: optional(boolean),
  initiative: optional(
    shape({ ability: optional(ability), proficiency: optional(boolean) }),
  ),
  saves: optional(list(ability)),
  saveAbility: optional(ability),
  speed: optional(
    shape({
      bonus: optional(number),
      climb: optional(boolean),
      swim: optional(boolean),
      when: optional(oneOf(...SPEED_CONDITIONS)),
    }),
  ),
  acBonus: optional(number),
  saveBonus: optional(number),
  cantrips: optional(
    (value) =>
      Number.isInteger(value) &&
      (value as number) >= 0 &&
      (value as number) <= MAX_GRANTED_CANTRIPS,
  ),
  skillAbility: optional(shape({ ability, skills: list(text) })),
  armor: optional(list(oneOf(...GRANT_ARMOR))),
  weapons: optional(list(oneOf(...GRANT_WEAPONS))),
  weaponNames: optional(list(text)),
  tools: optional(list(text)),
  toolChoice: optional(oneOf(...TOOL_CHOICE_SOURCES)),
  masteries: optional(list(text)),
  walkSpeed: optional(number),
  halfProficiency: optional(oneOf(...HALF_PROFICIENCY)),
});

const inventoryItem: Check = shape({
  ...named,
  quantity: number,
  itemId: optional(text),
  baseItemId: optional(text),
  armorType: optional(oneOf('light', 'medium', 'heavy', 'shield')),
  baseAc: optional(number),
  equipped: optional(boolean),
  attunement: optional(boolean),
  attuned: optional(boolean),
  weight: optional(number),
  containerId: optional(text),
  container: optional(boolean),
  weightless: optional(boolean),
  consumable: optional(boolean),
  charges: optional(
    shape({
      max: number,
      used: number,
      reset: oneOf(...CHARGE_RESETS),
      regain: optional(text),
    }),
  ),
  bonuses: optional(
    shape(Object.fromEntries(BONUS_KEYS.map((key) => [key, optional(number)]))),
  ),
  bonusWhen: optional(oneOf(...BONUS_CONDITIONS)),
  saveAbility: optional(ability),
  spellClasses: optional(list(text)),
  abilityBonuses: optional(
    list(shape({ ability, value: number, set: optional(boolean) })),
  ),
  strength: optional(number),
  stealth: optional(boolean),
  rules: optional(number),
  weapon: optional(
    shape({
      damage: text,
      damageType: text,
      ability: oneOf(...WEAPON_ABILITIES),
      ranged: boolean,
      finesse: boolean,
      proficient: boolean,
      range: text,
      properties: text,
      mastery: text,
      versatile: optional(text),
      codes: optional(list(text)),
      category: optional(oneOf('simple', 'martial')),
    }),
  ),
});

const effectModifier: Check = shape({
  target: oneOf(...EFFECT_TARGETS),
  scope: oneOf(...ABILITY_KEYS, 'all'),
  bonus: (value) =>
    Number.isSafeInteger(value) && Math.abs(value as number) <= EFFECT_BONUS_MAX,
  dice: (value) =>
    typeof value === 'string' && (value === '' || EFFECT_DICE_PATTERN.test(value)),
  roll: oneOf(...EFFECT_ROLLS),
  unarmored: optional(boolean),
});

const effect: Check = shape({
  id: text,
  name: (value) =>
    typeof value === 'string' && value.trim() !== '' && value.length <= EFFECT_NAME_MAX,
  active: boolean,
  concentration: boolean,
  modifiers: (value) =>
    list(effectModifier)(value) && (value as unknown[]).length <= EFFECT_MODIFIER_LIMIT,
});

export function isInventoryItem(value: unknown): boolean {
  return inventoryItem(value);
}

const characterFields: Record<string, Check> = {
  id: text,
  name: text,
  className: text,
  subclass: text,
  level: number,
  multiclass: list(shape({ id: text, className: text, subclass: text, level: number })),
  species: text,
  background: text,
  portrait: text,
  accent: optional(oneOf(...ACCENTS)),
  backdrop: optional(text),
  role: optional(oneOf('party', 'dm')),
  folder: isFolder,
  tags: isTagList,
  abilities: shape(Object.fromEntries(ABILITY_KEYS.map((key) => [key, number]))),
  savingThrowProficiencies: list(ability),
  skillProficiencies: list(text),
  skillExpertise: list(text),
  proficiencyBonusOverride: nullable(number),
  ac: number,
  acOverride: nullable(number),
  unarmoredDefense: nullable(
    shape({
      base: number,
      abilities: list(ability),
      allowShield: boolean,
      source: text,
      overArmor: optional(boolean),
    }),
  ),
  initiativeOverride: nullable(number),
  speed: shape({ walk: number, swim: number, climb: number, fly: number }),
  hp: shape({
    current: number,
    max: number,
    temp: number,
    maxBonus: optional(number),
    featureBonus: optional(number),
    featureSources: optional(list(text)),
  }),
  hitDice: text,
  hitDiceUsed: number,
  deathSaves: shape({ successes: number, failures: number }),
  inspiration: boolean,
  xp: (value) => Number.isSafeInteger(value) && (value as number) >= 0,
  spellcastingAbility: nullable(ability),
  casting: optional(list(shape({ name: text, ability, classId: text }))),
  edition: optional(edition),
  spellSlots: list(
    shape({
      level: number,
      longRestMax: number,
      usedLongRest: number,
      shortRestMax: number,
      usedShortRest: number,
    }),
  ),
  spells: list(
    shape({
      id: text,
      name: text,
      level: number,
      prepared: boolean,
      auto: optional(boolean),
      source: optional(text),
      spellId: optional(text),
      concentration: optional(boolean),
      bookSpell: optional(boolean),
      extra: optional(boolean),
      ability: optional(ability),
    }),
  ),
  spellbookId: optional(text),
  autoSyncFeatures: boolean,
  syncSignature: text,
  manualFields: list(oneOf(...SYNCED_FIELDS)),
  currency: shape({ cp: number, sp: number, ep: number, gp: number, pp: number }),
  actions: list(shape(named)),
  inventory: list(inventoryItem),
  features: list(
    shape({
      ...named,
      source: text,
      auto: optional(boolean),
      featId: optional(text),
      boonId: optional(text),
      optionId: optional(text),
      optionalFeatureId: optional(text),
      grants: optional(featureGrants),
    }),
  ),
  weaponProficiencies: text,
  armorProficiencies: text,
  toolProficiencies: text,
  languages: text,
  defenses: text,
  conditions: text,
  conditionIds: list(oneOf(...CONDITION_IDS)),
  exhaustion: number,
  concentration: text,
  effects: (value) => list(effect)(value) && (value as unknown[]).length <= EFFECT_LIMIT,
  resources: list(
    shape({
      id: text,
      name: text,
      max: number,
      used: number,
      reset: oneOf(...RESOURCE_RESETS),
      key: optional(text),
    }),
  ),
  companions: list(
    shape({
      ...named,
      kind: oneOf(...COMPANION_KINDS),
      monsterId: text,
      ac: nullable(number),
      hpCurrent: number,
      hpMax: number,
      speed: text,
      initiativeBonus: nullable(number),
      abilities: optional(
        shape(Object.fromEntries(FORM_ABILITIES.map((key) => [key, optional(number)]))),
      ),
    }),
  ),
  activeForm: nullable(text),
  downtime: list(
    shape({
      ...named,
      kind: oneOf(...DOWNTIME_KINDS),
      days: number,
      done: number,
      cost: number,
      itemId: optional(text),
      added: optional(boolean),
    }),
  ),
  notes: text,
  contentLocale: optional(text),
  circleLand: optional(text),
  optionalFeatures: optional(
    (value) => isObject(value) && Object.values(value).every(boolean),
  ),
  ownNames: optional((value) => isObject(value) && Object.values(value).every(text)),
  createdAt: number,
  updatedAt: number,
};

const isCharacter = shape(characterFields);

export function readCharacter(value: unknown): Character | null {
  if (!isObject(value) || typeof value.id !== 'string' || !value.id.trim()) return null;
  const defaults = createCharacter(typeof value.name === 'string' ? value.name : '');
  const merged: Record<string, unknown> = {
    ...defaults,
    syncSignature: LEGACY_SYNC,
    createdAt: defaults.createdAt,
    updatedAt: defaults.updatedAt,
  };
  for (const [key, item] of Object.entries(value)) {
    if (item !== undefined && Object.hasOwn(characterFields, key)) merged[key] = item;
  }
  if (value.xp === undefined && typeof merged.level === 'number') {
    merged.xp = xpForLevel(merged.level);
  }
  return isCharacter(merged) ? (merged as unknown as Character) : null;
}

export function isStoredCharacter(value: unknown): boolean {
  return readCharacter(value) !== null;
}

export function readCharacterCollection(value: unknown): CharacterCollection | null {
  if (!isObject(value)) return null;
  const state = isObject(value.state) ? value.state : null;
  const version = value.version ?? 0;
  if (!state || typeof version !== 'number' || !Number.isInteger(version)) return null;
  if (version < 0 || version > CHARACTER_VERSION) return null;
  if (Object.keys(state).some((key) => key !== 'characters' && key !== 'order'))
    return null;
  const rawCharacters = state.characters ?? {};
  const rawOrder = state.order ?? [];
  if (!isObject(rawCharacters) || !list(text)(rawOrder)) return null;
  const characters: Record<string, Character> = {};
  for (const [key, item] of Object.entries(rawCharacters)) {
    const character = readCharacter(item);
    if (!character || character.id !== key) return null;
    characters[key] = character;
  }
  const order = [...new Set(rawOrder as string[])].filter((id) => characters[id]);
  for (const id of Object.keys(characters)) if (!order.includes(id)) order.push(id);
  return { characters, order };
}

export function parseStoredCharacters(raw: string): CharacterCollection | null {
  try {
    return readCharacterCollection(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function serializeCharacters({ characters, order }: CharacterCollection): string {
  return JSON.stringify({ state: { characters, order }, version: CHARACTER_VERSION });
}

export function emptyCharacters(): CharacterCollection {
  return { characters: {}, order: [] };
}

export interface CharacterFile {
  kind: 'character' | 'collection' | 'backup';
  characters: Character[];
  layout: unknown;
  exportedAt: string | null;
  version: number;
}

export function characterFileText(characters: Character[], layout?: unknown): string {
  const text = JSON.stringify(
    {
      app: CHARACTER_FILE_APP,
      version: 2,
      exportedAt: new Date().toISOString(),
      characters,
      ...(layout === undefined ? {} : { layout }),
    },
    null,
    2,
  );
  if (new Blob([text]).size > MAX_CHARACTER_FILE_BYTES)
    throw new Error('character-file-too-large');
  return text;
}

function validDate(value: unknown): string | null {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
}

export function parseCharacterFile(text: string): CharacterFile {
  if (new Blob([text]).size > MAX_CHARACTER_FILE_BYTES)
    throw new Error('character-file-too-large');
  const file = JSON.parse(text) as unknown;
  if (!isObject(file)) throw new Error('character-file-invalid');
  if (file.app === 'fumble') {
    const data = isObject(file.data) ? file.data : null;
    const raw = data?.[CHARACTERS_KEY];
    if (typeof raw !== 'string') throw new Error('character-file-empty');
    const collection = parseStoredCharacters(raw);
    if (!collection) throw new Error('character-file-invalid');
    const layout = data?.['fumble-sheet-layout'];
    return {
      kind: 'backup',
      characters: collection.order.map((id) => collection.characters[id]!),
      layout: typeof layout === 'string' ? safeJson(layout) : undefined,
      exportedAt: validDate(file.exportedAt),
      version: typeof file.version === 'number' ? file.version : 1,
    };
  }
  if (file.app === CHARACTER_FILE_APP) {
    if (!Array.isArray(file.characters)) throw new Error('character-file-invalid');
    const characters = file.characters.map(readCharacter);
    if (characters.some((character) => !character))
      throw new Error('character-file-invalid');
    return {
      kind: 'collection',
      characters: characters as Character[],
      layout: file.layout,
      exportedAt: validDate(file.exportedAt),
      version: typeof file.version === 'number' ? file.version : 2,
    };
  }
  const character = readCharacter(file.character ?? file);
  if (!character) throw new Error('character-file-invalid');
  return {
    kind: 'character',
    characters: [character],
    layout: file.character ? file.layout : undefined,
    exportedAt: validDate(file.exportedAt),
    version: typeof file.version === 'number' ? file.version : 1,
  };
}

function safeJson(text: string): unknown {
  try {
    const value = JSON.parse(text) as unknown;
    return isObject(value) ? value.state : undefined;
  } catch {
    return undefined;
  }
}

export function copyCharacter(character: Character, name: string): Character {
  const now = Date.now();
  return {
    ...structuredClone(character),
    id: uid(),
    name,
    createdAt: now,
    updatedAt: now,
  };
}

export function safeFilename(name: string, fallback: string): string {
  const cleaned = [...name.normalize('NFC')]
    .map((char) => (char.charCodeAt(0) < 32 ? ' ' : char))
    .join('')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 80)
    .trim();
  return cleaned || fallback;
}
