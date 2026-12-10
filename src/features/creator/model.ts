import type {
  BackgroundEntry,
  ClassEntry,
  ClassSubclass,
  ItemEntry,
  SpeciesEntry,
} from '@/data/compendium/types';
import type {
  BuilderBackground,
  BuilderClass,
  BuilderEquipment,
  BuilderItem,
  BuilderSpecies,
} from '@/data/transform/builder';
import { subclassKey } from '@/features/character/compendiumSync';
import {
  ABILITY_KEYS,
  abilityModifier,
  createCharacter,
  parseArmorType,
  type AbilityKey,
  type Character,
  type FeatureItem,
  type InventoryItem,
  type KnownSpell,
  type SpellSlotLevel,
} from '@/features/character/model';
import { dieSize, hitPointGain } from '@/features/planner/model';
import { castingProfile, type CastingProfile } from '@/features/spellbook/casting';
import {
  assignValue,
  canRaise,
  POINT_BUY_BUDGET,
  POINT_BUY_COSTS,
  POINT_BUY_RANGE,
  pointBuySpent,
  STANDARD_ARRAY,
  type Assignment,
  type Scores,
} from '@/features/statgen/model';

export const CREATOR_KEY = 'fumble-creator';
export const CREATOR_VERSION = 1;
export const NAME_LIMIT = 80;
export const ABILITY_CAP = 20;
export const MANUAL_RANGE = { min: 3, max: 20 } as const;
export const STEPS = [
  'class',
  'background',
  'species',
  'abilities',
  'equipment',
  'spells',
  'details',
] as const;
export const METHODS = ['array', 'pointbuy', 'rolled', 'manual'] as const;
export const SIZES = ['S', 'M'] as const;
export const STANDARD_LANGUAGES = [
  'common-sign-language',
  'draconic',
  'dwarvish',
  'elvish',
  'giant',
  'gnomish',
  'goblin',
  'halfling',
  'orc',
] as const;
export const LANGUAGE_COUNT = 2;
export const CUSTOM_BACKGROUND = 'custom';
export const CUSTOM_ABILITY_COUNT = 3;
export const CUSTOM_SKILL_COUNT = 2;
export const CUSTOM_GOLD = 50;
export const CUSTOM_LIMITS = {
  name: 80,
  description: 2000,
  tool: 120,
  items: 2000,
} as const;
const TOOL_TYPES = new Set([
  'Instrument',
  "Artisan's Tools",
  'Tool',
  'Gaming Set',
  'Narzędzia rzemieślnicze',
  'Narzędzie',
  'Zestaw do gier',
]);
export const LINEAGE_KEYS: Readonly<Record<string, string>> = {
  Drow: 'drow',
  'High Elf': 'highElf',
  'Wood Elf': 'woodElf',
  Abyssal: 'abyssal',
  Chthonic: 'chthonic',
  Infernal: 'infernal',
};
export const CLASS_LANGUAGES: Readonly<Record<string, string>> = {
  Druid: 'druidic',
  Rogue: 'thieves-cant',
};

export type Step = (typeof STEPS)[number];
export type Method = (typeof METHODS)[number];
export type Size = (typeof SIZES)[number];
export type BonusMode = 'split' | 'spread';

export interface CustomBackground {
  name: string;
  description: string;
  abilities: AbilityKey[];
  feat: string;
  skills: string[];
  tool: string;
  items: string;
  gp: number;
}

export interface CreatorDraft {
  step: Step;
  classId: string;
  subclass: string;
  level: number;
  backgroundId: string;
  bonusMode: BonusMode;
  plus2: AbilityKey | null;
  plus1: AbilityKey | null;
  speciesId: string;
  size: Size | null;
  lineage: string;
  originFeat: string;
  method: Method;
  arrayAssign: Assignment;
  rolled: number[];
  rolledAssign: Assignment;
  pointBuy: Scores;
  manual: Scores;
  classSkills: string[];
  speciesSkills: string[];
  classEquipment: string;
  backgroundEquipment: string;
  languages: string[];
  cantrips: string[];
  spells: string[];
  name: string;
  custom?: CustomBackground;
}

