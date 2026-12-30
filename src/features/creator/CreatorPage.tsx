import { lineageNotes, optionNotes } from './lineages';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Check,
  Dices,
  FilePlus2,
  RotateCcw,
  UserRoundPlus,
} from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { noteText, markupToPlainText } from '@/features/compendium/plainText';
import {
  ABILITY_KEYS,
  abilityModifier,
  formatModifier,
  type AbilityKey,
} from '@/features/character/model';
import { EQUIPMENT_CHOICES } from '@/data/transform/builder';
import { classResources } from '@/features/character/classResources';
import { speciesResources } from '@/features/character/traitResources';
import { featureHitPoints } from '@/features/character/compendiumSync';
import { classChoices, strikeOptions } from './choices';
import { useCharacterStore } from '@/features/character/store';
import {
  classOrders,
  FEAT_SLOTS,
  ORDER_IDS,
  ORDER_NAMES,
  orderTitle,
  type OrderId,
} from './grants';
import { DataStatusNotice } from '@/features/generators/DataStatus';
import { useLocalizedData } from '@/features/generators/useLocalizedData';
import { confirmDialog } from '@/features/ui/confirmStore';
import { ActionMenu } from '@/features/ui/ActionMenu';
import { Button } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useNavigate } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { AbilitiesStep, EquipmentStep, NameField, SpellsStep } from './BuildSteps';
import { FeaturesStep } from './ChoiceSteps';
import { useActiveProfile } from '@/features/campaign/store';
import {
  campaignCreatorData,
  loadCreatorData,
  withHomebrewCreatorData,
  type CreatorData,
} from './data';
import { useHomebrewStore } from '@/features/homebrew/store';
import {
  buildCharacter,
  featIds,
  ISSUE_STEP,
  languageRules,
  lineageLabel,
  maxHitPoints,
  proficientSkills,
  STEPS,
  type CreatorDraft,
  type Step,
} from './model';
import { BackgroundStep, ClassStep, SpeciesStep } from './OriginSteps';
import { StepSection } from './parts';
import { randomDraft, randomName } from './random';
import { resolve, type Resolved } from './resolve';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { loadNameSets, type NameSet } from '@/features/generators/names';
import { useContentFilter } from '@/features/campaign/store';
import { useCreatorStore } from './store';
import { useGainNames } from '@/features/character/useGainNames';

const store = () => useCreatorStore.getState();

const CLASS_STEPS: ReadonlySet<Step> = new Set(['equipment', 'features', 'spells']);

