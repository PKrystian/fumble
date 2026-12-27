import type { ItemEntry } from '@/data/compendium/types';
import type { EquipmentChoice } from '@/data/transform/builder';
import { entriesToPlainText, markupToPlainText } from '@/features/compendium/plainText';
import { SKILLS, type AbilityKey } from '@/features/character/model';
import { useState } from 'react';
import { sourceEdition, sourceName } from '@/data/compendium/sources';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { isCoreSource } from './coreOptions';
import { SelectField } from '@/features/dpr/Fields';
import { useT } from '@/i18n/useT';
import { GainChoices } from '@/features/character/LevelUpChoiceFields';
import { SpellGroup } from './BuildSteps';
import {
  ASI_FEAT,
  choiceItems,
  classChoices,
  FEAT_PROFICIENCIES,
  featAbilities,
  featCastingChoice,
  featCategory,
  featProficiencyOptions,
  grantAbilities,
  improvementCap,
  improvementCount,
  masteryWeapons,
  armorTraining,
  meetsPrerequisites,
  optionList,
  SPELL_ABILITIES,
  speciesGrant,
  speciesSpellOptions,
  strikeOptions,
  type Improvement,
  type SpellSource,
} from './choices';
import type { CreatorData } from './data';
import { ORDER_GRANTS, type FeatSlot, type OrderId } from './grants';
import {
  equipmentChoiceSlots,
  featIds,
  englishName,
  finalScores,
  proficientSkills,
  speciesTools,
  type CreatorDraft,
  type ToolSlot,
} from './model';
import { CheckGroup, EntryDetail, MoreToggle, StepSection } from './parts';
import type { Resolved } from './resolve';
import { useCreatorStore } from './store';

interface StepProps {
  data: CreatorData;
  draft: CreatorDraft;
  resolved: Resolved;
}

const store = () => useCreatorStore.getState();

function useNames() {
  const { t } = useT();
  return {
    ability: (key: AbilityKey) => t(`character.sheet.abilities.${key}`),
    skill: (id: string) => t(`character.sheet.skillNames.${id}` as never),
    choice: (choice: EquipmentChoice) => t(`creator.choices.kinds.${choice}`),
  };
}

function sortedItems<T extends ItemEntry>(list: T[], locale: string): T[] {
  const collator = new Intl.Collator(locale);
  return [...list].sort((a, b) => collator.compare(a.name, b.name));
}

function AbilityPick({
  source,
  name,
  options,
  draft,
}: {
  source: SpellSource;
  name: string | undefined;
  options: readonly AbilityKey[];
  draft: CreatorDraft;
}) {
  const { t } = useT();
  const names = useNames();
  return (
    <div className="max-w-sm">
      <SelectField
        label={
          name
            ? t('creator.choices.spellAbilityFor', { name })
            : t('creator.choices.spellAbility')
        }
        value={draft.spellAbilities?.[source] ?? ''}
        onChange={(value) =>
          store().edit({
            spellAbilities: { ...draft.spellAbilities, [source]: value as AbilityKey },
          })
        }
      >
        <option value="">{t('creator.choose')}</option>
        {options.map((key) => (
          <option key={key} value={key}>
            {names.ability(key)}
          </option>
        ))}
      </SelectField>
    </div>
  );
}

function ToolPick({
  slot,
  choice,
  data,
  draft,
}: {
  slot: ToolSlot;
  choice: EquipmentChoice;
  data: CreatorData;
  draft: CreatorDraft;
}) {
  const { t, locale } = useT();
  const names = useNames();
  const items = sortedItems(choiceItems(choice, [...data.items.values()]), locale);
  return (
    <div className="max-w-sm">
      <SelectField
        label={t('creator.choices.tool', { kind: names.choice(choice) })}
        value={draft.toolPicks?.[slot] ?? ''}
        onChange={(value) =>
          store().edit({ toolPicks: { ...draft.toolPicks, [slot]: value } })
        }
      >
        <option value="">{t('creator.choose')}</option>
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </SelectField>
    </div>
  );
}

