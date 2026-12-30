import { readSwarm } from '@/features/compendium/creatureMeta';
import {
  abilityScore,
  ABILITY_KEYS,
  CONDITION_IDS,
  DAMAGE_TYPES,
  SKILLS,
  armorClass,
  effectiveMaxHp,
  classLevel,
  type Character,
  type FeatureItem,
} from '@/features/character/model';
import { localizeCompendiumValue } from '@/data/compendium/localizeValue';
import {
  ABILITIES,
  SECTION_KINDS,
  abilityMod,
  draftInitiative,
  draftProficiency,
  hitPoints,
  signed,
  type MonsterDraft,
} from '@/features/monsters/model';
import {
  crNumber,
  diceFormula,
  foundryId,
  paragraphs,
  parseSenses,
  parseSpeeds,
  schoolKey,
  skillIds,
} from './common';
import { OWN_VALUES, ownSheetValues } from './ownValues';

export const FOUNDRY_SYSTEM_VERSION = '6.1.0';

export const FOUNDRY_SKILLS: Readonly<Record<string, string>> = {
  acrobatics: 'acr',
  'animal-handling': 'ani',
  arcana: 'arc',
  athletics: 'ath',
  deception: 'dec',
  history: 'his',
  insight: 'ins',
  intimidation: 'itm',
  investigation: 'inv',
  medicine: 'med',
  nature: 'nat',
  perception: 'prc',
  performance: 'prf',
  persuasion: 'per',
  religion: 'rel',
  'sleight-of-hand': 'slt',
  stealth: 'ste',
  survival: 'sur',
};

const HIT_DICE: Readonly<Record<string, string>> = {
  barbarian: 'd12',
  fighter: 'd10',
  paladin: 'd10',
  ranger: 'd10',
  sorcerer: 'd6',
  wizard: 'd6',
};

const PROGRESSION: Readonly<Record<string, string>> = {
  bard: 'full',
  cleric: 'full',
  druid: 'full',
  sorcerer: 'full',
  wizard: 'full',
  paladin: 'half',
  ranger: 'half',
  warlock: 'pact',
  artificer: 'artificer',
};

const SIZES: Readonly<Record<string, string>> = {
  Tiny: 'tiny',
  Small: 'sm',
  Medium: 'med',
  Large: 'lg',
  Huge: 'huge',
  Gargantuan: 'grg',
};

const CREATURE_TYPES: Readonly<Record<string, string>> = {
  aberration: 'aberration',
  aberracja: 'aberration',
  beast: 'beast',
  bestia: 'beast',
  celestial: 'celestial',
  niebianin: 'celestial',
  construct: 'construct',
  konstrukt: 'construct',
  dragon: 'dragon',
  smok: 'dragon',
  elemental: 'elemental',
  żywiołak: 'elemental',
  fey: 'fey',
  fiend: 'fiend',
  czart: 'fiend',
  giant: 'giant',
  olbrzym: 'giant',
  fej: 'fey',
  humanoid: 'humanoid',
  humanoidalny: 'humanoid',
  monstrosity: 'monstrosity',
  monstrum: 'monstrosity',
  potworność: 'monstrosity',
  ooze: 'ooze',
  maź: 'ooze',
  szlam: 'ooze',
  plant: 'plant',
  roślina: 'plant',
  undead: 'undead',
  nieumarły: 'undead',
};

const LANGUAGE_NAMES = traitNames('languages', {
  Aarakocra: 'aarakocra',
  Abyssal: 'abyssal',
  Aquan: 'aquan',
  Auran: 'auran',
  Celestial: 'celestial',
  Common: 'common',
  'Deep Speech': 'deep',
  Draconic: 'draconic',
  Druidic: 'druidic',
  Dwarvish: 'dwarvish',
  Elvish: 'elvish',
  Giant: 'giant',
  Gith: 'gith',
  Gnoll: 'gnoll',
  Gnomish: 'gnomish',
  Goblin: 'goblin',
  Halfling: 'halfling',
  Ignan: 'ignan',
  Infernal: 'infernal',
  Orc: 'orc',
  Primordial: 'primordial',
  Sylvan: 'sylvan',
  Terran: 'terran',
  "Thieves' Cant": 'cant',
  Undercommon: 'undercommon',
});

