import { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import type { ItemEntry } from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { SUPPORTED_LOCALES, type Locale } from '@/i18n/locales';
import { useLocale } from '@/i18n/pathUtils';
import { useHomebrewStore } from '@/features/homebrew/store';
import { hasForeignContent } from './relocalize';
import { ownNamesPatch, ownValues } from './ownContent';
import { ITEM_RULES, isProficient, refreshedItem } from './compendiumRows';
import {
  LEGACY_SYNC,
  SYNCED_FIELDS,
  classLevel,
  type Character,
  type FeatureGrants,
  type InventoryItem,
  type SyncedField,
} from './model';
import { FEAT_EFFECTS, PROFICIENCY_LABELS, type ProficiencyLabel } from './trainingRules';
import { classResources, keptResources, type ClassResource } from './classResources';
import { combinedCasting, slotsFromProfile } from './levelUp';
import { featResources, speciesResources, speciesSpellResources } from './traitResources';
import { useSubclassKeys } from './subclassKeys';
import { castingProfile } from '@/features/spellbook/casting';
import { sourceEdition } from '@/data/compendium/sources';
import { useT } from '@/i18n/useT';
import {
  findSubclassPair,
  resolvePair,
  syncClassFeatures,
  useBackgroundEntryPair,
  useClassLists,
  useOriginFeat,
  useSpeciesEntryPair,
  useSpellIndex,
  type SpellIndex,
  type SyncedClass,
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
  'casting',
  'edition',
]);

const MANUAL_BY_KEY = new Map(
  Object.entries(SYNCED_KEYS).map(([field, key]) => [key, field as SyncedField]),
);

const TRAIT_MARK = '#traits:';
const TRAITS_VERSION = 2;
const LEGACY_TRAITS = `${TRAIT_MARK}${LEGACY_SYNC}`;
const TRAIT_GRANTS: readonly (keyof FeatureGrants)[] = [
  'armor',
  'weapons',
  'weaponNames',
  'tools',
  'saves',
  'speed',
  'walkSpeed',
];

function traitSignature(character: Character): string {
  const worn = character.inventory.flatMap((item) =>
    item.equipped && item.armorType ? [item.armorType] : [],
  );
  const armor = worn.includes('heavy') ? 'heavy' : worn.length ? 'worn' : 'none';
  const granted = character.features.flatMap((feature) => {
    if (feature.auto) return [];
    const grants = TRAIT_GRANTS.flatMap((key) =>
      feature.grants?.[key] === undefined ? [] : [[key, feature.grants[key]]],
    );
    const feat = feature.featId && feature.featId in FEAT_EFFECTS ? feature.featId : '';
    return feat || grants.length ? [[feat, ...grants]] : [];
  });
  return `${TRAIT_MARK}${JSON.stringify([TRAITS_VERSION, armor, ...granted])}`;
}

function splitSignature(signature: string): { base: string; traits: string | null } {
  const at = signature.indexOf(TRAIT_MARK);
  return at < 0
    ? { base: signature, traits: null }
    : { base: signature.slice(0, at), traits: signature.slice(at) };
}

function isOutdated(traits: string | null): boolean {
  return (
    traits !== LEGACY_TRAITS && !traits?.startsWith(`${TRAIT_MARK}[${TRAITS_VERSION},`)
  );
}

export function syncSignature(character: Character): string {
  return `${baseSignature(character)}${traitSignature(character)}`;
}

