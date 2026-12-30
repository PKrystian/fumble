import type { ClassEntry, ClassFeature, ClassSubclass } from '@/data/compendium/types';
import { sourceEdition } from '@/data/compendium/sources';
import {
  casterLevelShare,
  casterProgression,
  castingProfile,
  multiclassSlots,
  type CastingProfile,
} from '@/features/spellbook/casting';
import {
  ABILITY_KEYS,
  abilityModifier,
  classLevel,
  uid,
  xpForLevel,
  type AbilityKey,
  type Character,
  type FeatureItem,
  type KnownSpell,
  type Resource,
  type SpellSlotLevel,
} from './model';

export const MAX_CHARACTER_LEVEL = 20;
export const ABILITY_LIMIT = 20;

export type ChoiceKind = 'asi' | 'epicBoon' | 'fightingStyle';

const CHOICE_NAMES: Record<string, ChoiceKind> = {
  'ability score improvement': 'asi',
  'epic boon': 'epicBoon',
  'fighting style': 'fightingStyle',
  'zwi\u0119kszenie warto\u015bci cech': 'asi',
  'epicki dar': 'epicBoon',
  'styl walki': 'fightingStyle',
};

export function choiceKind(name: string): ChoiceKind | undefined {
  return CHOICE_NAMES[name.trim().toLowerCase()];
}

export const FEAT_CATEGORIES: Record<
  ChoiceKind,
  Record<'2014' | '2024', string | null>
> = {
  asi: { '2014': 'Feat', '2024': 'General' },
  epicBoon: { '2014': null, '2024': 'Epic Boon' },
  fightingStyle: { '2014': null, '2024': 'Fighting Style' },
};

export type HpMode = 'average' | 'roll';

export type AbilityChoice =
  | { mode: 'two'; first: AbilityKey | ''; second?: undefined }
  | { mode: 'split'; first: AbilityKey | ''; second: AbilityKey | '' }
  | { mode: 'feat' }
  | { mode: 'later' };

export function averageGain(die: number): number {
  return Math.floor(die / 2) + 1;
}

export function hitPointIncrease(
  die: number,
  conModifier: number,
  mode: HpMode,
  roll: number | null,
): number {
  if (!die) return 0;
  const base = mode === 'roll' && roll !== null ? roll : averageGain(die);
  return Math.max(1, base + conModifier);
}

export function featuresAt(
  features: readonly ClassFeature[] | undefined,
  level: number,
): ClassFeature[] {
  return (features ?? []).filter((feature) => feature.level === level);
}

export function choicesAt(english: ClassEntry | undefined, level: number): ChoiceKind[] {
  return [
    ...new Set(
      featuresAt(english?.features, level).flatMap(
        (feature) => choiceKind(feature.name) ?? [],
      ),
    ),
  ];
}

export function subclassLevel(cls: ClassEntry | undefined): number | null {
  const all = cls?.subclasses ?? [];
  const same = all.filter(
    (subclass) => sourceEdition(subclass.source) === sourceEdition(cls!.source),
  );
  const levels = (same.length ? same : all).flatMap((subclass) =>
    subclass.features.length
      ? [Math.min(...subclass.features.map((feature) => feature.level))]
      : [],
  );
  return levels.length ? Math.min(...levels) : null;
}

export function needsSubclass(
  cls: ClassEntry | undefined,
  subclass: ClassSubclass | undefined,
  level: number,
): boolean {
  const first = subclassLevel(cls);
  return !subclass && first !== null && level >= first;
}

export function abilityIncrease(
  abilities: Record<AbilityKey, number>,
  choice: AbilityChoice,
): Record<AbilityKey, number> {
  const next = { ...abilities };
  const raise = (key: AbilityKey | '' | undefined, amount: number) => {
    if (key) next[key] = Math.min(ABILITY_LIMIT, next[key] + amount);
  };
  if (choice.mode === 'two') raise(choice.first, 2);
  if (choice.mode === 'split' && choice.first !== choice.second) {
    raise(choice.first, 1);
    raise(choice.second, 1);
  }
  return next;
}