function FeatChoices({ data, draft, resolved, slot }: StepProps & { slot: FeatSlot }) {
  const { t, locale } = useT();
  const names = useNames();
  const feat = resolved.featPairs[slot];
  if (!feat) return null;
  const rule = FEAT_PROFICIENCIES[feat.id];
  const casting = featCastingChoice(feat.en);
  if (!rule && !casting) return null;
  const known = new Set(proficientSkills({ ...draft, featPicks: {} }, resolved));
  const others = Object.entries(draft.featPicks ?? {})
    .filter(([key]) => key !== slot)
    .flatMap(([, ids]) => ids);
  const items = data.items;
  const options = rule
    ? featProficiencyOptions(rule, [...items.values()])
        .filter((option) => !others.includes(option.id))
        .map((option) => ({
          id: option.id,
          name: option.kind === 'skill' ? names.skill(option.id) : option.name,
          ...(option.kind === 'skill' ? {} : { meta: names.choice(option.kind) }),
        }))
        .sort(
          (a, b) =>
            Number(Boolean(a.meta)) - Number(Boolean(b.meta)) ||
            a.name.localeCompare(b.name, locale),
        )
    : [];
  return (
    <div className="flex flex-col gap-3">
      {rule && (
        <CheckGroup
          legend={t('creator.choices.featProficiencies', {
            name: feat.local.name,
          })}
          options={options}
          value={draft.featPicks?.[slot] ?? []}
          max={rule.count}
          locked={[...known].filter((skill) =>
            options.some((option) => option.id === skill),
          )}
          lockedNote={t('creator.equipment.alreadyProficient')}
          onChange={(value) =>
            store().edit({ featPicks: { ...draft.featPicks, [slot]: value } })
          }
        />
      )}
      {casting && (
        <AbilityPick
          source={slot as SpellSource}
          name={resolved.feats[slot]?.name}
          options={SPELL_ABILITIES}
          draft={draft}
        />
      )}
    </div>
  );
}

export function SpeciesExtras({ data, draft, resolved }: StepProps) {
  const { t, locale } = useT();
  if (!resolved.speciesPair) return null;
  const grant = speciesGrant(resolved.builderSpecies, draft.lineage);
  const abilities = grantAbilities(grant);
  const tool = speciesTools(resolved);
  const collator = new Intl.Collator(locale);
  const cantrips = speciesSpellOptions(data.spells, grant).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  return (
    <>
      {grant?.spellChoice && (
        <SpellGroup
          legend={t('creator.choices.speciesCantrip')}
          spells={cantrips}
          value={draft.speciesSpells ?? []}
          max={grant.spellChoice.count}
          onChange={(speciesSpells) => store().edit({ speciesSpells })}
        />
      )}
      {abilities.length > 1 && (
        <AbilityPick
          source="species"
          name={resolved.speciesPair.local.name}
          options={abilities}
          draft={draft}
        />
      )}
      {tool && <ToolPick slot="species" choice={tool} data={data} draft={draft} />}
      <FeatChoices data={data} draft={draft} resolved={resolved} slot="origin" />
    </>
  );
}

export function BackgroundExtras({ data, draft, resolved }: StepProps) {
  const { t, locale } = useT();
  const background = resolved.builderBackground;
  if (!resolved.backgroundPair || !background) return null;
  const categories = background.featCategories ?? [];
  const collator = new Intl.Collator(locale);
  const gifts = [...data.feats.values()]
    .filter((pair) => categories.some((category) => category === pair.en.category))
    .sort((a, b) => collator.compare(a.local.name, b.local.name));
  return (
    <>
      {background.tool && (
        <ToolPick slot="background" choice={background.tool} data={data} draft={draft} />
      )}
      {categories.length > 0 && (
        <div className="max-w-sm">
          <SelectField
            label={t('creator.choices.extraFeat')}
            value={draft.extraFeat ?? ''}
            onChange={(extraFeat) => store().edit({ extraFeat })}
          >
            <option value="">{t('creator.choose')}</option>
            {gifts.map(({ id, local }) => (
              <option key={id} value={id}>
                {local.name}
              </option>
            ))}
          </SelectField>
        </div>
      )}
      <FeatChoices data={data} draft={draft} resolved={resolved} slot="background" />
      <FeatChoices data={data} draft={draft} resolved={resolved} slot="extra" />
    </>
  );
}