export interface CreatorEntries {
  cls?: ClassEntry | undefined;
  subclass?: ClassSubclass | undefined;
  background?: BackgroundEntry | undefined;
  species?: SpeciesEntry | undefined;
  builderClass?: BuilderClass | undefined;
  builderBackground?: BuilderBackground | undefined;
  builderSpecies?: BuilderSpecies | undefined;
}

export type Issue =
  | 'class'
  | 'subclass'
  | 'background'
  | 'customBackground'
  | 'bonus'
  | 'species'
  | 'size'
  | 'lineage'
  | 'originFeat'
  | 'abilities'
  | 'classSkills'
  | 'speciesSkills'
  | 'classEquipment'
  | 'backgroundEquipment'
  | 'languages'
  | 'cantrips'
  | 'spells'
  | 'name';

export const ISSUE_STEP: Readonly<Record<Issue, Step>> = {
  class: 'class',
  subclass: 'class',
  background: 'background',
  customBackground: 'background',
  bonus: 'background',
  species: 'species',
  size: 'species',
  lineage: 'species',
  originFeat: 'species',
  abilities: 'abilities',
  classSkills: 'equipment',
  speciesSkills: 'species',
  classEquipment: 'equipment',
  backgroundEquipment: 'equipment',
  languages: 'equipment',
  cantrips: 'spells',
  spells: 'spells',
  name: 'details',
};

const fill = <T>(value: T) =>
  Object.fromEntries(ABILITY_KEYS.map((key) => [key, value])) as Record<AbilityKey, T>;

export function emptyDraft(): CreatorDraft {
  return {
    step: 'class',
    classId: '',
    subclass: '',
    level: 1,
    backgroundId: '',
    bonusMode: 'split',
    plus2: null,
    plus1: null,
    speciesId: '',
    size: null,
    lineage: '',
    originFeat: '',
    method: 'array',
    arrayAssign: fill(null),
    rolled: [],
    rolledAssign: fill(null),
    pointBuy: fill(POINT_BUY_RANGE.min),
    manual: fill(10),
    classSkills: [],
    speciesSkills: [],
    classEquipment: '',
    backgroundEquipment: '',
    languages: [],
    cantrips: [],
    spells: [],
    name: '',
  };
}

export function emptyCustom(): CustomBackground {
  return {
    name: '',
    description: '',
    abilities: [],
    feat: '',
    skills: [],
    tool: '',
    items: '',
    gp: 0,
  };
}

export function customComplete(custom: CustomBackground): boolean {
  return (
    Boolean(custom.name.trim()) &&
    new Set(custom.abilities).size === CUSTOM_ABILITY_COUNT &&
    custom.abilities.length === CUSTOM_ABILITY_COUNT &&
    Boolean(custom.feat) &&
    new Set(custom.skills).size === CUSTOM_SKILL_COUNT &&
    custom.skills.length === CUSTOM_SKILL_COUNT &&
    Boolean(custom.tool.trim())
  );
}

export function isToolItem(entry: Pick<ItemEntry, 'type' | 'rarity'>): boolean {
  return TOOL_TYPES.has(entry.type) && (!entry.rarity || entry.rarity === 'none');
}

export function parseCustomItems(
  text: string,
  items: ReadonlyMap<string, ItemEntry>,
): BuilderItem[] {
  const byName = new Map<string, string>();
  for (const entry of items.values()) {
    for (const name of [entry.name, entry.englishName])
      if (name && !byName.has(name.toLowerCase()))
        byName.set(name.toLowerCase(), entry.id);
  }
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 40)
    .map((line) => {
      const lead = /^(\d{1,3})\s*[x\u00d7]?\s+(.+)$/i.exec(line);
      const trail = /^(.+?)\s*[x\u00d7]\s*(\d{1,3})$/i.exec(line);
      const quantity = Math.max(1, Number(lead?.[1] ?? trail?.[2] ?? 1));
      const name = (lead?.[2] ?? trail?.[1] ?? line).trim().slice(0, 120);
      return { id: byName.get(name.toLowerCase()) ?? null, name, quantity };
    });
}

