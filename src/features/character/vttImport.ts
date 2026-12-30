import type { ItemEntry } from '@/data/compendium/types';
import { FOUNDRY_SKILLS } from '@/features/vtt/foundry';
import { OWN_VALUES, readOwnSheetValues, type OwnValues } from '@/features/vtt/ownValues';
import { featureHitPoints, findSubclass } from './compendiumSync';
import { itemRow } from './compendiumRows';
import { finishImport } from './importSync';
import {
  DDB_TEXT_LIMIT,
  byName,
  child,
  importClasses,
  num,
  record,
  records,
  str,
  stripHtml,
  type DdbCatalog,
  type DdbResult,
  type DdbWarning,
  type ImportedClass,
  type Raw,
} from './ddbImport';
import {
  ABILITY_KEYS,
  LIMITS,
  SKILLS,
  abilityScore,
  classLevel,
  clampXp,
  createCharacter,
  uid,
  xpForLevel,
  type AbilityKey,
  type Character,
  type FeatureItem,
  type InventoryItem,
  type KnownSpell,
} from './model';

export type VttFormat = 'foundry' | 'roll20';

export interface VttData {
  format: VttFormat;
  data: Raw;
}

const ABILITY_WORDS: Readonly<Record<AbilityKey, string>> = {
  str: 'strength',
  dex: 'dexterity',
  con: 'constitution',
  int: 'intelligence',
  wis: 'wisdom',
  cha: 'charisma',
};

const FOUNDRY_ITEM_TYPES = new Set([
  'weapon',
  'equipment',
  'consumable',
  'tool',
  'loot',
  'container',
  'backpack',
]);

const FOUNDRY_ARMOR: Readonly<Record<string, string>> = {
  lgt: 'Light armor',
  med: 'Medium armor',
  hvy: 'Heavy armor',
  shl: 'Shields',
};

const FOUNDRY_WEAPONS: Readonly<Record<string, string>> = {
  sim: 'Simple weapons',
  mar: 'Martial weapons',
};

const ROLL20_FIELDS = [
  'spellprepared',
  'spellname',
  'itemcontent',
  'itemcount',
  'itemname',
  'equipped',
  'description',
  'prof_type',
  'source_type',
  'name',
] as const;

type Roll20Row = Record<(typeof ROLL20_FIELDS)[number], string>;

const blankRow = () =>
  Object.fromEntries(ROLL20_FIELDS.map((field) => [field, ''])) as Roll20Row;

export function readVttJson(text: string): VttData | null {
  if (text.length > DDB_TEXT_LIMIT) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!record(value)) return null;
  if (
    value.type === 'character' &&
    record(value.system) &&
    record(value.system.abilities) &&
    Array.isArray(value.items)
  )
    return { format: 'foundry', data: value };
  const sheet = record(value.character) ? value.character : value;
  if (Array.isArray(sheet.attribs) && typeof sheet.name === 'string')
    return { format: 'roll20', data: sheet };
  return null;
}

function count(value: unknown): number | null {
  const parsed = typeof value === 'string' ? Number.parseFloat(value) : num(value);
  return parsed !== null && Number.isFinite(parsed) ? parsed : null;
}

function bounded(value: number | null, min: number, max: number, fallback: number) {
  return value === null ? fallback : Math.min(max, Math.max(min, Math.trunc(value)));
}

function spellRows(
  list: { name: string; level: number; prepared: boolean }[],
  catalog: DdbCatalog,
  source: string,
): KnownSpell[] {
  const seen = new Set<string>();
  return list.flatMap((spell) => {
    const key = spell.name.trim().toLowerCase();
    if (!key || seen.has(key)) return [];
    seen.add(key);
    const match = byName(catalog.spells, spell.name);
    return [
      {
        id: uid(),
        name: match?.name ?? spell.name.trim(),
        level: bounded(spell.level, LIMITS.spellLevel.min, LIMITS.spellLevel.max, 0),
        prepared: spell.prepared || spell.level === 0,
        source,
        ...(match ? { spellId: match.id } : {}),
        ...(match?.concentration ? { concentration: true } : {}),
      },
    ];
  });
}

