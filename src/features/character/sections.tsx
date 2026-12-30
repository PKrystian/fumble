import { Fragment, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ImageUp,
  RotateCcw,
  Send,
  UserRound,
  X,
  Plus,
} from 'lucide-react';
import { useSessionStore } from '@/features/session-log/store';
import { getCategory } from '@/features/compendium/categories';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { useContentFilter } from '@/features/campaign/store';
import { ImageCropperModal } from '@/features/ui/ImageCropperModal';
import { useLightbox } from '@/features/ui/lightboxStore';
import { Button, IconButton, Select } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useMulticlassNote } from '@/features/campaign/useMulticlassNote';
import { useT } from '@/i18n/useT';
import {
  activeForm,
  type FormAbilities,
  ABILITY_KEYS,
  LIMITS,
  SKILLS,
  classLevel,
  multiclassLevels,
  type Character,
  type ClassLevel,
  type SyncedField,
  abilityCheckBonus,
  armorClassBreakdown,
  formatModifier,
  initiativeBonus,
  passiveScore,
  proficiencyBonus,
  savingThrowBonus,
  skillBonus,
  slotPools,
  abilityBonusItems,
  abilityScore,
  castingSources,
  abilitiesPatch,
  classHitDice,
  recalculatedHp,
} from './model';
import { ownNameFor } from './ownContent';
import { situationNotes, walkingSpeed } from './situations';
import { NumberField, Panel, TextField } from './fields';
import { CompendiumSelectField } from './CompendiumPicker';
import {
  findSubclass,
  resolvePair,
  subclassKey,
  useClassEntry,
  useClassEntryPair,
  useClassLists,
} from './compendiumSync';
import { allowsEntry } from '@/features/campaign/model';
import { applyContentMode } from '@/features/compendium/contentFilter';
import { subclassChoices } from './subclassChoices';
import { dieSize } from '@/features/planner/model';
import { meetsRequirement, multiclassRequirement } from './multiclass';
import { markManual, restoreSyncedField, useSyncedComputed } from './sync';
import { useSheetRoll } from './rolls';
import { useWideLayout } from './layoutMeta';
import { StatgenImport } from '@/features/statgen/StatgenImport';

export type UpdateCharacter = (patch: Partial<Character>) => void;

export interface SectionProps {
  character: Character;
  update: UpdateCharacter;
}

function isExtraClass(item: { id?: string; source?: string }): boolean {
  return (
    Boolean(item.id?.endsWith('-sidekick')) || Boolean(item.source?.startsWith('UA'))
  );
}

