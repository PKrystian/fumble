import { createContext, useContext, useEffect, useMemo } from 'react';
import { LEGACY_SYNC, type Character, type SyncedField } from './model';
import { useT } from '@/i18n/useT';
import {
  findSubclassPair,
  resolvePair,
  syncClassFeatures,
  useBackgroundEntryPair,
  useClassLists,
  useSpeciesEntryPair,
  useSpellIndex,
  type ProficiencyLabel,
  type SpellIndex,
} from './compendiumSync';

export const SYNCED_KEYS: Record<SyncedField, keyof Character> = {
  speed: 'speed',
  savingThrows: 'savingThrowProficiencies',
  armorProficiencies: 'armorProficiencies',
  weaponProficiencies: 'weaponProficiencies',
  toolProficiencies: 'toolProficiencies',
};

const DERIVED_KEYS = new Set<keyof Character>([
  'features',
  'spells',
  'hp',
  'unarmoredDefense',
]);

const MANUAL_BY_KEY = new Map(
  Object.entries(SYNCED_KEYS).map(([field, key]) => [key, field as SyncedField]),
);

export function syncSignature(character: Character): string {
  return JSON.stringify([
    character.className,
    character.subclass,
    character.level,
    character.species,
    character.background,
    ...(character.multiclass.length
      ? [
          character.multiclass.map((entry) => [
            entry.className,
            entry.subclass,
            entry.level,
          ]),
        ]
      : []),
  ]);
}

export function buildSyncPatch(
  character: Character,
  computed: Partial<Character>,
  force = false,
): Partial<Character> {
  const patch: Partial<Character> = {};
  if (computed.features) patch.features = computed.features;
  if (computed.spells) patch.spells = computed.spells;
  if (computed.hp) patch.hp = computed.hp;
  if (
    computed.unarmoredDefense !== undefined &&
    JSON.stringify(computed.unarmoredDefense) !==
      JSON.stringify(character.unarmoredDefense)
  )
    patch.unarmoredDefense = computed.unarmoredDefense;
  const signature = syncSignature(character);
  const changed =
    force ||
    (character.syncSignature !== LEGACY_SYNC && character.syncSignature !== signature);
  if (changed) {
    for (const [key, value] of Object.entries(computed) as Array<
      [keyof Character, Character[keyof Character]]
    >) {
      if (DERIVED_KEYS.has(key)) continue;
      const field = MANUAL_BY_KEY.get(key);
      if (!force && field && character.manualFields.includes(field)) continue;
      Object.assign(patch, { [key]: value });
    }
    if (force) patch.manualFields = [];
  }
  if (character.syncSignature !== signature) patch.syncSignature = signature;
  return patch;
}

export function restoreSyncedField(
  character: Character,
  computed: Partial<Character>,
  field: SyncedField,
): Partial<Character> {
  const key = SYNCED_KEYS[field];
  return {
    ...(computed[key] === undefined ? {} : { [key]: computed[key] }),
    manualFields: character.manualFields.filter((entry) => entry !== field),
  };
}

export function markManual(
  character: Character,
  field: SyncedField,
  computed: Partial<Character> | null,
): Partial<Character> {
  if (
    !character.autoSyncFeatures ||
    !computed ||
    computed[SYNCED_KEYS[field]] === undefined ||
    character.manualFields.includes(field)
  )
    return {};
  return { manualFields: [...character.manualFields, field] };
}

export interface SheetSync {
  computed: Partial<Character> | null;
  ready: boolean;
  spellIndex: SpellIndex;
}

export function useSheetSync(
  character: Character | undefined,
  update: (patch: Partial<Character>) => void,
): SheetSync {
  const { t } = useT();
  const classLists = useClassLists();
  const classPair = resolvePair(classLists, character?.className ?? '');
  const speciesPair = useSpeciesEntryPair(character?.species ?? '');
  const backgroundPair = useBackgroundEntryPair(character?.background ?? '');
  const spells = useSpellIndex();
  const subclassPair = findSubclassPair(classPair, character?.subclass ?? '');
  const multiclass = character?.multiclass;
  const proficiencyLabels = useMemo(
    () =>
      Object.fromEntries(
        (
          [
            'light',
            'medium',
            'heavy',
            'shields',
            'simple',
            'martial',
            'shortswords',
            'thievesTools',
            'tinkersTools',
          ] as ProficiencyLabel[]
        ).map((key) => [key, t(`character.multiclass.proficiencies.${key}`)]),
      ) as Record<ProficiencyLabel, string>,
    [t],
  );
  const extras = useMemo(
    () =>
      (multiclass ?? []).map((entry) => {
        const pair = resolvePair(classLists, entry.className);
        const sub = findSubclassPair(pair, entry.subclass);
        return {
          level: entry.level,
          cls: pair.localized,
          english: pair.english,
          subclass: sub.localized,
          englishSubclass: sub.english,
        };
      }),
    [multiclass, classLists],
  );
  const ready = Boolean(
    character &&
    classPair.ready &&
    speciesPair.ready &&
    backgroundPair.ready &&
    spells.ready,
  );

  const computed = useMemo(
    () =>
      character && ready
        ? syncClassFeatures(
            character,
            classPair.localized,
            subclassPair.localized,
            speciesPair.localized,
            backgroundPair.localized,
            {
              cls: classPair.english,
              background: backgroundPair.english,
              subclass: subclassPair.english,
              species: speciesPair.english,
              spellIndex: spells.index,
              multiclass: extras,
              proficiencyLabels,
            },
          )
        : null,
    [
      character,
      ready,
      classPair.localized,
      classPair.english,
      subclassPair.localized,
      subclassPair.english,
      speciesPair.localized,
      speciesPair.english,
      backgroundPair.localized,
      backgroundPair.english,
      spells.index,
      extras,
      proficiencyLabels,
    ],
  );

  useEffect(() => {
    if (!character || !computed || !character.autoSyncFeatures) return;
    update(buildSyncPatch(character, computed));
  }, [character, computed, update]);

  return { computed, ready, spellIndex: spells.index };
}

export const SheetSyncContext = createContext<Partial<Character> | null>(null);

export function useSyncedComputed(): Partial<Character> | null {
  return useContext(SheetSyncContext);
}