export function customBuilder(
  custom: CustomBackground,
  items: ReadonlyMap<string, ItemEntry>,
): BuilderBackground {
  return {
    abilities: custom.abilities,
    feat: custom.feat || null,
    featLabel: '',
    skills: custom.skills,
    equipment: [
      { key: 'A', items: parseCustomItems(custom.items, items), gp: custom.gp },
      { key: 'B', items: [], gp: CUSTOM_GOLD },
    ],
  };
}

export function customEntry(custom: CustomBackground, featName: string): BackgroundEntry {
  return {
    id: CUSTOM_BACKGROUND,
    name: custom.name.trim(),
    source: 'Homebrew',
    srd: false,
    abilityScores: '',
    skills: '',
    tools: custom.tool.trim(),
    feat: featName,
    entries: custom.description.trim() ? [custom.description.trim()] : [],
  };
}

export function englishName(entry: { name: string; englishName?: string }): string {
  return entry.englishName ?? entry.name;
}

export function speciesSizes(size: string): Size[] {
  return SIZES.filter((key) =>
    size.toLowerCase().includes(key === 'S' ? 'small' : 'medium'),
  );
}

export function baseScores(draft: CreatorDraft): Record<AbilityKey, number | null> {
  if (draft.method === 'pointbuy') return { ...draft.pointBuy };
  if (draft.method === 'manual') return { ...draft.manual };
  const values: readonly number[] =
    draft.method === 'array' ? STANDARD_ARRAY : draft.rolled;
  const assign = draft.method === 'array' ? draft.arrayAssign : draft.rolledAssign;
  return Object.fromEntries(
    ABILITY_KEYS.map((key) => {
      const index = assign[key];
      return [key, index === null ? null : (values[index] ?? null)];
    }),
  ) as Record<AbilityKey, number | null>;
}

export function bonusScores(draft: CreatorDraft, abilities: AbilityKey[]): Scores {
  const bonus = fill(0);
  if (draft.bonusMode === 'spread') {
    for (const key of abilities) bonus[key] = 1;
    return bonus;
  }
  if (draft.plus2 && abilities.includes(draft.plus2)) bonus[draft.plus2] = 2;
  if (draft.plus1 && draft.plus1 !== draft.plus2 && abilities.includes(draft.plus1))
    bonus[draft.plus1] = 1;
  return bonus;
}

export function finalScores(
  draft: CreatorDraft,
  abilities: AbilityKey[],
): Record<AbilityKey, number | null> {
  const base = baseScores(draft);
  const bonus = bonusScores(draft, abilities);
  return Object.fromEntries(
    ABILITY_KEYS.map((key) => {
      const value = base[key];
      return [key, value === null ? null : Math.min(ABILITY_CAP, value + bonus[key])];
    }),
  ) as Record<AbilityKey, number | null>;
}

export function bonusComplete(draft: CreatorDraft, abilities: AbilityKey[]): boolean {
  if (!abilities.length) return false;
  if (draft.bonusMode === 'spread') return true;
  return Boolean(
    draft.plus2 &&
    draft.plus1 &&
    draft.plus1 !== draft.plus2 &&
    abilities.includes(draft.plus2) &&
    abilities.includes(draft.plus1),
  );
}

export function rollAbility(rng: () => number): number {
  const rolls = Array.from({ length: 4 }, () => Math.floor(rng() * 6) + 1).sort(
    (a, b) => b - a,
  );
  return rolls[0]! + rolls[1]! + rolls[2]!;
}

export function assign(
  values: Assignment,
  ability: AbilityKey,
  index: number | null,
): Assignment {
  return assignValue(values, ability, index);
}

export { canRaise, POINT_BUY_BUDGET, POINT_BUY_COSTS, POINT_BUY_RANGE, pointBuySpent };

const ABILITY_BY_NAME: Readonly<Record<string, AbilityKey>> = {
  strength: 'str',
  dexterity: 'dex',
  constitution: 'con',
  intelligence: 'int',
  wisdom: 'wis',
  charisma: 'cha',
};

