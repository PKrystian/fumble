import type {
  BackgroundEntry,
  ClassEntry,
  FeatEntry,
  SpeciesEntry,
} from '@/data/compendium/types';
import type { CastingProfile } from '@/features/spellbook/casting';
import { subclassKey } from '@/features/character/compendiumSync';
import type { AbilityKey } from '@/features/character/model';
import type { CreatorData, Pair } from './data';
import {
  CUSTOM_BACKGROUND,
  casting,
  customBuilder,
  customEntry,
  emptyCustom,
  finalScores,
  issues,
  warnings,
  type CreatorDraft,
  type CreatorEntries,
  type Issue,
  type Warning,
} from './model';

export interface Resolved extends CreatorEntries {
  clsPair: Pair<ClassEntry> | undefined;
  backgroundPair: Pair<BackgroundEntry> | undefined;
  speciesPair: Pair<SpeciesEntry> | undefined;
  featPair: Pair<FeatEntry> | undefined;
  backgroundFeatPair: Pair<FeatEntry> | undefined;
  bonusAbilities: AbilityKey[];
  scores: Record<AbilityKey, number | null>;
  profile: CastingProfile | null;
  issues: Issue[];
  warnings: Warning[];
}

const REPEATABLE = /\brepeatable\b|\bpowtarzaln/i;

export function repeatableFeat(pair: Pair<FeatEntry> | undefined): boolean {
  return Boolean(pair && REPEATABLE.test(JSON.stringify(pair.en.entries ?? [])));
}

export function resolve(data: CreatorData, draft: CreatorDraft): Resolved {
  const clsPair = data.classes.find((pair) => pair.id === draft.classId);
  const custom = draft.backgroundId === CUSTOM_BACKGROUND;
  const customData = draft.custom ?? emptyCustom();
  const customFeat = data.originFeats.find((pair) => pair.id === customData.feat);
  const customPair: Pair<BackgroundEntry> | undefined = custom
    ? (() => {
        const entry = customEntry(customData, customFeat?.local.name ?? '');
        return { id: CUSTOM_BACKGROUND, en: entry, local: entry };
      })()
    : undefined;
  const backgroundPair =
    customPair ?? data.backgrounds.find((pair) => pair.id === draft.backgroundId);
  const speciesPair = data.species.find((pair) => pair.id === draft.speciesId);
  const builderSpecies = data.builder.species[draft.speciesId];
  const entries: CreatorEntries = {
    cls: clsPair?.en,
    subclass: clsPair?.en.subclasses.find(
      (subclass) => subclassKey(subclass) === draft.subclass,
    ),
    background: backgroundPair?.en,
    species: speciesPair?.en,
    builderClass: clsPair && data.builder.classes[clsPair.id],
    builderBackground: custom
      ? customBuilder(customData, data.items)
      : backgroundPair && data.builder.backgrounds[backgroundPair.id],
    builderSpecies: speciesPair && builderSpecies,
  };
  const bonusAbilities = (entries.builderBackground?.abilities ?? []) as AbilityKey[];
  const scores = finalScores(draft, bonusAbilities);
  const profile = casting(entries, draft.level, scores);
  return {
    ...entries,
    clsPair,
    backgroundPair,
    speciesPair,
    featPair: data.originFeats.find((pair) => pair.id === draft.originFeat),
    backgroundFeatPair: custom ? customFeat : undefined,
    bonusAbilities,
    scores,
    profile,
    issues: issues(draft, entries),
    warnings: warnings(draft, entries, scores, profile, (id) =>
      repeatableFeat(data.originFeats.find((pair) => pair.id === id)),
    ),
  };
}
