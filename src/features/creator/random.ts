import { subclassKey } from '@/features/character/compendiumSync';
import { ABILITY_KEYS, SKILLS, type AbilityKey } from '@/features/character/model';
import { onSpellList } from '@/features/spellbook/casting';
import { rollNames, type NameSet } from '@/features/generators/names';
import type { CreatorData } from './data';
import {
  abilitiesIn,
  emptyDraft,
  englishName,
  LANGUAGE_COUNT,
  preparedLimit,
  speciesSizes,
  STANDARD_LANGUAGES,
  suggestedArray,
  type CreatorDraft,
} from './model';
import { repeatableFeat, resolve } from './resolve';

export type Rng = () => number;

export interface RandomOptions {
  rng: Rng;
  level: number;
  visible: (id: string) => boolean;
}

function pick<T>(list: readonly T[], rng: Rng): T | undefined {
  return list[Math.floor(rng() * list.length)];
}

function sample<T>(list: readonly T[], count: number, rng: Rng): T[] {
  const pool = [...list];
  const chosen: T[] = [];
  while (chosen.length < count && pool.length)
    chosen.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]!);
  return chosen;
}

function skillsFrom(from: string[] | null, taken: readonly string[]): string[] {
  return SKILLS.map((skill) => skill.id).filter(
    (id) => (!from || from.includes(id)) && !taken.includes(id),
  );
}

export function randomDraft(data: CreatorData, options: RandomOptions): CreatorDraft {
  const { rng, level } = options;
  const draft: CreatorDraft = { ...emptyDraft(), level, step: 'details' };
  const cls = pick(
    data.classes.filter((pair) => data.builder.classes[pair.id]),
    rng,
  );
  const background = pick(
    data.backgrounds.filter((pair) => data.builder.backgrounds[pair.id]),
    rng,
  );
  const species = pick(data.species, rng);
  if (!cls || !background || !species) return draft;
  const builderClass = data.builder.classes[cls.id]!;
  const builderBackground = data.builder.backgrounds[background.id]!;
  const builderSpecies = data.builder.species[species.id];

  draft.classId = cls.id;
  const subclass = level >= 3 ? pick(cls.en.subclasses, rng) : undefined;
  if (subclass) draft.subclass = subclassKey(subclass);

  draft.backgroundId = background.id;
  const priorities: AbilityKey[] = [
    ...abilitiesIn(cls.en.primaryAbility),
    'con',
    ...ABILITY_KEYS,
  ];
  const [plus2, plus1] = [...new Set(priorities)].filter((ability) =>
    builderBackground.abilities.includes(ability),
  );
  draft.plus2 = plus2!;
  draft.plus1 = plus1!;
  draft.backgroundEquipment = pick(builderBackground.equipment, rng)?.key ?? '';

  draft.speciesId = species.id;
  const sizes = speciesSizes(species.en.size);
  draft.size = sizes.length > 1 ? pick(sizes, rng)! : null;
  draft.lineage = pick(builderSpecies?.lineages ?? [], rng)?.name ?? '';
  const fromBackground = builderBackground.skills;
  if (builderSpecies?.skills)
    draft.speciesSkills = sample(
      skillsFrom(builderSpecies.skills.from, fromBackground),
      builderSpecies.skills.count,
      rng,
    );
  if (builderSpecies?.originFeat)
    draft.originFeat =
      pick(
        data.originFeats.filter(
          (pair) => pair.id !== builderBackground.feat || repeatableFeat(pair),
        ),
        rng,
      )?.id ?? '';

  draft.arrayAssign = suggestedArray(cls.en);
  if (builderClass.skills)
    draft.classSkills = sample(
      skillsFrom(builderClass.skills.from, [...fromBackground, ...draft.speciesSkills]),
      builderClass.skills.count,
      rng,
    );
  draft.classEquipment = pick(builderClass.equipment, rng)?.key ?? '';
  draft.languages = sample(STANDARD_LANGUAGES, LANGUAGE_COUNT, rng);

  const { profile, subclass: chosen } = resolve(data, draft);
  if (profile) {
    const list = data.spells.filter(
      (spell) =>
        options.visible(spell.id) &&
        spell.level <= profile.maxSpellLevel &&
        onSpellList(
          spell,
          profile.listClass,
          englishName(cls.en),
          chosen && englishName(chosen),
          profile.spellList,
        ),
    );
    draft.cantrips = sample(
      list.filter((spell) => spell.level === 0).map((spell) => spell.id),
      profile.cantrips,
      rng,
    );
    draft.spells = sample(
      list.filter((spell) => spell.level > 0).map((spell) => spell.id),
      preparedLimit(profile),
      rng,
    );
  }
  return draft;
}

export function randomName(sets: NameSet[], species: string, rng: Rng): string {
  const key = species.toLowerCase().split(/[^a-z-]/)[0];
  const set =
    sets.find((entry) => entry.id.startsWith(`name-${key}-`)) ?? pick(sets, rng);
  const table =
    set &&
    pick(
      set.tables.filter((_, index) => index !== set.surname),
      rng,
    );
  if (!set || !table) return '';
  return rollNames(table, set.tables[set.surname] ?? null, 1, rng)[0]!;
}