function ClassSelect({
  id,
  label,
  value,
  names,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  names: Character['ownNames'];
  onChange: (value: string) => void;
}) {
  const { t, locale } = useT();
  const cls = useClassEntry(value);
  const { items } = useCategoryItems(getCategory('classes'), true, cls?.id);
  const filter = useContentFilter();
  const visible = useFumbleVisible();
  const chosenId = cls?.id;
  const options = useMemo(() => {
    const collator = new Intl.Collator(locale);
    const listed = applyContentMode(items, filter, visible);
    const chosen = items.find((item) => item.id === chosenId);
    return [
      ...listed,
      ...(chosen && !listed.some((item) => item.id === chosenId) ? [chosen] : []),
    ].sort((a, b) => collator.compare(a.name, b.name));
  }, [items, locale, filter, visible, chosenId]);
  const regular = options.filter((item) => !isExtraClass(item));
  const extra = options.filter(isExtraClass);
  const missing = cls ? undefined : ownNameFor(value, names);

  return (
    <div className="flex min-w-0 flex-col gap-1 text-sm">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <Select
        id={id}
        value={cls?.id ?? (missing ? value : '')}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{t('character.sheet.fields.noneSelected')}</option>
        {missing && <option value={value}>{missing}</option>}
        {regular.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
        {extra.length > 0 && (
          <optgroup label={t('character.sheet.fields.extraClasses')}>
            {extra.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </optgroup>
        )}
      </Select>
    </div>
  );
}

function SubclassSelect({
  id,
  className,
  value,
  names,
  onChange,
}: {
  id: string;
  className: string;
  value: string;
  names: Character['ownNames'];
  onChange: (value: string) => void;
}) {
  const { t, locale } = useT();
  const pair = useClassEntryPair(className);
  const cls = pair.localized;
  const visible = useFumbleVisible();
  const { mode, profile } = useContentFilter();
  const collator = new Intl.Collator(locale);
  const selected = findSubclass(cls, value);
  const options = subclassChoices(cls, pair.english, {
    mode,
    selected,
    allowed: (subclass) =>
      visible(subclass.id) &&
      allowsEntry({ id: subclass.id ?? '', source: subclass.source }, profile),
  }).sort((a, b) => collator.compare(a.label, b.label));
  const missing = selected ? undefined : ownNameFor(value, names);

  return (
    <div className="flex min-w-0 flex-col gap-1 text-sm">
      <label htmlFor={id} className="field-label">
        {cls?.subclassTitle || t('character.sheet.fields.subclass')}
      </label>
      <Select
        id={id}
        value={selected ? subclassKey(selected) : missing ? value : ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={options.length === 0 && !missing}
      >
        <option value="">{t('character.sheet.fields.noneSelected')}</option>
        {missing && <option value={value}>{missing}</option>}
        {options.map((item) => (
          <option key={item.key} value={item.key}>
            {item.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

function MulticlassFields({
  character,
  update,
  onAddClass,
}: SectionProps & { onAddClass: () => void }) {
  const blocked = useMulticlassNote();
  const { t } = useT();
  const primary = classLevel(character);
  const total = character.level;
  const room = LIMITS.level.max - total;
  const setRows = (multiclass: ClassLevel[]) =>
    update({ multiclass, level: primary + multiclassLevels({ multiclass }) });
  const patchRow = (id: string, patch: Partial<ClassLevel>) =>
    setRows(
      character.multiclass.map((entry) =>
        entry.id === id ? { ...entry, ...patch } : entry,
      ),
    );

  return (
    <div className="flex flex-col gap-3 border-t border-ink-800 pt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink-100">
          {t('character.multiclass.title')}
        </h2>
        {character.multiclass.length > 0 && (
          <p className="text-sm text-ink-300">
            {t('character.multiclass.total', { level: total })}
          </p>
        )}
      </div>
      {character.multiclass.length === 0 && (
        <p className="text-xs text-ink-400">{t('character.multiclass.hint')}</p>
      )}
      {character.multiclass.map((entry, index) => (
        <div
          key={entry.id}
          className="grid grid-cols-1 items-end gap-3 xs:grid-cols-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem_auto]"
        >
          <ClassSelect
            id={`multiclass-${entry.id}`}
            label={t('character.multiclass.class', { number: index + 2 })}
            value={entry.className}
            names={character.ownNames}
            onChange={(className) => patchRow(entry.id, { className, subclass: '' })}
          />
          <SubclassSelect
            id={`multiclass-sub-${entry.id}`}
            className={entry.className}
            value={entry.subclass}
            names={character.ownNames}
            onChange={(subclass) => patchRow(entry.id, { subclass })}
          />
          <NumberField
            label={t('character.multiclass.level')}
            value={entry.level}
            min={1}
            max={entry.level + room}
            commitOnBlur
            onChange={(level) => patchRow(entry.id, { level })}
          />
          <IconButton
            variant="danger"
            label={t('character.multiclass.remove', { number: index + 2 })}
            onClick={() =>
              setRows(character.multiclass.filter((item) => item.id !== entry.id))
            }
          >
            <X size={16} aria-hidden="true" />
          </IconButton>
          <MulticlassRequirement character={character} className={entry.className} />
        </div>
      ))}
      <Button
        size="sm"
        className="self-start"
        disabled={!character.className || room < 1 || Boolean(blocked)}
        onClick={onAddClass}
      >
        <Plus size={16} aria-hidden="true" /> {t('character.multiclass.add')}
      </Button>
      {blocked && <p className="text-xs text-ink-400">{blocked}</p>}
    </div>
  );
}

function MulticlassRequirement({
  character,
  className,
}: {
  character: Character;
  className: string;
}) {
  const { t } = useT();
  const pair = useClassEntryPair(className);
  const primary = useClassEntryPair(character.className);
  const missing = [primary, pair].flatMap((entry) => {
    const rule = multiclassRequirement(entry.english);
    return rule && !meetsRequirement(character.abilities, rule)
      ? [
          {
            name: entry.localized!.name,
            text: rule.abilities
              .map((key) => t(`character.sheet.abilities.${key}`))
              .join(t(rule.any ? 'character.multiclass.or' : 'character.multiclass.and')),
          },
        ]
      : [];
  });
  if (!missing.length) return null;
  return (
    <p className="text-xs text-amber-200 xs:col-span-2 sm:col-span-4">
      {missing.map((item) => t('character.multiclass.requirement', item)).join(' ')}
    </p>
  );
}

function PortraitField({ character, update }: SectionProps) {
  const { t } = useT();
  const openLightbox = useLightbox((state) => state.open);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const label = character.portrait
    ? t('character.sheet.viewPortrait')
    : t('character.sheet.addPortrait');

  return (
    <div className="relative shrink-0 self-start">
      <button
        type="button"
        onClick={() =>
          character.portrait
            ? openLightbox(
                character.portrait,
                character.name.trim() || t('character.unnamed'),
              )
            : fileInput.current?.click()
        }
        aria-label={label}
        title={label}
        className="portrait-button"
      >
        {character.portrait ? (
          <img
            src={character.portrait}
            alt=""
            width={80}
            height={80}
            className="h-full w-full object-cover"
          />
        ) : (
          <UserRound className="text-ink-500" size={32} aria-hidden="true" />
        )}
      </button>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) setPendingFile(file);
          event.target.value = '';
        }}
      />
      {character.portrait && (
        <>
          <IconButton
            label={t('character.sheet.removePortrait')}
            onClick={() => update({ portrait: '' })}
            variant="secondary"
            size="sm"
            className="absolute -right-3 -top-3"
          >
            <X size={16} aria-hidden="true" />
          </IconButton>
          <IconButton
            label={t('character.sheet.changePortrait')}
            onClick={() => fileInput.current?.click()}
            variant="secondary"
            size="sm"
            className="absolute -bottom-3 -right-3"
          >
            <ImageUp size={16} aria-hidden="true" />
          </IconButton>
        </>
      )}
      {pendingFile && (
        <ImageCropperModal
          file={pendingFile}
          aspect={1}
          outputWidth={640}
          title={t('character.sheet.adjustPortrait')}
          onCancel={() => setPendingFile(null)}
          onSave={(dataUrl) => {
            update({ portrait: dataUrl });
            setPendingFile(null);
          }}
        />
      )}
    </div>
  );
}

export function IdentityHeader({
  character,
  update,
  onAddClass,
}: SectionProps & { onAddClass: () => void }) {
  const { t } = useT();
  const wide = useWideLayout();
  const classLists = useClassLists();
  const [open, setOpen] = useState(!character.className);
  const withHitDice = (entry: Character): Character => ({
    ...entry,
    hitDice: classHitDice(entry, (name) =>
      dieSize(resolvePair(classLists, name).english?.hitDie ?? ''),
    ),
  });
  const updateLevels: UpdateCharacter = (patch) =>
    update({
      ...patch,
      hp: recalculatedHp(withHitDice(character), withHitDice({ ...character, ...patch })),
    });
  if (!wide && !open) {
    return (
      <section aria-label={t('character.sheet.identity')} className={panelClass('p-2')}>
        <button
          type="button"
          aria-expanded={false}
          onClick={() => setOpen(true)}
          className="selection-row flex items-center gap-2"
        >
          <ChevronRight size={16} aria-hidden="true" />
          {t('character.sheet.editIdentity')}
        </button>
      </section>
    );
  }
  return (
    <section
      aria-label={t('character.sheet.identity')}
      className={`flex flex-col gap-4 rounded-xl border border-ink-700 bg-ink-900 p-4 sm:flex-row${character.backdrop ? ' sheet-backdrop' : ''}`}
      style={
        character.backdrop
          ? ({ '--backdrop': `url("${character.backdrop}")` } as CSSProperties)
          : undefined
      }
    >
      {!wide && (
        <button
          type="button"
          aria-expanded
          onClick={() => setOpen(false)}
          className="selection-row flex items-center gap-2"
        >
          <ChevronDown size={16} aria-hidden="true" />
          {t('character.sheet.editIdentity')}
        </button>
      )}
      <PortraitField character={character} update={update} />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,11.5rem),1fr))] gap-3">
          <div className="col-span-full lg:col-span-2">
            <TextField
              label={t('character.sheet.fields.name')}
              value={character.name}
              onChange={(name) => update({ name })}
            />
          </div>
          <ClassSelect
            id={`class-${character.id}`}
            label={t('character.sheet.fields.class')}
            value={character.className}
            names={character.ownNames}
            onChange={(className) => updateLevels({ className, subclass: '' })}
          />
          <SubclassSelect
            id={`subclass-${character.id}`}
            className={character.className}
            value={character.subclass}
            names={character.ownNames}
            onChange={(subclass) => update({ subclass })}
          />
          <NumberField
            label={t(
              character.multiclass.length
                ? 'character.multiclass.classLevel'
                : 'character.sheet.fields.level',
            )}
            value={classLevel(character)}
            min={LIMITS.level.min}
            max={LIMITS.level.max - multiclassLevels(character)}
            commitOnBlur
            onChange={(level) =>
              updateLevels({ level: level + multiclassLevels(character) })
            }
          />
          <CompendiumSelectField
            label={t('character.sheet.fields.species')}
            categoryId="species"
            value={character.species}
            onChange={(species) => update({ species })}
            placeholder={t('character.sheet.fields.searchSpecies')}
          />
          <CompendiumSelectField
            label={t('character.sheet.fields.background')}
            categoryId="backgrounds"
            value={character.background}
            onChange={(background) => update({ background })}
            placeholder={t('character.sheet.fields.searchBackgrounds')}
          />
        </div>
        <MulticlassFields
          character={character}
          update={updateLevels}
          onAddClass={onAddClass}
        />
      </div>
    </section>
  );
}

export function RestoreSyncButton({
  character,
  update,
  field,
}: SectionProps & { field: SyncedField }) {
  const { t } = useT();
  const computed = useSyncedComputed();
  if (!computed || !character.manualFields.includes(field)) return null;
  return (
    <Button
      size="sm"
      className="self-start"
      onClick={() => update(restoreSyncedField(character, computed, field))}
    >
      <RotateCcw size={16} aria-hidden="true" />
      {t(`character.sheet.sync.restore.${field}`)}
    </Button>
  );
}

function useManualUpdate(character: Character, update: UpdateCharacter) {
  const computed = useSyncedComputed();
  return (field: SyncedField, patch: Partial<Character>) =>
    update({ ...patch, ...markManual(character, field, computed) });
}

export function RollValue({
  label,
  bonus,
  onRoll,
  className,
}: {
  label: string;
  bonus: number;
  onRoll: () => void;
  className?: string;
}) {
  const { t } = useT();
  return (
    <button
      type="button"
      onClick={onRoll}
      aria-label={t('character.sheet.rollAria', {
        label,
        bonus: formatModifier(bonus),
      })}
      title={t('character.sheet.rollAria', { label, bonus: formatModifier(bonus) })}
      className={`roll-value-button ${className ?? ''}`.trim()}
    >
      {formatModifier(bonus)}
    </button>
  );
}

function ArmorClassField({ character, update }: SectionProps) {
  const { t } = useT();
  const breakdown = armorClassBreakdown(character, {
    base: t('character.sheet.acBase'),
    abilityAbbr: (key) => t(`character.sheet.abilityAbbr.${key}`),
  });

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <NumberField
        label={t('character.sheet.fields.armorClass')}
        value={breakdown.total}
        min={LIMITS.ac.min}
        max={LIMITS.ac.max}
        onChange={(value) => update({ acOverride: value })}
        inputClassName="text-center"
        hint={
          breakdown.manual
            ? t('character.sheet.fields.acManualHint')
            : breakdown.parts.map((part, index) => (
                <Fragment key={index}>
                  {index > 0 && ' '}
                  <span className="inline-block">
                    {index < breakdown.parts.length - 1 ? `${part},` : part}
                  </span>
                </Fragment>
              ))
        }
      />
      {breakdown.manual && (
        <Button
          size="sm"
          className="self-start"
          onClick={() => update({ acOverride: null })}
        >
          <RotateCcw size={16} aria-hidden="true" />
          {t('character.sheet.fields.acAuto')}
        </Button>
      )}
    </div>
  );
}

export function AbilityScoresPanel({ character, update }: SectionProps) {
  const { t } = useT();
  const { rollCheck } = useSheetRoll(character, t('character.unnamed'));
  const form = activeForm(character);
  return (
    <Panel title={t('character.sheet.panels.abilityScores')}>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] gap-2">
        {ABILITY_KEYS.map((key) => {
          const mod = abilityCheckBonus(character, key);
          const name = t(`character.sheet.abilities.${key}`);
          const score = abilityScore(character, key);
          return (
            <div key={key} className="stat-tile gap-1">
              <span className="stat-tile-label" aria-hidden="true">
                {t(`character.sheet.abilityAbbr.${key}`)}
              </span>
              <RollValue
                label={t('character.sheet.checkLabel', { ability: name })}
                bonus={mod}
                onRoll={() =>
                  rollCheck(t('character.sheet.checkLabel', { ability: name }), mod, {
                    target: 'check',
                    ability: key,
                  })
                }
                className="text-2xl"
              />
              <NumberField
                label={t('character.sheet.scoreLabel', { ability: name })}
                hideLabel
                value={character.abilities[key]}
                min={LIMITS.ability.min}
                max={LIMITS.ability.max}
                inputClassName="text-center"
                className="w-full max-w-20"
                commitOnBlur={key === 'con'}
                onChange={(value) =>
                  update(
                    abilitiesPatch(character, { ...character.abilities, [key]: value }),
                  )
                }
              />
              {score !== character.abilities[key] && (
                <span className="text-xs text-ink-300 [overflow-wrap:anywhere]">
                  {t('character.sheet.raisedScore', {
                    score,
                    sources:
                      form?.abilities?.[key as keyof FormAbilities] === undefined
                        ? abilityBonusItems(character, key)
                            .map((item) => item.name)
                            .join(', ')
                        : form.name,
                  })}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <StatgenImport
        character={character}
        apply={(abilities) => update(abilitiesPatch(character, abilities))}
      />
    </Panel>
  );
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((entry) => entry !== value)
    : [...list, value];
}

export function SavingThrowsPanel({ character, update }: SectionProps) {
  const { t } = useT();
  const { rollCheck } = useSheetRoll(character, t('character.unnamed'));
  const updateManual = useManualUpdate(character, update);
  return (
    <Panel title={t('character.sheet.panels.savingThrows')}>
      <ul className="flex flex-col gap-1">
        {ABILITY_KEYS.map((key) => {
          const abilityName = t(`character.sheet.abilities.${key}`);
          const bonus = savingThrowBonus(character, key);
          const label = t('character.sheet.rollsTab.saveLabel', { ability: abilityName });
          return (
            <li key={key} className="flex items-center gap-2 text-sm">
              <RollValue
                label={label}
                bonus={bonus}
                onRoll={() => rollCheck(label, bonus, { target: 'save', ability: key })}
              />
              <label className="flex min-w-0 flex-1 items-center gap-2 text-ink-200">
                <input
                  type="checkbox"
                  checked={character.savingThrowProficiencies.includes(key)}
                  onChange={() =>
                    updateManual('savingThrows', {
                      savingThrowProficiencies: toggle(
                        character.savingThrowProficiencies,
                        key,
                      ),
                    })
                  }
                  className="accent-arcane-500"
                />
                <span className="min-w-0 [overflow-wrap:anywhere]">{abilityName}</span>
                <span className="sr-only">
                  {t('character.sheet.skillsPanel.proficientSuffix')}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <RestoreSyncButton character={character} update={update} field="savingThrows" />
    </Panel>
  );
}

const SKILL_GROUPS = ABILITY_KEYS.filter((key) =>
  SKILLS.some((skill) => skill.ability === key),
);

export function SkillsPanel({ character, update }: SectionProps) {
  const { t, locale } = useT();
  const collator = new Intl.Collator(locale);
  const { rollCheck } = useSheetRoll(character, t('character.unnamed'));
  const cycleSkill = (id: string) => {
    const isProf = character.skillProficiencies.includes(id);
    const isExp = character.skillExpertise.includes(id);
    if (!isProf && !isExp) {
      update({ skillProficiencies: [...character.skillProficiencies, id] });
    } else if (isProf) {
      update({
        skillProficiencies: character.skillProficiencies.filter((s) => s !== id),
        skillExpertise: [...character.skillExpertise, id],
      });
    } else {
      update({ skillExpertise: character.skillExpertise.filter((s) => s !== id) });
    }
  };

  return (
    <Panel title={t('character.sheet.panels.skills')}>
      <p className="text-xs text-ink-400">
        {t('character.sheet.skillsPanel.cycleTitle')}
      </p>
      {SKILL_GROUPS.map((ability) => (
        <section key={ability} className="flex flex-col gap-1">
          <h3 className="field-label uppercase tracking-wide">
            {t(`character.sheet.abilities.${ability}`)}
          </h3>
          <ul className="flex flex-col gap-1">
            {SKILLS.filter((skill) => skill.ability === ability)
              .map((skill) => ({
                skill,
                name: t(`character.sheet.skillNames.${skill.id}`),
              }))
              .sort((a, b) => collator.compare(a.name, b.name))
              .map(({ skill, name: skillName }) => {
                const isProf = character.skillProficiencies.includes(skill.id);
                const isExp = character.skillExpertise.includes(skill.id);
                const bonus = skillBonus(character, skill);
                const state = isExp ? 'expertise' : isProf ? 'proficient' : 'none';
                return (
                  <li
                    key={skill.id}
                    className="grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-2 text-sm"
                  >
                    <button
                      type="button"
                      aria-label={t('character.sheet.skillsPanel.proficiencyAria', {
                        skill: skillName,
                        state: t(`character.sheet.skillsPanel.states.${state}`),
                      })}
                      title={t(`character.sheet.skillsPanel.states.${state}`)}
                      onClick={() => cycleSkill(skill.id)}
                      data-state={state}
                      className="skill-cycle"
                    >
                      <span aria-hidden="true">
                        {state === 'none'
                          ? ''
                          : t(`character.sheet.skillsPanel.symbols.${state}`)}
                      </span>
                    </button>
                    <RollValue
                      label={skillName}
                      bonus={bonus}
                      onRoll={() =>
                        rollCheck(skillName, bonus, {
                          target: 'check',
                          ability: skill.ability,
                          skill: skill.id,
                        })
                      }
                    />
                    <span className="min-w-0 text-ink-200 [overflow-wrap:anywhere]">
                      {skillName}
                    </span>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </Panel>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat-tile">
      <span className="stat-tile-label">{label}</span>
      <span className="stat-tile-value">{value}</span>
    </div>
  );
}

function SituationNotes({ character }: { character: Character }) {
  const { t } = useT();
  const notes = situationNotes(character);
  const speed = walkingSpeed(character);
  if (!notes.length && speed === character.speed.walk) return null;
  return (
    <ul className="flex flex-col gap-1 text-xs text-ink-300">
      {speed !== character.speed.walk && (
        <li>{t('character.sheet.situations.speed', { speed })}</li>
      )}
      {notes.map((note) => (
        <li key={`${note.key}-${'name' in note ? note.name : ''}`}>
          {t(`character.sheet.situations.${note.key}`, { ...note })}
        </li>
      ))}
    </ul>
  );
}

export function CombatPanel({ character, update }: SectionProps) {
  const { t } = useT();
  const { rollCheck } = useSheetRoll(character, t('character.unnamed'));
  const updateManual = useManualUpdate(character, update);
  const initiative = initiativeBonus(character);
  const speeds = ['walk', 'swim', 'climb', 'fly'] as const;
  return (
    <Panel title={t('character.sheet.panels.combat')}>
      <div className="grid grid-cols-1 gap-2 xs:grid-cols-3">
        <StatBox
          label={t('character.sheet.combat.profBonus')}
          value={formatModifier(proficiencyBonus(character))}
        />
        <div className="stat-tile">
          <span className="stat-tile-label">
            {t('character.sheet.combat.initiative')}
          </span>
          <RollValue
            label={t('character.sheet.combat.initiative')}
            bonus={initiative}
            className="text-lg"
            onRoll={() =>
              rollCheck(t('character.sheet.combat.initiative'), initiative, {
                target: 'initiative',
              })
            }
          />
        </div>
        <ArmorClassField character={character} update={update} />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {speeds.map((speed) => (
          <NumberField
            key={speed}
            label={t(`character.sheet.combat.${speed}`)}
            value={character.speed[speed]}
            min={LIMITS.speed.min}
            max={LIMITS.speed.max}
            onChange={(value) =>
              updateManual('speed', { speed: { ...character.speed, [speed]: value } })
            }
          />
        ))}
      </div>
      <RestoreSyncButton character={character} update={update} field="speed" />
      <SituationNotes character={character} />

      <label className="flex items-center gap-2 text-sm text-ink-200">
        <input
          type="checkbox"
          checked={character.inspiration}
          onChange={(event) => update({ inspiration: event.target.checked })}
          className="accent-arcane-500"
        />
        {t('character.sheet.combat.heroicInspiration')}
      </label>
    </Panel>
  );
}

export function PassivesPanel({ character }: { character: Character }) {
  const { t } = useT();
  return (
    <Panel title={t('character.sheet.panels.passiveSenses')}>
      <dl className="flex flex-col gap-1">
        {(['perception', 'insight', 'investigation'] as const).map((skill) => (
          <div key={skill} className="stat-row">
            <dt className="min-w-0 [overflow-wrap:anywhere]">
              {t(`character.sheet.passives.${skill}`)}
            </dt>
            <dd className="stat-tile-value">{passiveScore(character, skill)}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export function ProficienciesPanel({ character, update }: SectionProps) {
  const { t } = useT();
  const updateManual = useManualUpdate(character, update);
  const fields = [
    ['armorProficiencies', 'armor'],
    ['weaponProficiencies', 'weapons'],
    ['toolProficiencies', 'tools'],
  ] as const;
  return (
    <Panel title={t('character.sheet.panels.proficienciesLanguages')}>
      {fields.map(([field, label]) => (
        <div key={field} className="flex flex-col gap-1">
          <TextField
            wrap
            label={t(`character.sheet.proficiencies.${label}`)}
            value={character[field]}
            onChange={(value) => updateManual(field, { [field]: value })}
          />
          <RestoreSyncButton character={character} update={update} field={field} />
        </div>
      ))}
      <TextField
        wrap
        label={t('character.sheet.proficiencies.languages')}
        value={character.languages}
        onChange={(languages) => update({ languages })}
      />
    </Panel>
  );
}

export function SpellcastingPanel({ character }: { character: Character }) {
  const { t } = useT();
  if (!character.spellcastingAbility) {
    return (
      <Panel title={t('character.sheet.panels.spellcasting')}>
        <p className="text-sm text-ink-400">
          {t('character.sheet.spellcasting.notSpellcaster')}
        </p>
      </Panel>
    );
  }

  const pools = slotPools(character);
  const sources = castingSources(character);

  return (
    <Panel title={t('character.sheet.panels.spellcasting')}>
      <dl className="flex flex-col gap-1">
        {[
          [
            t('character.sheet.spellcasting.ability'),
            t(`character.sheet.abilities.${character.spellcastingAbility}`),
          ],
          ...sources.flatMap(({ name, dc, attack }) => {
            const suffix = sources.length > 1 ? ` (${name})` : '';
            return [
              [`${t('character.sheet.spellcasting.saveDc')}${suffix}`, `${dc}`],
              [
                `${t('character.sheet.spellcasting.attack')}${suffix}`,
                formatModifier(attack),
              ],
            ];
          }),
        ].map(([label, value]) => (
          <div key={label} className="stat-row">
            <dt className="min-w-0 [overflow-wrap:anywhere]">{label}</dt>
            <dd className="stat-tile-value">{value}</dd>
          </div>
        ))}
      </dl>
      {pools.length === 0 ? (
        <p className="text-sm text-ink-400">
          {t('character.sheet.spellcasting.noSlots')}
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {pools.map(({ level, kind, max, used, pact }) => (
            <li
              key={`${kind}-${level}`}
              className="flex items-center justify-between gap-2 text-sm"
            >
              <span className="text-ink-300">
                {t(
                  pact
                    ? 'character.sheet.spellsTab.pactLevel'
                    : 'character.sheet.spellsTab.level',
                  { level },
                )}
              </span>
              <span className="tabular-nums text-ink-50">
                {t('character.sheet.spellcasting.remaining', {
                  remaining: Math.max(0, max - used),
                  max,
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function SessionLogQuickPanel() {
  const { t } = useT();
  const [text, setText] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const sessions = useSessionStore((s) => s.sessions);
  const selectedSessionId = useSessionStore((s) => s.selectedSessionId);
  const addSession = useSessionStore((s) => s.addSession);
  const appendNote = useSessionStore((s) => s.appendNote);
  const target =
    sessions.find((session) => session.id === selectedSessionId) ?? sessions[0];
  const targetName = target?.title.trim() || t('character.sheet.sessionQuick.untitled');

  const send = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const id = target?.id ?? addSession();
    appendNote(id, trimmed);
    setText('');
    setStatus(
      target
        ? t('character.sheet.sessionQuick.added', { session: targetName })
        : t('character.sheet.sessionQuick.addedNew'),
    );
  };

  return (
    <Panel title={t('character.sheet.panels.sessionLog')}>
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          <span className="field-label">
            {target
              ? t('character.sheet.sessionQuick.target', { session: targetName })
              : t('character.sheet.sessionQuick.targetNew')}
          </span>
          <input
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setStatus(null);
            }}
            placeholder={t('character.sheet.sessionQuick.placeholder')}
            className="ui-field"
          />
        </label>
        <IconButton
          type="submit"
          label={t('character.sheet.sessionQuick.addNote')}
          variant="primary"
          disabled={!text.trim()}
        >
          <Send size={16} aria-hidden="true" />
        </IconButton>
      </form>
      <p role="status" className="text-xs text-ink-300">
        {status}
      </p>
      <Link to="/session-log" className="back-link mb-0 self-start">
        {t('character.sheet.sessionQuick.openFull')}
      </Link>
    </Panel>
  );
}