function inventoryRow(
  items: ItemEntry[],
  proficiencies: string,
  entry: {
    name: string;
    quantity: number;
    equipped: boolean;
    notes: string;
    consumable: boolean;
  },
): InventoryItem {
  const quantity = bounded(entry.quantity, LIMITS.quantity.min, LIMITS.quantity.max, 1);
  const match = byName(items, entry.name);
  if (!match)
    return {
      id: uid(),
      name: entry.name,
      quantity,
      notes: entry.notes,
      ...(entry.consumable ? { consumable: true } : {}),
    };
  const row = itemRow(match, quantity, proficiencies);
  return 'equipped' in row ? { ...row, equipped: entry.equipped } : row;
}

function featureRows(
  list: Sheet['features'],
  catalog: DdbCatalog,
  feat: string,
  source: string,
): FeatureItem[] {
  return list
    .filter((entry) => entry.name.trim())
    .map((entry) => {
      const match = byName(catalog.feats, entry.name);
      return {
        id: uid(),
        name: match?.name ?? entry.name.trim(),
        source: entry.source || (match ? feat : source),
        notes: match ? '' : entry.notes,
        ...(match ? { featId: match.id } : {}),
      };
    });
}

interface Sheet {
  name: string;
  classes: ImportedClass[];
  species: string;
  background: string;
  abilities: Partial<Record<AbilityKey, number>>;
  saves: AbilityKey[];
  skills: string[];
  expertise: string[];
  hp: { current: number | null; max: number | null; temp: number | null };
  speed: {
    walk: number | null;
    swim: number | null;
    climb: number | null;
    fly: number | null;
  };
  xp: number | null;
  inspiration: boolean;
  exhaustion: number | null;
  deathSaves: { successes: number | null; failures: number | null };
  currency: Partial<Record<'cp' | 'sp' | 'ep' | 'gp' | 'pp', number | null>>;
  spellcastingAbility: AbilityKey | null;
  spells: { name: string; level: number; prepared: boolean }[];
  features: { name: string; notes: string; source: string }[];
  inventory: {
    name: string;
    quantity: number;
    equipped: boolean;
    notes: string;
    consumable: boolean;
  }[];
  languages: string;
  weapons: string;
  armor: string;
  tools: string;
  notes: string;
  own: OwnValues | null;
}

function abilityKey(value: string): AbilityKey | null {
  return ABILITY_KEYS.find((key) => key === value) ?? null;
}

function joined(values: string[]): string {
  return values
    .map((value) => value.trim())
    .filter(Boolean)
    .join(', ');
}

function traitList(trait: Raw, names: Readonly<Record<string, string>> = {}): string {
  const values = Array.isArray(trait.value) ? trait.value : [];
  return joined([
    ...values.map((value) => names[str(value)] ?? str(value)),
    ...str(trait.custom).split(';'),
  ]);
}