const sameKeys = (names: readonly string[]) =>
  Object.fromEntries(names.map((name) => [name, name]));

const DAMAGE_NAMES = traitNames('immunities', sameKeys(DAMAGE_TYPES));
const CONDITION_NAMES = traitNames('conditionImmunities', sameKeys(CONDITION_IDS));

function traitNames(
  field: string,
  keys: Readonly<Record<string, string>>,
): ReadonlyMap<string, string> {
  return new Map(
    Object.entries(keys).flatMap(([name, key]) =>
      [name, localizeCompendiumValue(name, 'pl', field) ?? name].map(
        (label) => [label.toLowerCase(), key] as const,
      ),
    ),
  );
}

export function sheetFeatures(
  character: Character,
): Array<Pick<FeatureItem, 'name' | 'notes' | 'source'>> {
  return [
    ...character.features,
    ...character.actions.map((action) => ({ ...action, source: '' })),
  ];
}

function knownTrait(text: string, names: ReadonlyMap<string, string>) {
  const parts = text
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean);
  const known = (part: string) => names.get(part.toLowerCase());
  return {
    value: parts.flatMap((part) => known(part) ?? []),
    custom: parts.filter((part) => !known(part)).join('; '),
  };
}

export interface CharacterNames {
  className: (value: string) => string;
  species: string;
  background: string;
}

export interface SpellInfo {
  school: string;
  description: string;
}

export interface CharacterContext {
  names: CharacterNames;
  spells: ReadonlyMap<string, SpellInfo>;
}

function speedText(value: number | null): string | null {
  return value === null ? null : String(value);
}

function stats() {
  return { systemId: 'dnd5e', systemVersion: FOUNDRY_SYSTEM_VERSION };
}

function classKey(value: string): string {
  return value.trim().toLowerCase().split('|')[0]!.replace(/\s+/g, '-');
}

function hitDie(key: string): string {
  return HIT_DICE[key] ?? 'd8';
}

function item(name: string, type: string, system: Record<string, unknown>) {
  return { _id: foundryId(), name, type, system, effects: [], flags: {} };
}

function described(text: string) {
  return { description: { value: paragraphs(text), chat: '' } };
}