const CAPSTONES: Readonly<
  Record<
    string,
    { abilities: readonly AbilityKey[]; max: Record<'2014' | '2024', number> }
  >
> = {
  'Body and Mind': { abilities: ['dex', 'wis'], max: { '2014': 25, '2024': 25 } },
  'Primal Champion': { abilities: ['str', 'con'], max: { '2014': 24, '2024': 25 } },
};
const CAPSTONE_BONUS = 4;

export function capstoneIncrease<T extends number | null>(
  abilities: Record<AbilityKey, T>,
  english: ClassEntry | undefined,
  level: number,
): Record<AbilityKey, T> {
  const next = { ...abilities };
  if (level < MAX_CHARACTER_LEVEL || !english) return next;
  for (const feature of featuresAt(english.features, MAX_CHARACTER_LEVEL)) {
    const capstone = CAPSTONES[feature.name];
    for (const key of capstone?.abilities ?? []) {
      const score = next[key];
      const max = capstone!.max[sourceEdition(english.source)];
      if (score !== null)
        next[key] = Math.max(score, Math.min(max, score + CAPSTONE_BONUS)) as T;
    }
  }
  return next;
}

export function abilityChoiceComplete(choice: AbilityChoice): boolean {
  if (choice.mode === 'two') return Boolean(choice.first);
  if (choice.mode === 'split')
    return Boolean(choice.first && choice.second && choice.first !== choice.second);
  return true;
}

export function slotsFromProfile(
  profile: Pick<CastingProfile, 'slots' | 'pact'>,
  current: readonly SpellSlotLevel[],
): SpellSlotLevel[] {
  const levels = new Map<number, SpellSlotLevel>();
  profile.slots.forEach((count, index) => {
    if (count > 0)
      levels.set(index + 1, {
        level: index + 1,
        longRestMax: count,
        usedLongRest: 0,
        shortRestMax: 0,
        usedShortRest: 0,
      });
  });
  if (profile.pact) {
    const { level, count } = profile.pact;
    const existing = levels.get(level);
    levels.set(
      level,
      existing
        ? { ...existing, shortRestMax: count }
        : {
            level,
            longRestMax: 0,
            usedLongRest: 0,
            shortRestMax: count,
            usedShortRest: 0,
          },
    );
  }
  return [...levels.values()]
    .map((slot) => {
      const old = current.find((item) => item.level === slot.level);
      return {
        ...slot,
        usedLongRest: Math.min(slot.longRestMax, old?.usedLongRest ?? 0),
        usedShortRest: Math.min(slot.shortRestMax, old?.usedShortRest ?? 0),
      };
    })
    .sort((a, b) => a.level - b.level);
}

export type LevelTarget =
  | { kind: 'primary' }
  | { kind: 'extra'; id: string }
  | { kind: 'new'; className: string };

export interface LevelUpChanges {
  gain: number;
  abilities: Record<AbilityKey, number>;
  subclass: string;
  features: FeatureItem[];
  spellSlots: SpellSlotLevel[] | null;
  target?: LevelTarget;
  spellcastingAbility?: AbilityKey | undefined;
  skills?: string[];
  expertise?: string[];
  spells?: KnownSpell[];
  resources?: Resource[];
  languages?: string[];
}

export function targetClass(
  character: Pick<Character, 'className' | 'subclass' | 'level' | 'multiclass'>,
  target: LevelTarget,
): { className: string; subclass: string; level: number } {
  if (target.kind === 'new')
    return { className: target.className, subclass: '', level: 0 };
  const extra =
    target.kind === 'extra'
      ? character.multiclass.find((entry) => entry.id === target.id)
      : undefined;
  return extra
    ? { className: extra.className, subclass: extra.subclass, level: extra.level }
    : {
        className: character.className,
        subclass: character.subclass,
        level: classLevel(character),
      };
}

export interface CastingClass {
  cls: ClassEntry;
  subclass: ClassSubclass | undefined;
  level: number;
  modifier: number;
}