function foundrySheet(data: Raw): Sheet {
  const system = child(data, 'system');
  const attributes = child(system, 'attributes');
  const details = child(system, 'details');
  const traits = child(system, 'traits');
  const items = records(data.items);
  const typed = (type: string) => items.filter((item) => item.type === type);
  const sys = (item: Raw) => child(item, 'system');
  const first = str(details.originalClass);
  const classes = typed('class')
    .map((item) => {
      const identifier = str(sys(item).identifier);
      const subclass = typed('subclass').find(
        (entry) => identifier && str(sys(entry).classIdentifier) === identifier,
      );
      return {
        name: str(item.name),
        ...(identifier ? { id: identifier } : {}),
        subclass: subclass ? str(subclass.name) : '',
        level: bounded(count(sys(item).levels), 1, 20, 1),
        first: str(item._id) === first,
      };
    })
    .filter((entry) => entry.name)
    .sort((a, b) => Number(b.first) - Number(a.first) || b.level - a.level)
    .map(({ first: _first, ...entry }) => entry);
  const named = (types: string[], fallback: unknown) =>
    str(items.find((item) => types.includes(str(item.type)))?.name) ||
    (typeof fallback === 'string' ? fallback : '');
  const abilities = child(system, 'abilities');
  const skills = child(system, 'skills');
  const level = (id: string) => count(child(skills, FOUNDRY_SKILLS[id]!).value) ?? 0;
  const hp = child(attributes, 'hp');
  const movement = child(attributes, 'movement');
  const death = child(attributes, 'death');
  const currency = child(system, 'currency');
  const description = (item: Raw) =>
    stripHtml(str(child(sys(item), 'description').value));
  return {
    name: str(data.name),
    classes,
    species: named(['race', 'species'], details.race),
    background: named(['background'], details.background),
    abilities: Object.fromEntries(
      ABILITY_KEYS.map((key) => [key, count(child(abilities, key).value)]),
    ) as Partial<Record<AbilityKey, number>>,
    saves: ABILITY_KEYS.filter(
      (key) => (count(child(abilities, key).proficient) ?? 0) >= 1,
    ),
    skills: SKILLS.filter((skill) => level(skill.id) >= 1).map((skill) => skill.id),
    expertise: SKILLS.filter((skill) => level(skill.id) >= 2).map((skill) => skill.id),
    hp: { current: count(hp.value), max: count(hp.max), temp: count(hp.temp) },
    speed: {
      walk: count(movement.walk),
      swim: count(movement.swim),
      climb: count(movement.climb),
      fly: count(movement.fly),
    },
    xp: count(child(details, 'xp').value),
    inspiration: attributes.inspiration === true,
    exhaustion: count(attributes.exhaustion),
    deathSaves: { successes: count(death.success), failures: count(death.failure) },
    currency: {
      cp: count(currency.cp),
      sp: count(currency.sp),
      ep: count(currency.ep),
      gp: count(currency.gp),
      pp: count(currency.pp),
    },
    spellcastingAbility: abilityKey(str(attributes.spellcasting)),
    spells: typed('spell').map((item) => {
      const spell = sys(item);
      const preparation = child(spell, 'preparation');
      return {
        name: str(item.name),
        level: count(spell.level) ?? 0,
        prepared:
          (count(spell.prepared) ?? 0) >= 1 ||
          preparation.prepared === true ||
          ['always', 'pact', 'innate', 'atwill'].includes(str(preparation.mode)),
      };
    }),
    features: typed('feat').map((item) => ({
      name: str(item.name),
      notes: description(item),
      source: str(sys(item).requirements).trim(),
    })),
    inventory: items
      .filter((item) => FOUNDRY_ITEM_TYPES.has(str(item.type)) && str(item.name).trim())
      .map((item) => ({
        name: str(item.name).trim(),
        quantity: count(sys(item).quantity) ?? 1,
        equipped: sys(item).equipped !== false,
        notes: description(item),
        consumable: item.type === 'consumable',
      })),
    languages: traitList(child(traits, 'languages')),
    weapons: traitList(child(traits, 'weaponProf'), FOUNDRY_WEAPONS),
    armor: traitList(child(traits, 'armorProf'), FOUNDRY_ARMOR),
    tools: joined(Object.keys(child(system, 'tools'))),
    notes: stripHtml(str(child(details, 'biography').value)),
    own: readOwnSheetValues(child(child(data, 'flags'), 'fumble')[OWN_VALUES]),
  };
}

function roll20Rows(attributes: Raw[]) {
  const rows = new Map<string, Map<string, Roll20Row>>();
  for (const attribute of attributes) {
    const match = /^repeating_([^_]+)_(.+)$/.exec(str(attribute.name));
    if (!match) continue;
    const [, section, rest] = match as unknown as [string, string, string];
    const field = ROLL20_FIELDS.find((name) => rest.endsWith(`_${name}`));
    if (!field) continue;
    const id = rest.slice(0, -field.length - 1);
    const group = rows.get(section) ?? new Map<string, Roll20Row>();
    rows.set(section, group);
    group.set(id, {
      ...(group.get(id) ?? blankRow()),
      [field]: String(attribute.current ?? ''),
    });
  }
  return (section: string) => [...(rows.get(section)?.values() ?? [])];
}

