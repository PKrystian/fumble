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
import { FEAT_SLOTS, fixedFeatSpellSlugs, type FeatSlot } from './grants';
import { grantSpells, speciesGrant } from './choices';
import {
  CUSTOM_BACKGROUND,
  casting,
  customBuilder,
  customEntry,
  emptyCustom,
  featIds,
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
  featPairs: Partial<Record<FeatSlot, Pair<FeatEntry>>>;
  feats: Partial<Record<FeatSlot, { name: string; fixed: string[] }>>;
  speciesSpells: string[];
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
    builderData: data.builder,
  };
  const bonusAbilities = (entries.builderBackground?.abilities ?? []) as AbilityKey[];
  const scores = finalScores(draft, bonusAbilities);
  const profile = casting(entries, draft.level, scores);
  const featPair = data.originFeats.find((pair) => pair.id === draft.originFeat);
  const backgroundFeatId = entries.builderBackground?.feat;
  const featPairs: Partial<Record<FeatSlot, Pair<FeatEntry>>> = {};
  const backgroundFeat = custom
    ? customFeat
    : backgroundFeatId
      ? data.feats.get(backgroundFeatId)
      : undefined;
  if (backgroundFeat) featPairs.background = backgroundFeat;
  if (featPair) featPairs.origin = featPair;
  const ids = featIds(draft, entries);
  for (const slot of ['extra', 'style'] as const) {
    const pair = ids[slot] ? data.feats.get(ids[slot]!) : undefined;
    if (pair) featPairs[slot] = pair;
  }
  entries.featEntries = Object.fromEntries(
    Object.entries(featPairs).map(([slot, pair]) => [slot, pair.en]),
  );
  const known = new Set(data.spells.map((spell) => spell.id));
  const feats: Resolved['feats'] = {};
  for (const slot of FEAT_SLOTS) {
    const pair = featPairs[slot];
    if (pair)
      feats[slot] = {
        name: pair.local.name,
        fixed: fixedFeatSpellSlugs(pair.en, draft.level).filter((id) => known.has(id)),
      };
  }
  if (ids.tome) {
    const option = data.options.find((pair) => pair.id === ids.tome);
    feats.tome = { name: option?.local.name ?? ids.tome, fixed: [] };
  }
  const grant = speciesGrant(entries.builderSpecies, draft.lineage);
  return {
    ...entries,
    clsPair,
    backgroundPair,
    speciesPair,
    featPair,
    backgroundFeatPair: custom ? customFeat : undefined,
    featPairs,
    feats,
    speciesSpells: [...grantSpells(grant, draft.level), ...(draft.speciesSpells ?? [])],
    bonusAbilities,
    scores,
    profile,
    issues: issues(draft, entries),
    warnings: warnings(draft, entries, scores, profile, (id) =>
      repeatableFeat(data.originFeats.find((pair) => pair.id === id)),
    ),
  };
}