export function combinedCasting(
  classes: readonly CastingClass[],
  total: number,
): Pick<CastingProfile, 'slots' | 'pact'> | null {
  const profiles = classes.flatMap((entry) => {
    const edition = sourceEdition(entry.cls.source);
    const profile = castingProfile(
      entry.cls,
      entry.subclass,
      entry.level,
      entry.modifier,
      edition,
      total,
    );
    return profile ? [{ entry, profile, edition }] : [];
  });
  if (!profiles.length) return null;
  const spellcasters = profiles.filter(
    (item) => !item.profile.pact && item.profile.slots.some((count) => count > 0),
  );
  const slots =
    spellcasters.length > 1
      ? multiclassSlots(
          spellcasters.reduce(
            (sum, item) =>
              sum +
              casterLevelShare(
                casterProgression(item.entry.cls, item.profile),
                item.entry.level,
                item.edition,
              ),
            0,
          ),
        )
      : (spellcasters[0]?.profile.slots ?? Array.from({ length: 9 }, () => 0));
  return {
    slots,
    pact: profiles.find((item) => item.profile.pact)?.profile.pact ?? null,
  };
}

function withAll(list: readonly string[], added: readonly string[]): string[] {
  return [...new Set([...list, ...added])];
}

export type GainedChoices = Partial<
  Pick<
    LevelUpChanges,
    'features' | 'skills' | 'expertise' | 'spells' | 'languages' | 'spellcastingAbility'
  >
>;

export function gainsPatch(
  character: Character,
  gains: GainedChoices,
): Partial<Character> {
  return {
    ...(gains.features?.length
      ? { features: [...character.features, ...gains.features] }
      : {}),
    ...(gains.spellcastingAbility && !character.spellcastingAbility
      ? { spellcastingAbility: gains.spellcastingAbility }
      : {}),
    ...(gains.skills?.length
      ? { skillProficiencies: withAll(character.skillProficiencies, gains.skills) }
      : {}),
    ...(gains.languages?.length
      ? {
          languages: [character.languages.trim(), ...gains.languages]
            .filter(Boolean)
            .join(', '),
        }
      : {}),
    ...(gains.expertise?.length
      ? { skillExpertise: withAll(character.skillExpertise, gains.expertise) }
      : {}),
    ...(gains.spells?.length ? { spells: [...character.spells, ...gains.spells] } : {}),
  };
}

export function levelUpPatch(
  character: Character,
  changes: LevelUpChanges,
): Partial<Character> {
  const level = Math.min(MAX_CHARACTER_LEVEL, character.level + 1);
  const target = changes.target ?? { kind: 'primary' };
  const multiclass =
    target.kind === 'new'
      ? [
          ...character.multiclass,
          {
            id: uid(),
            className: target.className,
            subclass: changes.subclass,
            level: 1,
          },
        ]
      : target.kind === 'extra'
        ? character.multiclass.map((entry) =>
            entry.id === target.id
              ? {
                  ...entry,
                  level: entry.level + 1,
                  ...(changes.subclass ? { subclass: changes.subclass } : {}),
                }
              : entry,
          )
        : null;
  const conBonus =
    (abilityModifier(changes.abilities.con) - abilityModifier(character.abilities.con)) *
    level;
  const increase = Math.max(0, changes.gain + conBonus);
  const changed = ABILITY_KEYS.some(
    (key) => changes.abilities[key] !== character.abilities[key],
  );
  const xp = Math.max(character.xp, xpForLevel(level));
  return {
    level,
    ...(xp === character.xp ? {} : { xp }),
    hp: {
      ...character.hp,
      max: character.hp.max + increase,
      current: character.hp.current + increase,
    },
    ...(changed ? { abilities: changes.abilities } : {}),
    ...(changes.subclass && target.kind === 'primary'
      ? { subclass: changes.subclass }
      : {}),
    ...(multiclass ? { multiclass } : {}),
    ...gainsPatch(character, changes),
    ...(changes.spellSlots ? { spellSlots: changes.spellSlots } : {}),
    ...(changes.resources &&
    JSON.stringify(changes.resources) !== JSON.stringify(character.resources)
      ? { resources: changes.resources }
      : {}),
  };
}