export function ClassTools({ data, draft, resolved }: StepProps) {
  const { t, locale } = useT();
  const names = useNames();
  const rule = resolved.builderClass?.tools;
  if (!rule) return null;
  const items = [...data.items.values()];
  return (
    <CheckGroup
      legend={t('creator.equipment.classTools', {
        name: resolved.clsPair!.local.name,
      })}
      options={rule.kinds.flatMap((kind) =>
        sortedItems(choiceItems(kind, items), locale).map((item) => ({
          id: item.id,
          name: item.name,
          ...(rule.kinds.length > 1 ? { meta: names.choice(kind) } : {}),
        })),
      )}
      value={draft.classTools ?? []}
      max={rule.count}
      onChange={(classTools) => store().edit({ classTools })}
    />
  );
}

export function EquipmentPicks({ data, draft, resolved }: StepProps) {
  const { t, locale } = useT();
  const names = useNames();
  const slots = equipmentChoiceSlots(draft, resolved);
  if (!slots.length) return null;
  return (
    <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
      {slots.map((slot) => {
        const items = sortedItems(
          choiceItems(slot.choice, [...data.items.values()]),
          locale,
        );
        return (
          <SelectField
            key={slot.key}
            label={t('creator.choices.equipmentPick', {
              kind: names.choice(slot.choice),
              count: slot.quantity,
            })}
            value={draft.equipmentPicks?.[slot.key] ?? ''}
            onChange={(value) =>
              store().edit({
                equipmentPicks: { ...draft.equipmentPicks, [slot.key]: value },
              })
            }
          >
            <option value="">{t('creator.choose')}</option>
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectField>
        );
      })}
    </div>
  );
}

