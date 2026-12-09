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
  findSubclass,
  findSubclassPair,
  subclassKey,
  resolvePair,
  useClassLists,
} from './compendiumSync';
import { meetsRequirement, multiclassRequirement } from './multiclass';
import { allowsEntry } from '@/features/campaign/model';
import { profileName } from '@/features/campaign/labels';
import { useActiveProfile } from '@/features/campaign/store';
import { NumberField } from './fields';
import {
  FEAT_CATEGORIES,
  abilityChoiceComplete,
  abilityIncrease,
  averageGain,
  choicesAt,
  combinedCasting,
  featuresAt,
  hitPointIncrease,
  levelUpPatch,
  needsSubclass,
  slotSummary,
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
  classLevel,
  type AbilityKey,
  type Character,
  type FeatureItem,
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
    );
    return () => {
      active = false;
    };
  }, [locale]);
  return pairs;
}

export function LevelUpDialog({
  character,
  onDone,
  onClose,
}: {
  character: Character;
  onDone: (patch: Partial<Character>) => void;
  onClose: () => void;
}) {
  const { t, locale } = useT();
  const id = useId();
  const level = character.level + 1;
  const classLists = useClassLists();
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

  const plannedTarget = (): LevelTarget => {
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
  const die = cls ? dieSize(cls.hitDie) : 0;
  const nextClassLevel = current.level + 1;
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

  const choices = choicesAt(english, nextClassLevel);
  const chosenSubclass = subclass ? findSubclass(cls, subclass) : subclassPair.localized;
  const chosenEnglish = subclass ? findSubclass(english, subclass) : subclassPair.english;
  const askSubclass = needsSubclass(cls, subclassPair.localized, nextClassLevel);
  const newFeatures = [
    ...featuresAt(cls?.features, nextClassLevel).map((feature) => ({
      name: feature.name,
      source: cls!.name,
    })),
    ...featuresAt(chosenSubclass?.features, nextClassLevel).map((feature) => ({
      name: feature.name,
      source: chosenSubclass!.name,
    })),
  ];
  const abilities = abilityIncrease(
    character.abilities,
    choices.includes('asi') ? abilityChoice : { mode: 'later' },
  );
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
      const sub = findSubclass(
        pair.english,
        isTarget && subclass ? subclass : row.subclass,
      );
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
  const combined = combinedCasting(castingClasses(abilities), level);
  const slots = combined ? slotsFromProfile(combined, character.spellSlots) : null;
  const optionsFor = (kind: ChoiceKind) => {
    const category = FEAT_CATEGORIES[kind][edition];
    return feats
      .filter((pair) => category && pair.en.category === category)
      .filter(
        (pair) => !character.features.some((feature) => feature.featId === pair.en.id),
      )
      .sort((a, b) => a.local.name.localeCompare(b.local.name, locale));
  };
  const rollHp = () => {
    const outcome = rollExpression(`1d${die}`, t('character.levelUp.hpRoll'))!;
    setRolled(outcome.total);
    setHpMode('roll');
  };
  const incomplete =
    (hpMode === 'roll' && rolled === null && die > 0) ||
    (choices.includes('asi') && !abilityChoiceComplete(abilityChoice));

  const confirm = () => {
    setAttempted(true);
    if (incomplete) return;
    const features: FeatureItem[] = [];
    const source = t('character.levelUp.featSource', {
      name: cls?.name ?? '',
      level: nextClassLevel,
    }).trim();
    for (const kind of choices) {
      const chosen =
        kind === 'asi' && abilityChoice.mode !== 'feat' ? undefined : picked[kind];
      const pair = feats.find((item) => item.en.id === chosen);
      if (pair) features.push(featRow(pair.local, source));
    }
    onDone(
      levelUpPatch(character, {
        gain,
        abilities,
        subclass: askSubclass ? subclass : '',
        features,
        spellSlots: slots && updateSlots ? slots : null,
        target,
      }),
    );
  };

  const summary = (list: Parameters<typeof slotSummary>[0]) => slotSummary(list) || '-';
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
      </div>
    );
  };

  return (
    <FormDialog
      title={t('character.levelUp.title', {
        name: character.name.trim() || t('character.unnamed'),
        from: character.level,
        to: level,
      })}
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
                min={0}
                max={100}
                onChange={setManualGain}
              />
              <p className="mt-1 text-xs text-ink-300">
                {t('character.levelUp.noClass')}
              </p>
            </div>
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
                gain: gain + conBonus,
                max: character.hp.max + Math.max(0, gain + conBonus),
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
              onChange={(event) => setSubclass(event.target.value)}
            >
              <option value="">{t('character.levelUp.later')}</option>
              {[...cls.subclasses]
                .sort((a, b) => a.name.localeCompare(b.name, locale))
                .map((item) => (
                  <option key={subclassKey(item)} value={subclassKey(item)}>
                    {item.name}
                  </option>
                ))}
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
              <div className="grid gap-3 sm:max-w-md sm:grid-cols-2">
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
          {character.autoSyncFeatures ? (
            <p className="text-xs text-ink-400">{t('character.levelUp.syncNote')}</p>
          ) : (
            <p className="text-xs text-ink-400">{t('character.levelUp.manualNote')}</p>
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
                  cantrips: after.cantrips,
                  cantripsBefore: before?.cantrips ?? 0,
                  limit: after.limit,
                  limitBefore: before?.limit ?? 0,
                })}
              </p>
            )}
            <p className="text-sm text-ink-200">
              {t('character.levelUp.slots', {
                before: summary(character.spellSlots),
                after: summary(slots),
              })}
            </p>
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
      </div>
    </FormDialog>
  );
}
