import { lineageNotes } from './lineages';
import { diceText } from '@/features/dice/diceText';
import { useId, useState } from 'react';
import { subclassKey } from '@/features/character/compendiumSync';
import { subclassChoices } from '@/features/character/subclassChoices';
import { NumberField } from '@/features/character/fields';
import { ABILITY_KEYS, SKILLS, type AbilityKey } from '@/features/character/model';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { TextInput } from '@/features/ui/primitives';
import { sourceName } from '@/data/compendium/sources';
import { inputClass } from '@/features/ui/styles';
import { SelectField } from '@/features/dpr/Fields';
import { allowsEntry } from '@/features/campaign/model';
import { useActiveProfile, useContentFilter } from '@/features/campaign/store';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { useT } from '@/i18n/useT';
import { sortedByLabel } from '@/i18n/sortedByLabel';
import type { CreatorData } from './data';
import {
  CUSTOM_ABILITY_COUNT,
  CUSTOM_BACKGROUND,
  CUSTOM_GOLD,
  CUSTOM_LIMITS,
  CUSTOM_SKILL_COUNT,
  lineageLabel,
  emptyCustom,
  isToolItem,
  sizeOptions,
  type CreatorDraft,
  type Size,
} from './model';
import { CORE_SOURCE, corePairs, coreSubclasses } from './coreOptions';
import { subclassSummary } from './subclassSummary';
import { CheckGroup, ChoiceList, EntryDetail, MoreToggle, StepSection } from './parts';
import { classOrders, orderCantrips, orderTitle } from './grants';
import { BackgroundExtras, SpeciesExtras } from './ChoiceSteps';
import type { Resolved } from './resolve';
import { useCreatorStore } from './store';

interface StepProps {
  data: CreatorData;
  draft: CreatorDraft;
  resolved: Resolved;
}

const store = () => useCreatorStore.getState();

function useAbilityName() {
  const { t } = useT();
  return (key: AbilityKey) => t(`character.sheet.abilities.${key}`);
}