function ImprovementRow({
  data,
  draft,
  resolved,
  index,
  level,
}: StepProps & { index: number; level: number }) {
  const { t, locale } = useT();
  const names = useNames();
  const [more, setMore] = useState(false);
  const visible = useFumbleVisible();
  const list = draft.improvements ?? [];
  const current: Improvement = list[index] ?? { level, feat: '', abilities: [] };
  const before: CreatorDraft = { ...draft, improvements: list.slice(0, index) };
  const scores = finalScores(before, resolved.bonusAbilities);
  const taken = new Set(
    [
      ...list.filter((_, at) => at !== index).map((item) => item.feat),
      ...Object.values(featIds(draft, resolved)),
    ].filter((id) => id && id !== ASI_FEAT),
  );
  const category = featCategory(level);
  const collator = new Intl.Collator(locale);
  const order = ORDER_GRANTS[draft.order as OrderId];
  const feats2024 = [...taken, ...list.slice(0, index).map((item) => item.feat)];
  const requirements = {
    level,
    scores,
    className: resolved.cls ? englishName(resolved.cls) : '',
    armor: armorTraining(
      resolved.cls?.armorProficiencies ?? '',
      order?.armor ?? [],
      list.slice(0, index).map((item) => item.feat),
    ),
    martialWeapons:
      /martial/i.test(resolved.cls?.weaponProficiencies ?? '') ||
      Boolean(order?.weapons?.includes('martial')),
    feats: new Set(feats2024),
    featCategories: new Set(
      feats2024.flatMap((id) => data.feats.get(id)?.en.category ?? []),
    ),
    spellcasting: resolved.profile !== null,
  };
  const feats = [...data.feats.values()]
    .filter(
      ({ id, en }) =>
        id !== ASI_FEAT &&
        (en.category === 'General' || en.category === category) &&
        sourceEdition(en.source) === '2024' &&
        !taken.has(id) &&
        (id === current.feat ||
          ((more || isCoreSource(en.source)) &&
            visible(id) &&
            meetsPrerequisites(data.builder.prerequisites?.[id], requirements))),
    )
    .sort((a, b) => collator.compare(a.local.name, b.local.name));
  const options = featAbilities(data.builder, current.feat)?.ability ?? [];
  const count = improvementCount(current.feat, data.builder);
  const update = (patch: Partial<Improvement>) => {
    const next = [...list];
    while (next.length < index) next.push({ level: 0, feat: '', abilities: [] });
    next[index] = { ...current, ...patch, level };
    store().edit({ improvements: next });
  };
  const max = (feat: string) =>
    featAbilities(data.builder, feat)?.max ?? improvementCap(level);
  return (
    <fieldset className="flex flex-col gap-2 rounded-lg border border-ink-700 p-3">
      <legend className="px-1 text-sm font-semibold text-ink-100">
        {t('creator.features.improvement', { level })}
      </legend>
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
        <SelectField
          label={t('creator.features.feat')}
          value={current.feat}
          onChange={(feat) => {
            store().clearGains(`improvement-${index}`);
            update({ feat, abilities: [], max: max(feat) });
          }}
        >
          <option value="">{t('creator.choose')}</option>
          <option value={ASI_FEAT}>{t('creator.features.asi')}</option>
          {feats.map(({ id, local, en }) => (
            <option key={id} value={id}>
              {isCoreSource(en.source)
                ? local.name
                : `${local.name} (${sourceName(en.source, locale)})`}
            </option>
          ))}
        </SelectField>
        {Array.from({ length: count }, (_, at) => (
          <SelectField
            key={at}
            label={t('creator.features.ability', { number: at + 1 })}
            value={current.abilities[at] ?? ''}
            onChange={(value) => {
              const abilities = [...current.abilities];
              abilities[at] = value as AbilityKey;
              update({ abilities: abilities.filter(Boolean) });
            }}
          >
            <option value="">{t('creator.choose')}</option>
            {options.map((key) => (
              <option key={key} value={key}>
                {names.ability(key)}
              </option>
            ))}
          </SelectField>
        ))}
      </div>
      <MoreToggle checked={more} onChange={setMore} />
      <EntryDetail category="feats" entry={data.feats.get(current.feat)?.local} />
    </fieldset>
  );
}

