import { Dices, Minus, Plus, Sparkles, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { normalizeSearchText } from '@/data/compendium/searchText';
import type { SpellEntry } from '@/data/compendium/types';
import type { BuilderEquipment } from '@/data/transform/builder';
import { NumberField } from '@/features/character/fields';
import {
  ABILITY_KEYS,
  abilityModifier,
  formatModifier,
  SKILLS,
  type AbilityKey,
} from '@/features/character/model';
import { spellSchoolLabel } from '@/features/compendium/filterValues';
import { TextField } from '@/features/dpr/Fields';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { onSpellList } from '@/features/spellbook/casting';
import { STANDARD_ARRAY, baseScores as statgenBase } from '@/features/statgen/model';
import { useStatgenStore } from '@/features/statgen/store';
import {
  Button,
  IconButton,
  SearchField,
  Select,
  ToggleChip,
} from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import type { CreatorData } from './data';
import {
  assign,
  bonusScores,
  canRaise,
  CLASS_LANGUAGES,
  englishName,
  LANGUAGE_COUNT,
  MANUAL_RANGE,
  METHODS,
  NAME_LIMIT,
  POINT_BUY_BUDGET,
  POINT_BUY_COSTS,
  POINT_BUY_RANGE,
  pointBuySpent,
  preparedLimit,
  rollAbility,
  STANDARD_LANGUAGES,
  suggestedArray,
  type CreatorDraft,
} from './model';
import { CheckGroup, StepSection } from './parts';
import type { Resolved } from './resolve';
import { useCreatorStore } from './store';

interface StepProps {
  data: CreatorData;
  draft: CreatorDraft;
  resolved: Resolved;
}

const store = () => useCreatorStore.getState();

function ScoreControl({ draft, ability }: { draft: CreatorDraft; ability: AbilityKey }) {
  const { t } = useT();
  const name = t(`character.sheet.abilities.${ability}`);
  if (draft.method === 'pointbuy') {
    const score = draft.pointBuy[ability];
    const set = (value: number) =>
      store().edit({ pointBuy: { ...draft.pointBuy, [ability]: value } });
    return (
      <span className="flex items-center gap-2">
        <IconButton
          size="sm"
          label={t('creator.abilities.lower', { name })}
          disabled={score <= POINT_BUY_RANGE.min}
          onClick={() => set(score - 1)}
        >
          <Minus size={14} aria-hidden="true" />
        </IconButton>
        <span className="w-6 text-center tabular-nums">{score}</span>
        <IconButton
          size="sm"
          label={t('creator.abilities.raise', { name })}
          disabled={!canRaise(draft.pointBuy, ability, POINT_BUY_BUDGET)}
          onClick={() => set(score + 1)}
        >
          <Plus size={14} aria-hidden="true" />
        </IconButton>
      </span>
    );
  }
  if (draft.method === 'manual')
    return (
      <NumberField
        key={draft.manual[ability]}
        label={name}
        hideLabel
        value={draft.manual[ability]}
        min={MANUAL_RANGE.min}
        max={MANUAL_RANGE.max}
        onChange={(value) =>
          store().edit({ manual: { ...draft.manual, [ability]: value } })
        }
        className="w-20"
      />
    );
  const rolled = draft.method === 'rolled';
  const values: readonly number[] = rolled ? draft.rolled : STANDARD_ARRAY;
  const assignment = rolled ? draft.rolledAssign : draft.arrayAssign;
  return (
    <Select
      aria-label={name}
      className="w-24"
      value={assignment[ability] === null ? '' : String(assignment[ability])}
      onChange={(event) => {
        const index = event.target.value === '' ? null : Number(event.target.value);
        const next = assign(assignment, ability, index);
        store().edit(rolled ? { rolledAssign: next } : { arrayAssign: next });
      }}
    >
      <option value="">-</option>
      {values.map((value, index) => (
        <option key={index} value={index}>
          {value}
        </option>
      ))}
    </Select>
  );
}

export function AbilitiesStep({ draft, resolved }: Omit<StepProps, 'data'>) {
  const { t } = useT();
  const statgen = useStatgenStore((state) => state);
  const bonus = bonusScores(draft, resolved.bonusAbilities);
  const imported = statgenBase(statgen);
  const canImport = ABILITY_KEYS.every((key) => imported[key] !== null);
  const spent = pointBuySpent(draft.pointBuy);
  return (
    <StepSection
      title={t('creator.steps.abilities')}
      description={t('creator.abilities.description')}
    >
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label={t('creator.abilities.method')}
      >
        {METHODS.map((method) => (
          <ToggleChip
            key={method}
            active={draft.method === method}
            onClick={() => store().edit({ method })}
          >
            {t(`creator.abilities.methods.${method}`)}
          </ToggleChip>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {draft.method === 'array' && resolved.cls && (
          <Button
            size="sm"
            onClick={() => store().edit({ arrayAssign: suggestedArray(resolved.cls!) })}
          >
            <Sparkles size={14} aria-hidden="true" />
            {t('creator.abilities.suggest', { name: resolved.clsPair!.local.name })}
          </Button>
        )}
        {draft.method === 'rolled' && (
          <Button
            size="sm"
            variant={draft.rolled.length ? 'secondary' : 'primary'}
            onClick={() =>
              store().edit({
                rolled: ABILITY_KEYS.map(() => rollAbility(Math.random)),
                rolledAssign: {
                  str: null,
                  dex: null,
                  con: null,
                  int: null,
                  wis: null,
                  cha: null,
                },
              })
            }
          >
            <Dices size={14} aria-hidden="true" />
            {t(
              draft.rolled.length ? 'creator.abilities.reroll' : 'creator.abilities.roll',
            )}
          </Button>
        )}
        {draft.method === 'pointbuy' && (
          <p role="status" className="text-sm text-ink-200">
            {t('creator.abilities.points', {
              left: POINT_BUY_BUDGET - spent,
              total: POINT_BUY_BUDGET,
            })}
          </p>
        )}
        {canImport && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              store().edit({
                method: 'manual',
                manual: Object.fromEntries(
                  ABILITY_KEYS.map((key) => [
                    key,
                    Math.min(
                      MANUAL_RANGE.max,
                      Math.max(MANUAL_RANGE.min, imported[key]!),
                    ),
                  ]),
                ) as CreatorDraft['manual'],
              })
            }
          >
            <Wand2 size={14} aria-hidden="true" />
            {t('creator.abilities.import')}
          </Button>
        )}
      </div>
      {draft.method === 'rolled' && draft.rolled.length > 0 && (
        <p className="text-sm text-ink-300">
          {t('creator.abilities.rolled', { values: draft.rolled.join(', ') })}
        </p>
      )}
      {draft.method === 'pointbuy' && (
        <p className="text-xs text-ink-400">
          {t('creator.abilities.costs', {
            costs: Object.entries(POINT_BUY_COSTS)
              .map(([score, cost]) => `${score}: ${cost}`)
              .join(', '),
          })}
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="text-xs uppercase text-ink-400">
            <tr>
              <th scope="col" className="py-2 pr-3 font-semibold">
                {t('creator.abilities.ability')}
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                {t('creator.abilities.base')}
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                {t('creator.abilities.bonus')}
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                {t('creator.abilities.total')}
              </th>
              <th scope="col" className="py-2 font-semibold">
                {t('creator.abilities.modifier')}
              </th>
            </tr>
          </thead>
          <tbody>
            {ABILITY_KEYS.map((key) => {
              const total = resolved.scores[key];
              return (
                <tr key={key} className="border-t border-ink-800">
                  <th scope="row" className="py-2 pr-3 font-semibold text-ink-50">
                    {t(`character.sheet.abilities.${key}`)}
                  </th>
                  <td className="py-2 pr-3">
                    <ScoreControl draft={draft} ability={key} />
                  </td>
                  <td className="py-2 pr-3 tabular-nums text-ink-200">
                    {bonus[key] ? `+${bonus[key]}` : '-'}
                  </td>
                  <td className="py-2 pr-3 font-semibold tabular-nums text-ink-50">
                    {total ?? '-'}
                  </td>
                  <td className="py-2 tabular-nums text-ink-200">
                    {total === null ? '-' : formatModifier(abilityModifier(total))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!resolved.backgroundPair && (
        <p className="text-sm text-ink-400">{t('creator.abilities.noBackground')}</p>
      )}
    </StepSection>
  );
}

function EquipmentChoice({
  legend,
  options,
  value,
  data,
  onChange,
}: {
  legend: string;
  options: BuilderEquipment[];
  value: string;
  data: CreatorData;
  onChange: (key: string) => void;
}) {
  const { t } = useT();
  const name = `${legend}-equipment`;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold text-ink-100">{legend}</legend>
      {options.map((option) => {
        const items = option.items.map((item) => {
          const label = (item.id && data.items.get(item.id)?.name) || item.name;
          return item.quantity > 1 ? `${item.quantity} × ${label}` : label;
        });
        items.push(t('creator.equipment.gp', { gp: option.gp }));
        return (
          <label
            key={option.key}
            className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 text-sm ${
              value === option.key
                ? 'border-arcane-500 bg-arcane-950/60'
                : 'border-ink-700 bg-ink-900 hover:border-ink-500'
            }`}
          >
            <input
              type="radio"
              name={name}
              className="mt-1 accent-arcane-500"
              checked={value === option.key}
              onChange={() => onChange(option.key)}
            />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <span className="block font-semibold text-ink-50">
                {t('creator.equipment.option', { key: option.key })}
              </span>
              <span className="block text-ink-200">{items.join(', ')}</span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

export function EquipmentStep({ data, draft, resolved }: StepProps) {
  const { t } = useT();
  const classSkills = resolved.builderClass?.skills;
  const fromBackground = resolved.builderBackground?.skills ?? [];
  const classLanguage = resolved.cls
    ? CLASS_LANGUAGES[englishName(resolved.cls)]
    : undefined;
  const skillName = (id: string) => t(`character.sheet.skillNames.${id}`);
  return (
    <StepSection
      title={t('creator.steps.equipment')}
      description={t('creator.equipment.description')}
    >
      {!resolved.clsPair && (
        <p className="text-sm text-ink-400">{t('creator.equipment.noClass')}</p>
      )}
      {classSkills && (
        <CheckGroup
          legend={t('creator.equipment.classSkills', {
            name: resolved.clsPair!.local.name,
          })}
          options={SKILLS.filter(
            (skill) => !classSkills.from || classSkills.from.includes(skill.id),
          ).map((skill) => ({ id: skill.id, name: skillName(skill.id) }))}
          value={draft.classSkills}
          max={classSkills.count}
          locked={[...fromBackground, ...draft.speciesSkills]}
          lockedNote={t('creator.equipment.alreadyProficient')}
          onChange={(value) => store().edit({ classSkills: value })}
        />
      )}
      {fromBackground.length > 0 && (
        <p className="text-sm text-ink-300">
          {t('creator.equipment.backgroundSkills', {
            skills: fromBackground.map(skillName).join(', '),
          })}
        </p>
      )}
      {resolved.builderClass && resolved.builderClass.equipment.length > 0 && (
        <EquipmentChoice
          legend={t('creator.equipment.classEquipment', {
            name: resolved.clsPair!.local.name,
          })}
          options={resolved.builderClass.equipment}
          value={draft.classEquipment}
          data={data}
          onChange={(classEquipment) => store().edit({ classEquipment })}
        />
      )}
      {resolved.builderBackground && resolved.builderBackground.equipment.length > 0 && (
        <EquipmentChoice
          legend={t('creator.equipment.backgroundEquipment', {
            name: resolved.backgroundPair!.local.name || t('creator.background.custom'),
          })}
          options={resolved.builderBackground.equipment}
          value={draft.backgroundEquipment}
          data={data}
          onChange={(backgroundEquipment) => store().edit({ backgroundEquipment })}
        />
      )}
      <CheckGroup
        legend={t('creator.equipment.languages')}
        options={STANDARD_LANGUAGES.map((id) => ({
          id,
          name: data.languages.get(id)!,
        }))}
        value={draft.languages}
        max={LANGUAGE_COUNT}
        onChange={(languages) => store().edit({ languages })}
      />
      <p className="text-sm text-ink-300">
        {t('creator.equipment.common', {
          name: data.languages.get('common')!,
        })}
        {classLanguage &&
          ` ${t('creator.equipment.classLanguage', {
            name: data.languages.get(classLanguage)!,
          })}`}
      </p>
    </StepSection>
  );
}

function SpellGroup({
  legend,
  spells,
  value,
  max,
  onChange,
}: {
  legend: string;
  spells: SpellEntry[];
  value: string[];
  max: number;
  onChange: (value: string[]) => void;
}) {
  const { t, locale } = useT();
  const [query, setQuery] = useState('');
  const needle = normalizeSearchText(query.trim());
  const shown = spells.filter(
    (spell) =>
      value.includes(spell.id) ||
      !needle ||
      normalizeSearchText(spell.name).includes(needle),
  );
  return (
    <div className="flex flex-col gap-2">
      <SearchField
        label={t('creator.spells.search', { name: legend })}
        placeholder={t('creator.spells.search', { name: legend })}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onClear={() => setQuery('')}
        clearLabel={t('common.clearSearch')}
      />
      <CheckGroup
        legend={legend}
        options={shown.map((spell) => {
          const school = spellSchoolLabel(spell.school, locale);
          return {
            id: spell.id,
            name: spell.name,
            meta: [
              spell.level === 0
                ? t('compendium.detail.cantrip', { school })
                : t('compendium.detail.levelSchool', { level: spell.level, school }),
              spell.concentration && t('creator.spells.concentration'),
              spell.ritual && t('creator.spells.ritual'),
            ]
              .filter(Boolean)
              .join(' · '),
          };
        })}
        value={value}
        max={max}
        onChange={onChange}
      />
    </div>
  );
}

export function SpellsStep({ data, draft, resolved }: StepProps) {
  const { t, locale } = useT();
  const { profile, cls, subclass } = resolved;
  const visible = useFumbleVisible();
  if (!profile || !cls)
    return (
      <StepSection title={t('creator.steps.spells')}>
        <p className="text-sm text-ink-300">{t('creator.spells.none')}</p>
      </StepSection>
    );
  const collator = new Intl.Collator(locale);
  const list = data.spells
    .filter(
      (spell) =>
        (visible(spell.id) ||
          draft.spells.includes(spell.id) ||
          draft.cantrips.includes(spell.id)) &&
        spell.level <= profile.maxSpellLevel &&
        onSpellList(
          spell,
          profile.listClass,
          englishName(cls),
          subclass && englishName(subclass),
          profile.spellList,
        ),
    )
    .sort((a, b) => a.level - b.level || collator.compare(a.name, b.name));
  const limit = preparedLimit(profile);
  return (
    <StepSection
      title={t('creator.steps.spells')}
      description={t('creator.spells.description', {
        ability: t(`character.sheet.abilities.${profile.ability}`),
        dc: profile.saveDc,
        attack: formatModifier(profile.attackBonus),
      })}
    >
      {profile.cantrips > 0 && (
        <SpellGroup
          legend={t('creator.spells.cantrips')}
          spells={list.filter((spell) => spell.level === 0)}
          value={draft.cantrips}
          max={profile.cantrips}
          onChange={(cantrips) => store().edit({ cantrips })}
        />
      )}
      {limit > 0 && (
        <SpellGroup
          legend={t('creator.spells.prepared')}
          spells={list.filter((spell) => spell.level > 0)}
          value={draft.spells}
          max={limit}
          onChange={(spells) => store().edit({ spells })}
        />
      )}
      <p className="text-xs text-ink-400">{t('creator.spells.granted')}</p>
    </StepSection>
  );
}

export function NameField({ draft }: { draft: CreatorDraft }) {
  const { t } = useT();
  return (
    <div className="max-w-md">
      <TextField
        label={t('creator.details.name')}
        value={draft.name}
        maxLength={NAME_LIMIT}
        onChange={(name) => store().edit({ name })}
      />
    </div>
  );
}
