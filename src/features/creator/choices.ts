import { sourceEdition } from '@/data/compendium/sources';
import type {
  ClassEntry,
  FeatEntry,
  ItemEntry,
  OptionalFeatureEntry,
  SpellEntry,
} from '@/data/compendium/types';
import type {
  BuilderData,
  BuilderSpecies,
  BuilderSpellGrant,
  EquipmentChoice,
  ToolChoice,
} from '@/data/transform/builder';
import { ABILITY_KEYS, SKILLS, type AbilityKey } from '@/features/character/model';
import { onClassList } from './grants';

export const SPELL_ABILITIES: readonly AbilityKey[] = ['int', 'wis', 'cha'];
export const SPELL_SOURCES = ['species', 'background', 'origin', 'extra'] as const;
export type SpellSource = (typeof SPELL_SOURCES)[number];

function englishName(entry: { name: string; englishName?: string }): string {
  return entry.englishName ?? entry.name;
}

export function speciesGrant(
  species: BuilderSpecies | undefined,
  lineage: string,
): BuilderSpellGrant | undefined {
  if (!species) return undefined;
  if (species.lineages.length)
    return species.lineages.find((item) => item.name === lineage);
  return species;
}

export function grantSpells(
  grant: BuilderSpellGrant | undefined,
  level: number,
): string[] {
  if (!grant) return [];
  return [
    ...grant.spells,
    ...Object.entries(grant.levelSpells ?? {})
      .filter(([at]) => Number(at) <= level)
      .flatMap(([, ids]) => ids),
  ];
}

export function grantAbilities(grant: BuilderSpellGrant | undefined): AbilityKey[] {
  return (grant?.ability ?? []) as AbilityKey[];
}

export function speciesSpellOptions(
  spells: readonly SpellEntry[],
  grant: BuilderSpellGrant | undefined,
): SpellEntry[] {
  const lists = grant?.spellChoice?.lists ?? [];
  return spells.filter(
    (spell) => spell.level === 0 && lists.some((list) => onClassList(spell, list)),
  );
}

export type ProficiencyKind = 'skill' | ToolChoice;

export interface FeatProficiencies {
  count: number;
  kinds: readonly ProficiencyKind[];
  skills?: readonly string[];
}

export const FEAT_PROFICIENCIES: Readonly<Record<string, FeatProficiencies>> = {
  skilled: {
    count: 3,
    kinds: ['skill', 'toolArtisan', 'instrumentMusical', 'setGaming'],
  },
  crafter: { count: 3, kinds: ['toolArtisan'] },
  musician: { count: 3, kinds: ['instrumentMusical'] },
  'harper-agent': { count: 1, kinds: ['instrumentMusical'] },
  'purple-dragon-rook': {
    count: 1,
    kinds: ['skill'],
    skills: ['insight', 'performance', 'persuasion'],
  },
};

export const FEAT_LANGUAGES: Readonly<Record<string, string>> = {
  'harper-agent': 'thieves-cant',
  'cult-of-the-dragon-initiate': 'draconic',
};

const CASTING_CHOICE = /Intelligence, Wisdom, or Charisma is your spellcasting ability/i;

export function featCastingChoice(feat: FeatEntry | undefined): boolean {
  return Boolean(feat && CASTING_CHOICE.test(JSON.stringify(feat.entries)));
}

export interface ProficiencyOption {
  id: string;
  kind: ProficiencyKind;
  name: string;
}

export function featProficiencyOptions(
  rule: FeatProficiencies,
  items: readonly ItemEntry[],
): ProficiencyOption[] {
  return rule.kinds.flatMap((kind): ProficiencyOption[] =>
    kind === 'skill'
      ? (rule.skills ?? SKILLS.map((skill) => skill.id)).map((id) => ({
          id,
          kind,
          name: id,
        }))
      : choiceItems(kind, items).map((item) => ({ id: item.id, kind, name: item.name })),
  );
}

const FOCUS_ITEMS: Readonly<Partial<Record<EquipmentChoice, readonly string[]>>> = {
  focusSpellcastingArcane: ['crystal', 'orb', 'rod', 'staff', 'wand'],
  focusSpellcastingHoly: ['amulet', 'emblem', 'reliquary'],
  focusSpellcastingDruidic: ['sprig-of-mistletoe', 'wooden-staff', 'yew-wand'],
};

const TOOL_TYPES: Readonly<Partial<Record<EquipmentChoice, readonly string[]>>> = {
  toolArtisan: ["Artisan's Tools", 'Narzędzia rzemieślnicze'],
  instrumentMusical: ['Instrument'],
  setGaming: ['Gaming Set', 'Zestaw do gier'],
};

function mundane(item: ItemEntry): boolean {
  return !item.rarity || item.rarity === 'none';
}

export function choiceItems(
  choice: EquipmentChoice,
  items: readonly ItemEntry[],
): ItemEntry[] {
  const current = items.filter(
    (item) => sourceEdition(item.source) === '2024' && mundane(item),
  );
  const focus = FOCUS_ITEMS[choice];
  if (focus) return current.filter((item) => focus.includes(item.id));
  const types = TOOL_TYPES[choice];
  if (types) return current.filter((item) => types.includes(item.type));
  const melee = choice.endsWith('Melee');
  const category = choice.startsWith('weaponSimple') ? 'simple' : 'martial';
  return current.filter(
    (item) =>
      item.weaponCategory === category &&
      (!melee || item.type === 'Melee Weapon' || item.type === 'Broń do walki wręcz'),
  );
}