export function FeaturesStep({ data, draft, resolved }: StepProps) {
  const { t, locale } = useT();
  const names = useNames();
  const cls = resolved.cls;
  const rules = classChoices(cls, draft.level);
  const collator = new Intl.Collator(locale);
  const nothing =
    !rules.improvements.length &&
    !rules.masteries &&
    !rules.styles.length &&
    !rules.expertise &&
    !rules.skills &&
    !rules.strike &&
    !rules.invocations &&
    !rules.metamagic &&
    !resolved.gains.groups.length;
  const known = proficientSkills(draft, resolved);
  const proficient = known.filter(
    (id) => !rules.expertiseFrom || rules.expertiseFrom.includes(id),
  );
  const strikes = strikeOptions(cls, resolved.clsPair?.local, rules.strike);
  const strikeName = resolved.clsPair?.local.features.find(
    (_, index) => cls?.features[index]?.name === rules.strike,
  )?.name;
  const classSkills = resolved.builderClass?.skills?.from;
  const styles = [...data.feats.values()]
    .filter((pair) => rules.styles.some((style) => style === pair.en.category))
    .sort((a, b) => collator.compare(a.local.name, b.local.name));
  const options = (type: string, chosen: string[]) => {
    const allowed = new Set(
      optionList(
        data.options.map((pair) => pair.en),
        type,
        draft.level,
        data.builder,
        chosen,
      ).map((entry) => entry.id),
    );
    return data.options
      .filter((pair) => allowed.has(pair.id))
      .map(({ id, local }) => ({
        id,
        name: local.name,
        meta: entriesToPlainText(local.entries, locale).slice(0, 140),
      }));
  };
  const invocations = draft.invocations ?? [];
  const metamagic = draft.metamagic ?? [];
  return (
    <StepSection
      title={t('creator.steps.features')}
      description={t('creator.features.description')}
    >
      {!cls && <p className="text-sm text-ink-400">{t('creator.equipment.noClass')}</p>}
      {cls && nothing && (
        <p className="text-sm text-ink-300">{t('creator.features.none')}</p>
      )}
      {rules.improvements.map((level, index) => (
        <ImprovementRow
          key={`${level}-${index}`}
          data={data}
          draft={draft}
          resolved={resolved}
          index={index}
          level={level}
        />
      ))}
      <GainChoices
        groups={resolved.gains.groups}
        picks={draft.gainPicks ?? {}}
        onChange={store().setGainPick}
      />
      {rules.styles.length > 0 && (
        <div className="max-w-sm">
          <SelectField
            label={t('creator.features.style')}
            value={draft.fightingStyle ?? ''}
            onChange={(fightingStyle) => {
              const featSpells = { ...draft.featSpells };
              delete featSpells.style;
              store().edit({ fightingStyle, featSpells });
            }}
          >
            <option value="">{t('creator.choose')}</option>
            {styles.map(({ id, local }) => (
              <option key={id} value={id}>
                {local.name}
              </option>
            ))}
          </SelectField>
        </div>
      )}
      {rules.masteries > 0 && cls && (
        <CheckGroup
          legend={t('creator.features.masteries')}
          options={sortedItems(masteryWeapons(cls, [...data.items.values()]), locale).map(
            (item) => ({ id: item.id, name: item.name, meta: item.mastery }),
          )}
          value={draft.masteries ?? []}
          max={rules.masteries}
          onChange={(masteries) => store().edit({ masteries })}
        />
      )}
      {rules.skills > 0 && (
        <CheckGroup
          legend={t('creator.features.skill')}
          options={SKILLS.filter(
            (skill) => !classSkills || classSkills.includes(skill.id),
          ).map((skill) => ({ id: skill.id, name: names.skill(skill.id) }))}
          value={draft.bonusSkills ?? []}
          max={rules.skills}
          locked={proficientSkills({ ...draft, bonusSkills: [] }, resolved)}
          lockedNote={t('creator.equipment.alreadyProficient')}
          onChange={(bonusSkills) => store().edit({ bonusSkills })}
        />
      )}
      {strikes.length > 0 && (
        <CheckGroup
          legend={strikeName ?? ''}
          options={strikes.map((option) => ({
            id: option.id,
            name: markupToPlainText(option.name, locale),
            meta: entriesToPlainText(option.entries, locale),
          }))}
          value={draft.strike ? [draft.strike] : []}
          max={1}
          onChange={(value) => store().edit({ strike: value[0] ?? '' })}
        />
      )}
      {rules.expertise > 0 && (
        <CheckGroup
          legend={t('creator.features.expertise')}
          options={proficient.map((id) => ({ id, name: names.skill(id) }))}
          value={(draft.expertise ?? []).filter((id) => proficient.includes(id))}
          max={rules.expertise}
          onChange={(expertise) => store().edit({ expertise })}
        />
      )}
      {rules.invocations > 0 && (
        <CheckGroup
          legend={t('creator.features.invocations')}
          options={options('Eldritch Invocation', invocations)}
          value={invocations}
          max={rules.invocations}
          onChange={(value) => {
            const featSpells = { ...draft.featSpells };
            if (!value.includes('pact-of-the-tome')) delete featSpells.tome;
            const allowed = new Set(
              options('Eldritch Invocation', value).map((option) => option.id),
            );
            store().edit({
              invocations: value.filter((id) => allowed.has(id)),
              featSpells,
            });
          }}
        />
      )}
      {rules.metamagic > 0 && (
        <CheckGroup
          legend={t('creator.features.metamagic')}
          options={options('Metamagic', metamagic)}
          value={metamagic}
          max={rules.metamagic}
          onChange={(value) => store().edit({ metamagic: value })}
        />
      )}
    </StepSection>
  );
}
