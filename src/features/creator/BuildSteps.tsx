import { Dices, Minus, Plus, Sparkles, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { includesTerm, normalizeSearchText } from '@/data/compendium/searchText';
import type { SpellEntry } from '@/data/compendium/types';
import type { BuilderEquipment, BuilderItem } from '@/data/transform/builder';
import { NumberField } from '@/features/character/fields';
import {
  ABILITY_KEYS,
  abilityModifier,
  formatModifier,
  SKILLS,
  type AbilityKey,
} from '@/features/character/model';
import { SpellDetails } from '@/features/character/SpellCast';
import { sourceName } from '@/data/compendium/sources';
import {
  canonicalSpellSchool,
  spellSchoolLabel,
} from '@/features/compendium/filterValues';
import { isCoreSource } from './coreOptions';
import { TextField } from '@/features/dpr/Fields';
import { isFumbleHomebrew } from '@/features/homebrew/fumbleIndex';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { onSpellList, savantSchool } from '@/features/spellbook/casting';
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
import { sortedByLabel } from '@/i18n/sortedByLabel';
import type { CreatorData } from './data';
import {
  assign,
  bonusScores,
  canRaise,
  bookSpellCount,
  classCantrips,
  normalSpellLevel,
  featIds,
  featPick,
  languageRules,
  englishName,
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
import { CheckGroup, MoreToggle, StepSection } from './parts';
import type { Resolved } from './resolve';
import {
  ANY_LIST,
  emptyPick,
  FEAT_SLOTS,
  featChoice,
  featSpellOptions,
  fixedList,
  type FeatSlot,
  type FeatSpellPick,
} from './grants';
import { SelectField } from '@/features/dpr/Fields';
import { ClassTools, EquipmentPicks } from './ChoiceSteps';
import { classChoices } from './choices';
import { useCreatorStore } from './store';
import { FitTable } from '@/features/ui/FitTable';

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
          <Minus size={16} aria-hidden="true" />
        </IconButton>
        <span className="w-6 text-center tabular-nums">{score}</span>
        <IconButton
          size="sm"
          label={t('creator.abilities.raise', { name })}
          disabled={!canRaise(draft.pointBuy, ability, POINT_BUY_BUDGET)}
          onClick={() => set(score + 1)}
        >
          <Plus size={16} aria-hidden="true" />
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
            <Sparkles size={16} aria-hidden="true" />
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
            <Dices size={16} aria-hidden="true" />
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
            <Wand2 size={16} aria-hidden="true" />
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
      <FitTable tabIndex={0} role="region" aria-label={t('common.tableScroll')}>
        <thead>
          <tr>
            <th scope="col" className="font-semibold">
              {t('creator.abilities.ability')}
            </th>
            <th scope="col" className="font-semibold">
              {t('creator.abilities.base')}
            </th>
            <th scope="col" className="font-semibold">
              {t('creator.abilities.bonus')}
            </th>
            <th scope="col" className="font-semibold">
              {t('creator.abilities.total')}
            </th>
            <th scope="col" className="font-semibold">
              {t('creator.abilities.modifier')}
            </th>
          </tr>
        </thead>
        <tbody>
          {ABILITY_KEYS.map((key) => {
            const total = resolved.scores[key];
            return (
              <tr key={key}>
                <th scope="row" className="!align-middle font-semibold text-ink-50">
                  {t(`character.sheet.abilities.${key}`)}
                </th>
                <td className="!align-middle">
                  <ScoreControl draft={draft} ability={key} />
                </td>
                <td className="!align-middle tabular-nums text-ink-200">
                  {bonus[key] ? `+${bonus[key]}` : '-'}
                </td>
                <td className="!align-middle font-semibold tabular-nums text-ink-50">
                  {total ?? '-'}
                </td>
                <td className="!align-middle tabular-nums text-ink-200">
                  {total === null ? '-' : formatModifier(abilityModifier(total))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </FitTable>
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
  const itemName = (item: BuilderItem) => {
    const known = item.id && data.items.get(item.id)?.name;
    if (known) return known;
    if (item.classTool) return t('creator.equipment.classTool');
    return item.choice
      ? t('creator.equipment.anyKind', {
          kind: t(`creator.choices.kinds.${item.choice}`),
        })
      : item.name;
  };
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold text-ink-100">{legend}</legend>
      {options.map((option) => {
        const items = option.items.map((item) => {
          const label = itemName(item);
          return item.quantity > 1 ? `${item.quantity} x ${label}` : label;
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
  const { t, locale } = useT();
  const classSkills = resolved.builderClass?.skills;
  const fromBackground = resolved.builderBackground?.skills ?? [];
  const languages = languageRules(draft, resolved);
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
          options={sortedByLabel(
            SKILLS.filter(
              (skill) => !classSkills.from || classSkills.from.includes(skill.id),
            ).map((skill) => ({ id: skill.id, name: skillName(skill.id) })),
            (option) => option.name,
            locale,
          )}
          value={draft.classSkills}
          max={classSkills.count}
          locked={[...fromBackground, ...draft.speciesSkills]}
          lockedNote={t('creator.equipment.alreadyProficient')}
          onChange={(value) => store().edit({ classSkills: value })}
        />
      )}
      <ClassTools data={data} draft={draft} resolved={resolved} />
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
          onChange={(key) => store().setEquipment('class', key)}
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
          onChange={(key) => store().setEquipment('background', key)}
        />
      )}
      <EquipmentPicks data={data} draft={draft} resolved={resolved} />
      <CheckGroup
        legend={t('creator.equipment.languages')}
        options={STANDARD_LANGUAGES.filter(
          (id) => !languages.granted.includes(id) || draft.languages.includes(id),
        )
          .map((id) => ({ id, name: data.languages.get(id)! }))
          .sort((a, b) => a.name.localeCompare(b.name, locale))}
        value={draft.languages}
        max={languages.picks}
        onChange={(value) => store().edit({ languages: value })}
      />
      <p className="text-sm text-ink-300">
        {t('creator.equipment.granted', {
          names: languages.granted.map((id) => data.languages.get(id)!).join(', '),
        })}
      </p>
    </StepSection>
  );
}

export function SpellGroup({
  legend,
  spells,
  value,
  max,
  onChange,
  everyBook = false,
}: {
  legend: string;
  spells: SpellEntry[];
  value: string[];
  max: number;
  onChange: (value: string[]) => void;
  everyBook?: boolean;
}) {
  const { t, locale } = useT();
  const [query, setQuery] = useState('');
  const needle = normalizeSearchText(query.trim());
  const [more, setMore] = useState(everyBook);
  const primary = (spell: SpellEntry) =>
    isCoreSource(spell.source) || isFumbleHomebrew(spell);
  const core = spells.filter(primary).length;
  const mixed = core > 0 && core < spells.length;
  const shown = spells.filter(
    (spell) =>
      value.includes(spell.id) ||
      ((!mixed || more || primary(spell)) &&
        (!needle || includesTerm(normalizeSearchText(spell.name), needle))),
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
        expanded={Boolean(needle)}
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
              !isCoreSource(spell.source) && sourceName(spell.source, locale),
            ]
              .filter(Boolean)
              .join(', '),
            group:
              spell.level === 0
                ? t('character.sheet.spellsTab.cantrips')
                : t('character.sheet.spellsTab.level', { level: spell.level }),
            detail: () => <SpellDetails spell={spell} />,
          };
        })}
        value={value}
        max={max}
        onChange={onChange}
      />
      {mixed && <MoreToggle checked={more} onChange={setMore} />}
    </div>
  );
}

function FeatSpells({
  data,
  draft,
  resolved,
  slot,
  taken,
}: StepProps & {
  slot: FeatSlot;
  taken: ReadonlySet<string>;
}) {
  const { t, locale } = useT();
  const visible = useFumbleVisible();
  const name = resolved.feats[slot]?.name;
  const featId = featIds(draft, resolved)[slot];
  const choice = featChoice(featId);
  if (!choice || !name) return null;
  const label = slot === 'background' ? resolved.builderBackground?.featLabel : undefined;
  const fixed = fixedList(choice, label);
  const pick = featPick(draft, slot, choice, label);
  const list = fixed ?? pick.list;
  const other = slot === 'origin' ? draft.featSpells?.background : undefined;
  const blockedList =
    slot === 'origin' && featIds(draft, resolved).background === featId
      ? (fixedList(choice, resolved.builderBackground?.featLabel) ?? other?.list)
      : undefined;
  const collator = new Intl.Collator(locale);
  const listName = (list: string) =>
    list === ANY_LIST
      ? t('creator.spells.anyList')
      : (data.classes.find((item) => englishName(item.en) === list)?.local.name ?? list);
  const options = (level: 0 | 1) =>
    featSpellOptions(data.spells, list, level, choice.ritual && level === 1)
      .filter(
        (spell) =>
          [...pick.cantrips, ...pick.spells].includes(spell.id) ||
          (visible(spell.id) && !taken.has(spell.id)),
      )
      .sort((a, b) => collator.compare(a.name, b.name));
  const set = (patch: Partial<FeatSpellPick>) =>
    store().setFeatSpells(slot, { ...pick, list, ...patch });
  return (
    <section className="flex flex-col gap-3 border-t border-ink-700 pt-4">
      <h3 className="panel-title">{t('creator.spells.featTitle', { name })}</h3>
      <p className="text-xs text-ink-400">{t('creator.spells.featHint')}</p>
      {!fixed && (
        <div className="max-w-sm">
          <SelectField
            label={t('creator.spells.featList')}
            value={pick.list}
            onChange={(value) => store().setFeatSpells(slot, emptyPick(value))}
          >
            <option value="">{t('creator.choose')}</option>
            {choice.lists
              .filter((name) => name !== blockedList)
              .map((name) => (
                <option key={name} value={name}>
                  {listName(name)}
                </option>
              ))}
          </SelectField>
        </div>
      )}
      {list && (
        <>
          <SpellGroup
            legend={t('creator.spells.featCantrips', { name: listName(list) })}
            spells={options(0)}
            value={pick.cantrips}
            max={choice.cantrips}
            onChange={(cantrips) => set({ cantrips })}
          />
          {choice.spells > 0 && (
            <SpellGroup
              legend={t('creator.spells.featSpell', { name: listName(list) })}
              spells={options(1)}
              value={pick.spells}
              max={choice.spells}
              onChange={(spells) => set({ spells })}
            />
          )}
        </>
      )}
    </section>
  );
}

function grantedSpellIds(resolved: Resolved): string[] {
  return [
    ...resolved.speciesSpells,
    ...resolved.classSpells,
    ...FEAT_SLOTS.flatMap((slot) => resolved.feats[slot]?.fixed ?? []),
    ...resolved.gains.spells.map((spell) => spell.spellId!),
  ];
}

function pickedFeatSpells(draft: CreatorDraft, except?: FeatSlot): string[] {
  return FEAT_SLOTS.filter((slot) => slot !== except).flatMap((slot) => {
    const pick = draft.featSpells?.[slot];
    return pick ? [...pick.cantrips, ...pick.spells] : [];
  });
}

function ClassSpells({ data, draft, resolved }: StepProps) {
  const { t, locale } = useT();
  const { profile, cls, subclass } = resolved;
  const arcana = classChoices(cls, draft.level).arcana;
  const visible = useFumbleVisible();
  if (!profile || !cls)
    return <p className="text-sm text-ink-300">{t('creator.spells.none')}</p>;
  const collator = new Intl.Collator(locale);
  const taken = new Set([...grantedSpellIds(resolved), ...pickedFeatSpells(draft)]);
  const schoolSpells = draft.schoolSpells ?? [];
  const school = savantSchool(subclass);
  const list = data.spells
    .filter(
      (spell) =>
        (draft.spells.includes(spell.id) ||
          draft.cantrips.includes(spell.id) ||
          (draft.bookSpells ?? []).includes(spell.id) ||
          schoolSpells.includes(spell.id) ||
          (draft.arcana ?? []).includes(spell.id) ||
          (visible(spell.id) && !taken.has(spell.id))) &&
        spell.level <= profile.maxSpellLevel &&
        onSpellList(spell, profile, englishName(cls), subclass && englishName(subclass)),
    )
    .sort((a, b) => a.level - b.level || collator.compare(a.name, b.name));
  const limit = preparedLimit(profile);
  const cantrips = classCantrips(profile, draft);
  const book = bookSpellCount(profile);
  return (
    <>
      <p className="text-sm text-ink-300">
        {t('creator.spells.description', {
          ability: t(`character.sheet.abilities.${profile.ability}`),
          dc: profile.saveDc,
          attack: formatModifier(profile.attackBonus),
        })}
      </p>
      {cantrips > 0 && (
        <SpellGroup
          legend={t('creator.spells.cantrips')}
          spells={list.filter((spell) => spell.level === 0)}
          value={draft.cantrips}
          max={cantrips}
          onChange={(value) => store().edit({ cantrips: value })}
        />
      )}
      {limit > 0 && (
        <SpellGroup
          legend={t('creator.spells.prepared')}
          spells={list.filter(
            (spell) =>
              spell.level > 0 &&
              spell.level <= normalSpellLevel(profile) &&
              !schoolSpells.includes(spell.id),
          )}
          value={draft.spells}
          max={limit}
          onChange={(spells) => store().edit({ spells })}
        />
      )}
      {arcana.map((level, index) => (
        <SpellGroup
          key={level}
          legend={t('creator.spells.arcanum', { level })}
          spells={list.filter((spell) => spell.level === level)}
          value={[draft.arcana?.[index] ?? ''].filter(Boolean)}
          max={1}
          onChange={(value) =>
            store().edit({
              arcana: arcana.map((_, at) =>
                at === index ? (value[0] ?? '') : (draft.arcana?.[at] ?? ''),
              ),
            })
          }
        />
      ))}
      {book > 0 && (
        <SpellGroup
          legend={t('creator.spells.bookSpells')}
          spells={list.filter(
            (spell) =>
              spell.level > 0 &&
              !draft.spells.includes(spell.id) &&
              !schoolSpells.includes(spell.id),
          )}
          value={(draft.bookSpells ?? []).filter((id) => !draft.spells.includes(id))}
          max={book}
          onChange={(bookSpells) => store().edit({ bookSpells })}
        />
      )}
      {profile.schoolSpells > 0 && (
        <SpellGroup
          legend={t('creator.spells.schoolSpells', {
            school: spellSchoolLabel(school!, locale),
          })}
          spells={list.filter(
            (spell) =>
              spell.level > 0 &&
              canonicalSpellSchool(spell.school) === school &&
              !draft.spells.includes(spell.id) &&
              !(draft.bookSpells ?? []).includes(spell.id),
          )}
          value={schoolSpells}
          max={profile.schoolSpells}
          onChange={(value) => store().edit({ schoolSpells: value })}
        />
      )}
      <p className="text-xs text-ink-400">{t('creator.spells.granted')}</p>
    </>
  );
}

export function SpellsStep({ data, draft, resolved }: StepProps) {
  const { t } = useT();
  const granted = grantedSpellIds(resolved);
  const names = [...new Set(granted)].flatMap(
    (id) => data.spells.find((spell) => spell.id === id)?.name ?? [],
  );
  const classPicks = [...draft.cantrips, ...draft.spells];
  return (
    <StepSection title={t('creator.steps.spells')}>
      <ClassSpells data={data} draft={draft} resolved={resolved} />
      {FEAT_SLOTS.map((slot) => (
        <FeatSpells
          key={slot}
          data={data}
          draft={draft}
          resolved={resolved}
          slot={slot}
          taken={new Set([...granted, ...classPicks, ...pickedFeatSpells(draft, slot)])}
        />
      ))}
      {names.length > 0 && (
        <p className="text-sm text-ink-300">
          {t('creator.spells.alsoKnown', { spells: names.join(', ') })}
        </p>
      )}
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
