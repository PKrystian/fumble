import { ABILITY_KEYS, type AbilityKey } from '@/features/character/model';
import { emptyDraft, type CreatorDraft } from '@/features/creator/model';
import { STANDARD_ARRAY, type Assignment } from '@/features/statgen/model';
import { PREMADE_NAMES, type PremadeId } from './ids';

export type Style = 'melee' | 'ranged' | 'magic' | 'support';
export type Complexity = 'simple' | 'medium' | 'complex';
export type Scene = 'talk' | 'explore' | 'lore';

export interface Premade {
  id: PremadeId;
  name: string;
  style: Style;
  complexity: Complexity;
  scene: Scene;
  scores: Record<AbilityKey, number>;
  draft: Partial<CreatorDraft>;
}

function assignment(scores: Record<AbilityKey, number>): Assignment {
  return Object.fromEntries(
    ABILITY_KEYS.map((key) => [key, STANDARD_ARRAY.indexOf(scores[key] as never)]),
  ) as Assignment;
}

function premade(
  id: PremadeId,
  style: Style,
  complexity: Complexity,
  scene: Scene,
  scores: Record<AbilityKey, number>,
  draft: Partial<CreatorDraft>,
): Premade {
  return { id, name: PREMADE_NAMES[id], style, complexity, scene, scores, draft };
}

