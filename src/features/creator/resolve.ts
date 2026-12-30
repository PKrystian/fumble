import type {
  BackgroundEntry,
  ClassEntry,
  FeatEntry,
  SpeciesEntry,
} from '@/data/compendium/types';
import type { CastingProfile } from '@/features/spellbook/casting';
import { classSpellSlugs, subclassKey } from '@/features/character/compendiumSync';
import { isRepeatable } from '@/features/character/compendiumRows';
import type { AbilityKey } from '@/features/character/model';
import {
  featSource,
  optionSource,
  resolveGains,
  type GainContext,
  type GainResult,
  type GainSource,
} from '@/features/character/gains';
import { TOME } from '@/features/character/optionGains';
import { subclassGains } from '@/features/character/trainingRules';
import type { CreatorData, Pair } from './data';
import { FEAT_SLOTS, fixedFeatSpellSlugs, type FeatSlot } from './grants';
import { ASI_FEAT, grantSpells, optionId, speciesGrant } from './choices';
import {
  abilitiesIn,
  CUSTOM_BACKGROUND,
  casting,
  customBuilder,
  customEntry,
  emptyCustom,
  featIds,
  finalScores,
  issues,
  languageRules,
  proficientSkills,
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
  classSpells: string[];
  bonusAbilities: AbilityKey[];
  scores: Record<AbilityKey, number | null>;
  profile: CastingProfile | null;
  gains: GainResult;
  issues: Issue[];
  warnings: Warning[];
}

export function repeatableFeat(pair: Pair<FeatEntry> | undefined): boolean {
  return Boolean(pair && isRepeatable(pair.en));
}

export type GainNames = Pick<
  GainContext,
  'skillName' | 'abilityName' | 'variantName' | 'proficiencies' | 'locale' | 'visible'
>;

const PLAIN_NAMES: GainNames = {
  skillName: (id) => id,
  abilityName: (key) => key,
  variantName: (name) => name,
  proficiencies: '',
  locale: 'en',
  visible: () => true,
};

function draftGains(
  data: CreatorData,
  draft: CreatorDraft,
  entries: CreatorEntries,
  names: GainNames,
  maxSpellLevel: number,
  feats: Resolved['feats'],
  speciesSpells: readonly string[],
): GainResult {
  const { cls, subclass } = entries;
  const steps = subclassGains(subclass).filter((step) => (step.at ?? 1) <= draft.level);
  const localSubclass =
    subclass &&
    data.classes.find((pair) => pair.id === draft.classId)?.local.subclasses[
      cls!.subclasses.indexOf(subclass)
    ];
  const improvements = draft.improvements ?? [];
  const sources: GainSource[] = [
    ...(subclass && steps.length
      ? [
          {
            id: 'subclass',
            title: localSubclass?.name ?? subclass.name,
            steps,
            level: draft.level,
            synced: true,
          },
        ]
      : []),
    ...improvements.flatMap((item, index) => {
      if (!item.feat || item.feat === ASI_FEAT) return [];
      return (
        featSource(
          data.builder.gains?.[item.feat],
          `improvement-${index}`,
          data.feats.get(item.feat)?.local.name ?? item.feat,
          draft.level,
          item.abilities[0],
        ) ?? []
      );
    }),
  ];
  for (const pick of draft.invocations ?? []) {
    const id = optionId(pick);
    const name = data.options.find((pair) => pair.id === id)?.local.name;
    if (name && id !== TOME)
      sources.push(...optionSource({ id, name }, `option-${pick}`, draft.level));
  }
  const itemName = (id: string) => data.items.get(id)?.name ?? '';
  return resolveGains(sources, draft.gainPicks ?? {}, {
    ...names,
    data,
    skills: proficientSkills(draft, entries),
    expertise: draft.expertise ?? [],
    classSkills: entries.builderClass?.skills?.from ?? null,
    saves: abilitiesIn(cls?.savingThrows ?? ''),
    languages: [...languageRules(draft, entries).granted, ...draft.languages]
      .map((id) => data.languages.get(id) ?? id)
      .join(', '),
    tools: [
      ...(draft.classTools ?? []),
      ...Object.values(draft.toolPicks ?? {}),
      ...Object.values(draft.featPicks ?? {}).flat(),
    ]
      .map(itemName)
      .concat(
        data.classes.find((pair) => pair.id === draft.classId)?.local.toolProficiencies ??
          '',
      )
      .join(', '),
    options: [...(draft.invocations ?? []).map(optionId), ...(draft.metamagic ?? [])],
    feats: [
      ...Object.values(featIds(draft, entries)),
      ...improvements.map((item) => item.feat),
    ],
    spells: [
      ...draft.cantrips,
      ...draft.spells,
      ...(draft.bookSpells ?? []),
      ...(draft.schoolSpells ?? []),
      ...(draft.arcana ?? []),
      ...speciesSpells,
      ...Object.values(feats).flatMap((feat) => feat.fixed),
      ...Object.values(draft.featSpells ?? {}).flatMap((pick) => [
        ...pick.cantrips,
        ...pick.spells,
      ]),
    ],
    maxSpellLevel,
  });
}

export function resolve(
  data: CreatorData,
  draft: CreatorDraft,
  names: GainNames = PLAIN_NAMES,
): Resolved {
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
  const scores = finalScores(draft, bonusAbilities, entries.cls);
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
  const speciesSpells = [
    ...grantSpells(grant, draft.level),
    ...(draft.speciesSpells ?? []),
  ];
  const gains = draftGains(
    data,
    draft,
    entries,
    names,
    profile?.maxSpellLevel ?? 0,
    feats,
    speciesSpells,
  );
  entries.gainSkills = gains.skills;
  const found = issues(draft, entries);
  if (!gains.complete && !found.includes('features')) found.push('features');
  return {
    ...entries,
    clsPair,
    backgroundPair,
    speciesPair,
    featPair,
    backgroundFeatPair: custom ? customFeat : undefined,
    featPairs,
    feats,
    speciesSpells,
    classSpells: classSpellSlugs(entries.cls, entries.subclass, draft.level),
    bonusAbilities,
    scores,
    profile,
    gains,
    issues: found,
    warnings: warnings(draft, entries, scores, profile, (id) =>
      repeatableFeat(data.originFeats.find((pair) => pair.id === id)),
    ),
  };
}
