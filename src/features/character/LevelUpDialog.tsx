import { withOptionalChoices } from './optionalFeatures';
import { useEffect, useId, useState } from 'react';
import { Dices } from 'lucide-react';
import type { FeatEntry } from '@/data/compendium/types';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import { sourceEdition } from '@/data/compendium/sources';
import { getCategory } from '@/features/compendium/categories';
import { usePlansStore } from '@/features/planner/store';
import { castingProfile, isMulticlassOption } from '@/features/spellbook/casting';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, Select } from '@/features/ui/primitives';
import { useLocale } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { featRow } from './compendiumRows';
import {
  featureHitPoints,
  findSubclass,
  findSubclassPair,
  resolvePair,
  useClassLists,
  useSpeciesEntryPair,
} from './compendiumSync';
import type { SyncedClass } from './compendiumSync';
import { classResources, mergeResources } from './classResources';
import { featResources, speciesResources, speciesSpellResources } from './traitResources';
import { GainChoices, LevelUpChoices, LevelUpSwapFields } from './LevelUpChoiceFields';
import {
  featSource,
  optionSource,
  resolveGains,
  type GainPicks,
  type GainSource,
} from './gains';
import { subclassGains } from './trainingRules';
import { useGainNames } from './useGainNames';
import {
  levelUpGains,
  levelUpGroups,
  SWAP_KINDS,
  swapOptions,
  withoutSwapped,
  type LevelUpInput,
  type LevelUpPicks,
  type LevelUpSwaps,
} from './levelUpChoices';
import { subclassChoices, type SubclassChoice } from './subclassChoices';
import { isCoreSource } from '@/features/creator/coreOptions';
import { ASI_FEAT, classChoices, featAbilities } from '@/features/creator/choices';
import { loadCreatorData, type CreatorData } from '@/features/creator/data';
import { classOrders, orderTitle } from '@/features/creator/grants';
import { LoadErrorNotice } from '@/features/generators/DataStatus';
import { useLocalizedData } from '@/features/generators/useLocalizedData';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { meetsRequirement, multiclassRequirement } from './multiclass';
import { allowsEntry } from '@/features/campaign/model';
import { profileName } from '@/features/campaign/labels';
import { useActiveProfile, useContentFilter } from '@/features/campaign/store';
import { NumberField } from './fields';
import { ownNameFor } from './ownContent';
import {
  FEAT_CATEGORIES,
  abilityChoiceComplete,
  abilityIncrease,
  capstoneIncrease,
  averageGain,
  choicesAt,
  combinedCasting,
  featuresAt,
  hitPointIncrease,
  levelUpPatch,
  needsSubclass,
  slotsFromProfile,
  targetClass,
  type AbilityChoice,
  type LevelTarget,
  type ChoiceKind,
  type HpMode,
} from './levelUp';
import {
  ABILITY_KEYS,
  abilityModifier,
  characterModifier,
  classLevel,
  effectiveMaxHp,
  grantedCantrips,
  hitDieSize,
  ownShape,
  type AbilityKey,
  type Character,
  type FeatureItem,
  MAX_SPELL_LEVEL,
  type SpellSlotLevel,
} from './model';
import { useSheetRoll } from './rolls';
import { dieSize } from '@/features/planner/model';

interface FeatPair {
  en: FeatEntry;
  local: FeatEntry;
}