function roll20Sheet(data: Raw): Sheet {
  const attributes = records(data.attribs);
  const values = new Map(
    attributes.map((attribute) => [str(attribute.name), attribute] as const),
  );
  const get = (name: string) => String(values.get(name)?.current ?? '').trim();
  const max = (name: string) => String(values.get(name)?.max ?? '').trim();
  const on = (name: string) => !['', '0', 'false'].includes(get(name));
  const rows = roll20Rows(attributes);
  const main: ImportedClass[] = get('class')
    ? [
        {
          name: get('class'),
          subclass: get('subclass'),
          level: bounded(count(get('base_level')) ?? count(get('level')), 1, 20, 1),
        },
      ]
    : [];
  const others = [1, 2, 3]
    .filter((slot) => on(`multiclass${slot}_flag`) && get(`multiclass${slot}`))
    .map((slot) => ({
      name: get(`multiclass${slot}`),
      subclass: get(`multiclass${slot}_subclass`),
      level: bounded(count(get(`multiclass${slot}_lvl`)), 1, 20, 1),
    }));
  const proficiencies = (type: string) =>
    joined(
      rows('proficiencies')
        .filter((row) => row.prof_type.toUpperCase() === type)
        .map((row) => row.name),
    );
  const marks = (kind: string) =>
    [1, 2, 3].filter((mark) => on(`deathsave_${kind}${mark}`)).length;
  const spells = [
    ...rows('spell-cantrip').map((row) => ({ row, level: 0 })),
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((level) =>
      rows(`spell-${level}`).map((row) => ({ row, level })),
    ),
  ];
  const ability = /@\{(\w+)_mod\}/.exec(get('spellcasting_ability'))?.[1] ?? '';
  return {
    name: get('character_name') || str(data.name),
    classes: [...main, ...others],
    species: get('race') || get('race_display'),
    background: get('background'),
    abilities: Object.fromEntries(
      ABILITY_KEYS.map((key) => [
        key,
        count(get(`${ABILITY_WORDS[key]}_base`)) ?? count(get(ABILITY_WORDS[key])),
      ]),
    ) as Partial<Record<AbilityKey, number>>,
    saves: ABILITY_KEYS.filter((key) => on(`${ABILITY_WORDS[key]}_save_prof`)),
    skills: SKILLS.filter((skill) => on(`${skill.id.replace(/-/g, '_')}_prof`)).map(
      (skill) => skill.id,
    ),
    expertise: SKILLS.filter((skill) => {
      const key = skill.id.replace(/-/g, '_');
      return on(`${key}_prof`) && get(`${key}_type`) === '2';
    }).map((skill) => skill.id),
    hp: { current: count(get('hp')), max: count(max('hp')), temp: count(get('hp_temp')) },
    speed: { walk: count(get('speed')), swim: null, climb: null, fly: null },
    xp: count(get('experience')),
    inspiration: on('inspiration'),
    exhaustion: count(get('exhaustion_level')),
    deathSaves: { successes: marks('succ'), failures: marks('fail') },
    currency: {
      cp: count(get('cp')),
      sp: count(get('sp')),
      ep: count(get('ep')),
      gp: count(get('gp')),
      pp: count(get('pp')),
    },
    spellcastingAbility:
      ABILITY_KEYS.find((key) => ABILITY_WORDS[key] === ability) ?? null,
    spells: spells.map(({ row, level }) => ({
      name: row.spellname,
      level,
      prepared: row.spellprepared === '1',
    })),
    features: rows('traits').map((row) => ({
      name: row.name,
      notes: row.description,
      source: row.source_type.trim(),
    })),
    inventory: rows('inventory')
      .filter((row) => row.itemname.trim())
      .map((row) => ({
        name: row.itemname.trim(),
        quantity: count(row.itemcount) ?? 1,
        equipped: row.equipped !== '0',
        notes: row.itemcontent,
        consumable: false,
      })),
    languages: proficiencies('LANGUAGE'),
    weapons: proficiencies('WEAPON'),
    armor: proficiencies('ARMOR'),
    tools: joined([proficiencies('TOOL'), proficiencies('OTHER')]),
    notes: stripHtml(str(data.bio)),
    own: readOwnSheetValues(json(get(OWN_VALUES))),
  };
}