export function abilitiesIn(text: string): AbilityKey[] {
  return [
    ...new Set(
      (text.toLowerCase().match(/[a-z]+/g) ?? []).flatMap(
        (word) => ABILITY_BY_NAME[word] ?? [],
      ),
    ),
  ];
}

export function suggestedArray(cls: ClassEntry): Assignment {
  const order: AbilityKey[] = [];
  const add = (keys: AbilityKey[]) => {
    for (const key of keys) if (!order.includes(key)) order.push(key);
  };
  add(abilitiesIn(cls.primaryAbility).slice(0, 1));
  add(['con']);
  add(abilitiesIn(cls.primaryAbility));
  add(abilitiesIn(cls.savingThrows));
  add(['dex', 'wis', 'cha', 'int', 'str']);
  return Object.fromEntries(order.map((key, index) => [key, index])) as Assignment;
}

export function casting(
  entries: CreatorEntries,
  level: number,
  scores: Record<AbilityKey, number | null>,
): CastingProfile | null {
  if (!entries.cls) return null;
  const profile = castingProfile(entries.cls, entries.subclass, level, 0, '2024');
  if (!profile) return null;
  const modifier = abilityModifier(scores[profile.ability] ?? 10);
  return castingProfile(entries.cls, entries.subclass, level, modifier, '2024');
}

export function preparedLimit(profile: CastingProfile | null): number {
  return profile && profile.maxSpellLevel > 0 ? profile.limit : 0;
}

export function maxHitPoints(hitDie: string, con: number, level: number): number {
  const die = dieSize(hitDie);
  let total = 0;
  for (let index = 0; index < level; index++)
    total += hitPointGain(die, con, index === 0);
  return total;
}

export function sizeOptions(entries: CreatorEntries): Size[] {
  return speciesSizes(entries.species?.size ?? '');
}

export const PRIMARY_MINIMUM = 13;
export const CONSTITUTION_MINIMUM = 10;

export type Warning =
  | { kind: 'duplicateSkill'; skill: string; step: Step }
  | { kind: 'duplicateFeat'; step: Step }
  | { kind: 'lowPrimary'; ability: AbilityKey; score: number; step: Step }
  | { kind: 'lowCasting'; ability: AbilityKey; score: number; step: Step }
  | { kind: 'lowConstitution'; score: number; step: Step };

export function warnings(
  draft: CreatorDraft,
  entries: CreatorEntries,
  scores: Record<AbilityKey, number | null>,
  profile: CastingProfile | null,
  repeatable: (featId: string) => boolean,
): Warning[] {
  const list: Warning[] = [];
  const background = entries.builderBackground?.skills ?? [];
  for (const skill of draft.speciesSkills)
    if (background.includes(skill))
      list.push({ kind: 'duplicateSkill', skill, step: 'species' });
  for (const skill of draft.classSkills)
    if (background.includes(skill) || draft.speciesSkills.includes(skill))
      list.push({ kind: 'duplicateSkill', skill, step: 'equipment' });
  const feat = entries.builderBackground?.feat;
  if (draft.originFeat && draft.originFeat === feat && !repeatable(feat))
    list.push({ kind: 'duplicateFeat', step: 'species' });
  const primaries = entries.cls ? abilitiesIn(entries.cls.primaryAbility) : [];
  const best = primaries
    .filter((ability) => scores[ability] !== null)
    .sort((a, b) => scores[b]! - scores[a]!)[0];
  if (best && scores[best]! < PRIMARY_MINIMUM)
    list.push({
      kind: 'lowPrimary',
      ability: best,
      score: scores[best]!,
      step: 'abilities',
    });
  const castingScore = profile ? scores[profile.ability] : null;
  if (
    profile &&
    castingScore !== null &&
    !primaries.includes(profile.ability) &&
    castingScore < PRIMARY_MINIMUM
  )
    list.push({
      kind: 'lowCasting',
      ability: profile.ability,
      score: castingScore,
      step: 'abilities',
    });
  if (scores.con !== null && scores.con < CONSTITUTION_MINIMUM)
    list.push({ kind: 'lowConstitution', score: scores.con, step: 'abilities' });
  return list;
}