export function equipmentKey(source: 'class' | 'background', index: number): string {
  return `${source}:${index}`;
}

export interface ClassChoices {
  improvements: number[];
  masteries: number;
  styles: string[];
  expertise: number;
  expertiseFrom: string[] | null;
  invocations: number;
  metamagic: number;
  languages: number;
}

const SCHOLAR_SKILLS = [
  'arcana',
  'history',
  'investigation',
  'medicine',
  'nature',
  'religion',
];
const STYLE_CATEGORIES: Readonly<Record<string, string>> = {
  Paladin: 'FS:P',
  Ranger: 'FS:R',
};

function tableValue(cls: ClassEntry, header: string, level: number): number | null {
  const index = cls.table.headers.indexOf(header);
  if (index < 0) return null;
  const value = Number.parseInt(cls.table.rows[level - 1]?.[index] ?? '', 10);
  return Number.isFinite(value) ? value : 0;
}

export function classChoices(cls: ClassEntry | undefined, level: number): ClassChoices {
  const none: ClassChoices = {
    improvements: [],
    masteries: 0,
    styles: [],
    expertise: 0,
    expertiseFrom: null,
    invocations: 0,
    metamagic: 0,
    languages: 0,
  };
  if (!cls || sourceEdition(cls.source) !== '2024') return none;
  const features = cls.features.filter((feature) => feature.level <= level);
  const has = (name: string) => features.some((feature) => feature.name === name);
  const count = (name: string) =>
    features.filter((feature) => feature.name === name).length;
  const className = englishName(cls);
  const scholar = has('Scholar');
  const extraStyle = STYLE_CATEGORIES[className];
  return {
    improvements: features
      .filter((feature) =>
        ['Ability Score Improvement', 'Epic Boon'].includes(feature.name),
      )
      .map((feature) => feature.level),
    masteries: has('Weapon Mastery')
      ? (tableValue(cls, 'Weapon Mastery', level) ?? 2)
      : 0,
    styles: has('Fighting Style')
      ? ['Fighting Style', ...(extraStyle ? [extraStyle] : [])]
      : [],
    expertise:
      count('Expertise') * 2 + (has('Deft Explorer') ? 1 : 0) + (scholar ? 1 : 0),
    expertiseFrom: scholar ? SCHOLAR_SKILLS : null,
    invocations: tableValue(cls, 'Invocations', level) ?? 0,
    metamagic: count('Metamagic') * 2,
    languages: has('Deft Explorer') ? 2 : 0,
  };
}

export function masteryWeapons(
  cls: ClassEntry,
  items: readonly ItemEntry[],
): Array<ItemEntry & { mastery: string }> {
  const className = englishName(cls);
  return items.filter(
    (item): item is ItemEntry & { mastery: string } =>
      sourceEdition(item.source) === '2024' &&
      mundane(item) &&
      Boolean(item.mastery) &&
      (item.weaponCategory === 'simple' ||
        (item.weaponCategory === 'martial' &&
          (className !== 'Rogue' || /finesse|light/i.test(item.properties)))),
  );
}

export function optionList(
  options: readonly OptionalFeatureEntry[],
  type: string,
  level: number,
  data: Pick<BuilderData, 'options'>,
  chosen: readonly string[],
): OptionalFeatureEntry[] {
  return options.filter((option) => {
    if (option.featureType !== type || sourceEdition(option.source) !== '2024')
      return false;
    const rule = data.options?.[option.id];
    if (!rule) return chosen.includes(option.id);
    return (
      rule.level <= level && (rule.requires ?? []).every((id) => chosen.includes(id))
    );
  });
}

export const ASI_FEAT = 'ability-score-improvement';

export interface Improvement {
  level: number;
  feat: string;
  abilities: AbilityKey[];
  max?: number;
}

export function improvementCap(level: number): number {
  return level >= 19 ? 30 : 20;
}

export function featAbilities(
  data: Pick<BuilderData, 'feats'>,
  featId: string,
): { ability: AbilityKey[]; max: number } | undefined {
  if (featId === ASI_FEAT) return { ability: [...ABILITY_KEYS], max: 20 };
  const rule = data.feats?.[featId];
  return rule ? { ability: rule.ability as AbilityKey[], max: rule.max } : undefined;
}

export function improvementCount(
  featId: string,
  data: Pick<BuilderData, 'feats'>,
): number {
  if (featId === ASI_FEAT) return 2;
  return featAbilities(data, featId) ? 1 : 0;
}

const LEVEL_PREREQ = /Level (\d+)\+/;
const ABILITY_PREREQ =
  /(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) (\d+)\+/g;
const ABILITY_NAMES: Readonly<Record<string, AbilityKey>> = {
  Strength: 'str',
  Dexterity: 'dex',
  Constitution: 'con',
  Intelligence: 'int',
  Wisdom: 'wis',
  Charisma: 'cha',
};

export function meetsPrerequisite(
  prerequisite: string | undefined,
  level: number,
  scores: Partial<Record<AbilityKey, number | null>>,
): boolean {
  if (!prerequisite) return true;
  return prerequisite.split(/\s+or\s+/i).some((part) => {
    const needed = Number(LEVEL_PREREQ.exec(part)?.[1] ?? 0);
    if (needed > level) return false;
    for (const match of part.matchAll(ABILITY_PREREQ))
      if ((scores[ABILITY_NAMES[match[1]!]!] ?? 0) < Number(match[2])) return false;
    return true;
  });
}

export function featCategory(level: number): 'General' | 'Epic Boon' {
  return level >= 19 ? 'Epic Boon' : 'General';
}
