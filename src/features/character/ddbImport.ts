import type {
  BackgroundEntry,
  ClassEntry,
  FeatEntry,
  ItemEntry,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import { sourceEdition } from '@/data/compendium/sources';
import { CORE_SOURCE } from '@/features/creator/coreOptions';
import { castingProfile } from '@/features/spellbook/casting';
import { consumableEntry } from './compendiumRows';
import { findSubclassPair, subclassKey } from './compendiumSync';
import { finishImport } from './importSync';
import { combinedCasting, slotsFromProfile } from './levelUp';
import {
  ABILITY_KEYS,
  CONDITION_IDS,
  SKILLS,
  abilityModifier,
  clampXp,
  createCharacter,
  uid,
  xpForLevel,
  type AbilityKey,
  type ArmorType,
  type Character,
  type ConditionId,
  type FeatureItem,
  type InventoryItem,
  type KnownSpell,
} from './model';

export const DDB_TEXT_LIMIT = 5 * 1024 * 1024;

export interface DdbCatalog {
  classes: ClassEntry[];
  species: SpeciesEntry[];
  backgrounds: BackgroundEntry[];
  feats: FeatEntry[];
  items: ItemEntry[];
  spells: SpellEntry[];
}

export type DdbWarning = 'class' | 'species' | 'background';

export interface DdbResult {
  character: Character;
  warnings: DdbWarning[];
}

export type Raw = Record<string, unknown>;

export const record = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const records = (value: unknown): Raw[] => list(value).filter(record);
export const str = (value: unknown): string => (typeof value === 'string' ? value : '');
export const num = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
export const child = (value: unknown, key: string): Raw =>
  record(value) && record(value[key]) ? value[key] : {};

const ABILITY_BY_ID: Record<number, AbilityKey> = {
  1: 'str',
  2: 'dex',
  3: 'con',
  4: 'int',
  5: 'wis',
  6: 'cha',
};
const ABILITY_NAMES: Record<string, AbilityKey> = {
  strength: 'str',
  dexterity: 'dex',
  constitution: 'con',
  intelligence: 'int',
  wisdom: 'wis',
  charisma: 'cha',
};
const ABILITY_WORDS = Object.fromEntries(
  Object.entries(ABILITY_NAMES).map(([word, key]) => [key, word]),
) as Record<AbilityKey, string>;
const CONDITIONS: Record<number, ConditionId | 'exhaustion'> = {
  1: 'blinded',
  2: 'charmed',
  3: 'deafened',
  4: 'exhaustion',
  5: 'frightened',
  6: 'grappled',
  7: 'incapacitated',
  8: 'invisible',
  9: 'paralyzed',
  10: 'petrified',
  11: 'poisoned',
  12: 'prone',
  13: 'restrained',
  14: 'stunned',
  15: 'unconscious',
};
const ARMOR_TYPES: Record<number, ArmorType> = {
  1: 'light',
  2: 'medium',
  3: 'heavy',
  4: 'shield',
};

const HTML_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  '#39': "'",
  rsquo: "'",
};