export function issues(draft: CreatorDraft, entries: CreatorEntries): Issue[] {
  const list: Issue[] = [];
  const abilities = (entries.builderBackground?.abilities ?? []) as AbilityKey[];
  const scores = finalScores(draft, abilities);
  const profile = casting(entries, draft.level, scores);
  if (!entries.cls) list.push('class');
  else if (draft.level >= 3 && entries.cls.subclasses.length && !entries.subclass)
    list.push('subclass');
  if (!entries.background) list.push('background');
  else if (
    entries.background.id === CUSTOM_BACKGROUND &&
    !customComplete(draft.custom ?? emptyCustom())
  )
    list.push('customBackground');
  else if (!bonusComplete(draft, abilities)) list.push('bonus');
  if (!entries.species) list.push('species');
  else {
    const sizes = sizeOptions(entries);
    if (sizes.length > 1 && !draft.size) list.push('size');
    const lineages = entries.builderSpecies?.lineages ?? [];
    if (lineages.length && !lineages.some((item) => item.name === draft.lineage))
      list.push('lineage');
    if (entries.builderSpecies?.originFeat && !draft.originFeat) list.push('originFeat');
    const skills = entries.builderSpecies?.skills;
    if (skills && draft.speciesSkills.length !== skills.count) list.push('speciesSkills');
  }
  if (ABILITY_KEYS.some((key) => scores[key] === null)) list.push('abilities');
  const classSkills = entries.builderClass?.skills;
  if (classSkills && draft.classSkills.length !== classSkills.count)
    list.push('classSkills');
  if (
    entries.builderClass?.equipment.length &&
    !entries.builderClass.equipment.some((option) => option.key === draft.classEquipment)
  )
    list.push('classEquipment');
  if (
    entries.builderBackground?.equipment.length &&
    !entries.builderBackground.equipment.some(
      (option) => option.key === draft.backgroundEquipment,
    )
  )
    list.push('backgroundEquipment');
  if (draft.languages.length !== LANGUAGE_COUNT) list.push('languages');
  if (profile && draft.cantrips.length !== profile.cantrips) list.push('cantrips');
  if (draft.spells.length !== preparedLimit(profile)) list.push('spells');
  if (!draft.name.trim()) list.push('name');
  return list;
}

export interface BuildContext extends CreatorEntries {
  items: ReadonlyMap<string, ItemEntry>;
  spellNames: ReadonlyMap<
    string,
    { name: string; level: number; concentration?: boolean }
  >;
  languageNames: ReadonlyMap<string, string>;
  originFeatName: string;
  originFeatNotes: string;
  backgroundFeatName?: string;
  backgroundFeatNotes?: string;
  names: { cls: string; species: string };
  labels: {
    lineage: string;
    lineageNames: Readonly<Record<string, string>>;
    size: string;
    sizes: Record<Size, string>;
    customBackground?: string;
  };
}

export function inventoryFor(
  option: BuilderEquipment | undefined,
  items: ReadonlyMap<string, ItemEntry>,
  makeId: () => string,
): InventoryItem[] {
  return (option?.items ?? []).map((part) => {
    const entry = part.id ? items.get(part.id) : undefined;
    const armorType = entry ? parseArmorType(entry.type) : undefined;
    const baseAc = entry ? Number.parseInt(entry.ac, 10) : NaN;
    return {
      id: makeId(),
      name: entry?.name ?? part.name,
      quantity: part.quantity,
      notes: entry ? [entry.type, entry.rarity].filter(Boolean).join(' - ') : '',
      ...(entry ? { itemId: entry.id } : {}),
      ...(armorType ? { armorType, equipped: true } : {}),
      ...(Number.isFinite(baseAc) ? { baseAc } : {}),
    };
  });
}

function slotsFor(profile: CastingProfile | null): SpellSlotLevel[] {
  if (!profile) return [];
  const slots = profile.slots.flatMap((count, index) =>
    count > 0
      ? [
          {
            level: index + 1,
            longRestMax: count,
            usedLongRest: 0,
            shortRestMax: 0,
            usedShortRest: 0,
          },
        ]
      : [],
  );
  if (profile.pact) {
    const existing = slots.find((slot) => slot.level === profile.pact!.level);
    if (existing) existing.shortRestMax = profile.pact.count;
    else
      slots.push({
        level: profile.pact.level,
        longRestMax: 0,
        usedLongRest: 0,
        shortRestMax: profile.pact.count,
        usedShortRest: 0,
      });
  }
  return slots.sort((a, b) => a.level - b.level);
}