function Review({
  data,
  draft,
  resolved,
  onGo,
}: {
  data: CreatorData;
  draft: CreatorDraft;
  resolved: Resolved;
  onGo: (step: Step) => void;
}) {
  const { t } = useT();
  const { clsPair, backgroundPair, speciesPair, scores, profile } = resolved;
  const complete = ABILITY_KEYS.every((key) => scores[key] !== null);
  const hp =
    clsPair && complete
      ? maxHitPoints(clsPair.en.hitDie, abilityModifier(scores.con!), draft.level) +
        featureHitPoints({
          classes: [{ cls: clsPair.en, subclass: resolved.subclass, level: draft.level }],
          species: resolved.species,
          level: draft.level,
          feats: [
            ...Object.values(featIds(draft, resolved)),
            ...(draft.improvements ?? []).map((item) => item.feat),
          ].map((id) => ({ id, name: id })),
        }).bonus
      : null;
  const skills = proficientSkills(draft, resolved);
  const localSubclass =
    resolved.subclass &&
    clsPair!.local.subclasses[clsPair!.en.subclasses.indexOf(resolved.subclass)];
  const spellName = (id: string) => data.spells.find((spell) => spell.id === id)!.name;
  const rows: Array<[string, string]> = [
    [
      t('creator.steps.class'),
      clsPair
        ? [
            t('creator.details.classLevel', {
              name: clsPair.local.name,
              level: draft.level,
            }),
            localSubclass?.name,
            classOrders(resolved.cls).includes(draft.order as OrderId) &&
              t(`creator.orders.${draft.order as OrderId}`),
          ]
            .filter(Boolean)
            .join(', ')
        : '-',
    ],
    [t('creator.steps.background'), backgroundPair?.local.name || '-'],
    [
      t('creator.steps.species'),
      [
        speciesPair?.local.name ?? '-',
        draft.size && t(`creator.sizes.${draft.size}`),
        draft.lineage &&
          lineageLabel(draft.lineage, (key) => t(`creator.lineages.${key}` as never)),
        resolved.featPair?.local.name,
      ]
        .filter(Boolean)
        .join(', '),
    ],
    [t('creator.details.hp'), hp === null ? '-' : String(hp)],
    [
      t('creator.details.skills'),
      skills.map((id) => t(`character.sheet.skillNames.${id}`)).join(', ') || '-',
    ],
    [
      t('creator.equipment.languages'),
      [
        ...[...languageRules(draft, resolved).granted, ...draft.languages].map((id) =>
          data.languages.get(id)!,
        ),
        ...resolved.gains.languages,
      ].join(', '),
    ],
  ];
  if (profile)
    rows.push([
      t('creator.details.spellcasting'),
      t('creator.details.spellcastingValue', {
        ability: t(`character.sheet.abilities.${profile.ability}`),
        dc: profile.saveDc,
        attack: formatModifier(profile.attackBonus),
      }),
    ]);
  const featSpells = FEAT_SLOTS.flatMap((slot) => {
    const pick = draft.featSpells?.[slot];
    return [
      ...(pick && resolved.feats[slot] ? [...pick.cantrips, ...pick.spells] : []),
      ...(resolved.feats[slot]?.fixed ?? []),
    ];
  });
  const allSpells = [
    ...new Set([
      ...draft.cantrips,
      ...draft.spells,
      ...(draft.arcana ?? []),
      ...(draft.bookSpells ?? []),
      ...(draft.schoolSpells ?? []),
      ...featSpells,
      ...resolved.speciesSpells,
      ...resolved.classSpells,
      ...resolved.gains.spells.flatMap((spell) => spell.spellId ?? []),
    ]),
  ].filter((id) => data.spells.some((spell) => spell.id === id));
  if (allSpells.length)
    rows.push([t('creator.steps.spells'), allSpells.map(spellName).join(', ')]);
  return (
    <StepSection
      title={t('creator.steps.details')}
      description={t('creator.details.description')}
    >
      <NameField draft={draft} />
      <dl className="grid gap-x-6 gap-y-2 text-sm grid-cols-1 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-semibold text-ink-300">{label}</dt>
            <dd className="text-ink-50 [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {ABILITY_KEYS.map((key) => (
          <div
            key={key}
            className="rounded-lg border border-ink-700 bg-ink-950 p-2 text-center"
          >
            <div className="text-xs font-semibold text-ink-300">
              {t(`character.sheet.abilityAbbr.${key}`)}
            </div>
            <div className="text-lg font-bold text-ink-50">
              {scores[key] === null ? '-' : formatModifier(abilityModifier(scores[key]))}
            </div>
            <div className="text-xs text-ink-300">{scores[key] ?? '-'}</div>
          </div>
        ))}
      </div>
      {resolved.issues.length > 0 ? (
        <div role="status" className="notice flex flex-col gap-2">
          <p className="font-semibold">{t('creator.details.missing')}</p>
          <ul className="flex flex-col gap-1">
            {resolved.issues.map((issue) => (
              <li key={issue} className="flex flex-wrap items-center gap-2">
                <span>{t(`creator.issues.${issue}`)}</span>
                <Button size="sm" onClick={() => onGo(ISSUE_STEP[issue])}>
                  {t('creator.details.fix', {
                    step: t(`creator.steps.${ISSUE_STEP[issue]}`),
                  })}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p role="status" className="notice">
          {t('creator.details.ready')}
        </p>
      )}
      {resolved.warnings.length > 0 && (
        <div className="notice flex flex-col gap-2">
          <p className="font-semibold">{t('creator.warnings.title')}</p>
          <ul className="flex flex-col gap-1">
            {resolved.warnings.map((warning) => (
              <li
                key={`${warning.kind}-${'skill' in warning ? warning.skill : ''}-${warning.step}`}
                className="flex flex-wrap items-center gap-2"
              >
                <span>
                  {t(`creator.warnings.${warning.kind}`, {
                    ...('skill' in warning
                      ? { skill: t(`character.sheet.skillNames.${warning.skill}`) }
                      : {}),
                    ...('ability' in warning
                      ? { ability: t(`character.sheet.abilities.${warning.ability}`) }
                      : {}),
                    ...('score' in warning ? { score: warning.score } : {}),
                    ...(clsPair ? { name: clsPair.local.name } : {}),
                  })}
                </span>
                <Button size="sm" onClick={() => onGo(warning.step)}>
                  {t('creator.details.fix', { step: t(`creator.steps.${warning.step}`) })}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-ink-400">{t('creator.details.later')}</p>
    </StepSection>
  );
}

export function CreatorPage() {
  const { t, locale } = useT();
  const { mode: contentMode } = useContentFilter();
  useSeo(t('seo.pageTitles.creator'), t('seo.pageDescriptions.creator'));
  const draft = useCreatorStore((state) => state.draft);
  const { status, data: loaded, retry } = useLocalizedData(loadCreatorData);
  const homebrew = useHomebrewStore((state) => state.entries);
  const data = useMemo(
    () => (loaded ? withHomebrewCreatorData(loaded, homebrew, locale) : null),
    [loaded, homebrew, locale],
  );
  const navigate = useNavigate();
  const body = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const profile = useActiveProfile();
  const visible = useFumbleVisible();
  const gainNames = useGainNames();
  const resolved = useMemo(
    () => (data ? resolve(data, draft, { ...gainNames, locale, visible }) : null),
    [data, draft, gainNames, locale, visible],
  );
  const choices = useMemo(
    () => (data ? campaignCreatorData(data, profile, draft) : null),
    [data, profile, draft],
  );
  const index = STEPS.indexOf(draft.step);

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    body.current?.querySelector<HTMLElement>('h2')?.focus();
  }, [draft.step]);

  const go = (step: Step) => {
    moved.current = true;
    store().edit({ step });
  };

  const randomize = async (classId?: string) => {
    if (
      (draft.classId || draft.backgroundId || draft.speciesId || draft.name) &&
      !(await confirmDialog(t('creator.randomConfirm'), {
        confirmLabel: t('creator.random'),
        initialFocus: 'cancel',
      }))
    )
      return;
    const next = randomDraft(choices!, {
      rng: Math.random,
      level: draft.level,
      visible,
      ...(classId ? { classId } : {}),
    });
    const species = choices!.species.find((pair) => pair.id === next.speciesId);
    const sets = await loadNameSets(locale).catch((): NameSet[] => []);
    moved.current = true;
    store().replace({
      ...next,
      name: species ? randomName(sets, species.en.name, Math.random) : '',
    });
  };

  const restart = async () => {
    const ok = await confirmDialog(t('creator.restartConfirm'), {
      confirmLabel: t('creator.restart'),
      initialFocus: 'cancel',
    });
    if (ok) {
      moved.current = true;
      store().reset();
    }
  };

  const blank = () => {
    const id = useCharacterStore
      .getState()
      .addCharacter(t('character.list.newCharacter'));
    navigate(`/character/${id}`);
  };

  const create = () => {
    const { featPair, backgroundFeatPair } = resolved!;
    const character = buildCharacter(draft, {
      ...resolved!,
      items: data!.items,
      spellNames: new Map(data!.spells.map((spell) => [spell.id, spell])),
      languageNames: data!.languages,
      originFeatName: featPair?.local.name ?? '',
      originFeatNotes: featPair ? noteText(featPair.local.entries, locale) : '',
      ...(backgroundFeatPair
        ? {
            backgroundFeatName: backgroundFeatPair.local.name,
            backgroundFeatNotes: noteText(backgroundFeatPair.local.entries, locale),
          }
        : {}),
      names: {
        cls: resolved!.clsPair!.local.name,
        species: resolved!.speciesPair!.local.name,
        background: resolved!.backgroundPair!.local.name,
      },
      featInfo: new Map(
        [...data!.feats.values()].map(({ id, local }) => [
          id,
          { name: local.name, notes: noteText(local.entries, locale) },
        ]),
      ),
      optionInfo: new Map(
        data!.options.map(({ id, local }) => [
          id,
          { name: local.name, notes: noteText(local.entries, locale) },
        ]),
      ),
      strikeInfo: new Map(
        strikeOptions(
          resolved!.cls,
          resolved!.clsPair!.local,
          classChoices(resolved!.cls, draft.level).strike,
        ).map((option) => [
          option.id,
          {
            name: markupToPlainText(option.name, locale),
            notes: noteText(option.entries, locale),
          },
        ]),
      ),
      resources: [
        ...classResources(
          [
            {
              cls: resolved!.clsPair!.local,
              english: resolved!.cls,
              subclass:
                resolved!.clsPair!.local.subclasses[
                  resolved!.cls!.subclasses.indexOf(resolved!.subclass!)
                ],
              englishSubclass: resolved!.subclass,
              level: draft.level,
            },
          ],
          resolved!.scores as Record<AbilityKey, number>,
        ),
        ...speciesResources(
          resolved!.speciesPair?.local,
          resolved!.species,
          draft.level,
          resolved!.scores as Record<AbilityKey, number>,
        ),
      ],
      locale,
      labels: {
        arcanum: t('creator.spells.arcanumSource'),
        kinds: Object.fromEntries(
          EQUIPMENT_CHOICES.map((kind) => [kind, t(`creator.choices.kinds.${kind}`)]),
        ),
        mastery: t('creator.features.masteryFeature'),
        improvement: t('creator.features.asi'),
        abilities: Object.fromEntries(
          ABILITY_KEYS.map((key) => [key, t(`character.sheet.abilities.${key}`)]),
        ) as Record<AbilityKey, string>,
        proficiencies: t('creator.choices.proficiencies'),
        order: t(`creator.orders.${orderTitle(classOrders(resolved!.cls))}`),
        orderNames: Object.fromEntries(
          ORDER_IDS.map((id) => [id, t(`creator.orders.${id}`)]),
        ) as Record<OrderId, string>,
        orderNotes: optionNotes(
          resolved!.cls?.features,
          resolved!.clsPair?.local.features,
          ORDER_NAMES[draft.order as OrderId] ?? '',
          locale,
        ),
        lineage: t('creator.species.lineage'),
        lineageNames: Object.fromEntries(
          (resolved!.builderSpecies?.lineages ?? []).map(({ name }) => [
            name,
            lineageLabel(name, (key) => t(`creator.lineages.${key}` as never)),
          ]),
        ),
        lineageNotes: lineageNotes(
          resolved!.species?.entries,
          resolved!.speciesPair?.local.entries,
          draft.lineage,
          locale,
        ),
        size: t('creator.species.size'),
        customBackground: t('creator.background.custom'),
        sizes: { S: t('creator.sizes.S'), M: t('creator.sizes.M') },
      },
    });
    useCharacterStore.getState().saveCharacter(character);
    store().reset();
    navigate(`/character/${character.id}`);
  };

  const stepProps = resolved && choices ? { data: choices, draft, resolved } : null;

  return (
    <div className="page-shell">
      <Link to="/character" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> {t('creator.back')}
      </Link>
      <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">{t('creator.title')}</h1>
          <p className="page-description">{t('creator.description')}</p>
        </div>
        <div className="header-actions lg:shrink-0 lg:flex-nowrap">
          {resolved?.clsPair ? (
            <ActionMenu
              label={t('creator.random')}
              buttonClassName="w-full"
              align="start"
              items={[
                {
                  id: 'any',
                  label: t('creator.randomAny'),
                  onSelect: () => void randomize(),
                },
                {
                  id: 'class',
                  label: t('creator.randomClass', { name: resolved.clsPair.local.name }),
                  onSelect: () => void randomize(draft.classId),
                },
              ]}
            >
              <Dices size={16} aria-hidden="true" /> {t('creator.random')}
              <ChevronDown size={14} aria-hidden="true" />
            </ActionMenu>
          ) : (
            <Button disabled={!choices} onClick={() => void randomize()}>
              <Dices size={16} aria-hidden="true" /> {t('creator.random')}
            </Button>
          )}
          <Button onClick={() => void restart()}>
            <RotateCcw size={16} aria-hidden="true" /> {t('creator.restart')}
          </Button>
          <Button onClick={blank}>
            <FilePlus2 size={16} aria-hidden="true" /> {t('creator.blank')}
          </Button>
        </div>
      </header>

      {(contentMode === '2014' || profile?.edition === '2014') && (
        <p className="notice mb-4 text-sm">{t('creator.only2014')}</p>
      )}
      <DataStatusNotice status={status} retry={retry} />

      {stepProps && (
        <div className="flex flex-col gap-4">
          <nav aria-label={t('creator.stepsLabel')}>
            <ol className="flex flex-wrap gap-2">
              {STEPS.map((step, position) => {
                const open = stepProps.resolved.issues.filter(
                  (issue) => ISSUE_STEP[issue] === step,
                ).length;
                const waiting = !stepProps.resolved.clsPair && CLASS_STEPS.has(step);
                const done = !open && !waiting;
                const current = step === draft.step;
                return (
                  <li key={step}>
                    <button
                      type="button"
                      aria-current={current ? 'step' : undefined}
                      onClick={() => go(step)}
                      className={`flex min-h-10 items-center gap-2 rounded-xl border px-3 py-1.5 text-sm ${
                        current
                          ? 'border-arcane-500 bg-arcane-950 font-semibold text-ink-50'
                          : 'border-ink-700 bg-ink-900 text-ink-300 hover:text-ink-50'
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                          !done ? 'bg-ink-800 text-ink-200' : 'bg-green-700 text-white'
                        }`}
                      >
                        {done ? <Check size={14} aria-hidden="true" /> : position + 1}
                      </span>{' '}
                      <span className={current ? undefined : 'sr-only sm:not-sr-only'}>
                        {t(`creator.steps.${step}`)}
                      </span>{' '}
                      <span className="sr-only">
                        {waiting
                          ? t('creator.stepWaiting')
                          : open
                            ? t('creator.stepOpen', { count: open })
                            : t('creator.stepDone')}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          <div ref={body}>
            <StepBody step={draft.step} onGo={go} {...stepProps} />
          </div>

          <div className="flex flex-wrap justify-between gap-2 border-t border-ink-700 pt-4">
            <Button disabled={index === 0} onClick={() => go(STEPS[index - 1]!)}>
              <ArrowLeft size={16} aria-hidden="true" /> {t('creator.previous')}
            </Button>
            {index < STEPS.length - 1 ? (
              <Button variant="primary" onClick={() => go(STEPS[index + 1]!)}>
                {t('creator.next')} <ArrowRight size={16} aria-hidden="true" />
              </Button>
            ) : (
              <Button
                variant="primary"
                disabled={stepProps.resolved.issues.length > 0}
                onClick={create}
              >
                <UserRoundPlus size={16} aria-hidden="true" /> {t('creator.create')}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StepBody({
  step,
  data,
  draft,
  resolved,
  onGo,
}: {
  step: Step;
  onGo: (step: Step) => void;
  data: CreatorData;
  draft: CreatorDraft;
  resolved: Resolved;
}) {
  switch (step) {
    case 'class':
      return <ClassStep data={data} draft={draft} resolved={resolved} />;
    case 'background':
      return <BackgroundStep data={data} draft={draft} resolved={resolved} />;
    case 'species':
      return <SpeciesStep data={data} draft={draft} resolved={resolved} />;
    case 'abilities':
      return <AbilitiesStep draft={draft} resolved={resolved} />;
    case 'equipment':
      return <EquipmentStep data={data} draft={draft} resolved={resolved} />;
    case 'features':
      return <FeaturesStep data={data} draft={draft} resolved={resolved} />;
    case 'spells':
      return <SpellsStep data={data} draft={draft} resolved={resolved} />;
    case 'details':
      return <Review data={data} draft={draft} resolved={resolved} onGo={onGo} />;
  }
}