function useFeatPairs(): FeatPair[] {
  const locale = useLocale();
  const [pairs, setPairs] = useState<FeatPair[]>([]);
  useEffect(() => {
    const category = getCategory('feats')!;
    const load = category.load as () => Promise<FeatEntry[]>;
    let active = true;
    void Promise.all([load(), loadLocalizedItems<FeatEntry>('feats', load, locale)]).then(
      ([english, local]) => {
        if (!active) return;
        const byId = new Map(local.map((entry) => [entry.id, entry]));
        setPairs(english.map((en) => ({ en, local: byId.get(en.id) ?? en })));
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [locale]);
  return pairs;
}

function withoutGains(picks: GainPicks, source: string): GainPicks {
  return Object.fromEntries(
    Object.entries(picks).filter(([key]) => !key.startsWith(`${source}:`)),
  );
}

interface LevelUpProps {
  character: Character;
  addClass?: boolean;
  onDone: (patch: Partial<Character>) => void;
  onClose: () => void;
}

export function LevelUpDialog(props: LevelUpProps) {
  const { t } = useT();
  const { character, onClose } = props;
  const classLists = useClassLists();
  const speciesPair = useSpeciesEntryPair(character.species);
  const { data, status, retry } = useLocalizedData(loadCreatorData);
  if (classLists.ready && speciesPair.ready && data)
    return (
      <LevelUpForm
        {...props}
        classLists={classLists}
        speciesPair={speciesPair}
        data={data}
      />
    );
  const sources = [classLists, speciesPair, { failed: status === 'error', retry }];
  const failed = sources.filter((source) => source.failed);
  return (
    <FormDialog
      title={levelUpTitle(character, t)}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" disabled>
            {t('character.levelUp.confirm', { level: character.level + 1 })}
          </Button>
        </>
      }
    >
      {failed.length ? (
        <LoadErrorNotice
          text={t('character.levelUp.loadError')}
          retry={() => failed.forEach((source) => source.retry!())}
        />
      ) : (
        <p role="status" className="text-sm text-ink-300">
          {t('common.loading')}
        </p>
      )}
    </FormDialog>
  );
}

function levelUpTitle(character: Character, t: ReturnType<typeof useT>['t']): string {
  return t('character.levelUp.title', {
    name: character.name.trim() || t('character.unnamed'),
    from: character.level,
    to: character.level + 1,
  });
}

function LevelUpForm({
  character,
  addClass = false,
  onDone,
  onClose,
  classLists,
  speciesPair,
  data,
}: LevelUpProps & {
  classLists: ReturnType<typeof useClassLists>;
  speciesPair: ReturnType<typeof useSpeciesEntryPair>;
  data: CreatorData;
}) {
  const { t, locale } = useT();
  const id = useId();
  const level = character.level + 1;
  const feats = useFeatPairs();
  const plans = usePlansStore((state) => state.data.plans);
  const plan = plans.find((item) => item.characterId === character.id);
  const planned = plan?.levels[level - 1];
  const primaryPair = resolvePair(classLists, character.className);
  const primaryEdition = primaryPair.english
    ? sourceEdition(primaryPair.english.source)
    : '2024';
  const { rollExpression } = useSheetRoll(character, t('character.unnamed'));
  const campaign = useActiveProfile();
  const multiclassAllowed = campaign?.multiclass !== false;

  const newClassOptions = classLists.english
    .filter(
      (entry) =>
        multiclassAllowed &&
        allowsEntry(entry, campaign) &&
        !entry.hidden &&
        isMulticlassOption(entry, primaryEdition) &&
        ![character.className, ...character.multiclass.map((item) => item.className)]
          .map((value) => resolvePair(classLists, value).english?.id)
          .includes(entry.id),
    )
    .map((entry) => ({
      id: entry.id,
      name: classLists.localized.find((item) => item.id === entry.id)?.name ?? entry.name,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const plannedTarget = (): LevelTarget => {
    if (addClass && newClassOptions[0])
      return { kind: 'new', className: newClassOptions[0].id };
    const classId = planned?.classId;
    if (!classId || !character.className) return { kind: 'primary' };
    const same = (value: string) =>
      resolvePair(classLists, value).localized?.id === classId || value === classId;
    if (same(character.className)) return { kind: 'primary' };
    const extra = character.multiclass.find((entry) => same(entry.className));
    return extra ? { kind: 'extra', id: extra.id } : { kind: 'new', className: classId };
  };
  const [targetChoice, setTarget] = useState<LevelTarget | null>(null);
  const target = targetChoice ?? plannedTarget();
  const targetValue =
    target.kind === 'primary' ? 'primary' : target.kind === 'extra' ? target.id : 'new';
  const current = targetClass(character, target);
  const classPair = resolvePair(classLists, current.className);
  const cls = classPair.localized;
  const english = classPair.english;
  const subclassPair = findSubclassPair(classPair, current.subclass);
  const edition = english ? sourceEdition(english.source) : primaryEdition;
  const die = cls ? dieSize(cls.hitDie) : (hitDieSize(character) ?? 0);
  const nextClassLevel = current.level + 1;
  const requirements =
    target.kind === 'new'
      ? [primaryPair, classPair].flatMap((pair) => {
          const rule = multiclassRequirement(pair.english);
          return rule && !meetsRequirement(character.abilities, rule)
            ? [
                t('character.multiclass.requirement', {
                  name: pair.localized!.name,
                  text: rule.abilities
                    .map((key) => t(`character.sheet.abilities.${key}`))
                    .join(
                      t(
                        rule.any ? 'character.multiclass.or' : 'character.multiclass.and',
                      ),
                    ),
                }),
              ]
            : [];
        })
      : [];

  const [hpMode, setHpMode] = useState<HpMode>('average');
  const [rolled, setRolled] = useState<number | null>(null);
  const [manualGain, setManualGain] = useState(0);
  const [subclassChoice, setSubclass] = useState<string | null>(null);
  const planSubclass = (cls && plan?.subclasses[cls.id]) || '';
  const subclass =
    subclassChoice ?? (findSubclass(cls, planSubclass) ? planSubclass : '');
  const [abilityChoice, setAbilityChoice] = useState<AbilityChoice>({ mode: 'later' });
  const [picked, setPicked] = useState<Partial<Record<ChoiceKind, string>>>({});
  const [updateSlots, setUpdateSlots] = useState(true);
  const [attempted, setAttempted] = useState(false);
  const [picks, setPicks] = useState<LevelUpPicks>({});
  const [gainPicks, setGainPicks] = useState<GainPicks>({});
  const [swaps, setSwaps] = useState<LevelUpSwaps>({});
  const [featRaise, setFeatRaise] = useState<Partial<Record<ChoiceKind, AbilityKey>>>({});
  const gainNames = useGainNames();
  const visible = useFumbleVisible();
  const { mode } = useContentFilter();

  const choices = choicesAt(english, nextClassLevel);
  const chosenSubclass = subclass ? findSubclass(cls, subclass) : subclassPair.localized;
  const chosenEnglish = subclass
    ? findSubclassPair(classPair, subclass).english
    : subclassPair.english;
  const listedSubclasses = subclassChoices(cls, english, {
    mode,
    selected: chosenSubclass,
    allowed: (item) => visible(item.id),
  }).sort((a, b) => a.label.localeCompare(b.label, locale));
  const coreChoices = listedSubclasses.filter(
    ({ subclass: item }) => item.id !== undefined || isCoreSource(item.source),
  );
  const subclassGroups =
    coreChoices.length > 0 && coreChoices.length < listedSubclasses.length
      ? [
          { label: t('character.levelUp.coreSubclasses'), choices: coreChoices },
          {
            label: t('character.levelUp.otherSubclasses'),
            choices: listedSubclasses.filter((item) => !coreChoices.includes(item)),
          },
        ]
      : [{ label: '', choices: listedSubclasses }];
  const subclassOption = (item: SubclassChoice) => (
    <option key={item.key} value={item.key}>
      {item.label}
    </option>
  );
  const askSubclass = needsSubclass(cls, subclassPair.localized, nextClassLevel);
  const placeholders = new Set(
    (cls?.features ?? []).filter((_, index) => {
      const name = english?.features[index]?.name ?? '';
      return (
        / feature$/i.test(name) ||
        (Boolean(chosenSubclass) && name === english?.subclassTitle)
      );
    }),
  );
  const active = withOptionalChoices(
    {
      level: nextClassLevel,
      cls,
      english,
      subclass: chosenSubclass,
      englishSubclass: chosenEnglish,
    },
    character.optionalFeatures,
  );
  const newFeatures = [
    ...featuresAt(
      active.cls?.features.filter((feature) => !placeholders.has(feature)),
      nextClassLevel,
    ).map((feature) => ({
      name: feature.name,
      source: cls!.name,
    })),
    ...featuresAt(active.subclass?.features, nextClassLevel).map((feature) => ({
      name: feature.name,
      source: chosenSubclass!.name,
    })),
  ];
  const chosenFeats = choices.flatMap((kind) => {
    const featId =
      kind === 'asi' && abilityChoice.mode !== 'feat' ? undefined : picked[kind];
    const pair = feats.find((item) => item.en.id === featId);
    if (!pair) return [];
    const rule = featAbilities(data.builder, pair.en.id);
    const raised =
      rule?.ability.length === 1
        ? rule.ability[0]
        : rule?.ability.find((key) => key === featRaise[kind]);
    return [{ kind, pair, rule, raised }];
  });
  const chosenAbilities = abilityIncrease(
    character.abilities,
    choices.includes('asi') ? abilityChoice : { mode: 'later' },
  );
  for (const { rule, raised } of chosenFeats)
    if (raised)
      chosenAbilities[raised] = Math.max(
        chosenAbilities[raised],
        Math.min(rule!.max, chosenAbilities[raised] + 1),
      );
  const abilities = capstoneIncrease(chosenAbilities, english, nextClassLevel);
  const con = abilityModifier(character.abilities.con);
  const gain = die ? hitPointIncrease(die, con, hpMode, rolled) : Math.max(0, manualGain);
  const conBonus = (abilityModifier(abilities.con) - con) * level;
  const ability = english
    ? castingProfile(english, chosenEnglish, nextClassLevel, 0, edition)?.ability
    : undefined;
  const castingClasses = (scores: Record<AbilityKey, number>) => {
    const rows = [
      {
        className: character.className,
        subclass: character.subclass,
        level: classLevel(character),
        key: 'primary',
      },
      ...character.multiclass.map((entry) => ({ ...entry, key: entry.id })),
      ...(target.kind === 'new'
        ? [{ className: target.className, subclass, level: 0, key: 'new' }]
        : []),
    ];
    return rows.flatMap((row) => {
      const pair = resolvePair(classLists, row.className);
      if (!pair.english) return [];
      const isTarget = row.key === targetValue;
      const level = row.level + (isTarget ? 1 : 0);
      const sub = findSubclassPair(
        pair,
        isTarget && subclass ? subclass : row.subclass,
      ).english;
      const profile = castingProfile(
        pair.english,
        sub,
        level,
        0,
        sourceEdition(pair.english.source),
      );
      return [
        {
          cls: pair.english,
          subclass: sub,
          level,
          modifier: profile ? abilityModifier(scores[profile.ability]) : 0,
        },
      ];
    });
  };
  const profileFor = (value: number, scores: Record<AbilityKey, number>) =>
    english && ability !== undefined && value > 0
      ? castingProfile(
          english,
          chosenEnglish,
          value,
          abilityModifier(scores[ability]),
          edition,
        )
      : null;
  const before = profileFor(current.level, character.abilities);
  const after = profileFor(nextClassLevel, abilities);
  const extraCantrips = grantedCantrips(character.features);
  const combined = combinedCasting(castingClasses(abilities), level);
  const slots = combined ? slotsFromProfile(combined, character.spellSlots) : null;
  const swappable =
    english && target.kind !== 'new'
      ? swapOptions({
          character,
          data,
          cls: english,
          subclass: subclassPair.english,
          from: current.level,
          before,
          locale,
        })
      : {};
  const base = withoutSwapped(character, swaps);
  const input: LevelUpInput | null =
    english && cls
      ? {
          character: base,
          data,
          cls: english,
          localClass: cls,
          subclass: chosenEnglish,
          from: current.level,
          to: nextClassLevel,
          joining: target.kind === 'new',
          before,
          after,
          picks,
          swaps,
          gained: Object.values(gainPicks).flatMap((ids) => ids ?? []),
          locale,
          visible,
          skillName: (skill) => t(`character.sheet.skillNames.${skill}` as never),
          orderName: (order) => t(`creator.orders.${order}`),
        }
      : null;
  const groups = input ? levelUpGroups(input) : [];
  const classGains = input
    ? levelUpGains(
        input,
        groups,
        t('character.levelUp.featSource', { name: cls!.name, level: nextClassLevel }),
        {
          mastery: t('creator.features.masteryFeature'),
          order: t(`creator.orders.${orderTitle(classOrders(english))}`),
          proficiencies: t('creator.choices.proficiencies'),
          arcanum: t('creator.spells.arcanumSource'),
        },
      )
    : null;
  const newSubclass = askSubclass && Boolean(chosenEnglish);
  const steps = subclassGains(chosenEnglish).filter((step) => {
    const at = step.at ?? 1;
    return at <= nextClassLevel && (newSubclass || at > current.level);
  });
  const gainSources: GainSource[] = [
    ...(steps.length && (newSubclass || subclassPair.localized)
      ? [
          {
            id: 'subclass',
            title: chosenSubclass!.name,
            steps,
            level: nextClassLevel,
            synced: true,
          },
        ]
      : []),
    ...chosenFeats.flatMap(
      ({ pair, raised }) =>
        featSource(
          data.builder.gains?.[pair.en.id],
          `feat-${pair.en.id}`,
          pair.local.name,
          level,
          raised,
        ) ?? [],
    ),
    ...(classGains?.features ?? []).flatMap(({ name, optionalFeatureId }, index, all) =>
      optionalFeatureId
        ? optionSource(
            { id: optionalFeatureId, name },
            `option-${optionalFeatureId}-${all.slice(0, index).filter((item) => item.optionalFeatureId === optionalFeatureId).length}`,
            level,
          )
        : [],
    ),
    ...base.features.flatMap(
      (feature) =>
        (feature.featId &&
          featSource(
            data.builder.gains?.[feature.featId],
            `later-${feature.id}`,
            feature.name,
            level,
            undefined,
            character.level,
          )) ||
        [],
    ),
  ];
  const gained = english
    ? resolveGains(gainSources, gainPicks, {
        data,
        locale,
        ...gainNames,
        skills: [...character.skillProficiencies, ...(classGains?.skills ?? [])],
        expertise: [...character.skillExpertise, ...(classGains?.expertise ?? [])],
        classSkills: data.builder.classes[english.id]?.skills?.from ?? null,
        saves: character.savingThrowProficiencies,
        languages: character.languages,
        tools: `${character.toolProficiencies}, ${character.weaponProficiencies}`,
        options: [...base.features, ...(classGains?.features ?? [])].flatMap(
          (feature) => feature.optionalFeatureId ?? [],
        ),
        feats: [
          ...base.features.flatMap((feature) => feature.featId ?? []),
          ...chosenFeats.map(({ pair }) => pair.en.id),
        ],
        spells: [...base.spells, ...(classGains?.spells ?? [])].flatMap(
          (spell) => spell.spellId ?? [],
        ),
        maxSpellLevel: after?.maxSpellLevel ?? 0,
        visible,
      })
    : null;
  const classRows = (levelled: boolean): SyncedClass[] =>
    [
      {
        className: character.className,
        subclass: character.subclass,
        level: classLevel(character),
        key: 'primary',
      },
      ...character.multiclass.map((entry) => ({ ...entry, key: entry.id })),
      ...(levelled && target.kind === 'new'
        ? [{ className: target.className, subclass: '', level: 0, key: 'new' }]
        : []),
    ].map((row) => {
      const pair = resolvePair(classLists, row.className);
      const isTarget = levelled && row.key === targetValue;
      const sub = findSubclassPair(pair, isTarget && subclass ? subclass : row.subclass);
      return {
        cls: pair.localized,
        english: pair.english,
        subclass: sub.localized,
        englishSubclass: sub.english,
        level: row.level + Number(isTarget),
      };
    });
  const featureHpAt = (levelled: boolean) => {
    const scores = levelled ? abilities : character.abilities;
    const at = character.level + Number(levelled);
    const raised =
      characterModifier({ ...ownShape(character), abilities: scores }, 'con') -
      abilityModifier(scores.con);
    const owned = character.features.flatMap((feature) => feature.featId ?? []);
    const added = levelled ? chosenFeats.map(({ pair }) => pair.en.id) : [];
    return (
      featureHitPoints({
        classes: classRows(levelled),
        species: speciesPair.localized,
        englishSpecies: speciesPair.english,
        level: at,
        feats: [...owned, ...added].map((featId) => ({ id: featId, name: featId })),
      }).bonus +
      raised * at
    );
  };
  const hpGain =
    Math.max(0, gain + conBonus) +
    (character.autoSyncFeatures ? featureHpAt(true) - featureHpAt(false) : 0);
  const optionsFor = (kind: ChoiceKind) => {
    const categories = [
      FEAT_CATEGORIES[kind][edition],
      ...(kind === 'fightingStyle' ? classChoices(english, nextClassLevel).styles : []),
    ];
    return feats
      .filter((pair) => pair.en.category && categories.includes(pair.en.category))
      .filter(
        (pair) =>
          pair.en.id !== ASI_FEAT &&
          !character.features.some((feature) => feature.featId === pair.en.id),
      )
      .sort((a, b) => a.local.name.localeCompare(b.local.name, locale));
  };
  const rollHp = () => {
    const outcome = rollExpression(`1d${die}`, t('character.levelUp.hpRoll'))!;
    setRolled(outcome.total);
    setHpMode('roll');
  };
  const missingGain = !die && hpMode === 'average' && manualGain < 1;
  const missingSwap = SWAP_KINDS.some((kind) => {
    const group = groups.find((item) => item.kind === kind);
    const listed = group ? (group.spells ?? group.options).length : 0;
    return (
      swaps[kind] && (picks[kind]?.length ?? 0) < Math.min(group?.max ?? 1, listed || 1)
    );
  });
  const incomplete =
    missingGain ||
    missingSwap ||
    (hpMode === 'roll' && rolled === null && die > 0) ||
    (choices.includes('asi') && !abilityChoiceComplete(abilityChoice)) ||
    chosenFeats.some(({ rule, raised }) => rule && !raised);

  const confirm = () => {
    setAttempted(true);
    if (incomplete) return;
    const features: FeatureItem[] = [];
    const source = t('character.levelUp.featSource', {
      name: cls?.name ?? '',
      level: nextClassLevel,
    }).trim();
    for (const { pair, raised } of chosenFeats)
      features.push({
        ...featRow(pair.local, source),
        ...(raised ? { notes: `+1 ${abilityName(raised)}` } : {}),
      });
    const chosen = [
      ...features,
      ...(classGains?.features ?? []),
      ...(gained?.features ?? []),
    ];
    const resourcesAt = (levelled: boolean) => {
      const scores = levelled ? abilities : character.abilities;
      const at = character.level + Number(levelled);
      return [
        ...classResources(classRows(levelled), scores),
        ...speciesResources(speciesPair.localized, speciesPair.english, at, scores),
        ...speciesSpellResources(
          character.spells,
          [speciesPair.localized?.name, speciesPair.english?.name],
          at,
        ),
        ...featResources([...base.features, ...(levelled ? chosen : [])], at, [
          ...base.spells,
          ...(levelled ? (gained?.spells ?? []) : []),
        ]),
      ];
    };
    const resources = mergeResources(
      character.resources,
      resourcesAt(true),
      resourcesAt(false),
    );
    onDone({
      ...(base === character ? {} : { features: base.features, spells: base.spells }),
      ...levelUpPatch(base, {
        gain,
        abilities,
        subclass: askSubclass ? subclass : '',
        features: chosen,
        spellSlots: slots && updateSlots ? slots : null,
        target,
        spellcastingAbility: after?.ability,
        skills: [...(classGains?.skills ?? []), ...(gained?.skills ?? [])],
        expertise: [...(classGains?.expertise ?? []), ...(gained?.expertise ?? [])],
        spells: [...(classGains?.spells ?? []), ...(gained?.spells ?? [])],
        languages: gained?.languages ?? [],
        resources,
      }),
    });
  };

  const slotCount = (list: readonly SpellSlotLevel[], slotLevel: number) => {
    const slot = list.find((item) => item.level === slotLevel);
    return slot ? slot.longRestMax + slot.shortRestMax : 0;
  };
  const slotChanges = Array.from({ length: MAX_SPELL_LEVEL }, (_, index) => ({
    slotLevel: index + 1,
    before: slotCount(character.spellSlots, index + 1),
    after: slotCount(slots ?? [], index + 1),
  })).filter((change) => change.before !== change.after);
  const abilityName = (key: AbilityKey) => t(`character.sheet.abilities.${key}`);
  const abilitySelect = (
    label: string,
    value: AbilityKey | '',
    onChange: (value: AbilityKey | '') => void,
    exclude?: AbilityKey | '',
  ) => (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      <span className="field-label">{label}</span>
      <Select
        value={value}
        onChange={(event) => onChange(event.target.value as AbilityKey)}
      >
        <option value="">{t('character.levelUp.choose')}</option>
        {ABILITY_KEYS.filter((key) => key !== exclude).map((key) => (
          <option key={key} value={key} disabled={character.abilities[key] >= 20}>
            {abilityName(key)} ({character.abilities[key]})
          </option>
        ))}
      </Select>
    </label>
  );
  const featSelect = (kind: ChoiceKind) => {
    const options = optionsFor(kind);
    const chosen = options.find((pair) => pair.en.id === picked[kind]);
    const raise = chosenFeats.find((item) => item.kind === kind);
    if (!options.length) return null;
    return (
      <div className="flex flex-col gap-1">
        <label className="flex min-w-0 flex-col gap-1 text-sm sm:max-w-md">
          <span className="field-label">{t(`character.levelUp.feat.${kind}`)}</span>
          <Select
            value={picked[kind] ?? ''}
            onChange={(event) => setPicked({ ...picked, [kind]: event.target.value })}
          >
            <option value="">{t('character.levelUp.later')}</option>
            {options.map((pair) => (
              <option key={pair.en.id} value={pair.en.id}>
                {pair.local.name}
              </option>
            ))}
          </Select>
        </label>
        {chosen?.local.prerequisite && (
          <p className="text-xs text-ink-300">
            {t('character.levelUp.prerequisite', { text: chosen.local.prerequisite })}
          </p>
        )}
        {raise?.rule && raise.rule.ability.length > 1 && (
          <label className="flex min-w-0 flex-col gap-1 text-sm sm:max-w-md">
            <span className="field-label">{t('character.levelUp.plusOne')}</span>
            <Select
              value={raise.raised ?? ''}
              onChange={(event) =>
                setFeatRaise({ ...featRaise, [kind]: event.target.value as AbilityKey })
              }
            >
              <option value="">{t('character.levelUp.choose')}</option>
              {raise.rule.ability.map((key) => (
                <option key={key} value={key}>
                  {abilityName(key)} ({character.abilities[key]})
                </option>
              ))}
            </Select>
          </label>
        )}
        {raise?.rule && raise.rule.ability.length === 1 && (
          <p className="text-sm text-ink-200">
            {t('character.levelUp.featRaise', { name: abilityName(raise.raised!) })}
          </p>
        )}
        {attempted && raise?.rule && !raise.raised && (
          <p className="text-sm text-red-300" role="alert">
            {t('character.levelUp.asiMissing')}
          </p>
        )}
      </div>
    );
  };

  return (
    <FormDialog
      draft={[
        targetChoice,
        hpMode,
        rolled,
        manualGain,
        subclassChoice,
        abilityChoice,
        picked,
        updateSlots,
        picks,
        gainPicks,
        featRaise,
        swaps,
      ]}
      title={levelUpTitle(character, t)}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" data-dialog-focus onClick={confirm}>
            {t('character.levelUp.confirm', { level })}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {planned && (
          <div className="notice flex flex-col gap-1 text-sm">
            <p className="font-semibold">
              {t('character.levelUp.plan', { name: plan!.name })}
            </p>
            {planned.notes.trim() && (
              <p className="whitespace-pre-wrap">{planned.notes.trim()}</p>
            )}
          </div>
        )}

        {character.className && (
          <div className="flex flex-col gap-2">
            <label className="flex min-w-0 flex-col gap-1 text-sm sm:max-w-md">
              <span className="field-label">{t('character.levelUp.target')}</span>
              <Select
                value={targetValue}
                onChange={(event) => {
                  const value = event.target.value;
                  setTarget(
                    value === 'primary'
                      ? { kind: 'primary' }
                      : value === 'new'
                        ? { kind: 'new', className: newClassOptions[0]!.id }
                        : { kind: 'extra', id: value },
                  );
                  setSubclass(null);
                  setAbilityChoice({ mode: 'later' });
                  setPicked({});
                  setPicks({});
                  setGainPicks({});
                  setSwaps({});
                }}
              >
                {[
                  {
                    key: 'primary',
                    className: character.className,
                    level: classLevel(character),
                  },
                  ...character.multiclass.map((entry) => ({ ...entry, key: entry.id })),
                ].map((row) => (
                  <option key={row.key} value={row.key}>
                    {t('character.levelUp.targetOption', {
                      name:
                        resolvePair(classLists, row.className).localized?.name ||
                        ownNameFor(row.className, character.ownNames) ||
                        row.className ||
                        t('character.unnamed'),
                      level: row.level,
                    })}
                  </option>
                ))}
                {(newClassOptions.length > 0 || target.kind === 'new') && (
                  <option value="new">{t('character.levelUp.newClass')}</option>
                )}
              </Select>
            </label>
            {!multiclassAllowed && (
              <p className="text-xs text-ink-400">
                {t('campaigns.noMulticlass', { name: profileName(campaign!, t) })}
              </p>
            )}
            {target.kind === 'new' && (
              <label className="flex min-w-0 flex-col gap-1 text-sm sm:max-w-md">
                <span className="field-label">{t('character.levelUp.newClassName')}</span>
                <Select
                  value={target.className}
                  onChange={(event) => {
                    setTarget({ kind: 'new', className: event.target.value });
                    setSubclass(null);
                    setPicked({});
                    setPicks({});
                    setGainPicks({});
                  }}
                >
                  {!newClassOptions.some((option) => option.id === target.className) && (
                    <option value={target.className}>
                      {cls?.name ?? target.className}
                    </option>
                  )}
                  {newClassOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {requirements.map((text) => (
              <p key={text} className="text-sm text-amber-200">
                {text}
              </p>
            ))}
          </div>
        )}

        <section className="flex flex-col gap-2" aria-labelledby={id + '-features'}>
          <h3 id={id + '-features'} className="text-sm font-semibold text-ink-100">
            {t('character.levelUp.features')}
          </h3>
          {newFeatures.length ? (
            <ul className="flex flex-col gap-1 text-sm text-ink-200">
              {newFeatures.map((feature, index) => (
                <li key={index}>
                  {feature.name}{' '}
                  <span className="text-xs text-ink-400">{feature.source}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-300">{t('character.levelUp.noFeatures')}</p>
          )}
          {newFeatures.length > 0 && (
            <p className="text-xs text-ink-400">
              {t(
                character.autoSyncFeatures
                  ? 'character.levelUp.syncNote'
                  : 'character.levelUp.manualNote',
              )}
            </p>
          )}
        </section>

        {slots && (
          <section className="flex flex-col gap-2" aria-labelledby={id + '-spells'}>
            <h3 id={id + '-spells'} className="text-sm font-semibold text-ink-100">
              {t('character.levelUp.spells')}
            </h3>
            {after && (
              <p className="text-sm text-ink-200">
                {t('character.levelUp.spellCounts', {
                  cantrips: after.cantrips + extraCantrips,
                  cantripsBefore: (before?.cantrips ?? 0) + extraCantrips,
                  limit: after.limit,
                  limitBefore: before?.limit ?? 0,
                })}
              </p>
            )}
            {slotChanges.length ? (
              <ul className="flex flex-col gap-1 text-sm text-ink-200">
                {slotChanges.map((change) => (
                  <li key={change.slotLevel}>
                    {t('character.levelUp.slotChange', {
                      level: change.slotLevel,
                      before: change.before,
                      after: change.after,
                    })}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-200">
                {t('character.levelUp.slotsUnchanged')}
              </p>
            )}
            <label className="flex min-h-10 items-center gap-2 text-sm text-ink-100">
              <input
                type="checkbox"
                className="accent-arcane-500"
                checked={updateSlots}
                onChange={(event) => setUpdateSlots(event.target.checked)}
              />
              {t('character.levelUp.updateSlots')}
            </label>
          </section>
        )}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold text-ink-100">
            {t('character.levelUp.hitPoints')}
          </legend>
          {die ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-100">
              <label className="flex min-h-10 items-center gap-2">
                <input
                  type="radio"
                  name={id + '-hp'}
                  className="accent-arcane-500"
                  checked={hpMode === 'average'}
                  onChange={() => setHpMode('average')}
                />
                {t('character.levelUp.average', {
                  value: Math.max(1, averageGain(die) + con),
                })}
              </label>
              <label className="flex min-h-10 items-center gap-2">
                <input
                  type="radio"
                  name={id + '-hp'}
                  className="accent-arcane-500"
                  checked={hpMode === 'roll'}
                  onChange={() => setHpMode('roll')}
                />
                {t('character.levelUp.rollLabel', { die })}
              </label>
              <Button size="sm" onClick={rollHp}>
                <Dices size={16} aria-hidden="true" />
                {t('character.levelUp.roll', { die })}
              </Button>
            </div>
          ) : (
            <div className="max-w-xs">
              <NumberField
                label={t('character.levelUp.manualGain')}
                value={manualGain}
                min={1}
                max={100}
                onChange={setManualGain}
              />
              <p className="mt-1 text-xs text-ink-300">
                {t('character.levelUp.noClass')}
              </p>
            </div>
          )}
          {attempted && missingGain && (
            <p className="text-sm text-red-300" role="alert">
              {t('character.levelUp.gainFirst')}
            </p>
          )}
          {attempted && hpMode === 'roll' && rolled === null && die > 0 && (
            <p className="text-sm text-red-300" role="alert">
              {t('character.levelUp.rollFirst')}
            </p>
          )}
          <p className="text-sm text-ink-200" role="status">
            {t(
              rolled !== null && hpMode === 'roll'
                ? 'character.levelUp.hpRolled'
                : 'character.levelUp.hpResult',
              {
                roll: rolled ?? 0,
                gain: hpGain,
                max: effectiveMaxHp(character.hp) + hpGain,
              },
            )}
          </p>
        </fieldset>

        {askSubclass && cls && (
          <label className="flex min-w-0 flex-col gap-1 text-sm sm:max-w-md">
            <span className="field-label">
              {cls.subclassTitle || t('character.sheet.fields.subclass')}
            </span>
            <Select
              value={subclass}
              onChange={(event) => {
                setSubclass(event.target.value);
                setGainPicks(withoutGains(gainPicks, 'subclass'));
              }}
            >
              <option value="">{t('character.levelUp.later')}</option>
              {subclassGroups.map(({ label, choices: listed }) =>
                label ? (
                  <optgroup key={label} label={label}>
                    {listed.map(subclassOption)}
                  </optgroup>
                ) : (
                  listed.map(subclassOption)
                ),
              )}
            </Select>
          </label>
        )}

        {choices.includes('asi') && (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-sm font-semibold text-ink-100">
              {t('character.levelUp.asi')}
            </legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-100">
              {(['two', 'split', 'feat', 'later'] as const).map((mode) => (
                <label key={mode} className="flex min-h-10 items-center gap-2">
                  <input
                    type="radio"
                    name={id + '-asi'}
                    className="accent-arcane-500"
                    checked={abilityChoice.mode === mode}
                    onChange={() =>
                      setAbilityChoice(
                        mode === 'two'
                          ? { mode, first: '' }
                          : mode === 'split'
                            ? { mode, first: '', second: '' }
                            : { mode },
                      )
                    }
                  />
                  {t(`character.levelUp.asiModes.${mode}`)}
                </label>
              ))}
            </div>
            {abilityChoice.mode === 'two' &&
              abilitySelect(
                t('character.levelUp.plusTwo'),
                abilityChoice.first,
                (first) => setAbilityChoice({ mode: 'two', first }),
              )}
            {abilityChoice.mode === 'split' && (
              <div className="grid gap-3 sm:max-w-md grid-cols-1 sm:grid-cols-2">
                {abilitySelect(
                  t('character.levelUp.plusOne'),
                  abilityChoice.first,
                  (first) => setAbilityChoice({ ...abilityChoice, first }),
                  abilityChoice.second,
                )}
                {abilitySelect(
                  t('character.levelUp.plusOneMore'),
                  abilityChoice.second,
                  (second) => setAbilityChoice({ ...abilityChoice, second }),
                  abilityChoice.first,
                )}
              </div>
            )}
            {abilityChoice.mode === 'feat' && featSelect('asi')}
            {attempted && !abilityChoiceComplete(abilityChoice) && (
              <p className="text-sm text-red-300" role="alert">
                {t('character.levelUp.asiMissing')}
              </p>
            )}
          </fieldset>
        )}
        {choices.includes('epicBoon') && featSelect('epicBoon')}
        {choices.includes('fightingStyle') && featSelect('fightingStyle')}

        <LevelUpSwapFields
          options={swappable}
          swaps={swaps}
          missing={attempted && missingSwap}
          onChange={(kind, value) => {
            const next = { ...swaps };
            delete next[kind];
            setSwaps(value ? { ...next, [kind]: value } : next);
            setPicks({ ...picks, [kind]: [] });
          }}
        />
        <LevelUpChoices
          everyBook={edition === '2014'}
          groups={groups}
          picks={picks}
          onChange={(kind, value) => setPicks({ ...picks, [kind]: value })}
        />
        <GainChoices
          groups={gained?.groups ?? []}
          picks={gainPicks}
          onChange={(key, value) => setGainPicks({ ...gainPicks, [key]: value })}
        />
      </div>
    </FormDialog>
  );
}