function json(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function countedHitPoints(character: Character, catalog: DdbCatalog): number {
  const { className, subclass, level, multiclass, species, features } = character;
  const classes = [
    { className, subclass, level: classLevel(character) },
    ...multiclass,
  ].map((entry) => {
    const cls = catalog.classes.find((item) => item.id === entry.className);
    return { cls, subclass: findSubclass(cls, entry.subclass), level: entry.level };
  });
  return featureHitPoints({
    classes,
    species: catalog.species.find((item) => item.id === species),
    level,
    feats: features.flatMap(({ featId, name }) => (featId ? [{ id: featId, name }] : [])),
  }).bonus;
}

function ownScore(character: Character, own: OwnValues, key: AbilityKey): number {
  const kept = own.abilities[key];
  const score = character.abilities[key];
  const change = score - own.shown.abilities[key];
  if (!change) return kept;
  return (
    [kept + change, score].find(
      (value) =>
        value >= LIMITS.ability.min &&
        value <= LIMITS.ability.max &&
        abilityScore(
          { ...character, abilities: { ...own.abilities, [key]: value } },
          key,
        ) === score,
    ) ?? kept
  );
}

function withOwnValues(
  character: Character,
  own: OwnValues,
  sheet: Sheet,
  counted: number,
): Character {
  const change = character.hp.max - own.shown.maxHp;
  const fromFeatures = Math.max(0, own.shown.maxHp - own.maxHp - own.maxHpBonus);
  const grown = change ? Math.max(0, counted - fromFeatures) : 0;
  const featureBonus = fromFeatures + grown;
  const read = {
    ...character,
    hp: {
      ...character.hp,
      max: bounded(own.maxHp + change - grown, LIMITS.hp.min, LIMITS.hp.max, 0),
      ...(own.maxHpBonus ? { maxBonus: own.maxHpBonus } : {}),
      ...(featureBonus ? { featureBonus } : {}),
    },
    inventory: character.inventory.map((item, index) =>
      item.attunement && own.attuned.includes(sheet.inventory[index]!.name)
        ? { ...item, attuned: true }
        : item,
    ),
  };
  return {
    ...read,
    abilities: Object.fromEntries(
      ABILITY_KEYS.map((key) => [key, ownScore(read, own, key)]),
    ) as Record<AbilityKey, number>,
  };
}

function withoutCounted(character: Character, counted: number): Character {
  const { max } = character.hp;
  const featureBonus = Math.min(counted, max - 1);
  return {
    ...character,
    hp: {
      ...character.hp,
      max: Math.max(1, max - counted),
      ...(featureBonus ? { featureBonus } : {}),
    },
  };
}

export function fromVtt(
  input: VttData,
  catalog: DdbCatalog,
  feat: string,
  english: DdbCatalog = catalog,
): DdbResult {
  const sheet =
    input.format === 'foundry' ? foundrySheet(input.data) : roll20Sheet(input.data);
  const source = input.format === 'foundry' ? 'Foundry VTT' : 'Roll20';
  const warnings: DdbWarning[] = [];
  const setup = importClasses(catalog.classes, sheet.classes, english.classes);
  if (setup.unmatched) warnings.push('class');
  const species = byName(catalog.species, sheet.species);
  if (sheet.species && !species) warnings.push('species');
  const background = byName(catalog.backgrounds, sheet.background);
  if (sheet.background && !background) warnings.push('background');
  const base = createCharacter(sheet.name.trim());
  const maxHp = bounded(
    sheet.hp.max ?? sheet.hp.current,
    LIMITS.hp.min,
    LIMITS.hp.max,
    base.hp.max,
  );
  const character: Character = {
    ...base,
    className: setup.className,
    subclass: setup.subclass,
    level: setup.level,
    multiclass: setup.multiclass,
    species: species?.id ?? sheet.species,
    background: background?.id ?? sheet.background,
    abilities: Object.fromEntries(
      ABILITY_KEYS.map((key) => [
        key,
        bounded(sheet.abilities[key] ?? null, LIMITS.ability.min, LIMITS.ability.max, 10),
      ]),
    ) as Record<AbilityKey, number>,
    savingThrowProficiencies: sheet.saves,
    skillProficiencies: sheet.skills,
    skillExpertise: sheet.expertise,
    speed: {
      walk: bounded(
        sheet.speed.walk,
        LIMITS.speed.min,
        LIMITS.speed.max,
        base.speed.walk,
      ),
      swim: bounded(sheet.speed.swim, LIMITS.speed.min, LIMITS.speed.max, 0),
      climb: bounded(sheet.speed.climb, LIMITS.speed.min, LIMITS.speed.max, 0),
      fly: bounded(sheet.speed.fly, LIMITS.speed.min, LIMITS.speed.max, 0),
    },
    hp: {
      max: maxHp,
      current: bounded(sheet.hp.current, 0, maxHp, maxHp),
      temp: bounded(sheet.hp.temp, LIMITS.hp.min, LIMITS.hp.max, 0),
    },
    deathSaves: {
      successes: bounded(sheet.deathSaves.successes, 0, 3, 0),
      failures: bounded(sheet.deathSaves.failures, 0, 3, 0),
    },
    inspiration: sheet.inspiration,
    exhaustion: bounded(sheet.exhaustion, 0, 6, 0),
    xp: clampXp(sheet.xp ?? xpForLevel(setup.level)),
    spellcastingAbility: setup.spellcastingAbility ?? sheet.spellcastingAbility,
    spellSlots: setup.spellSlots,
    spells: spellRows(sheet.spells, catalog, source),
    currency: {
      cp: bounded(sheet.currency.cp ?? null, LIMITS.currency.min, LIMITS.currency.max, 0),
      sp: bounded(sheet.currency.sp ?? null, LIMITS.currency.min, LIMITS.currency.max, 0),
      ep: bounded(sheet.currency.ep ?? null, LIMITS.currency.min, LIMITS.currency.max, 0),
      gp: bounded(sheet.currency.gp ?? null, LIMITS.currency.min, LIMITS.currency.max, 0),
      pp: bounded(sheet.currency.pp ?? null, LIMITS.currency.min, LIMITS.currency.max, 0),
    },
    inventory: sheet.inventory.map((entry) =>
      inventoryRow(catalog.items, `${sheet.weapons}, ${setup.weapons}`, entry),
    ),
    features: featureRows(sheet.features, catalog, feat, source),
    armorProficiencies: sheet.armor,
    weaponProficiencies: sheet.weapons,
    toolProficiencies: sheet.own?.tools || sheet.tools,
    languages: sheet.languages,
    notes: sheet.notes,
  };
  const counted = countedHitPoints(character, english);
  const own = sheet.own
    ? withOwnValues(character, sheet.own, sheet, counted)
    : withoutCounted(character, counted);
  return { character: finishImport(own, catalog, english), warnings };
}

export function missingNames(input: VttData, catalog: DdbCatalog): number {
  const { classes, species, background, spells } =
    input.format === 'foundry' ? foundrySheet(input.data) : roll20Sheet(input.data);
  const missing = (list: readonly { name: string }[], names: readonly string[]) => {
    const known = new Set(list.map((entry) => entry.name.toLowerCase()));
    return names.filter((name) => name.trim() && !known.has(name.trim().toLowerCase()))
      .length;
  };
  return (
    missing(
      catalog.classes,
      classes.map((entry) => entry.name),
    ) +
    missing(catalog.species, [species]) +
    missing(catalog.backgrounds, [background]) +
    missing(
      catalog.spells,
      spells.map((entry) => entry.name),
    )
  );
}