export function characterToFoundry(character: Character, context: CharacterContext) {
  const classes = [
    {
      className: character.className,
      subclass: character.subclass,
      level: classLevel(character),
    },
    ...character.multiclass,
  ].filter((entry) => entry.className.trim());
  const classItems = classes.map((entry) => {
    const key = classKey(entry.className);
    return item(context.names.className(entry.className), 'class', {
      identifier: key,
      levels: entry.level,
      hd: { denomination: hitDie(key), spent: 0 },
      spellcasting: {
        progression: PROGRESSION[key] ?? 'none',
        ability: PROGRESSION[key] ? (character.spellcastingAbility ?? '') : '',
      },
    });
  });
  const subclassItems = classes
    .filter((entry) => entry.subclass.trim())
    .map((entry) =>
      item(entry.subclass.split('|')[0]!.trim(), 'subclass', {
        classIdentifier: classKey(entry.className),
      }),
    );
  const race = context.names.species ? item(context.names.species, 'race', {}) : null;
  const background = context.names.background
    ? item(context.names.background, 'background', {})
    : null;
  const pact =
    classes.length > 0 &&
    classes.every((entry) => PROGRESSION[classKey(entry.className)] === 'pact');
  const spellItems = character.spells.map((spell) => {
    const info = spell.spellId ? context.spells.get(spell.spellId) : undefined;
    return item(spell.name, 'spell', {
      ...described(info?.description ?? ''),
      level: spell.level,
      school: schoolKey(info?.school),
      method: pact && spell.level > 0 ? 'pact' : 'spell',
      prepared: spell.prepared ? 1 : 0,
    });
  });
  const featureItems = sheetFeatures(character).map((feature) =>
    item(feature.name, 'feat', {
      ...described(feature.notes),
      requirements: feature.source,
      type: { value: '', subtype: '' },
    }),
  );
  const inventoryItems = character.inventory.map((entry) =>
    entry.armorType
      ? item(entry.name, 'equipment', {
          ...described(entry.notes),
          quantity: entry.quantity,
          equipped: entry.equipped === true,
          armor: { value: entry.baseAc ?? 0 },
          type: { value: entry.armorType, baseItem: '' },
        })
      : item(entry.name, 'loot', {
          ...described(entry.notes),
          quantity: entry.quantity,
          ...(entry.equipped === undefined ? {} : { equipped: entry.equipped }),
        }),
  );
  const skills = Object.fromEntries(
    SKILLS.map((skill) => [
      FOUNDRY_SKILLS[skill.id]!,
      {
        value: character.skillExpertise.includes(skill.id)
          ? 2
          : character.skillProficiencies.includes(skill.id)
            ? 1
            : 0,
        ability: skill.ability,
      },
    ]),
  );
  return {
    name: character.name.trim() || 'Character',
    type: 'character',
    img: null,
    system: {
      abilities: Object.fromEntries(
        ABILITY_KEYS.map((key) => [
          key,
          {
            value: abilityScore(character, key),
            proficient: character.savingThrowProficiencies.includes(key) ? 1 : 0,
          },
        ]),
      ),
      attributes: {
        ac: { calc: 'flat', flat: armorClass(character) },
        hp: {
          value: character.hp.current,
          max: effectiveMaxHp(character.hp),
          temp: character.hp.temp || null,
        },
        movement: {
          walk: String(character.speed.walk),
          swim: character.speed.swim ? String(character.speed.swim) : null,
          climb: character.speed.climb ? String(character.speed.climb) : null,
          fly: character.speed.fly ? String(character.speed.fly) : null,
          units: 'ft',
        },
        spellcasting: character.spellcastingAbility ?? '',
        exhaustion: character.exhaustion,
        inspiration: character.inspiration,
        death: {
          success: character.deathSaves.successes,
          failure: character.deathSaves.failures,
        },
      },
      details: {
        biography: { value: paragraphs(character.notes), public: '' },
        xp: { value: character.xp },
        race: race?._id ?? null,
        background: background?._id ?? null,
        originalClass: classItems[0]?._id ?? '',
      },
      traits: {
        languages: { value: [], custom: character.languages },
        weaponProf: { value: [], custom: character.weaponProficiencies },
        armorProf: { value: [], custom: character.armorProficiencies },
      },
      currency: { ...character.currency },
      skills,
    },
    items: [
      ...classItems,
      ...subclassItems,
      ...(race ? [race] : []),
      ...(background ? [background] : []),
      ...featureItems,
      ...spellItems,
      ...inventoryItems,
    ],
    effects: [],
    flags: {
      fumble: { exportedFrom: 'Fumble', [OWN_VALUES]: ownSheetValues(character) },
    },
    _stats: stats(),
  };
}

export function monsterSkills(
  text: string,
  skillIds: ReadonlyMap<string, string>,
): Array<{ id: string; bonus: number }> {
  return text
    .split(/[,;]/)
    .map((part) => /^\s*(.+?)\s*([+-]\s*\d+)\s*$/.exec(part))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => ({
      id: skillIds.get(match[1]!.trim().toLowerCase()) ?? '',
      bonus: Number(match[2]!.replace(/\s/g, '')),
    }))
    .filter((entry) => entry.id);
}