function OrderChoice({ draft, resolved }: Omit<StepProps, 'data'>) {
  const { t } = useT();
  const name = useId();
  const orders = classOrders(resolved.cls);
  if (!orders.length) return null;
  const base = resolved.profile!.cantrips;
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-semibold text-ink-100">
        {t(`creator.orders.${orderTitle(orders)}`)}
      </legend>
      <div className="flex flex-col gap-2 text-sm text-ink-100">
        {orders.map((order) => (
          <label key={order} className="flex min-h-10 items-start gap-2">
            <input
              type="radio"
              name={name}
              className="mt-1 accent-arcane-500"
              checked={draft.order === order}
              onChange={() =>
                store().edit({
                  order,
                  cantrips: draft.cantrips.slice(0, base + orderCantrips(order)),
                })
              }
            />
            <span className="flex flex-col">
              <span className="font-semibold">{t(`creator.orders.${order}`)}</span>
              <span className="text-ink-300">{t(`creator.orders.${order}Text`)}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ClassStep({ data, draft, resolved }: StepProps) {
  const { t, locale } = useT();
  const { clsPair } = resolved;
  const { mode } = useContentFilter();
  const visible = useFumbleVisible();
  const profile = useActiveProfile();
  const options = data.classes
    .filter(({ id }) => id === draft.classId || visible(id))
    .map(({ id, local }) => ({
      id,
      name: local.name,
      meta: t('creator.class.meta', {
        die: diceText(local.hitDie, locale),
        ability: local.primaryAbility,
      }),
    }));
  const collator = new Intl.Collator(locale);
  const selected = clsPair?.local.subclasses.find(
    (_, index) => subclassKey(clsPair.en.subclasses[index]!) === draft.subclass,
  );
  const [more, setMore] = useState(false);
  const offered = subclassChoices(clsPair?.local, clsPair?.en, {
    mode,
    selected,
    allowed: (subclass) =>
      visible(subclass.id) &&
      allowsEntry({ id: subclass.id ?? '', source: subclass.source }, profile),
  });
  const core = coreSubclasses(
    offered.map((item) => item.subclass),
    clsPair?.en.source ?? '',
  );
  const own = offered.filter(
    ({ subclass }) => subclass === selected || subclass.id || core.includes(subclass),
  );
  const subclasses = (more ? offered : own)
    .map(({ english, label, subclass }) => ({
      id: subclassKey(english),
      name: label,
      meta: subclassSummary(subclass, locale),
    }))
    .sort((a, b) => collator.compare(a.name, b.name));
  return (
    <StepSection
      title={t('creator.steps.class')}
      description={t('creator.class.description')}
    >
      <div className="max-w-40">
        <NumberField
          key={draft.level}
          label={t('creator.class.level')}
          value={draft.level}
          min={1}
          max={20}
          onChange={(level) => store().setLevel(level)}
        />
      </div>
      <ChoiceList
        legend={t('creator.steps.class')}
        options={options}
        value={draft.classId}
        onChange={(id) => store().setClass(id)}
      />
      {clsPair && draft.level >= 3 && subclasses.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-ink-100">
            {clsPair.local.subclassTitle}
          </h3>
          {own.length < offered.length && (
            <MoreToggle checked={more} onChange={setMore} />
          )}
          <ChoiceList
            legend={clsPair.local.subclassTitle}
            options={subclasses}
            value={draft.subclass}
            onChange={(subclass) => store().setSubclass(subclass)}
          />
          {selected && (
            <details className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-1 text-sm">
              <summary className="cursor-pointer py-2 font-semibold text-ink-100">
                {t('creator.about', { name: selected.name })}
              </summary>
              <div className="border-t border-ink-700 py-3">
                <EntryRenderer
                  entries={selected.features.map(({ name, entries }) => ({
                    type: 'entries',
                    name,
                    entries,
                  }))}
                />
              </div>
            </details>
          )}
        </div>
      )}
      <OrderChoice draft={draft} resolved={resolved} />
      <EntryDetail category="classes" entry={clsPair?.local} />
    </StepSection>
  );
}

function BonusChoice({ draft, resolved }: Omit<StepProps, 'data'>) {
  const { t } = useT();
  const name = useId();
  const abilityName = useAbilityName();
  const abilities = resolved.bonusAbilities;
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-semibold text-ink-100">
        {t('creator.background.bonus', {
          abilities: abilities.map(abilityName).join(', '),
        })}
      </legend>
      <div className="flex flex-wrap gap-4 text-sm text-ink-100">
        {(['split', 'spread'] as const).map((mode) => (
          <label key={mode} className="flex min-h-10 items-center gap-2">
            <input
              type="radio"
              name={name}
              className="accent-arcane-500"
              checked={draft.bonusMode === mode}
              onChange={() => store().edit({ bonusMode: mode })}
            />
            {t(`creator.background.modes.${mode}`)}
          </label>
        ))}
      </div>
      {draft.bonusMode === 'split' && (
        <div className="grid max-w-md gap-3 grid-cols-1 sm:grid-cols-2">
          <SelectField
            label={t('creator.background.plus2')}
            value={draft.plus2 ?? ''}
            onChange={(value) =>
              store().edit({
                plus2: (value || null) as AbilityKey | null,
                ...(value === draft.plus1 ? { plus1: null } : {}),
              })
            }
          >
            <option value="">{t('creator.choose')}</option>
            {abilities.map((key) => (
              <option key={key} value={key}>
                {abilityName(key)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={t('creator.background.plus1')}
            value={draft.plus1 ?? ''}
            onChange={(value) =>
              store().edit({ plus1: (value || null) as AbilityKey | null })
            }
          >
            <option value="">{t('creator.choose')}</option>
            {abilities
              .filter((key) => key !== draft.plus2)
              .map((key) => (
                <option key={key} value={key}>
                  {abilityName(key)}
                </option>
              ))}
          </SelectField>
        </div>
      )}
    </fieldset>
  );
}

function CustomBackgroundForm({
  data,
  draft,
  more,
}: Omit<StepProps, 'resolved'> & { more: boolean }) {
  const { t, locale } = useT();
  const id = useId();
  const abilityName = useAbilityName();
  const custom = draft.custom ?? emptyCustom();
  const tools = [
    ...new Set([...data.items.values()].filter(isToolItem).map((entry) => entry.name)),
  ].sort((a, b) => a.localeCompare(b, locale));
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-ink-700 p-3 sm:p-4">
      <p className="text-sm text-ink-300">{t('creator.background.customRules')}</p>
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm">
          <span className="field-label">{t('creator.background.customName')}</span>
          <TextInput
            value={custom.name}
            maxLength={CUSTOM_LIMITS.name}
            placeholder={t('creator.background.customNamePlaceholder')}
            onChange={(event) => store().setCustom({ name: event.target.value })}
          />
        </label>
        <SelectField
          label={t('creator.background.customFeat')}
          value={custom.feat}
          onChange={(feat) => store().setCustom({ feat })}
        >
          <option value="">{t('creator.choose')}</option>
          {corePairs(data.originFeats, more, custom.feat).map(({ id: featId, local }) => (
            <option key={featId} value={featId}>
              {local.name}
            </option>
          ))}
        </SelectField>
      </div>
      <label className="flex min-w-0 flex-col gap-1 text-sm">
        <span className="field-label">{t('creator.background.customDescription')}</span>
        <textarea
          rows={3}
          value={custom.description}
          maxLength={CUSTOM_LIMITS.description}
          className={inputClass('resize-y')}
          onChange={(event) => store().setCustom({ description: event.target.value })}
        />
      </label>
      <CheckGroup
        legend={t('creator.background.customAbilities')}
        options={ABILITY_KEYS.map((key) => ({ id: key, name: abilityName(key) }))}
        value={custom.abilities}
        max={CUSTOM_ABILITY_COUNT}
        onChange={(abilities) =>
          store().setCustom({
            abilities: ABILITY_KEYS.filter((key) => abilities.includes(key)),
          })
        }
      />
      <CheckGroup
        legend={t('creator.background.customSkills')}
        options={sortedByLabel(
          SKILLS.map((skill) => ({
            id: skill.id,
            name: t(`character.sheet.skillNames.${skill.id}`),
          })),
          (option) => option.name,
          locale,
        )}
        value={custom.skills}
        max={CUSTOM_SKILL_COUNT}
        onChange={(skills) => store().setCustom({ skills })}
      />
      <label className="flex min-w-0 flex-col gap-1 text-sm sm:max-w-md">
        <span className="field-label">{t('creator.background.customTool')}</span>
        <TextInput
          value={custom.tool}
          maxLength={CUSTOM_LIMITS.tool}
          list={id + '-tools'}
          onChange={(event) => store().setCustom({ tool: event.target.value })}
        />
        <datalist id={id + '-tools'}>
          {tools.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </label>
      <div className="flex min-w-0 flex-col gap-1 text-sm">
        <label className="field-label" htmlFor={id + '-items'}>
          {t('creator.background.customItems')}
        </label>
        <textarea
          id={id + '-items'}
          rows={4}
          value={custom.items}
          maxLength={CUSTOM_LIMITS.items}
          aria-describedby={id + '-items-hint'}
          placeholder={t('creator.background.customItemsPlaceholder')}
          className={inputClass('resize-y')}
          onChange={(event) => store().setCustom({ items: event.target.value })}
        />
        <p id={id + '-items-hint'} className="text-xs text-ink-400">
          {t('creator.background.customItemsHint', { gp: CUSTOM_GOLD })}
        </p>
      </div>
      <div className="max-w-xs">
        <NumberField
          label={t('creator.background.customGold')}
          value={custom.gp}
          min={0}
          max={CUSTOM_GOLD}
          onChange={(gp) => store().setCustom({ gp })}
        />
      </div>
    </div>
  );
}

export function BackgroundStep({ data, draft, resolved }: StepProps) {
  const { t, locale } = useT();
  const abilityName = useAbilityName();
  const featName = (id: string | null) =>
    data.originFeats.find((pair) => pair.id === id)?.local.name;
  const [more, setMore] = useState(false);
  const custom = draft.backgroundId === CUSTOM_BACKGROUND;
  const customOption = {
    id: CUSTOM_BACKGROUND,
    name: t('creator.background.custom'),
    meta: t('creator.background.customMeta'),
  };
  const options = corePairs(data.backgrounds, more, draft.backgroundId).map(
    ({ id, local, en }) => {
      const info = data.builder.backgrounds[id]!;
      return {
        id,
        name: local.name,
        meta: [
          (info.abilities as AbilityKey[]).map(abilityName).join(', '),
          featName(info.feat) ?? info.featLabel,
          en.source !== CORE_SOURCE && sourceName(en.source, locale),
        ]
          .filter(Boolean)
          .join(', '),
      };
    },
  );
  return (
    <StepSection
      title={t('creator.steps.background')}
      description={t('creator.background.description')}
    >
      <MoreToggle checked={more} onChange={setMore} />
      <ChoiceList
        legend={t('creator.steps.background')}
        options={[customOption, ...options]}
        value={draft.backgroundId}
        onChange={(id) => store().setBackground(id)}
        searchLabel={t('creator.background.search')}
      />
      {custom && <CustomBackgroundForm data={data} draft={draft} more={more} />}
      {resolved.backgroundPair && resolved.bonusAbilities.length > 0 && (
        <BonusChoice draft={draft} resolved={resolved} />
      )}
      <BackgroundExtras data={data} draft={draft} resolved={resolved} />
      {resolved.backgroundPair && !custom && (
        <EntryDetail category="backgrounds" entry={resolved.backgroundPair.local} />
      )}
    </StepSection>
  );
}

export function SpeciesStep({ data, draft, resolved }: StepProps) {
  const { t, locale } = useT();
  const sizeName = useId();
  const lineageName = useId();
  const [more, setMore] = useState(false);
  const { speciesPair, builderSpecies } = resolved;
  const options = corePairs(data.species, more, draft.speciesId).map(
    ({ id, local, en }) => ({
      id,
      name: local.name,
      meta: [
        local.size,
        local.speed,
        en.source !== CORE_SOURCE && sourceName(en.source, locale),
      ]
        .filter(Boolean)
        .join(', '),
    }),
  );
  const sizes = sizeOptions(resolved);
  const skills = builderSpecies?.skills;
  const lineages = (builderSpecies?.lineages ?? []).map(({ name }) => ({
    name,
    label: lineageLabel(name, (key) => t(`creator.lineages.${key}` as never)),
    notes: name.includes(' / ')
      ? ''
      : lineageNotes(speciesPair?.en.entries, speciesPair?.local.entries, name, locale),
  }));
  return (
    <StepSection
      title={t('creator.steps.species')}
      description={t('creator.species.description')}
    >
      <MoreToggle checked={more} onChange={setMore} />
      <ChoiceList
        legend={t('creator.steps.species')}
        options={options}
        value={draft.speciesId}
        onChange={(id) => store().setSpecies(id)}
        searchLabel={t('creator.species.search')}
      />
      {speciesPair && sizes.length > 1 && (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-semibold text-ink-100">
            {t('creator.species.size')}
          </legend>
          <div className="flex flex-wrap gap-4 text-sm text-ink-100">
            {sizes.map((size: Size) => (
              <label key={size} className="flex min-h-10 items-center gap-2">
                <input
                  type="radio"
                  name={sizeName}
                  className="accent-arcane-500"
                  checked={draft.size === size}
                  onChange={() => store().edit({ size })}
                />
                {t(`creator.sizes.${size}`)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {lineages.length > 0 && (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-semibold text-ink-100">
            {t('creator.species.lineage')}
          </legend>
          <div
            className={
              lineages.some(({ notes }) => notes)
                ? 'grid grid-cols-1 gap-3 text-sm text-ink-100 xl:grid-cols-2'
                : 'flex flex-wrap gap-4 text-sm text-ink-100'
            }
          >
            {lineages.map(({ name, label, notes }, index) => (
              <div key={name}>
                <label className="flex min-h-10 items-center gap-2">
                  <input
                    type="radio"
                    name={lineageName}
                    className="accent-arcane-500"
                    checked={draft.lineage === name}
                    aria-describedby={notes ? `${lineageName}-${index}` : undefined}
                    onChange={() => store().setLineage(name)}
                  />
                  {label}
                </label>
                {notes && (
                  <p
                    id={`${lineageName}-${index}`}
                    className="whitespace-pre-line pl-6 text-xs leading-5 text-ink-300"
                  >
                    {notes}
                  </p>
                )}
              </div>
            ))}
          </div>
        </fieldset>
      )}
      {skills && (
        <CheckGroup
          legend={t('creator.species.skills')}
          options={sortedByLabel(
            SKILLS.filter((skill) => !skills.from || skills.from.includes(skill.id)).map(
              (skill) => ({
                id: skill.id,
                name: t(`character.sheet.skillNames.${skill.id}`),
              }),
            ),
            (option) => option.name,
            locale,
          )}
          value={draft.speciesSkills}
          max={skills.count}
          locked={resolved.builderBackground?.skills ?? []}
          lockedNote={t('creator.equipment.alreadyProficient')}
          onChange={(speciesSkills) => store().edit({ speciesSkills })}
        />
      )}
      {builderSpecies?.originFeat && (
        <div className="max-w-sm">
          <SelectField
            label={t('creator.species.originFeat')}
            value={draft.originFeat}
            onChange={(originFeat) => store().setOriginFeat(originFeat)}
          >
            <option value="">{t('creator.choose')}</option>
            {corePairs(data.originFeats, more, draft.originFeat).map(({ id, local }) => (
              <option key={id} value={id}>
                {local.name}
              </option>
            ))}
          </SelectField>
        </div>
      )}
      <SpeciesExtras data={data} draft={draft} resolved={resolved} />
      <EntryDetail category="species" entry={speciesPair?.local} />
      {resolved.featPair && (
        <EntryDetail category="feats" entry={resolved.featPair.local} />
      )}
    </StepSection>
  );
}
