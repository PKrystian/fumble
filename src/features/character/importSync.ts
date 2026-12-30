import { classResources, mergeResources } from './classResources';
import {
  findSubclassPair,
  syncClassFeatures,
  type EntryPair,
  type SyncedClass,
} from './compendiumSync';
import type { DdbCatalog } from './ddbImport';
import { classLevel, type Character, type FeatureItem } from './model';
import { featResources, speciesResources, speciesSpellResources } from './traitResources';

const IMPROVEMENT = /^(?:ability score improvement|epic boon)$/i;

function pairOf<T extends { id: string }>(
  local: readonly T[],
  english: readonly T[],
  id: string,
): EntryPair<T> {
  const find = (list: readonly T[]) => list.find((entry) => entry.id === id);
  return { localized: find(local), english: find(english) };
}

function importedClasses(
  character: Character,
  local: DdbCatalog,
  english: DdbCatalog,
): SyncedClass[] {
  const { className, subclass } = character;
  return [
    { className, subclass, level: classLevel(character) },
    ...character.multiclass,
  ].map((row) => {
    const pair = pairOf(local.classes, english.classes, row.className);
    const sub = findSubclassPair(pair, row.subclass);
    return {
      cls: pair.localized,
      english: pair.english,
      subclass: sub.localized,
      englishSubclass: sub.english,
      level: row.level,
    };
  });
}

function withImprovementLevels(
  features: readonly FeatureItem[],
  classes: readonly SyncedClass[],
): FeatureItem[] {
  const open = classes.flatMap(({ cls, english, level }) =>
    (cls?.features ?? []).flatMap((feature, index) =>
      feature.level <= level && IMPROVEMENT.test(english!.features[index]!.name)
        ? [{ name: feature.name, source: `${cls!.name} ${feature.level}` }]
        : [],
    ),
  );
  const sources = new Set(open.map((item) => item.source));
  return features.map((feature) => {
    if (sources.has(feature.source)) return feature;
    const at = open.findIndex((item) => item.name === feature.name);
    return at < 0 ? feature : { ...feature, source: open.splice(at, 1)[0]!.source };
  });
}

function withoutSynced(
  features: readonly FeatureItem[],
  synced: readonly FeatureItem[],
): FeatureItem[] {
  const kept = [...features];
  const key = (name: string) => name.trim().toLowerCase();
  for (const { name, source, featId } of synced) {
    const same = (feature: FeatureItem) =>
      key(feature.name) === key(name) ||
      (featId !== undefined && feature.featId === featId);
    const exact = kept.findLastIndex(
      (feature) => same(feature) && feature.source === source,
    );
    const at = exact < 0 ? kept.findLastIndex(same) : exact;
    if (at >= 0) kept.splice(at, 1);
  }
  return kept;
}

export function finishImport(
  character: Character,
  local: DdbCatalog,
  english: DdbCatalog,
): Character {
  const classes = importedClasses(character, local, english);
  const [main, ...multiclass] = classes as [SyncedClass, ...SyncedClass[]];
  const species = pairOf(local.species, english.species, character.species);
  const background = pairOf(local.backgrounds, english.backgrounds, character.background);
  const imported = withImprovementLevels(character.features, classes);
  const synced = syncClassFeatures(
    { ...character, features: imported },
    main.cls,
    main.subclass,
    species.localized,
    background.localized,
    {
      cls: main.english,
      subclass: main.englishSubclass,
      species: species.english,
      background: background.english,
      multiclass,
    },
  ).features!;
  const features = withoutSynced(
    imported,
    synced.filter((feature) => feature.auto),
  );
  const { level, abilities, spells } = character;
  return {
    ...character,
    features,
    resources: mergeResources(
      [],
      [
        ...classResources(classes, abilities),
        ...speciesResources(species.localized, species.english, level, abilities),
        ...speciesSpellResources(
          spells,
          [species.localized?.name, species.english?.name],
          level,
        ),
        ...featResources(
          [...features, ...synced.filter((feature) => feature.auto)],
          level,
          spells,
        ),
      ],
    ),
    manualFields: character.toolProficiencies ? ['toolProficiencies'] : [],
  };
}