export function buildCharacter(
  draft: CreatorDraft,
  context: BuildContext,
  makeId: () => string = () => crypto.randomUUID(),
  now = Date.now(),
): Character {
  const abilities = (context.builderBackground?.abilities ?? []) as AbilityKey[];
  const scores = finalScores(draft, abilities) as Scores;
  const profile = casting(context, draft.level, scores);
  const con = abilityModifier(scores.con);
  const hp = context.cls ? maxHitPoints(context.cls.hitDie, con, draft.level) : 0;
  const classOption = context.builderClass?.equipment.find(
    (option) => option.key === draft.classEquipment,
  );
  const backgroundOption = context.builderBackground?.equipment.find(
    (option) => option.key === draft.backgroundEquipment,
  );
  const lineage = context.builderSpecies?.lineages.find(
    (item) => item.name === draft.lineage,
  );
  const features: FeatureItem[] = [];
  const speciesName = context.names.species;
  if (lineage)
    features.push({
      id: makeId(),
      name: `${context.labels.lineage}: ${context.labels.lineageNames[lineage.name] ?? lineage.name}`,
      source: speciesName,
      notes: '',
    });
  if (draft.size && sizeOptions(context).length > 1)
    features.push({
      id: makeId(),
      name: `${context.labels.size}: ${context.labels.sizes[draft.size]}`,
      source: speciesName,
      notes: '',
    });
  const custom =
    context.background?.id === CUSTOM_BACKGROUND ? (draft.custom ?? emptyCustom()) : null;
  if (custom) {
    if (custom.description.trim())
      features.push({
        id: makeId(),
        name: custom.name.trim(),
        source: context.labels.customBackground ?? '',
        notes: custom.description.trim(),
      });
    if (custom.feat)
      features.push({
        id: makeId(),
        name: context.backgroundFeatName ?? custom.feat,
        source: custom.name.trim(),
        notes: context.backgroundFeatNotes ?? '',
        featId: custom.feat,
      });
  }
  if (draft.originFeat)
    features.push({
      id: makeId(),
      name: context.originFeatName,
      source: speciesName,
      notes: context.originFeatNotes,
      featId: draft.originFeat,
    });
  const known = (ids: string[], source: string): KnownSpell[] =>
    ids.flatMap((id) => {
      const spell = context.spellNames.get(id);
      return spell
        ? [
            {
              id: makeId(),
              name: spell.name,
              level: spell.level,
              prepared: true,
              source,
              spellId: id,
              ...(spell.concentration ? { concentration: true } : {}),
            },
          ]
        : [];
    });
  const className = context.names.cls;
  const speciesSpells = lineage ? lineage.spells : (context.builderSpecies?.spells ?? []);
  const classLanguage = context.cls
    ? CLASS_LANGUAGES[englishName(context.cls)]
    : undefined;
  const languages = [
    'common',
    ...draft.languages,
    ...(classLanguage ? [classLanguage] : []),
  ].map((id) => context.languageNames.get(id) ?? id);
  const skills = [
    ...new Set([
      ...(context.builderBackground?.skills ?? []),
      ...draft.classSkills,
      ...draft.speciesSkills,
    ]),
  ];
  const base = createCharacter(draft.name.trim());
  return {
    ...base,
    id: makeId(),
    className: context.cls?.id ?? '',
    subclass: context.subclass ? subclassKey(context.subclass) : '',
    level: draft.level,
    species: context.species?.id ?? '',
    background: custom ? custom.name.trim() : (context.background?.id ?? ''),
    ...(custom ? { toolProficiencies: custom.tool.trim() } : {}),
    abilities: scores,
    skillProficiencies: skills,
    hp: { current: hp, max: hp, temp: 0 },
    spellcastingAbility: profile?.ability ?? null,
    spellSlots: slotsFor(profile),
    spells: [
      ...known(speciesSpells, speciesName),
      ...known([...draft.cantrips, ...draft.spells], className),
    ],
    currency: {
      ...base.currency,
      gp: (classOption?.gp ?? 0) + (backgroundOption?.gp ?? 0),
    },
    inventory: [
      ...inventoryFor(classOption, context.items, makeId),
      ...inventoryFor(backgroundOption, context.items, makeId),
    ],
    features,
    languages: [...new Set(languages)].join(', '),
    createdAt: now,
    updatedAt: now,
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const text = (value: unknown, limit = 200): value is string =>
  typeof value === 'string' && value.length <= limit;

const ability = (value: unknown): value is AbilityKey | null =>
  value === null || ABILITY_KEYS.includes(value as AbilityKey);

const strings = (value: unknown, limit = 40): value is string[] =>
  Array.isArray(value) && value.length <= limit && value.every((item) => text(item));

const whole = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

function scoreSet(value: unknown, min: number, max: number): value is Scores {
  return record(value) && ABILITY_KEYS.every((key) => whole(value[key], min, max));
}

function assignment(value: unknown, size: number): value is Assignment {
  if (!record(value)) return false;
  const used = ABILITY_KEYS.map((key) => value[key]).filter((item) => item !== null);
  return (
    ABILITY_KEYS.every((key) => value[key] === null || whole(value[key], 0, size - 1)) &&
    new Set(used).size === used.length
  );
}

export function isCreatorDraft(value: unknown): value is CreatorDraft {
  return (
    record(value) &&
    STEPS.includes(value.step as Step) &&
    text(value.classId) &&
    text(value.subclass) &&
    whole(value.level, 1, 20) &&
    text(value.backgroundId) &&
    (value.bonusMode === 'split' || value.bonusMode === 'spread') &&
    ability(value.plus2) &&
    ability(value.plus1) &&
    text(value.speciesId) &&
    (value.size === null || SIZES.includes(value.size as Size)) &&
    text(value.lineage) &&
    text(value.originFeat) &&
    METHODS.includes(value.method as Method) &&
    assignment(value.arrayAssign, STANDARD_ARRAY.length) &&
    Array.isArray(value.rolled) &&
    value.rolled.length <= 6 &&
    value.rolled.every((score) => whole(score, 3, 18)) &&
    assignment(value.rolledAssign, value.rolled.length) &&
    scoreSet(value.pointBuy, POINT_BUY_RANGE.min, POINT_BUY_RANGE.max) &&
    scoreSet(value.manual, MANUAL_RANGE.min, MANUAL_RANGE.max) &&
    strings(value.classSkills) &&
    strings(value.speciesSkills) &&
    text(value.classEquipment, 4) &&
    text(value.backgroundEquipment, 4) &&
    strings(value.languages) &&
    strings(value.cantrips) &&
    strings(value.spells, 60) &&
    text(value.name, NAME_LIMIT) &&
    (value.custom === undefined || isCustomBackground(value.custom))
  );
}

export function isCustomBackground(value: unknown): value is CustomBackground {
  return (
    record(value) &&
    text(value.name, CUSTOM_LIMITS.name) &&
    text(value.description, CUSTOM_LIMITS.description) &&
    Array.isArray(value.abilities) &&
    value.abilities.length <= CUSTOM_ABILITY_COUNT &&
    value.abilities.every((key) => ABILITY_KEYS.includes(key as AbilityKey)) &&
    text(value.feat) &&
    strings(value.skills, CUSTOM_SKILL_COUNT) &&
    text(value.tool, CUSTOM_LIMITS.tool) &&
    text(value.items, CUSTOM_LIMITS.items) &&
    whole(value.gp, 0, CUSTOM_GOLD)
  );
}

export function isCreatorBackup(
  value: unknown,
): value is { state: { draft: CreatorDraft }; version: number } {
  return (
    record(value) &&
    value.version === CREATOR_VERSION &&
    record(value.state) &&
    isCreatorDraft(value.state.draft)
  );
}