export function creatureType(text: string): {
  value: string;
  subtype: string;
  custom: string;
  swarm: string;
} {
  const trimmed = text.trim();
  const swarm = readSwarm(trimmed);
  const subtype = /\(([^)]*)\)/.exec(trimmed)?.[1]?.trim() ?? '';
  const base =
    swarm?.type ??
    trimmed
      .replace(/\([^)]*\)/, '')
      .trim()
      .toLowerCase();
  const value = CREATURE_TYPES[base] ?? '';
  return {
    value: value || (base ? 'custom' : ''),
    subtype,
    custom: value ? '' : trimmed,
    swarm: swarm ? (SIZES[swarm.size] ?? '') : '',
  };
}

export function monsterToFoundry(draft: MonsterDraft) {
  const hp = hitPoints(draft);
  const speeds = parseSpeeds(draft.speed);
  const senses = parseSenses(draft.senses);
  const pb = draftProficiency(draft);
  const skillValues = new Map(
    monsterSkills(draft.skills, skillIds()).map(({ id, bonus }) => [id, bonus]),
  );
  const skillValue = ({ id, ability }: (typeof SKILLS)[number]) => {
    const trained = skillValues.get(id)! - abilityMod(draft.abilities[ability]);
    const value = trained >= 2 * pb ? 2 : 1;
    const extra = trained - value * pb;
    return {
      value,
      ability,
      ...(extra ? { bonuses: { check: signed(extra), passive: '' } } : {}),
    };
  };
  const items = SECTION_KINDS.flatMap((kind) =>
    (draft.sections[kind] ?? [])
      .filter((section) => section.name.trim() || section.text.trim())
      .map((section) =>
        item(section.name.trim() || '-', 'feat', {
          ...described(section.text),
          type: { value: 'monster', subtype: '' },
          activities: {},
        }),
      ),
  );
  return {
    name: draft.name.trim() || 'Monster',
    type: 'npc',
    img: null,
    system: {
      abilities: Object.fromEntries(
        ABILITIES.map((key) => [
          key,
          { value: draft.abilities[key], proficient: draft.saves.includes(key) ? 1 : 0 },
        ]),
      ),
      attributes: {
        ac: { calc: 'flat', flat: draft.ac },
        hp: { value: hp.average, max: hp.average, formula: diceFormula(hp.formula) },
        init: {
          bonus: String(draftInitiative(draft) - abilityMod(draft.abilities.dex)),
        },
        movement: {
          walk: speedText(speeds.walk),
          fly: speedText(speeds.fly),
          swim: speedText(speeds.swim),
          climb: speedText(speeds.climb),
          burrow: speedText(speeds.burrow),
          units: 'ft',
        },
        senses: { ranges: senses.ranges, special: senses.special, units: 'ft' },
      },
      details: {
        biography: { value: draft.acNote ? paragraphs(draft.acNote) : '', public: '' },
        alignment: draft.alignment.trim(),
        type: creatureType(draft.creatureType),
        cr: crNumber(draft.cr),
      },
      resources: { legact: { max: draft.legendaryUses, spent: 0 } },
      traits: {
        size: SIZES[draft.size] ?? 'med',
        languages: knownTrait(draft.languages, LANGUAGE_NAMES),
        dr: knownTrait(draft.resistances, DAMAGE_NAMES),
        di: knownTrait(draft.immunities, DAMAGE_NAMES),
        dv: knownTrait(draft.vulnerabilities, DAMAGE_NAMES),
        ci: knownTrait(draft.conditionImmunities, CONDITION_NAMES),
      },
      skills: Object.fromEntries(
        SKILLS.filter((skill) => skillValues.has(skill.id)).map((skill) => [
          FOUNDRY_SKILLS[skill.id]!,
          skillValue(skill),
        ]),
      ),
    },
    items,
    effects: [],
    flags: { fumble: { exportedFrom: 'Fumble' } },
    _stats: stats(),
  };
}