export function stripHtml(text: string): string {
  let plain = text.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|h\d)>/gi, '\n');
  let previous: string;
  do {
    previous = plain;
    plain = plain.replace(/<[^<>]*>/g, '');
  } while (plain !== previous);
  return plain
    .replace(/</g, '')
    .replace(
      /&(nbsp|amp|lt|gt|quot|#39|rsquo);/g,
      (entity, name: string) => HTML_ENTITIES[name] ?? entity,
    )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function ddbCharacterId(text: string): string | null {
  return (
    /dndbeyond\.com\/(?:profile\/[^/]+\/)?characters\/(\d+)/i.exec(text)?.[1] ?? null
  );
}

export function ddbJsonUrl(id: string): string {
  const numericId = encodeURIComponent(String(Number.parseInt(id, 10)));
  return `https://character-service.dndbeyond.com/character/v5/character/${numericId}`;
}

export function readDdbJson(text: string): Raw | null {
  if (text.length > DDB_TEXT_LIMIT) return null;
  try {
    const value: unknown = JSON.parse(text);
    const data = record(value) && record(value.data) ? value.data : value;
    return record(data) && typeof data.name === 'string' && Array.isArray(data.stats)
      ? data
      : null;
  } catch {
    return null;
  }
}

export function byName<T extends { name: string; englishName?: string; source: string }>(
  entries: T[],
  name: string,
): T | undefined {
  const term = name.trim().toLowerCase();
  if (!term) return undefined;
  const matches = entries.filter(
    (entry) =>
      entry.name.toLowerCase() === term || entry.englishName?.toLowerCase() === term,
  );
  return (
    matches.find((entry) => entry.source === CORE_SOURCE) ??
    matches.find((entry) => sourceEdition(entry.source) === '2024') ??
    matches[0]
  );
}

function modifiers(data: Raw): Raw[] {
  const groups = child(data, 'modifiers');
  return ['race', 'class', 'background', 'feat'].flatMap((key) => records(groups[key]));
}

function scores(data: Raw): Record<AbilityKey, number> {
  const base = (key: string) =>
    Object.fromEntries(
      records(data[key]).flatMap((stat) => {
        const ability = ABILITY_BY_ID[num(stat.id) ?? 0];
        const value = num(stat.value);
        return ability && value !== null ? [[ability, value]] : [];
      }),
    ) as Partial<Record<AbilityKey, number>>;
  const stats = base('stats');
  const bonus = base('bonusStats');
  const override = base('overrideStats');
  const result = {} as Record<AbilityKey, number>;
  for (const key of ABILITY_KEYS) {
    const extra = modifiers(data)
      .filter(
        (modifier) =>
          modifier.type === 'bonus' &&
          str(modifier.subType) === `${ABILITY_WORDS[key]}-score`,
      )
      .reduce((sum, modifier) => sum + (num(modifier.value) ?? 0), 0);
    result[key] = Math.min(
      30,
      Math.max(1, override[key] ?? (stats[key] ?? 10) + (bonus[key] ?? 0) + extra),
    );
  }
  return result;
}

function proficiencies(data: Raw) {
  const skills = new Set<string>();
  const expertise = new Set<string>();
  const saves = new Set<AbilityKey>();
  const armor = new Set<string>();
  const weapons = new Set<string>();
  const tools = new Set<string>();
  const languages = new Set<string>();
  for (const modifier of modifiers(data)) {
    const subType = str(modifier.subType);
    const friendly = str(modifier.friendlySubtypeName) || subType;
    if (modifier.type === 'language') languages.add(friendly);
    if (modifier.type === 'expertise' && SKILLS.some((skill) => skill.id === subType))
      expertise.add(subType);
    if (modifier.type !== 'proficiency') continue;
    const save = /^(\w+)-saving-throws$/.exec(subType)?.[1];
    if (save && ABILITY_NAMES[save]) saves.add(ABILITY_NAMES[save]);
    else if (SKILLS.some((skill) => skill.id === subType)) skills.add(subType);
    else if (/armor|shields/.test(subType)) armor.add(friendly);
    else if (/weapon/.test(subType)) weapons.add(friendly);
    else tools.add(friendly);
  }
  return { skills, expertise, saves, armor, weapons, tools, languages };
}

function inventory(data: Raw, items: ItemEntry[]): InventoryItem[] {
  return records(data.inventory).map((entry) => {
    const definition = child(entry, 'definition');
    const name = str(definition.name) || '?';
    const match = byName(items, name);
    const armorType = ARMOR_TYPES[num(definition.armorTypeId) ?? 0];
    const baseAc = num(definition.armorClass);
    const damage = str(child(definition, 'damage').diceString);
    const weight = num(definition.weight);
    const properties = records(definition.properties).map((item) => str(item.name));
    const range = num(definition.range);
    const longRange = num(definition.longRange);
    const ranged = num(definition.attackType) === 2;
    const weapon =
      str(definition.filterType) === 'Weapon' && damage
        ? {
            damage,
            damageType: str(definition.damageType),
            ability: 'auto' as const,
            ranged,
            finesse: properties.includes('Finesse'),
            proficient: true,
            range:
              ranged && range
                ? longRange
                  ? `${range}/${longRange}`
                  : String(range)
                : '',
            properties: properties.join(', '),
            mastery: '',
          }
        : undefined;
    return {
      id: uid(),
      name,
      quantity: Math.max(0, num(entry.quantity) ?? 1),
      notes: [str(definition.type), str(definition.rarity)]
        .filter((part) => part && part !== 'Common')
        .join(' - '),
      ...(match ? { itemId: match.id } : {}),
      ...(entry.equipped === true ? { equipped: true } : {}),
      ...(definition.canAttune === true ? { attunement: true } : {}),
      ...(entry.isAttuned === true ? { attuned: true } : {}),
      ...(weight ? { weight } : {}),
      ...(definition.isContainer === true ? { container: true } : {}),
      ...(definition.isConsumable === true || (match && consumableEntry(match))
        ? { consumable: true }
        : {}),
      ...(armorType ? { armorType } : {}),
      ...(armorType && baseAc !== null ? { baseAc } : {}),
      ...(weapon ? { weapon } : {}),
    };
  });
}

function spells(data: Raw, index: SpellEntry[]): KnownSpell[] {
  const seen = new Set<string>();
  const result: KnownSpell[] = [];
  const add = (entry: Raw, source: string, prepared: boolean) => {
    const definition = child(entry, 'definition');
    const name = str(definition.name);
    if (!name || seen.has(name.toLowerCase())) return;
    seen.add(name.toLowerCase());
    const match = byName(index, name);
    result.push({
      id: uid(),
      name: match?.name ?? name,
      level: Math.min(9, Math.max(0, num(definition.level) ?? 0)),
      prepared,
      source,
      ...(match ? { spellId: match.id } : {}),
      ...(definition.concentration === true ? { concentration: true } : {}),
    });
  };
  for (const group of records(data.classSpells))
    for (const entry of records(group.spells))
      add(
        entry,
        'D&D Beyond',
        entry.prepared === true ||
          entry.alwaysPrepared === true ||
          num(child(entry, 'definition').level) === 0,
      );
  const extra = child(data, 'spells');
  for (const key of ['race', 'class', 'feat', 'item'])
    for (const entry of records(extra[key])) add(entry, 'D&D Beyond', true);
  return result;
}

function notes(data: Raw, labels: DdbLabels): string {
  const traits = child(data, 'traits');
  const notesData = child(data, 'notes');
  const sections: Array<[string, string]> = [
    [labels.personality, str(traits.personalityTraits)],
    [labels.ideals, str(traits.ideals)],
    [labels.bonds, str(traits.bonds)],
    [labels.flaws, str(traits.flaws)],
    [labels.backstory, str(notesData.backstory)],
    [labels.allies, str(notesData.allies)],
    [labels.other, str(notesData.otherNotes)],
  ];
  return sections
    .filter(([, text]) => text.trim())
    .map(([title, text]) => `${title}\n${stripHtml(text)}`)
    .join('\n\n');
}

export interface DdbLabels {
  personality: string;
  ideals: string;
  bonds: string;
  flaws: string;
  backstory: string;
  allies: string;
  other: string;
  feat: string;
}

export interface ImportedClass {
  name: string;
  subclass: string;
  level: number;
  id?: string;
}

export function importClasses(
  classes: ClassEntry[],
  list: ImportedClass[],
  english: ClassEntry[] = classes,
) {
  const total = Math.min(
    20,
    Math.max(
      1,
      list.reduce((sum, entry) => sum + entry.level, 0),
    ),
  );
  const matched = list.map((entry) => {
    const key = (entry.id ?? entry.name).trim().toLowerCase();
    const found = classes.find((cls) => cls.id === key) ?? byName(classes, entry.name);
    const pair = {
      localized: found,
      english: english.find((cls) => cls.id === found?.id) ?? found,
    };
    const sub =
      found && entry.subclass ? byName(found.subclasses, entry.subclass) : undefined;
    return {
      entry,
      cls: found,
      subclass: sub,
      rules: {
        cls: pair.english,
        subclass: sub && findSubclassPair(pair, subclassKey(sub)).english,
      },
    };
  });
  const casters = matched.flatMap(({ entry, rules }) =>
    rules.cls
      ? [{ cls: rules.cls, subclass: rules.subclass, level: entry.level, modifier: 0 }]
      : [],
  );
  const profile = casters
    .map(({ cls, subclass, level }) =>
      castingProfile(cls, subclass, level, 0, sourceEdition(cls.source), total),
    )
    .find(Boolean);
  const slots = combinedCasting(casters, total);
  const [first] = matched;
  return {
    level: total,
    unmatched: matched.some((item) => !item.cls),
    className: first?.cls?.id ?? first?.entry.name ?? '',
    subclass: first?.subclass
      ? subclassKey(first.subclass)
      : (first?.entry.subclass ?? ''),
    multiclass: matched.slice(1).map((item) => ({
      id: uid(),
      className: item.cls?.id ?? item.entry.name,
      subclass: item.subclass ? subclassKey(item.subclass) : item.entry.subclass,
      level: item.entry.level,
    })),
    spellcastingAbility: profile?.ability ?? null,
    spellSlots: slots ? slotsFromProfile(slots, []) : [],
    weapons: matched.flatMap((item) => item.cls?.weaponProficiencies || []).join(', '),
  };
}

export function fromDdb(data: Raw, catalog: DdbCatalog, labels: DdbLabels): DdbResult {
  const warnings: DdbWarning[] = [];
  const classes = records(data.classes)
    .map((entry) => ({
      name: str(child(entry, 'definition').name),
      subclass: str(child(entry, 'subclassDefinition').name),
      level: Math.max(1, num(entry.level) ?? 1),
      starting: entry.isStartingClass === true,
      hitDiceUsed: num(entry.hitDiceUsed) ?? 0,
      ability: num(child(entry, 'definition').spellCastingAbilityId),
    }))
    .filter((entry) => entry.name);
  const ordered = [...classes].sort(
    (a, b) => Number(b.starting) - Number(a.starting) || b.level - a.level,
  );
  const primary = ordered[0] ?? null;
  const setup = importClasses(catalog.classes, ordered);
  if (setup.unmatched) warnings.push('class');
  const total = setup.level;
  const race = child(data, 'race');
  const speciesName = str(race.baseRaceName) || str(race.fullName);
  const species =
    byName(catalog.species, str(race.fullName)) ?? byName(catalog.species, speciesName);
  if (speciesName && !species) warnings.push('species');
  const backgroundName = str(child(child(data, 'background'), 'definition').name);
  const background = byName(catalog.backgrounds, backgroundName);
  if (backgroundName && !background) warnings.push('background');

  const abilities = scores(data);
  const found = proficiencies(data);
  const base = createCharacter(str(data.name).trim());
  const maxHp =
    num(data.overrideHitPoints) ??
    Math.max(
      0,
      (num(data.baseHitPoints) ?? 0) +
        (num(data.bonusHitPoints) ?? 0) +
        abilityModifier(abilities.con) * total,
    );
  const speeds = child(child(race, 'weightSpeeds'), 'normal');
  const currencies = child(data, 'currencies');
  const coin = (key: string) => Math.max(0, num(currencies[key]) ?? 0);
  const conditionIds: ConditionId[] = [];
  let exhaustion = 0;
  for (const condition of records(data.conditions)) {
    const id = CONDITIONS[num(condition.id) ?? 0];
    if (id === 'exhaustion')
      exhaustion = Math.min(6, Math.max(0, num(condition.level) ?? 1));
    else if (id) conditionIds.push(id);
  }
  const features: FeatureItem[] = records(data.feats).flatMap((entry) => {
    const definition = child(entry, 'definition');
    const name = str(definition.name);
    if (!name) return [];
    const feat = byName(catalog.feats, name);
    return [
      {
        id: uid(),
        name: feat?.name ?? name,
        source: labels.feat,
        notes: feat ? '' : stripHtml(str(definition.description)),
        ...(feat ? { featId: feat.id } : {}),
      },
    ];
  });
  const knownSpells = spells(data, catalog.spells);
  const castingAbility = primary?.ability
    ? (ABILITY_BY_ID[primary.ability] ?? null)
    : null;
  const deathSaves = child(data, 'deathSaves');
  const character: Character = {
    ...base,
    className: setup.className,
    subclass: setup.subclass,
    level: total,
    multiclass: setup.multiclass,
    species: species?.id ?? speciesName,
    background: background?.id ?? backgroundName,
    abilities,
    savingThrowProficiencies: ABILITY_KEYS.filter((key) => found.saves.has(key)),
    skillProficiencies: [...found.skills],
    skillExpertise: [...found.expertise],
    speed: {
      walk: num(speeds.walk) ?? base.speed.walk,
      swim: num(speeds.swim) ?? 0,
      climb: num(speeds.climb) ?? 0,
      fly: num(speeds.fly) ?? 0,
    },
    hp: {
      max: maxHp,
      current: Math.max(0, maxHp - (num(data.removedHitPoints) ?? 0)),
      temp: Math.max(0, num(data.temporaryHitPoints) ?? 0),
    },
    hitDiceUsed: classes.reduce((sum, entry) => sum + entry.hitDiceUsed, 0),
    deathSaves: {
      successes: Math.min(3, Math.max(0, num(deathSaves.successCount) ?? 0)),
      failures: Math.min(3, Math.max(0, num(deathSaves.failCount) ?? 0)),
    },
    inspiration: data.inspiration === true,
    xp: clampXp(num(data.currentXp) ?? xpForLevel(total)),
    spellcastingAbility: setup.spellcastingAbility ?? castingAbility,
    spellSlots: setup.spellSlots,
    spells: knownSpells,
    currency: {
      cp: coin('cp'),
      sp: coin('sp'),
      ep: coin('ep'),
      gp: coin('gp'),
      pp: coin('pp'),
    },
    inventory: inventory(data, catalog.items),
    features,
    armorProficiencies: [...found.armor].join(', '),
    weaponProficiencies: [...found.weapons].join(', '),
    toolProficiencies: [...found.tools].join(', '),
    languages: [...found.languages].join(', '),
    conditionIds: CONDITION_IDS.filter((id) => conditionIds.includes(id)),
    exhaustion,
    notes: notes(data, labels),
  };
  return { character: finishImport(character, catalog, catalog), warnings };
}