export const PREMADES: Premade[] = [
  premade(
    'barbarian',
    'melee',
    'simple',
    'explore',
    { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
    {
      lineage: 'Stone Giant',
      toolPicks: { background: 'dice-set' },
      masteries: ['greataxe', 'handaxe'],
      classId: 'barbarian',
      backgroundId: 'soldier',
      speciesId: 'goliath',
      plus2: 'str',
      plus1: 'con',
      classSkills: ['perception', 'survival'],
      classEquipment: 'A',
      backgroundEquipment: 'A',
      languages: ['giant', 'dwarvish'],
    },
  ),
  premade(
    'bard',
    'support',
    'medium',
    'talk',
    { str: 8, dex: 14, con: 13, int: 10, wis: 12, cha: 15 },
    {
      spellAbilities: { background: 'cha', species: 'cha' },
      equipmentPicks: { 'class:2': 'lute', 'background:2': 'amulet' },
      classTools: ['lute', 'flute', 'drum'],
      classId: 'bard',
      backgroundId: 'acolyte',
      speciesId: 'tiefling',
      size: 'M',
      lineage: 'Infernal',
      plus2: 'cha',
      plus1: 'wis',
      classSkills: ['performance', 'persuasion', 'deception'],
      classEquipment: 'A',
      backgroundEquipment: 'A',
      languages: ['elvish', 'halfling'],
      cantrips: ['vicious-mockery', 'minor-illusion'],
      spells: ['healing-word', 'dissonant-whispers', 'charm-person', 'faerie-fire'],
      featSpells: {
        background: {
          list: 'Cleric',
          cantrips: ['guidance', 'spare-the-dying'],
          spells: ['sanctuary'],
        },
      },
    },
  ),
  premade(
    'cleric',
    'support',
    'medium',
    'lore',
    { str: 13, dex: 10, con: 14, int: 8, wis: 15, cha: 12 },
    {
      spellAbilities: { background: 'wis' },
      equipmentPicks: { 'class:3': 'emblem', 'background:2': 'amulet' },
      classId: 'cleric',
      backgroundId: 'acolyte',
      speciesId: 'dwarf',
      plus2: 'wis',
      plus1: 'cha',
      classSkills: ['medicine', 'persuasion'],
      classEquipment: 'A',
      backgroundEquipment: 'A',
      languages: ['dwarvish', 'giant'],
      cantrips: ['sacred-flame', 'guidance', 'light'],
      spells: ['bless', 'cure-wounds', 'guiding-bolt', 'healing-word'],
      order: 'protector',
      featSpells: {
        background: {
          list: 'Cleric',
          cantrips: ['thaumaturgy', 'spare-the-dying'],
          spells: ['sanctuary'],
        },
      },
    },
  ),
  premade(
    'druid',
    'magic',
    'medium',
    'explore',
    { str: 8, dex: 13, con: 14, int: 12, wis: 15, cha: 10 },
    {
      spellAbilities: { background: 'wis', species: 'wis' },
      equipmentPicks: { 'class:3': 'sprig-of-mistletoe' },
      classId: 'druid',
      backgroundId: 'sage',
      speciesId: 'elf-xphb',
      lineage: 'Wood Elf',
      speciesSkills: ['perception'],
      plus2: 'wis',
      plus1: 'con',
      classSkills: ['nature', 'animal-handling'],
      classEquipment: 'A',
      backgroundEquipment: 'A',
      languages: ['elvish', 'gnomish'],
      cantrips: ['produce-flame', 'guidance'],
      spells: ['entangle', 'healing-word', 'goodberry', 'thunderwave'],
      order: 'warden',
      featSpells: {
        background: {
          list: 'Wizard',
          cantrips: ['mage-hand', 'prestidigitation'],
          spells: ['find-familiar'],
        },
      },
    },
  ),
  premade(
    'fighter',
    'melee',
    'simple',
    'explore',
    { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
    {
      toolPicks: { background: 'dice-set' },
      fightingStyle: 'great-weapon-fighting',
      masteries: ['greatsword', 'handaxe', 'longbow'],
      classId: 'fighter',
      backgroundId: 'soldier',
      speciesId: 'orc',
      plus2: 'str',
      plus1: 'con',
      classSkills: ['perception', 'survival'],
      classEquipment: 'A',
      backgroundEquipment: 'A',
      languages: ['orc', 'giant'],
    },
  ),
  premade(
    'monk',
    'melee',
    'medium',
    'explore',
    { str: 10, dex: 15, con: 13, int: 8, wis: 14, cha: 12 },
    {
      featPicks: { origin: ['athletics', 'history', 'religion'] },
      classTools: ['calligrapher-s-supplies'],
      classId: 'monk',
      backgroundId: 'criminal',
      speciesId: 'human',
      size: 'M',
      originFeat: 'skilled',
      speciesSkills: ['perception'],
      plus2: 'dex',
      plus1: 'con',
      classSkills: ['acrobatics', 'insight'],
      classEquipment: 'A',
      backgroundEquipment: 'A',
      languages: ['elvish', 'halfling'],
    },
  ),
  premade(
    'paladin',
    'melee',
    'medium',
    'talk',
    { str: 15, dex: 10, con: 13, int: 8, wis: 12, cha: 14 },
    {
      lineage: 'Gold / Fire',
      toolPicks: { background: 'dice-set' },
      equipmentPicks: { 'class:4': 'emblem' },
      masteries: ['longsword', 'javelin'],
      classId: 'paladin',
      backgroundId: 'soldier',
      speciesId: 'dragonborn',
      plus2: 'str',
      plus1: 'con',
      classSkills: ['persuasion', 'insight'],
      classEquipment: 'A',
      backgroundEquipment: 'A',
      languages: ['draconic', 'dwarvish'],
      spells: ['divine-smite', 'cure-wounds'],
    },
  ),
  premade(
    'ranger',
    'ranged',
    'medium',
    'explore',
    { str: 10, dex: 15, con: 13, int: 8, wis: 14, cha: 12 },
    {
      spellAbilities: { species: 'wis' },
      masteries: ['longbow', 'shortsword'],
      classId: 'ranger',
      backgroundId: 'criminal',
      speciesId: 'elf-xphb',
      lineage: 'Wood Elf',
      speciesSkills: ['perception'],
      plus2: 'dex',
      plus1: 'con',
      classSkills: ['survival', 'nature', 'animal-handling'],
      classEquipment: 'A',
      backgroundEquipment: 'A',
      languages: ['elvish', 'gnomish'],
      spells: ['ensnaring-strike', 'cure-wounds'],
    },
  ),
  premade(
    'rogue',
    'ranged',
    'simple',
    'talk',
    { str: 8, dex: 15, con: 13, int: 14, wis: 10, cha: 12 },
    {
      masteries: ['dagger', 'shortbow'],
      expertise: ['stealth', 'perception'],
      classId: 'rogue',
      backgroundId: 'criminal',
      speciesId: 'halfling',
      plus2: 'dex',
      plus1: 'int',
      classSkills: ['acrobatics', 'perception', 'deception', 'investigation'],
      classEquipment: 'A',
      backgroundEquipment: 'A',
      languages: ['halfling', 'goblin', 'elvish'],
    },
  ),
  premade(
    'sorcerer',
    'magic',
    'medium',
    'talk',
    { str: 8, dex: 13, con: 14, int: 10, wis: 12, cha: 15 },
    {
      lineage: 'Red / Fire',
      spellAbilities: { background: 'cha' },
      equipmentPicks: { 'background:2': 'amulet' },
      classId: 'sorcerer',
      backgroundId: 'acolyte',
      speciesId: 'dragonborn',
      plus2: 'cha',
      plus1: 'wis',
      classSkills: ['arcana', 'intimidation'],
      classEquipment: 'A',
      backgroundEquipment: 'A',
      languages: ['draconic', 'elvish'],
      cantrips: ['fire-bolt', 'light', 'mage-hand', 'prestidigitation'],
      spells: ['magic-missile', 'shield'],
      featSpells: {
        background: {
          list: 'Cleric',
          cantrips: ['guidance', 'sacred-flame'],
          spells: ['bless'],
        },
      },
    },
  ),
  premade(
    'warlock',
    'magic',
    'complex',
    'talk',
    { str: 8, dex: 14, con: 13, int: 12, wis: 10, cha: 15 },
    {
      spellAbilities: { background: 'cha', species: 'cha' },
      equipmentPicks: { 'background:2': 'amulet' },
      invocations: ['eldritch-mind'],
      classId: 'warlock',
      backgroundId: 'acolyte',
      speciesId: 'elf-xphb',
      lineage: 'Drow',
      speciesSkills: ['perception'],
      plus2: 'cha',
      plus1: 'int',
      classSkills: ['arcana', 'deception'],
      classEquipment: 'A',
      backgroundEquipment: 'A',
      languages: ['elvish', 'goblin'],
      cantrips: ['eldritch-blast', 'minor-illusion'],
      spells: ['hex', 'hellish-rebuke'],
      featSpells: {
        background: {
          list: 'Cleric',
          cantrips: ['guidance', 'spare-the-dying'],
          spells: ['healing-word'],
        },
      },
    },
  ),
  premade(
    'wizard',
    'magic',
    'complex',
    'lore',
    { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
    {
      spellAbilities: { background: 'int' },
      bookSpells: ['mage-armor', 'feather-fall'],
      classId: 'wizard',
      backgroundId: 'sage',
      speciesId: 'human',
      size: 'M',
      originFeat: 'alert',
      speciesSkills: ['insight'],
      plus2: 'int',
      plus1: 'con',
      classSkills: ['investigation', 'medicine'],
      classEquipment: 'A',
      backgroundEquipment: 'A',
      languages: ['elvish', 'draconic'],
      cantrips: ['fire-bolt', 'mage-hand', 'light'],
      spells: ['magic-missile', 'shield', 'sleep', 'detect-magic'],
      featSpells: {
        background: {
          list: 'Wizard',
          cantrips: ['minor-illusion', 'ray-of-frost'],
          spells: ['find-familiar'],
        },
      },
    },
  ),
];

export function findPremade(id: string | undefined): Premade | null {
  return PREMADES.find((item) => item.id === id) ?? null;
}

export function premadeScores(item: Premade): Record<AbilityKey, number> {
  const scores = { ...item.scores };
  if (item.draft.plus2) scores[item.draft.plus2] += 2;
  if (item.draft.plus1) scores[item.draft.plus1] += 1;
  return scores;
}

export function premadeDraft(item: Premade, name: string): CreatorDraft {
  return {
    ...emptyDraft(),
    ...item.draft,
    method: 'array',
    arrayAssign: assignment(item.scores),
    name,
    step: 'details',
  };
}

export const BACKGROUND_SKILLS: Readonly<Record<string, string[]>> = {
  acolyte: ['insight', 'religion'],
  criminal: ['sleight-of-hand', 'stealth'],
  sage: ['arcana', 'history'],
  soldier: ['athletics', 'intimidation'],
};

export function premadeSkills(item: Premade): string[] {
  return [
    ...new Set([
      ...item.draft.classSkills!,
      ...BACKGROUND_SKILLS[item.draft.backgroundId!]!,
      ...(item.draft.speciesSkills ?? []),
    ]),
  ].sort();
}

export interface Answers {
  style: Style | null;
  complexity: Complexity | null;
  scene: Scene | null;
}

export function recommend(answers: Answers, count = 3): Premade[] {
  const score = (item: Premade) =>
    (answers.style === item.style ? 4 : 0) +
    (answers.scene === item.scene ? 2 : 0) +
    (answers.complexity === item.complexity ? 1 : 0);
  return PREMADES.map((item, index) => ({ item, index, points: score(item) }))
    .sort((a, b) => b.points - a.points || a.index - b.index)
    .slice(0, count)
    .map(({ item }) => item);
}