function baseSignature(character: Character): string {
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

export function rebasedSignature(before: Character, after: Character): string {
  const base = baseSignature(before);
  return before.syncSignature.startsWith(base)
    ? baseSignature(after) + before.syncSignature.slice(base.length)
    : before.syncSignature;
}

export function buildSyncPatch(
  character: Character,
  computed: Partial<Character>,
  force = false,
  baselines: readonly Partial<Character>[] = [],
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
  if (computed.casting) patch.casting = computed.casting;
  if (computed.edition) patch.edition = computed.edition;
  const legacy = character.syncSignature === LEGACY_SYNC;
  const stored = splitSignature(character.syncSignature);
  const base = baseSignature(character);
  const kept = stored.base === base && stored.traits === LEGACY_TRAITS;
  const signature =
    !force && (legacy || kept) ? `${base}${LEGACY_TRAITS}` : syncSignature(character);
  const changed = force || (!legacy && stored.base !== base);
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
  } else if (!legacy && character.syncSignature !== signature) {
    for (const field of SYNCED_FIELDS) {
      const key = SYNCED_KEYS[field];
      const untouched =
        !isOutdated(stored.traits) ||
        baselines.some(
          (baseline) => JSON.stringify(character[key]) === JSON.stringify(baseline[key]),
        );
      if (
        computed[key] !== undefined &&
        untouched &&
        !character.manualFields.includes(field)
      )
        Object.assign(patch, { [key]: computed[key] });
    }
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

export function trainedInventory(
  inventory: readonly InventoryItem[],
  items: ReadonlyMap<string, ItemEntry>,
  proficiencies: string,
): InventoryItem[] | null {
  let changed = false;
  const next = inventory.map((item) => {
    const entry = item.itemId ? items.get(item.itemId) : undefined;
    if (!item.weapon || item.weapon.proficient || !entry) return item;
    if (!isProficient(entry, proficiencies)) return item;
    changed = true;
    return { ...item, weapon: { ...item.weapon, proficient: true } };
  });
  return changed ? next : null;
}

function useWeaponTraining(
  character: Character | undefined,
  update: (patch: Partial<Character>) => void,
): void {
  const locale = useLocale();
  const latest = useRef(character);
  const known = useRef<{ id: string; proficiencies: string } | null>(null);
  useEffect(() => {
    latest.current = character;
  });
  const id = character?.id;
  const proficiencies = character?.weaponProficiencies ?? '';
  useEffect(() => {
    const before = known.current;
    if (!id) return;
    known.current = { id, proficiencies };
    if (!before || before.id !== id || before.proficiencies === proficiencies) return;
    if (!latest.current!.inventory.some((item) => item.weapon && !item.weapon.proficient))
      return;
    let active = true;
    void loadLocalizedItems<ItemEntry>(
      'items',
      getCategory('items')!.load as () => Promise<ItemEntry[]>,
      locale,
    )
      .then((items) => {
        const current = latest.current;
        if (!active || current?.id !== id) return;
        const inventory = trainedInventory(
          current.inventory,
          new Map(items.map((entry) => [entry.id, entry])),
          current.weaponProficiencies,
        );
        if (inventory) update({ inventory });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [id, proficiencies, locale, update]);
}

const needsRules = (item: InventoryItem) =>
  item.itemId !== undefined && item.rules !== ITEM_RULES;

export function refreshedInventory(
  inventory: readonly InventoryItem[],
  catalogs: readonly ReadonlyMap<string, ItemEntry>[],
): InventoryItem[] | null {
  let changed = false;
  const next = inventory.map((item) => {
    if (!needsRules(item)) return item;
    const refreshed = refreshedItem(
      item,
      catalogs.flatMap((catalog) => catalog.get(item.itemId!) ?? []),
      inventory.some((entry) => entry.containerId === item.id),
    );
    changed ||= refreshed !== item;
    return refreshed;
  });
  return changed ? next : null;
}

function useItemRules(
  character: Character | undefined,
  update: (patch: Partial<Character>) => void,
): void {
  const locale = useLocale();
  const latest = useRef(character);
  useEffect(() => {
    latest.current = character;
  });
  const id = character?.id;
  const stale = character?.inventory.some(needsRules) ?? false;
  useEffect(() => {
    if (!id || !stale) return;
    let active = true;
    const load = (code: Locale) =>
      loadLocalizedItems<ItemEntry>(
        'items',
        getCategory('items')!.load as () => Promise<ItemEntry[]>,
        code,
      ).then((items) => new Map(items.map((entry) => [entry.id, entry])));
    const codes = [
      locale,
      ...SUPPORTED_LOCALES.map(({ code }) => code).filter((code) => code !== locale),
    ];
    void Promise.all(codes.map(load))
      .then((catalogs) => {
        const current = latest.current;
        if (!active || current?.id !== id) return;
        const inventory = refreshedInventory(current.inventory, catalogs);
        if (inventory) update({ inventory });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [id, stale, locale, update]);
}

export function classChangePatch(
  character: Character,
  classes: readonly SyncedClass[],
  resources: readonly ClassResource[],
): Partial<Character> {
  const casting = classes.flatMap((entry) => {
    const cls = entry.english ?? entry.cls;
    const subclass = entry.englishSubclass ?? entry.subclass;
    return cls ? [{ cls, subclass, level: entry.level, modifier: 0 }] : [];
  });
  const abilities = casting.flatMap(
    ({ cls, subclass, level }) =>
      castingProfile(cls, subclass, level, 0, sourceEdition(cls.source), character.level)
        ?.ability ?? [],
  );
  const slots = combinedCasting(casting, character.level);
  const own = character.spellcastingAbility;
  return {
    resources: [...keptResources(character.resources, resources)],
    spellSlots: slots ? slotsFromProfile(slots, character.spellSlots) : [],
    spellcastingAbility: own && abilities.includes(own) ? own : (abilities[0] ?? null),
  };
}

function useClassChange(
  character: Character | undefined,
  update: (patch: Partial<Character>) => void,
  ready: boolean,
  classes: readonly SyncedClass[],
  resources: readonly ClassResource[],
): void {
  const known = useRef<{ id: string; names: string[] } | null>(null);
  useEffect(() => {
    if (!character || !ready) return;
    const before = known.current;
    const names = [
      character.className,
      ...character.multiclass.map((entry) => entry.className),
    ];
    known.current = { id: character.id, names };
    if (before?.id !== character.id) return;
    if (before.names.every((name) => !name || names.includes(name))) return;
    update(classChangePatch(character, classes, resources));
  }, [character, ready, classes, resources, update]);
}

const LINEAGE_SPEEDS = [25, 30] as const;
const NO_SPEEDS = { flySpeed: 0, swimSpeed: 0, climbSpeed: 0 };

export interface SheetSync {
  computed: Partial<Character> | null;
  ready: boolean;
  spellIndex: SpellIndex;
  resources: readonly ClassResource[];
  missing: readonly string[];
}

export function useSheetSync(
  character: Character | undefined,
  update: (patch: Partial<Character>) => void,
): SheetSync {
  const { t, locale } = useT();
  const classLists = useClassLists();
  const classPair = resolvePair(classLists, character?.className ?? '');
  const speciesPair = useSpeciesEntryPair(character?.species ?? '');
  const backgroundPair = useBackgroundEntryPair(character?.background ?? '');
  const originFeat = useOriginFeat(backgroundPair.english);
  const spells = useSpellIndex();
  const subclassPair = findSubclassPair(classPair, character?.subclass ?? '');
  const multiclass = character?.multiclass;
  const proficiencyLabels = useMemo(
    () =>
      Object.fromEntries(
        PROFICIENCY_LABELS.map((key) => [
          key,
          t(`character.multiclass.proficiencies.${key}`),
        ]),
      ) as Record<ProficiencyLabel, string>,
    [t],
  );
  const labels = useMemo(
    () => ({
      species: t('character.sheet.fields.species'),
      background: t('character.sheet.fields.background'),
    }),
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
    originFeat.ready &&
    spells.ready,
  );

  const storedTraits =
    character && character.syncSignature !== LEGACY_SYNC && character.syncSignature
      ? splitSignature(character.syncSignature).traits
      : LEGACY_TRAITS;
  const outdated = isOutdated(storedTraits);
  const untrained = storedTraits === null;
  const own = useHomebrewStore((state) => state.entries);
  const found = new Set(
    [
      classPair.localized && character?.className,
      subclassPair.localized && character?.subclass,
      speciesPair.localized && character?.species,
      backgroundPair.localized && character?.background,
      ...extras.flatMap(({ cls, subclass }, index) => [
        cls && multiclass?.[index]?.className,
        subclass && multiclass?.[index]?.subclass,
      ]),
    ].map((value) => value?.trim()),
  );
  const missing =
    character && ready ? ownValues(character).filter((value) => !found.has(value)) : [];
  const incomplete = missing.length > 0;
  const [computed, baselines] = useMemo(() => {
    const compute = (older: boolean, species = speciesPair.localized) =>
      character && ready && !incomplete
        ? syncClassFeatures(
            character,
            classPair.localized,
            subclassPair.localized,
            species,
            backgroundPair.localized,
            {
              baseline: older,
              cls: classPair.english,
              background: backgroundPair.english,
              subclass: subclassPair.english,
              species: speciesPair.english,
              spellIndex: spells.index,
              multiclass: extras,
              proficiencyLabels,
              labels,
              locale,
              originFeat: originFeat.feat,
            },
          )
        : null;
    const species = speciesPair.localized;
    const older = species?.parentRace
      ? [
          species,
          ...LINEAGE_SPEEDS.map((walkSpeed) => ({ ...species, walkSpeed, ...NO_SPEEDS })),
        ]
      : [species];
    return [
      compute(false),
      outdated ? older.flatMap((entry) => compute(untrained, entry) ?? []) : [],
    ];
  }, [
    character,
    ready,
    incomplete,
    outdated,
    untrained,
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
    labels,
    locale,
    originFeat.feat,
  ]);

  const settled =
    character && !hasForeignContent(character, locale) ? character : undefined;
  useSubclassKeys(settled, update, classLists);
  useEffect(() => {
    if (!settled || !computed || !settled.autoSyncFeatures) return;
    update(buildSyncPatch(settled, computed, false, baselines));
  }, [settled, computed, baselines, update]);
  useEffect(() => {
    const patch = character && ownNamesPatch(character, own);
    if (patch) update(patch);
  }, [character, own, update]);
  useWeaponTraining(settled, update);
  useItemRules(settled, update);

  const abilities = character?.abilities;
  const level = character ? classLevel(character) : 0;
  const total = character?.level ?? 0;
  const features = character?.features;
  const knownSpells = character?.spells;
  const classes = useMemo(
    () => [
      {
        cls: classPair.localized,
        english: classPair.english,
        subclass: subclassPair.localized,
        englishSubclass: subclassPair.english,
        level,
      },
      ...extras,
    ],
    [
      level,
      classPair.localized,
      classPair.english,
      subclassPair.localized,
      subclassPair.english,
      extras,
    ],
  );
  const resources = useMemo(
    () =>
      abilities && ready
        ? [
            ...classResources(classes, abilities),
            ...speciesResources(
              speciesPair.localized,
              speciesPair.english,
              total,
              abilities,
            ),
            ...speciesSpellResources(
              knownSpells ?? [],
              [speciesPair.localized?.name, speciesPair.english?.name],
              total,
            ),
            ...featResources(features ?? [], total, knownSpells),
          ]
        : [],
    [
      abilities,
      ready,
      classes,
      total,
      features,
      knownSpells,
      speciesPair.localized,
      speciesPair.english,
    ],
  );
  useClassChange(settled, update, ready, classes, resources);

  return { computed, ready, spellIndex: spells.index, resources, missing };
}

export const SheetSyncContext = createContext<Partial<Character> | null>(null);

export function useSyncedComputed(): Partial<Character> | null {
  return useContext(SheetSyncContext);
}
